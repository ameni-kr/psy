import base64
import binascii
import hashlib
import hmac
import json
import logging
import math
import os
import secrets
import tempfile
import threading
import time
from functools import lru_cache
from pathlib import Path

from fastapi import Depends, HTTPException, Request
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth_models import AuditLog, User
from app.config import settings
from app.database import get_db

logger = logging.getLogger(__name__)
_SCRYPT_N, _SCRYPT_R, _SCRYPT_P = 2**14, 8, 1
_SECRET_KEY_PATH = Path(__file__).resolve().parents[1] / "data" / ".secret_key"
_DEFAULT_KEYS = {"", "default", "changeme", "change-me", "dev", "dev-secret", "dev-secret-key"}
_key_lock = threading.Lock()
_FAILURE_LIMIT = 5
_FAILURE_WINDOW = 15 * 60


def normalize_email(email: str) -> str:
    return email.strip().lower()


def _encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _decode(value: str) -> bytes:
    return base64.b64decode(value + "=" * (-len(value) % 4), altchars=b"-_", validate=True)


def _scrypt(password: str, salt: bytes) -> bytes:
    return hashlib.scrypt(
        password.encode("utf-8"), salt=salt, n=_SCRYPT_N, r=_SCRYPT_R, p=_SCRYPT_P
    )


def hash_password(pw: str) -> str:
    salt = secrets.token_bytes(16)
    digest = _scrypt(pw, salt)
    return f"scrypt${_SCRYPT_N}${_SCRYPT_R}${_SCRYPT_P}${_encode(salt)}${_encode(digest)}"


def verify_password(pw: str, hashed: str) -> bool:
    try:
        algorithm, n, r, p, salt, digest = hashed.split("$")
        if (algorithm, n, r, p) != ("scrypt", str(_SCRYPT_N), str(_SCRYPT_R), str(_SCRYPT_P)):
            return False
        salt_bytes, digest_bytes = _decode(salt), _decode(digest)
        if len(salt_bytes) != 16 or len(digest_bytes) != 64:
            return False
        return hmac.compare_digest(_scrypt(pw, salt_bytes), digest_bytes)
    except (ValueError, binascii.Error):
        return False


@lru_cache(maxsize=1)
def _local_secret_key(path: Path) -> bytes:
    path.parent.mkdir(parents=True, exist_ok=True)
    if not path.exists():
        # Publish the fully written key without replacing another worker's key.
        temporary = tempfile.NamedTemporaryFile(dir=path.parent, delete=False)
        temporary_path = Path(temporary.name)
        try:
            with temporary:
                temporary.write(secrets.token_urlsafe(48).encode("ascii"))
            os.link(temporary_path, path)
        except FileExistsError:
            pass
        finally:
            temporary_path.unlink(missing_ok=True)
    key = path.read_bytes().strip()
    if not key:
        raise RuntimeError("La clé secrète locale est vide.")
    logger.warning("SECRET_KEY absente ou par défaut. Clé locale utilisée depuis %s.", path)
    return key


def _secret_key() -> bytes:
    configured = (getattr(settings, "SECRET_KEY", "") or "").strip()
    if configured.lower() not in _DEFAULT_KEYS:
        return configured.encode("utf-8")
    with _key_lock:
        return _local_secret_key(_SECRET_KEY_PATH)


def create_access_token(user_id: int) -> str:
    issued_at = int(time.time())
    duration = getattr(settings, "ACCESS_TOKEN_EXPIRE_MINUTES", 480)
    claims = {"sub": user_id, "exp": issued_at + duration * 60, "iat": issued_at}
    payload = _encode(json.dumps(claims, separators=(",", ":")).encode("utf-8"))
    signature = hmac.digest(_secret_key(), payload.encode("ascii"), "sha256")
    return f"{payload}.{_encode(signature)}"


def _invalid_token() -> HTTPException:
    return HTTPException(401, "Authentification requise", headers={"WWW-Authenticate": "Bearer"})


