from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth_models import User
from app.database import get_db
from app.security import audit, hash_password, normalize_email, require_admin

router = APIRouter(prefix="/users", tags=["users"])
Role = Literal["admin", "clinician"]
FullName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=255)]


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    full_name: str
    role: Role
    is_active: bool
    created_at: datetime
    last_login_at: datetime | None


class UserCreate(BaseModel):
    email: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=254)]
    full_name: FullName
    password: str = Field(min_length=1)
    role: Role


class UserUpdate(BaseModel):
    full_name: FullName | None = None
    role: Role | None = None
    is_active: bool | None = None
    password: str | None = Field(default=None, min_length=1)


@router.get("", response_model=list[UserResponse])
def list_users(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    return db.query(User).order_by(User.id).all()


@router.post("", response_model=UserResponse, status_code=201)
def create_user(
    data: UserCreate, request: Request,
    admin: User = Depends(require_admin), db: Session = Depends(get_db),
):
    user = User(
        email=normalize_email(data.email), full_name=data.full_name,
        password_hash=hash_password(data.password), role=data.role,
    )
    try:
        db.add(user)
        db.flush()
        audit(db, admin, "user_created", "user", user.id, request=request)
    except IntegrityError:
        db.rollback()
        if db.query(User.id).filter_by(email=normalize_email(data.email)).first() is None:
            raise
        raise HTTPException(409, "Cette adresse e-mail est déjà utilisée") from None
    return user


@router.patch("/{user_id}", response_model=UserResponse)
def update_user(
    user_id: int, data: UserUpdate, request: Request,
    admin: User = Depends(require_admin), db: Session = Depends(get_db),
):
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(404, "Utilisateur introuvable")
    changes = data.model_dump(exclude_unset=True)
    if any(value is None for value in changes.values()):
        raise HTTPException(422, "Données de la requête invalides")
    if user.id == admin.id and (data.is_active is False or data.role == "clinician"):
        raise HTTPException(403, "Vous ne pouvez pas désactiver votre compte ni retirer votre rôle administrateur")

    changed_fields = []
    labels = {"full_name": "nom complet", "role": "rôle", "is_active": "statut du compte"}
    for field, label in labels.items():
        if field in changes and getattr(user, field) != changes[field]:
            setattr(user, field, changes[field])
            changed_fields.append(label)
    if data.password is not None:
        user.password_hash = hash_password(data.password)
        changed_fields.append("mot de passe")
    if changed_fields:
        audit(db, admin, "user_updated", "user", user.id, ", ".join(changed_fields), request)
    return user
