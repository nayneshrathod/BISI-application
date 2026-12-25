from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import get_current_user, require_admin
from app.models.entities import Cycle, Payout, User
from app.schemas.schemas import PayoutCreate, PayoutResponse, PayoutUpdate
from app.services import payout_service
from app.services.bisi_service import get_accessible_group_ids

router = APIRouter(prefix="/payouts", tags=["Payouts"])


@router.get("", response_model=list[PayoutResponse])
async def list_payouts(
    group_id: UUID | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[PayoutResponse]:
    group_ids = await get_accessible_group_ids(db, current_user)
    query = (
        select(Payout)
        .join(Cycle, Payout.cycle_id == Cycle.id)
        .order_by(Payout.paid_at.desc())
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
    return [PayoutResponse.model_validate(p) for p in result.scalars().all()]


@router.post("", response_model=PayoutResponse, status_code=status.HTTP_201_CREATED)
async def create_payout(
    payload: PayoutCreate,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
) -> PayoutResponse:
    payout = await payout_service.create_payout(db, payload, admin)
    return PayoutResponse.model_validate(payout)


@router.patch("/{payout_id}", response_model=PayoutResponse)
async def update_payout(
    payout_id: UUID,
    payload: PayoutUpdate,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
) -> PayoutResponse:
    payout = await payout_service.update_payout(db, payout_id, payload, admin)
    return PayoutResponse.model_validate(payout)