def _token_user_id(token: str) -> int:
    try:
        payload, signature = token.split(".")
        expected = hmac.digest(_secret_key(), payload.encode("ascii"), "sha256")
        if not hmac.compare_digest(signature.encode("ascii"), _encode(expected).encode("ascii")):
            raise _invalid_token()
        claims = json.loads(_decode(payload))
        user_id, expires_at, issued_at = claims["sub"], claims["exp"], claims["iat"]
        if (
            type(user_id) is not int or user_id < 1
            or type(expires_at) is not int or type(issued_at) is not int
            or expires_at <= time.time()
        ):
            raise _invalid_token()
        return user_id
    except (ValueError, TypeError, KeyError, binascii.Error) as exc:
        raise _invalid_token() from exc


def get_current_user(request: Request, db: Session = Depends(get_db)) -> User:
    authorization = request.headers.get("Authorization", "").split()
    if len(authorization) != 2 or authorization[0].lower() != "bearer":
        raise _invalid_token()
    user = db.get(User, _token_user_id(authorization[1]))
    if user is None or not user.is_active:
        raise _invalid_token()
    return user


def require_admin(user: User = Depends(get_current_user)) -> User:
    if user.role != "admin":
        raise HTTPException(403, "Accès réservé aux administrateurs")
    return user


def get_owned_consultation(consultation_id: int, user: User, db: Session):
    from app.models import Consultation

    consultation = db.get(Consultation, consultation_id)
    if consultation is None or (user.role != "admin" and consultation.owner_id != user.id):
        raise HTTPException(404, "Consultation introuvable")
    return consultation


def audit(
    db: Session, user: User | None, action: str, entity: str,
    entity_id: int | None, detail: str | None = None, request: Request | None = None,
):
    db.add(AuditLog(
        user_id=user.id if user is not None else None,
        action=action,
        entity=entity,
        entity_id=entity_id,
        detail=detail,
        ip=request.client.host if request is not None and request.client else None,
    ))
    db.commit()


def ensure_first_admin(db: Session):
    _secret_key()
    email = normalize_email(getattr(settings, "FIRST_ADMIN_EMAIL", "") or "")
    password = getattr(settings, "FIRST_ADMIN_PASSWORD", "")
    if not email or not password or db.query(User.id).first() is not None:
        return
    name = (getattr(settings, "FIRST_ADMIN_NAME", "") or "").strip()
    user = User(email=email, full_name=name or email, password_hash=hash_password(password), role="admin")
    try:
        db.add(user)
        db.flush()
        audit(db, user, "user_created", "user", user.id, "Création au démarrage")
    except IntegrityError:
        db.rollback()
        if db.query(User.id).first() is None:
            raise


class LoginAttempts:
    def __init__(self):
        self._lock = threading.Lock()
        self._failures: dict[str, list[float]] = {}
        self._next_cleanup = 0.0

    def _recent(self, email: str, now: float) -> list[float]:
        cutoff = now - _FAILURE_WINDOW
        if now >= self._next_cleanup:
            self._failures = {
                address: failures for address, failures in self._failures.items()
                if failures[-1] > cutoff
            }
            self._next_cleanup = now + 60
        return [failure for failure in self._failures.get(email, []) if failure > cutoff]

    def retry_after(self, email: str, *, valid: bool | None = None) -> int:
        with self._lock:
            now = time.monotonic()
            failures = self._recent(email, now)
            if len(failures) >= _FAILURE_LIMIT:
                return math.ceil(failures[0] + _FAILURE_WINDOW - now)
            if valid is False:
                self._failures[email] = [*failures, now]
            elif valid is True:
                self._failures.pop(email, None)
            return 0


def add_security_headers(app):
    @app.middleware("http")
    async def security_headers(request: Request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "no-referrer"
        media_type = response.headers.get("content-type", "").split(";", 1)[0].strip().lower()
        if media_type == "application/json" or media_type.endswith("+json"):
            response.headers["Cache-Control"] = "no-store"
        return response
