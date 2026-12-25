from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import require_admin
from app.models.entities import AuditLog, User

router = APIRouter(prefix="/audit-logs", tags=["Audit Logs"])


@router.get("")
async def list_audit_logs(
    entity_type: str | None = Query(default=None),
    action: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
) -> list[dict]:
    query = select(AuditLog).order_by(AuditLog.created_at.desc()).limit(limit)
    if entity_type:
        query = query.where(AuditLog.entity_type == entity_type)
    if action:
        query = query.where(AuditLog.action == action)
    rows = (await db.execute(query)).scalars().all()
    actor_ids = {r.performed_by for r in rows if r.performed_by}
    users_map = {}
    if actor_ids:
        u_rows = (await db.execute(select(User).where(User.id.in_(list(actor_ids))))).scalars().all()
        users_map = {u.id: u.full_name for u in u_rows}
    return [
        {
            "id": str(r.id),
            "actor": users_map.get(r.performed_by, "System Trigger") if r.performed_by else "System Trigger",
            "action": r.action,
            "entity": f"{r.entity_type} ({str(r.entity_id)[:8]})",
            "timestamp": r.created_at.strftime("%d %b %Y, %H:%M") if r.created_at else "",
        }
        for r in rows
    ]
