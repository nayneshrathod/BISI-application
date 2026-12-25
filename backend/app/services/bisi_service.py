from __future__ import annotations

import calendar
from datetime import date
from decimal import Decimal
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.entities import (
    AuditLog,
    BisiGroup,
    BisiSlot,
    Cycle,
    CycleStatus,
    SlotTransfer,
    User,
    UserRole,
)
from app.schemas.schemas import BisiGroupCreate, BisiSlotCreate, SlotTransferCreate


def _add_months(base_date: date, months: int, due_day: int) -> date:
    month_idx = (base_date.month - 1) + months
    year = base_date.year + month_idx // 12
    month = month_idx % 12 + 1
    last_day = calendar.monthrange(year, month)[1]
    return date(year, month, min(due_day, last_day))


async def create_group(
    db: AsyncSession, payload: BisiGroupCreate, organizer: User
) -> BisiGroup:
    group = BisiGroup(
        name=payload.name,
        description=payload.description,
        organizer_id=organizer.id,
        total_members=payload.total_members,
        contribution_amount=payload.contribution_amount,
        commission_percent=payload.commission_percent,
        frequency=payload.frequency,
        start_date=payload.start_date,
        due_day=payload.due_day,
        grace_period_days=payload.grace_period_days,
        late_fee_amount=payload.late_fee_amount,
    )
    db.add(group)
    await db.flush()

    if payload.auto_create_cycles:
        pool_amount = Decimal(payload.total_members) * payload.contribution_amount
        for i in range(payload.total_members):
            due_date = _add_months(payload.start_date, i, payload.due_day)
            cycle = Cycle(
                group_id=group.id,
                cycle_number=i + 1,
                due_date=due_date,
                pool_amount=pool_amount,
                status=CycleStatus.ACTIVE if i == 0 else CycleStatus.PENDING,
            )
            db.add(cycle)

    db.add(
        AuditLog(
            actor_id=organizer.id,
            action="GROUP_CREATED",
            entity_type="BisiGroup",
            entity_id=str(group.id),
            details={"name": group.name, "total_members": group.total_members},
        )
    )
    await db.flush()
    return group


async def get_accessible_group_ids(db: AsyncSession, user: User) -> list[UUID] | None:
    """Return None for ADMIN (all groups), or list of group IDs for MEMBER."""
    if user.role == UserRole.ADMIN:
        return None
    result = await db.execute(
        select(BisiSlot.group_id).where(BisiSlot.member_id == user.id).distinct()
    )
    return list(result.scalars().all())


async def add_slot(
    db: AsyncSession, payload: BisiSlotCreate, actor: User
) -> BisiSlot:
    group_res = await db.execute(
        select(BisiGroup).where(BisiGroup.id == payload.group_id)
    )
    group = group_res.scalar_one_or_none()
    if not group:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Group not found")

    if payload.slot_number > group.total_members:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Slot number cannot exceed total_members ({group.total_members})",
        )

    dup_res = await db.execute(
        select(BisiSlot).where(
            BisiSlot.group_id == payload.group_id,
            BisiSlot.slot_number == payload.slot_number,
        )
    )
    if dup_res.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Slot #{payload.slot_number} is already assigned in this group",
        )

    slot = BisiSlot(
        group_id=payload.group_id,
        member_id=payload.member_id,
        slot_number=payload.slot_number,
    )
    db.add(slot)
    await db.flush()

    db.add(
        AuditLog(
            actor_id=actor.id,
            action="SLOT_ASSIGNED",
            entity_type="BisiSlot",
            entity_id=str(slot.id),
            details={
                "group_id": str(slot.group_id),
                "member_id": str(slot.member_id),
                "slot_number": slot.slot_number,
            },
        )
    )
    await db.flush()
    return slot


async def transfer_slot(
    db: AsyncSession, slot_id: UUID, payload: SlotTransferCreate, actor: User
) -> SlotTransfer:
    result = await db.execute(select(BisiSlot).where(BisiSlot.id == slot_id))
    slot = result.scalar_one_or_none()
    if not slot:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Slot not found")

    transfer = SlotTransfer(
        slot_id=slot.id,
        from_member_id=slot.member_id,
        to_member_id=payload.to_member_id,
        reason=payload.reason,
        transferred_by=actor.id,
    )
    slot.member_id = payload.to_member_id
    db.add(transfer)
    db.add(
        AuditLog(
            actor_id=actor.id,
            action="SLOT_TRANSFERRED",
            entity_type="BisiSlot",
            entity_id=str(slot.id),
            details={
                "from_member_id": str(transfer.from_member_id),
                "to_member_id": str(transfer.to_member_id),
                "reason": payload.reason,
            },
        )
    )
    await db.flush()
    return transfer
