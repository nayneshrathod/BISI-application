from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.entities import (
    AuditLog,
    BisiSlot,
    Cycle,
    CycleStatus,
    NotificationChannel,
    NotificationType,
    Payout,
    PayoutStatus,
    User,
)
from app.schemas.schemas import PayoutCreate, PayoutUpdate
from app.services.notification_service import notification_service


async def create_payout(
    db: AsyncSession, payload: PayoutCreate, actor: User
) -> Payout:
    cycle_res = await db.execute(
        select(Cycle)
        .where(Cycle.id == payload.cycle_id)
        .options(selectinload(Cycle.group), selectinload(Cycle.payout))
    )
    cycle = cycle_res.scalar_one_or_none()
    if not cycle:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Cycle not found")
    if cycle.payout is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Payout already recorded for this cycle",
        )

    slot_res = await db.execute(
        select(BisiSlot)
        .where(BisiSlot.id == payload.winner_slot_id)
        .options(selectinload(BisiSlot.member))
    )
    slot = slot_res.scalar_one_or_none()
    if not slot or slot.group_id != cycle.group_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Winner slot not found in this cycle's group",
        )

    total_amount = cycle.pool_amount
    commission = (
        payload.commission_amount
        if payload.commission_amount is not None
        else (total_amount * cycle.group.commission_percent / Decimal("100"))
    )
    net_payout = total_amount - commission
    split_total = payload.cash_amount + payload.upi_amount + payload.bank_amount

    if split_total > net_payout:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Split breakdown ({split_total}) exceeds net payout amount ({net_payout})",
        )

    payout_status = (
        PayoutStatus.COMPLETED if split_total == net_payout else PayoutStatus.PARTIAL
    )

    payout = Payout(
        cycle_id=cycle.id,
        winner_slot_id=slot.id,
        winner_member_id=slot.member_id,
        total_amount=total_amount,
        commission_amount=commission,
        net_payout_amount=net_payout,
        cash_amount=payload.cash_amount,
        upi_amount=payload.upi_amount,
        bank_amount=payload.bank_amount,
        reference_no=payload.reference_no,
        status=payout_status,
        paid_by=actor.id,
        paid_at=datetime.now(timezone.utc),
        notes=payload.notes,
    )
    cycle.status = CycleStatus.PAID_OUT
    db.add(payout)
    await db.flush()

    db.add(
        AuditLog(
            actor_id=actor.id,
            action="PAYOUT_CREATED",
            entity_type="Payout",
            entity_id=str(payout.id),
            details={
                "cycle_id": str(cycle.id),
                "winner_member_id": str(slot.member_id),
                "net_payout_amount": str(net_payout),
                "cash": str(payload.cash_amount),
                "upi": str(payload.upi_amount),
                "bank": str(payload.bank_amount),
                "status": payout_status.value,
            },
        )
    )

    msg = (
        f"Payout of ₹{net_payout:,.2f} recorded for Cycle #{cycle.cycle_number} "
        f"(Cash: ₹{payload.cash_amount:,.2f}, UPI: ₹{payload.upi_amount:,.2f}, "
        f"Bank: ₹{payload.bank_amount:,.2f})."
    )
    await notification_service.create_notification(
        db=db,
        user_id=slot.member_id,
        group_id=cycle.group_id,
        cycle_id=cycle.id,
        title=f"Payout Completed — Cycle #{cycle.cycle_number}",
        message=msg,
        whatsapp_text=msg,
        notification_type=NotificationType.PAYOUT_COMPLETED,
        channel=NotificationChannel.IN_APP,
    )
    await db.flush()
    return payout


async def update_payout(
    db: AsyncSession, payout_id: UUID, payload: PayoutUpdate, actor: User
) -> Payout:
    result = await db.execute(select(Payout).where(Payout.id == payout_id))
    payout = result.scalar_one_or_none()
    if not payout:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Payout not found")

    data = payload.model_dump(exclude_unset=True)
    for key, value in data.items():
        setattr(payout, key, value)

    db.add(
        AuditLog(
            actor_id=actor.id,
            action="PAYOUT_UPDATED",
            entity_type="Payout",
            entity_id=str(payout.id),
            details=data,
        )
    )
    await db.flush()
    return payout
