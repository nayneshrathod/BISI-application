from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.security import get_current_user, require_admin
from app.models.entities import BisiSlot, User
from app.schemas.schemas import (
    BisiSlotCreate,
    BisiSlotResponse,
    SlotTransferCreate,
    SlotTransferResponse,
)
from app.services import bisi_service

router = APIRouter(prefix="/slots", tags=["Slots"])


@router.get("", response_model=list[BisiSlotResponse])
async def list_slots(
    group_id: UUID | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[BisiSlotResponse]:
    group_ids = await bisi_service.get_accessible_group_ids(db, current_user)
    query = (
        select(BisiSlot)
        .options(selectinload(BisiSlot.member))
        .order_by(BisiSlot.slot_number.asc())
    )
    if group_id:
        if group_ids is not None and group_id not in group_ids:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")
        query = query.where(BisiSlot.group_id == group_id)
    elif group_ids is not None:
        if not group_ids:
            return []
        query = query.where(BisiSlot.group_id.in_(group_ids))

    result = await db.execute(query)
    items: list[BisiSlotResponse] = []
    for slot in result.scalars().all():
        resp = BisiSlotResponse.model_validate(slot)
        resp.member_name = slot.member.full_name if slot.member else None
        items.append(resp)
    return items


@router.post("", response_model=BisiSlotResponse, status_code=status.HTTP_201_CREATED)
async def create_slot(
    payload: BisiSlotCreate,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
) -> BisiSlotResponse:
    slot = await bisi_service.add_slot(db, payload, admin)
    return BisiSlotResponse.model_validate(slot)


@router.post("/{slot_id}/transfer", response_model=SlotTransferResponse)
async def transfer_slot(
    slot_id: UUID,
    payload: SlotTransferCreate,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
) -> SlotTransferResponse:
    transfer = await bisi_service.transfer_slot(db, slot_id, payload, admin)
    return SlotTransferResponse.model_validate(transfer)
