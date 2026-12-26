from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.security import get_current_user, require_admin
from app.models.entities import BisiSlot, Cycle, Notification, Payment, User
from app.services.helpers import get_accessible_group_ids

router = APIRouter(prefix="/payments", tags=["Payments"])


class PaymentCreateBody(BaseModel):
    cycle_id: UUID
    slot_id: UUID
    amount_paid: Decimal = Field(..., ge=0)
    late_fee: Decimal = Field(default=Decimal("0.00"), ge=0)
    payment_mode: str = Field(default="UPI")
    utr_reference: str | None = None
    notes: str | None = None


def _serialize_payment(p: Payment) -> dict:
    group_name = p.cycle.group.name if p.cycle and p.cycle.group else "BISI Group"
    cycle_no = p.cycle.cycle_number if p.cycle else 0
    return {
        "id": str(p.id),
        "cycle_id": str(p.cycle_id),
        "slot_id": str(p.slot_id),
        "member_id": str(p.member_id),
        "memberName": p.member.full_name if p.member else (p.slot.display_name if p.slot else "Member"),
        "slotNo": p.slot.slot_number if p.slot else 0,
        "groupId": str(p.cycle.group_id) if p.cycle else "",
        "groupName": group_name,
        "cycleNo": cycle_no,
        "amountDue": float(p.amount_due),
        "amount": float(p.amount_paid) if float(p.amount_paid) > 0 else float(p.amount_due),
        "amountPaid": float(p.amount_paid),
        "lateFee": float(p.late_fee),
        "mode": p.payment_mode or "-",
        "status": "OVERDUE" if p.status == "LATE" else p.status,
        "reference": p.utr_reference or "-",
        "paidAt": p.paid_at.strftime("%Y-%m-%d") if p.paid_at else "-",
        "notes": p.notes or "",
    }


