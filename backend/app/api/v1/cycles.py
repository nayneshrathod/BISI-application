from __future__ import annotations

from decimal import Decimal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import get_current_user, require_admin
from app.models.entities import BisiGroup, Cycle, User
from app.schemas.schemas import CycleCreate, CycleResponse, CycleUpdate
from app.services.bisi_service import get_accessible_group_ids

router = APIRouter(prefix="/cycles", tags=["Cycles"])


@router.get("", response_model=list[CycleResponse])
async def list_cycles(
    group_id: UUID | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[CycleResponse]:
    group_ids = await get_accessible_group_ids(db, current_user)
    query = select(Cycle).order_by(Cycle.cycle_number.asc())
    if group_id:
        if group_ids is not None and group_id not in group_ids:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")
        query = query.where(Cycle.group_id == group_id)
    elif group_ids is not None:
        if not group_ids:
            return []
        query = query.where(Cycle.group_id.in_(group_ids))
    result = await db.execute(query)
    return [CycleResponse.model_validate(c) for c in result.scalars().all()]


@router.post("", response_model=CycleResponse, status_code=status.HTTP_201_CREATED)
async def create_cycle(
    payload: CycleCreate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
) -> CycleResponse:
    group_res = await db.execute(select(BisiGroup).where(BisiGroup.id == payload.group_id))
    group = group_res.scalar_one_or_none()
    if not group:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Group not found")
    pool_amount = (
        payload.pool_amount
        if payload.pool_amount is not None
        else Decimal(group.total_members) * group.contribution_amount
    )
    cycle = Cycle(
        group_id=payload.group_id,
        cycle_number=payload.cycle_number,
        due_date=payload.due_date,
        pool_amount=pool_amount,
        notes=payload.notes,
    )
    db.add(cycle)
    await db.flush()
    return CycleResponse.model_validate(cycle)


@router.patch("/{cycle_id}", response_model=CycleResponse)
async def update_cycle(
    cycle_id: UUID,
    payload: CycleUpdate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
) -> CycleResponse:
    result = await db.execute(select(Cycle).where(Cycle.id == cycle_id))
    cycle = result.scalar_one_or_none()
    if not cycle:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Cycle not found")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(cycle, key, value)
    await db.flush()
    return CycleResponse.model_validate(cycle)
