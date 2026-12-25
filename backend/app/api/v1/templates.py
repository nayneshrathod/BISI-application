from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import get_current_user, require_admin
from app.models.entities import NotificationTemplate, User
from app.schemas.schemas import (
    NotificationTemplateCreate,
    NotificationTemplateResponse,
    NotificationTemplateUpdate,
)

router = APIRouter(prefix="/templates", tags=["Notification Templates"])


@router.get("", response_model=list[NotificationTemplateResponse])
async def list_templates(
    language: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
) -> list[NotificationTemplateResponse]:
    query = select(NotificationTemplate).order_by(NotificationTemplate.code.asc())
    if language:
        query = query.where(NotificationTemplate.language == language)
    result = await db.execute(query)
    return [NotificationTemplateResponse.model_validate(t) for t in result.scalars().all()]


@router.post(
    "",
    response_model=NotificationTemplateResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_template(
    payload: NotificationTemplateCreate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
) -> NotificationTemplateResponse:
    template = NotificationTemplate(**payload.model_dump())
    db.add(template)
    await db.flush()
    return NotificationTemplateResponse.model_validate(template)


@router.patch("/{template_id}", response_model=NotificationTemplateResponse)
async def update_template(
    template_id: UUID,
    payload: NotificationTemplateUpdate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
) -> NotificationTemplateResponse:
    result = await db.execute(
        select(NotificationTemplate).where(NotificationTemplate.id == template_id)
    )
    template = result.scalar_one_or_none()
    if not template:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Template not found")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(template, key, value)
    await db.flush()
    return NotificationTemplateResponse.model_validate(template)
