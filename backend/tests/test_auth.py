import time
from types import SimpleNamespace
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient


PASSWORD = "mot-de-passe-test"
ADMIN_EMAIL = "admin@example.test"
OTHER_EMAIL = "autre@example.test"


@pytest.fixture(scope="module")
def api(tmp_path_factory):
    directory = tmp_path_factory.mktemp("auth")
    with pytest.MonkeyPatch.context() as env:
        env.setenv("DATABASE_URL", f"sqlite:///{(directory / 'auth.db').as_posix()}")
        env.setenv("UPLOAD_DIR", str(directory / "uploads"))
        env.setenv("SECRET_KEY", "cle-de-signature-reservee-aux-tests")
        env.setenv("FIRST_ADMIN_EMAIL", ADMIN_EMAIL)
        env.setenv("FIRST_ADMIN_PASSWORD", PASSWORD)
        from app.database import Base, SessionLocal, engine
        from app.main import app

        assert engine.url.database == (directory / "auth.db").as_posix()
        with TestClient(app) as client:
            yield app, client, SessionLocal
        Base.metadata.drop_all(engine)
        engine.dispose()


@pytest.fixture
def client(api, monkeypatch):
    from app.routers import auth
    from app.security import LoginAttempts

    monkeypatch.setattr(auth, "_login_attempts", LoginAttempts())
    return api[1]


def login(client, email, password=PASSWORD):
    return client.post("/auth/login", json={"email": email, "password": password})


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def admin_headers(client):
    response = login(client, ADMIN_EMAIL)
    assert response.status_code == 200, response.text
    return bearer(response.json()["access_token"])


@pytest.fixture
def clinicians(api):
    from app.auth_models import User
    from app.security import hash_password

    with api[2]() as db:
        users = [
            User(
                email=f"{uuid4().hex}@example.test", full_name="Clinicien de test",
                role="clinician", password_hash=hash_password(PASSWORD),
            )
            for _ in range(2)
        ]
        db.add_all(users)
        db.commit()
        return [SimpleNamespace(id=user.id, email=user.email) for user in users]


def test_login_and_me(client):
    failed = login(client, ADMIN_EMAIL, "incorrect")
    assert failed.status_code == 401
    assert failed.json() == {"detail": "Identifiants invalides"}

    response = login(client, f" {ADMIN_EMAIL.upper()} ")
    assert response.status_code == 200
    data = response.json()
    assert data["token_type"] == "bearer"
    assert data["user"]["last_login_at"]
    assert "password_hash" not in data["user"]
    assert client.get("/auth/me", headers=bearer(data["access_token"])).json() == data["user"]


def test_lockout_is_per_email_and_expires(client, monkeypatch):
    from app import security

    elapsed = 0
    monkeypatch.setattr(security, "time", SimpleNamespace(time=time.time, monotonic=lambda: elapsed))
    for _ in range(5):
        assert login(client, ADMIN_EMAIL, "incorrect").status_code == 401
    blocked = login(client, ADMIN_EMAIL.upper())
    assert blocked.status_code == 429
    assert int(blocked.headers["Retry-After"]) >= 1
    assert login(client, OTHER_EMAIL).status_code == 401

    elapsed += 15 * 60 + 1
    assert login(client, ADMIN_EMAIL).status_code == 200


def test_me_requires_a_token(client):
    response = client.get("/auth/me")
    assert response.status_code == 401
    assert response.headers["WWW-Authenticate"] == "Bearer"
    assert response.headers["X-Content-Type-Options"] == "nosniff"
    assert response.headers["X-Frame-Options"] == "DENY"
    assert response.headers["Referrer-Policy"] == "no-referrer"
    assert response.headers["Cache-Control"] == "no-store"


def test_me_rejects_tampered_and_expired_tokens(client, admin_headers, monkeypatch):
    from app import security

    token = admin_headers["Authorization"].split()[1]
    replacement = "A" if token[-1] != "A" else "B"
    assert client.get("/auth/me", headers=bearer(token[:-1] + replacement)).status_code == 401

    future = time.time() + 24 * 60 * 60
    monkeypatch.setattr(security, "time", SimpleNamespace(time=lambda: future, monotonic=time.monotonic))
    assert client.get("/auth/me", headers=admin_headers).status_code == 401


