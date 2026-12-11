from datetime import datetime

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.auth_models import AuditLog, User
from app.database import get_db
from app.security import require_admin

router = APIRouter(prefix="/audit", tags=["audit"])


class AuditResponse(BaseModel):
    id: int
    user_email: str | None
    action: str
    entity: str
    entity_id: int | None
    detail: str | None
    ip: str | None
    created_at: datetime


@router.get("", response_model=list[AuditResponse])
def list_audit(
    limit: int = Query(100, ge=1, le=1000), offset: int = Query(0, ge=0),
    admin: User = Depends(require_admin), db: Session = Depends(get_db),
):
    rows = (
        db.query(AuditLog, User.email)
        .outerjoin(User, User.id == AuditLog.user_id)
        .order_by(AuditLog.id.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    return [AuditResponse(
        id=entry.id, user_email=email, action=entry.action, entity=entry.entity,
        entity_id=entry.entity_id, detail=entry.detail, ip=entry.ip,
        created_at=entry.created_at,
    ) for entry, email in rows]
