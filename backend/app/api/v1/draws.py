from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import get_current_user, require_admin
from app.models.entities import Cycle, LuckyDraw, User
from app.schemas.schemas import LuckyDrawExecute, LuckyDrawResponse
from app.services import draw_service
from app.services.bisi_service import get_accessible_group_ids

router = APIRouter(prefix="/draws", tags=["Lucky Draws"])


@router.get("", response_model=list[LuckyDrawResponse])
async def list_draws(
    group_id: UUID | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[LuckyDrawResponse]:
    group_ids = await get_accessible_group_ids(db, current_user)
    query = (
        select(LuckyDraw)
        .join(Cycle, LuckyDraw.cycle_id == Cycle.id)
        .order_by(LuckyDraw.drawn_at.desc())
    )
    if group_id:
        if group_ids is not None and group_id not in group_ids:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")
        query = query.where(Cycle.group_id == group_id)
    elif group_ids is not None:
        if not group_ids:
            return []
        query = query.where(Cycle.group_id.in_(group_ids))
    result = await db.execute(query)
    return [LuckyDrawResponse.model_validate(d) for d in result.scalars().all()]


@router.post("/execute", response_model=LuckyDrawResponse, status_code=status.HTTP_201_CREATED)
async def execute_draw(
    payload: LuckyDrawExecute,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
) -> LuckyDrawResponse:
    return await draw_service.execute_lucky_draw(db, payload, admin)
