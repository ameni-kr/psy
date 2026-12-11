from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.auth_models import User, utc_now
from app.database import get_db
from app.routers.users import UserResponse
from app.security import (
    LoginAttempts,
    audit,
    create_access_token,
    get_current_user,
    hash_password,
    normalize_email,
    verify_password,
)

router = APIRouter(prefix="/auth", tags=["auth"])
_login_attempts = LoginAttempts()
_dummy_hash = hash_password("mot de passe factice")


class LoginRequest(BaseModel):
    email: str = Field(max_length=254)
    password: str


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class PasswordChange(BaseModel):
    current_password: str
    new_password: str = Field(min_length=10)


@router.post("/login", response_model=LoginResponse)
def login(data: LoginRequest, request: Request, db: Session = Depends(get_db)):
    email = normalize_email(data.email)
    user = db.query(User).filter_by(email=email).one_or_none()
    user_id = user.id if user is not None else None
    retry_after = _login_attempts.retry_after(email)
    if retry_after == 0:
        password_hash = user.password_hash if user is not None and user.is_active else _dummy_hash
        password_matches = verify_password(data.password, password_hash)
        valid = user is not None and user.is_active and password_matches
        retry_after = _login_attempts.retry_after(email, valid=valid)
        if retry_after == 0 and valid:
            token = create_access_token(user.id)
            user.last_login_at = utc_now()
            audit(db, user, "login_success", "user", user.id, request=request)
            return LoginResponse(access_token=token, user=UserResponse.model_validate(user))

    audit(
        db, user, "login_failure", "user", user_id,
        "Connexion temporairement bloquée" if retry_after else "Identifiants invalides", request,
    )
    if retry_after:
        raise HTTPException(
            429, "Trop de tentatives de connexion. Réessayez plus tard.",
            headers={"Retry-After": str(retry_after)},
        )
    raise HTTPException(401, "Identifiants invalides", headers={"WWW-Authenticate": "Bearer"})


@router.get("/me", response_model=UserResponse)
def me(user: User = Depends(get_current_user)):
    return user


@router.post("/change-password", status_code=204)
def change_password(
    data: PasswordChange, request: Request,
    user: User = Depends(get_current_user), db: Session = Depends(get_db),
):
    if not verify_password(data.current_password, user.password_hash):
        raise HTTPException(401, "Mot de passe actuel incorrect")
    user.password_hash = hash_password(data.new_password)
    audit(db, user, "password_changed", "user", user.id, request=request)
    return Response(status_code=204)
