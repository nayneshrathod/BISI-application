from __future__ import annotations

from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.entities import (
    AuditLog,
    BisiSlot,
    Cycle,
    NotificationChannel,
    NotificationType,
    Payment,
    PaymentStatus,
    User,
)
from app.schemas.schemas import PaymentCreate, PaymentResponse, PaymentUpdate
from app.services.notification_service import notification_service


async def _notify_payment(
    db: AsyncSession, payment: Payment, cycle: Cycle, slot: BisiSlot, member: User
) -> str:
    collected_res = await db.execute(
        select(func.count(Payment.id)).where(
            Payment.cycle_id == cycle.id,
            Payment.status == PaymentStatus.PAID,
        )
    )
    collected_count = int(collected_res.scalar_one() or 0)

    total_slots_res = await db.execute(
        select(func.count(BisiSlot.id)).where(
            BisiSlot.group_id == cycle.group_id,
            BisiSlot.is_active.is_(True),
        )
    )
    total_slots = int(total_slots_res.scalar_one() or cycle.group.total_members)

    wa_message = notification_service.format_payment_group_message(
        member_name=member.full_name,
        amount=float(payment.amount),
        method=payment.method.value,
        cycle_number=cycle.cycle_number,
        collected_count=collected_count,
        total_slots=total_slots,
    )

    await notification_service.create_notification(
        db=db,
        user_id=member.id,
        group_id=cycle.group_id,
        cycle_id=cycle.id,
        title=f"Payment Recorded — Cycle #{cycle.cycle_number}",
        message=wa_message,
        whatsapp_text=wa_message,
        notification_type=NotificationType.PAYMENT_RECEIVED,
        channel=NotificationChannel.IN_APP,
    )
    await notification_service.send_whatsapp_cloud_message(member.phone, wa_message)
    await notification_service.send_web_push_stub(
        db, member.id, f"Payment Recorded — Cycle #{cycle.cycle_number}", wa_message
    )
    return wa_message


async def create_payment(
    db: AsyncSession, payload: PaymentCreate, actor: User
) -> PaymentResponse:
    cycle_res = await db.execute(
        select(Cycle)
        .where(Cycle.id == payload.cycle_id)
        .options(selectinload(Cycle.group))
    )
    cycle = cycle_res.scalar_one_or_none()
    if not cycle:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Cycle not found")

    slot_res = await db.execute(
        select(BisiSlot)
        .where(BisiSlot.id == payload.slot_id)
        .options(selectinload(BisiSlot.member))
    )
    slot = slot_res.scalar_one_or_none()
    if not slot or slot.group_id != cycle.group_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Slot not found in the specified cycle's group",
        )

    dup_res = await db.execute(
        select(Payment).where(
            Payment.cycle_id == payload.cycle_id,
            Payment.slot_id == payload.slot_id,
        )
    )
    if dup_res.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Payment already exists for this slot and cycle",
        )

    payment = Payment(
        cycle_id=payload.cycle_id,
        slot_id=payload.slot_id,
        member_id=slot.member_id,
        amount=payload.amount,
        late_fee=payload.late_fee,
        method=payload.method,
        status=payload.status,
        reference_no=payload.reference_no,
        paid_at=datetime.now(timezone.utc) if payload.status == PaymentStatus.PAID else None,
        recorded_by=actor.id,
        notes=payload.notes,
    )
    db.add(payment)
    await db.flush()

    db.add(
        AuditLog(
            actor_id=actor.id,
            action="PAYMENT_CREATED",
            entity_type="Payment",
            entity_id=str(payment.id),
            details={
                "cycle_id": str(cycle.id),
                "slot_id": str(slot.id),
                "amount": str(payment.amount),
                "method": payment.method.value,
                "status": payment.status.value,
            },
        )
    )

    wa_message = await _notify_payment(db, payment, cycle, slot, slot.member)
    await db.flush()

    response = PaymentResponse.model_validate(payment)
    response.whatsapp_group_message = wa_message
    return response


async def update_payment(
    db: AsyncSession, payment_id: UUID, payload: PaymentUpdate, actor: User
) -> PaymentResponse:
    result = await db.execute(
        select(Payment)
        .where(Payment.id == payment_id)
        .options(
            selectinload(Payment.cycle).selectinload(Cycle.group),
            selectinload(Payment.slot).selectinload(BisiSlot.member),
        )
    )
    payment = result.scalar_one_or_none()
    if not payment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Payment not found")

    update_data = payload.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(payment, key, value)

    if payload.status == PaymentStatus.PAID and payment.paid_at is None:
        payment.paid_at = datetime.now(timezone.utc)

    await db.flush()

    db.add(
        AuditLog(
            actor_id=actor.id,
            action="PAYMENT_UPDATED",
            entity_type="Payment",
            entity_id=str(payment.id),
            details=update_data,
        )
    )

    wa_message = await _notify_payment(
        db, payment, payment.cycle, payment.slot, payment.slot.member
    )
    await db.flush()

    response = PaymentResponse.model_validate(payment)
    response.whatsapp_group_message = wa_message
    return response
