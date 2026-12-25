from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import get_current_user, require_admin
from app.models.entities import Cycle, Payment, User
from app.schemas.schemas import PaymentCreate, PaymentResponse, PaymentUpdate
from app.services import payment_service
from app.services.bisi_service import get_accessible_group_ids

router = APIRouter(prefix="/payments", tags=["Payments"])


@router.get("", response_model=list[PaymentResponse])
async def list_payments(
    cycle_id: UUID | None = Query(default=None),
    group_id: UUID | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[PaymentResponse]:
    group_ids = await get_accessible_group_ids(db, current_user)
    query = select(Payment).join(Cycle, Payment.cycle_id == Cycle.id).order_by(
        Payment.created_at.desc()
    )
    if cycle_id:
        query = query.where(Payment.cycle_id == cycle_id)
    if group_id:
        if group_ids is not None and group_id not in group_ids:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")
        query = query.where(Cycle.group_id == group_id)
    elif group_ids is not None:
        if not group_ids:
            return []
        query = query.where(Cycle.group_id.in_(group_ids))
    result = await db.execute(query)
    return [PaymentResponse.model_validate(p) for p in result.scalars().all()]


@router.post("", response_model=PaymentResponse, status_code=status.HTTP_201_CREATED)
async def create_payment(
    payload: PaymentCreate,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
) -> PaymentResponse:
    return await payment_service.create_payment(db, payload, admin)


@router.patch("/{payment_id}", response_model=PaymentResponse)
async def update_payment(
    payment_id: UUID,
    payload: PaymentUpdate,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
) -> PaymentResponse:
    return await payment_service.update_payment(db, payment_id, payload, admin)
