from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.scheduler import run_reminder_cycle
from app.core.security import get_current_user, require_admin
from app.models.entities import Notification, User

router = APIRouter(prefix="/notifications", tags=["Notifications"])


@router.get("")
async def list_notifications(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[dict]:
    query = select(Notification).order_by(Notification.created_at.desc()).limit(100)
    if current_user.role != "ADMIN":
        query = query.where(Notification.user_id == current_user.id)
    rows = (await db.execute(query)).scalars().all()
    return [
        {
            "id": str(n.id),
            "title": n.title,
            "body": n.message,
            "channel": n.channel,
            "event_type": n.event_type,
            "unread": not n.is_read,
            "is_read": n.is_read,
            "time": n.created_at.strftime("%d %b, %H:%M") if n.created_at else "",
        }
        for n in rows
    ]


@router.post("/trigger")
async def trigger_scheduler(
    _: User = Depends(require_admin),
) -> dict:
    created = await run_reminder_cycle()
    return {"status": "ok", "notifications_created": created}


@router.patch("/{notification_id}/read")
async def mark_read(
    notification_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    n = (await db.execute(select(Notification).where(Notification.id == notification_id))).scalar_one_or_none()
    if not n or (current_user.role != "ADMIN" and n.user_id != current_user.id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found")
    n.is_read = True
    await db.flush()
    return {"id": str(n.id), "is_read": True}
