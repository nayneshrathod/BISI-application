from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import get_current_user, require_admin
from app.models.entities import NotificationTemplate, User

router = APIRouter(prefix="/templates", tags=["Notification Templates"])


class TemplateUpdateBody(BaseModel):
    template_body: str
    is_active: bool | None = None


@router.get("")
async def list_templates(
    language: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
) -> list[dict]:
    query = select(NotificationTemplate).order_by(
        NotificationTemplate.event_type.asc(), NotificationTemplate.language.asc()
    )
    if language:
        query = query.where(NotificationTemplate.language == language.upper())
    rows = (await db.execute(query)).scalars().all()
    return [
        {
            "id": str(t.id),
            "event_type": t.event_type,
            "language": t.language,
            "template_body": t.template_body,
            "body": t.template_body,
            "is_active": t.is_active,
        }
        for t in rows
    ]


@router.patch("/{template_id}")
async def update_template(
    template_id: UUID,
    payload: TemplateUpdateBody,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
) -> dict:
    t = (
        await db.execute(select(NotificationTemplate).where(NotificationTemplate.id == template_id))
    ).scalar_one_or_none()
    if not t:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Template not found")
    t.template_body = payload.template_body
    if payload.is_active is not None:
        t.is_active = payload.is_active
    await db.flush()
    return {
        "id": str(t.id),
        "event_type": t.event_type,
        "language": t.language,
        "template_body": t.template_body,
        "is_active": t.is_active,
    }