@router.get("")
async def list_payments(
    cycle_id: UUID | None = Query(default=None),
    group_id: UUID | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[dict]:
    query = (
        select(Payment)
        .join(Cycle, Payment.cycle_id == Cycle.id)
        .options(
            selectinload(Payment.cycle).selectinload(Cycle.group),
            selectinload(Payment.slot),
            selectinload(Payment.member),
        )
        .order_by(Payment.created_at.desc())
    )
    if current_user.role != "ADMIN":
        query = query.where(Payment.member_id == current_user.id)
    else:
        group_ids = await get_accessible_group_ids(db, current_user)
        if group_id:
            if group_ids is not None and group_id not in group_ids:
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")
            query = query.where(Cycle.group_id == group_id)
    if cycle_id:
        query = query.where(Payment.cycle_id == cycle_id)

    rows = (await db.execute(query)).scalars().all()
    return [_serialize_payment(p) for p in rows]


@router.post("", status_code=status.HTTP_201_CREATED)
async def upsert_payment(
    payload: PaymentCreateBody,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
) -> dict:
    cycle = (
        await db.execute(
            select(Cycle).where(Cycle.id == payload.cycle_id).options(selectinload(Cycle.group))
        )
    ).scalar_one_or_none()
    if not cycle:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Cycle not found")
    slot = (
        await db.execute(select(BisiSlot).where(BisiSlot.id == payload.slot_id))
    ).scalar_one_or_none()
    if not slot:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Slot not found")

    mode = payload.payment_mode.upper() if payload.payment_mode.upper() in ("UPI", "CASH", "BANK_TRANSFER") else "UPI"
    due_amt = cycle.group.installment_amount if cycle.group else payload.amount_paid

    existing = (
        await db.execute(
            select(Payment).where(
                Payment.cycle_id == payload.cycle_id, Payment.slot_id == payload.slot_id
            )
        )
    ).scalar_one_or_none()

    paid_dt = getattr(payload, "paid_at", None) or datetime.now(timezone.utc)
    paid_date_str = paid_dt.strftime("%d %b %Y")
    split_entry = f"{mode} ₹{float(payload.amount_paid):,.0f} ({paid_date_str}" + (
        f", Ref: {payload.utr_reference}" if payload.utr_reference else ""
    ) + ")"

    if existing:
        total_paid = (existing.amount_paid or Decimal("0")) + payload.amount_paid
        new_status = "PAID" if total_paid >= due_amt else ("PARTIAL" if total_paid > 0 else "PENDING")
        existing.amount_paid = total_paid
        existing.late_fee = payload.late_fee
        existing.payment_mode = mode
        if payload.utr_reference:
            existing.utr_reference = (
                f"{existing.utr_reference} | {payload.utr_reference}"
                if existing.utr_reference and payload.utr_reference not in existing.utr_reference
                else payload.utr_reference
            )
        existing.status = new_status
        existing.paid_at = paid_dt if total_paid > 0 else None
        existing.recorded_by = admin.id
        existing.notes = (
            f"{existing.notes}\n{split_entry}" if existing.notes else split_entry
        )
        payment = existing
    else:
        total_paid = payload.amount_paid
        new_status = "PAID" if total_paid >= due_amt else ("PARTIAL" if total_paid > 0 else "PENDING")
        initial_notes = (
            f"{split_entry}\n{payload.notes}" if payload.notes else split_entry
        )
        payment = Payment(
            cycle_id=payload.cycle_id,
            slot_id=payload.slot_id,
            member_id=slot.member_id,
            amount_due=due_amt,
            amount_paid=total_paid,
            late_fee=payload.late_fee,
            payment_mode=mode,
            utr_reference=payload.utr_reference,
            status=new_status,
            paid_at=paid_dt if total_paid > 0 else None,
            recorded_by=admin.id,
            notes=initial_notes,
        )
        db.add(payment)
    await db.flush()

    # Store individual split entry in payment_splits (auto-audited via trigger)
    from sqlalchemy import text as sa_text
    await db.execute(
        sa_text(
            """
            INSERT INTO payment_splits
                (payment_id, cycle_id, slot_id, member_id, payment_mode, amount, paid_date, utr_reference, notes, recorded_by)
            VALUES
                (:payment_id, :cycle_id, :slot_id, :member_id, :payment_mode, :amount, :paid_date, :utr_reference, :notes, :recorded_by)
            """
        ),
        {
            "payment_id": payment.id,
            "cycle_id": payload.cycle_id,
            "slot_id": payload.slot_id,
            "member_id": slot.member_id,
            "payment_mode": mode,
            "amount": payload.amount_paid,
            "paid_date": paid_dt.date(),
            "utr_reference": payload.utr_reference,
            "notes": payload.notes,
            "recorded_by": admin.id,
        },
    )

    # Instant confirmation notification
    paid_count = int(
        (
            await db.execute(
                select(func.count(Payment.id)).where(
                    Payment.cycle_id == cycle.id, Payment.status == "PAID"
                )
            )
        ).scalar_one()
        or 0
    )
    total_slots = cycle.group.total_slots if cycle.group else 0
    group_name = cycle.group.name if cycle.group else "BISI"
    msg = (
        f"{slot.display_name} paid ₹{float(payload.amount_paid):,.0f} via {mode} "
        f"for {group_name} Cycle #{cycle.cycle_number} | Collected: {paid_count}/{total_slots}"
    )
    db.add(
        Notification(
            user_id=slot.member_id,
            group_id=cycle.group_id,
            title="Payment Confirmed",
            message=msg,
            channel="IN_APP",
            event_type="PAYMENT_CONFIRMED",
            is_read=False,
        )
    )
    await db.flush()

    # Re-load with relations for serialized response
    reloaded = (
        await db.execute(
            select(Payment)
            .where(Payment.id == payment.id)
            .options(
                selectinload(Payment.cycle).selectinload(Cycle.group),
                selectinload(Payment.slot),
                selectinload(Payment.member),
            )
        )
    ).scalar_one()
    return _serialize_payment(reloaded)