def test_clinician_cannot_access_admin_routes(client, clinicians):
    clinician = clinicians[0]
    headers = bearer(login(client, clinician.email).json()["access_token"])
    assert client.get("/users", headers=headers).status_code == 403
    assert client.post("/users", headers=headers, json={
        "email": "creer@example.test", "full_name": "Clinicien", "role": "clinician", "password": PASSWORD,
    }).status_code == 403
    assert client.patch(f"/users/{clinician.id}", headers=headers, json={"role": "admin"}).status_code == 403
    assert client.get("/audit", headers=headers).status_code == 403


def test_admin_can_manage_and_audit_users(client, admin_headers):
    admin_id = client.get("/auth/me", headers=admin_headers).json()["id"]
    for update in ({"is_active": False}, {"role": "clinician"}):
        assert client.patch(f"/users/{admin_id}", headers=admin_headers, json=update).status_code == 403

    user_data = {
        "email": "nouveau@example.test", "full_name": "Clinicien", "role": "clinician", "password": PASSWORD,
    }
    created = client.post("/users", headers=admin_headers, json=user_data)
    assert created.status_code == 201, created.text
    user_id = created.json()["id"]
    assert client.post("/users", headers=admin_headers, json=user_data).status_code == 409
    new_token = bearer(login(client, user_data["email"]).json()["access_token"])
    updated = client.patch(f"/users/{user_id}", headers=admin_headers, json={"is_active": False})
    assert updated.status_code == 200
    assert updated.json()["is_active"] is False
    assert client.get("/auth/me", headers=new_token).status_code == 401

    recent = client.get("/audit?limit=2", headers=admin_headers).json()
    assert [entry["action"] for entry in recent] == ["user_updated", "login_success"]
    assert recent[0]["entity_id"] == user_id
    assert recent[0]["user_email"] == ADMIN_EMAIL
    previous = client.get("/audit?limit=1&offset=2", headers=admin_headers).json()
    assert previous[0]["action"] == "user_created"


def test_change_password(client, clinicians):
    email = clinicians[0].email
    headers = bearer(login(client, email).json()["access_token"])
    url = "/auth/change-password"
    short = client.post(url, headers=headers, json={"current_password": PASSWORD, "new_password": "court"})
    assert short.status_code == 422
    assert PASSWORD not in short.text
    assert client.post(url, headers=headers, json={
        "current_password": "incorrect", "new_password": "nouveau-mot-de-passe",
    }).status_code == 401
    assert client.post(url, headers=headers, json={
        "current_password": PASSWORD, "new_password": "nouveau-mot-de-passe",
    }).status_code == 204
    assert login(client, email).status_code == 401
    assert login(client, email, "nouveau-mot-de-passe").status_code == 200


def test_private_consultation(api, client, clinicians, admin_headers):
    app, _, session = api
    if not any(
        getattr(route, "path", None) == "/consultations/{consultation_id}"
        and "GET" in getattr(route, "methods", set())
        for route in app.routes
    ):
        pytest.skip("Route de consultation indisponible")

    from app.models import Consultation, Patient

    owner, other = clinicians
    with session() as db:
        patient = Patient(nom="Patient de test", owner_id=owner.id)
        consultation = Consultation(patient=patient, owner_id=owner.id)
        db.add(consultation)
        db.commit()
        url = f"/consultations/{consultation.id}"

    owner_headers = bearer(login(client, owner.email).json()["access_token"])
    other_headers = bearer(login(client, other.email).json()["access_token"])
    assert client.get(url, headers=other_headers).status_code == 404
    assert client.get(url, headers=owner_headers).status_code == 200
    assert client.get(url, headers=admin_headers).status_code == 200


def test_development_key_is_reused(api, tmp_path, monkeypatch):
    from app import security

    key_file = tmp_path / "data" / ".secret_key"
    monkeypatch.setattr(security, "_SECRET_KEY_PATH", key_file)
    monkeypatch.setattr(security, "settings", SimpleNamespace(SECRET_KEY=""))
    key = security._secret_key()
    security._local_secret_key.cache_clear()
    assert key_file.read_bytes() == key
    assert security._secret_key() == key
