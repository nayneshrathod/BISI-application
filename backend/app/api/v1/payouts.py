from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.security import get_current_user, require_admin
from app.models.entities import BisiGroup, BisiSlot, Cycle, Notification, Payment, Payout, User
from app.services.helpers import get_accessible_group_ids

router = APIRouter(prefix="/payouts", tags=["Payouts"])


@router.get("/mode-totals")
async def get_cycle_mode_totals(
    group_id: UUID = Query(...),
    cycle_no: int = Query(..., ge=1),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
) -> dict:
    from sqlalchemy import text as sa_text

    cycle = (
        await db.execute(
            select(Cycle).where(Cycle.group_id == group_id, Cycle.cycle_number == cycle_no)
        )
    ).scalar_one_or_none()
    if not cycle:
        return {"CASH": 0.0, "UPI": 0.0, "BANK_TRANSFER": 0.0}
    rows = (
        await db.execute(
            sa_text(
                "SELECT payment_mode, COALESCE(SUM(amount), 0) AS total "
                "FROM payment_splits WHERE cycle_id = :cid GROUP BY payment_mode"
            ),
            {"cid": cycle.id},
        )
    ).all()
    totals = {"CASH": 0.0, "UPI": 0.0, "BANK_TRANSFER": 0.0}
    for mode, amt in rows:
        if mode in totals:
            totals[mode] = float(amt or 0)
    return totals


class PayoutCreateBody(BaseModel):
    group_id: UUID
    cycle_id: UUID | None = None
    winning_slot_id: UUID
    cash_amount: Decimal = Field(default=Decimal("0.00"), ge=0)
    upi_amount: Decimal = Field(default=Decimal("0.00"), ge=0)
    bank_amount: Decimal = Field(default=Decimal("0.00"), ge=0)
    utr_reference: str | None = None
    notes: str | None = None


class PayoutUpdateBody(BaseModel):
    cash_amount: Decimal | None = Field(default=None, ge=0)
    upi_amount: Decimal | None = Field(default=None, ge=0)
    bank_amount: Decimal | None = Field(default=None, ge=0)
    utr_reference: str | None = None
    notes: str | None = None


@router.get("")
async def list_payouts(
    group_id: UUID | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    group_ids = await get_accessible_group_ids(db, current_user)
    groups_q = select(BisiGroup).order_by(BisiGroup.start_date.asc())
    if group_ids is not None:
        if not group_ids:
            return {"groups": [], "pendingWinners": [], "payouts": []}
        groups_q = groups_q.where(BisiGroup.id.in_(group_ids))
    groups = (await db.execute(groups_q)).scalars().all()
    g_map = {g.id: g for g in groups}

    payouts_q = (
        select(Payout)
        .options(
            selectinload(Payout.group),
            selectinload(Payout.cycle),
            selectinload(Payout.winner_member),
            selectinload(Payout.winning_slot),
        )
        .order_by(Payout.created_at.desc())
    )
    if group_id:
        if group_ids is not None and group_id not in group_ids:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")
        payouts_q = payouts_q.where(Payout.group_id == group_id)
    elif group_ids is not None:
        payouts_q = payouts_q.where(Payout.group_id.in_(group_ids))

    payout_rows = (await db.execute(payouts_q)).scalars().all()
    payouts_out = [
        {
            "id": str(p.id),
            "winnerName": p.winner_member.full_name if p.winner_member else (p.winning_slot.display_name if p.winning_slot else "Winner"),
            "groupName": p.group.name if p.group else "BISI Group",
            "groupId": str(p.group_id),
            "cycleNo": p.cycle.cycle_number if p.cycle else 0,
            "potAmount": float(p.net_payout),
            "totalPot": float(p.total_pot),
            "commissionAmount": float(p.commission_amount),
            "cashAmount": float(p.cash_amount),
            "upiAmount": float(p.upi_amount),
            "bankAmount": float(p.bank_amount),
            "utr": p.utr_reference or "",
            "date": (p.disbursed_at or p.created_at).strftime("%d %b %Y"),
            "status": p.status,
            "notes": p.notes or "",
        }
        for p in payout_rows
    ]

    # Pending winners/eligible members per group for Admin recorder
    pending_winners = []
    if current_user.role == "ADMIN" and g_map:
        settled_slot_ids = {p.winning_slot_id for p in payout_rows if p.status == "SETTLED"}
        slots = (
            await db.execute(
                select(BisiSlot)
                .where(
                    BisiSlot.group_id.in_(list(g_map.keys())),
                    BisiSlot.status == "ACTIVE",
                    BisiSlot.has_won.is_(True),
                )
                .order_by(BisiSlot.slot_number.asc())
            )
        ).scalars().all()
        slots = [s for s in slots if s.id not in settled_slot_ids]
        payments = (
            await db.execute(
                select(Payment).options(selectinload(Payment.cycle)).order_by(Payment.paid_at.desc().nulls_last())
            )
        ).scalars().all()
        pay_by_slot: dict[UUID, list[Payment]] = {}
        for pm in payments:
            pay_by_slot.setdefault(pm.slot_id, []).append(pm)

        for s in slots:
            g = g_map.get(s.group_id)
            if not g:
                continue
            sp = pay_by_slot.get(s.id, [])
            paid_cycles = sum(1 for pm in sp if pm.status == "PAID")
            total_paid = sum(float(pm.amount_paid) for pm in sp)
            pending_amt = sum(max(0.0, float(pm.amount_due) - float(pm.amount_paid)) for pm in sp if pm.status != "PAID")
            last_paid = next((pm.paid_at.strftime("%d %b %Y") for pm in sp if pm.paid_at), "-")
            pot = float(g.installment_amount) * g.total_slots
            net = pot - (pot * float(g.commission_percent) / 100.0)
            pending_winners.append(
                {
                    "id": str(s.id),
                    "groupId": str(g.id),
                    "groupName": g.name,
                    "slotNo": s.slot_number,
                    "name": s.display_name,
                    "potAmount": round(net, 2),
                    "paidCycles": paid_cycles,
                    "totalCycles": g.total_slots,
                    "totalPaid": total_paid,
                    "pendingAmount": pending_amt,
                    "currentCyclePaid": pending_amt == 0 and paid_cycles > 0,
                    "lastPaidDate": last_paid,
                }
            )

    return {
        "groups": [{"id": str(g.id), "name": g.name} for g in groups],
        "pendingWinners": pending_winners,
        "payouts": payouts_out,
    }


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_or_update_payout(
    payload: PayoutCreateBody,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
) -> dict:
    group = (await db.execute(select(BisiGroup).where(BisiGroup.id == payload.group_id))).scalar_one_or_none()
    slot = (await db.execute(select(BisiSlot).where(BisiSlot.id == payload.winning_slot_id))).scalar_one_or_none()
    if not group or not slot:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Group or slot not found")

    if payload.cycle_id:
        cycle = (await db.execute(select(Cycle).where(Cycle.id == payload.cycle_id))).scalar_one_or_none()
    else:
        cycle = (
            await db.execute(
                select(Cycle).where(Cycle.group_id == group.id).order_by(Cycle.cycle_number.desc()).limit(1)
            )
        ).scalar_one_or_none()
    if not cycle:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No cycle found for this group")

    total_pot = Decimal(group.total_slots) * group.installment_amount
    commission = (total_pot * group.commission_percent / Decimal("100")).quantize(Decimal("0.01"))
    net_payout = total_pot - commission
    paid_sum = payload.cash_amount + payload.upi_amount + payload.bank_amount
    if paid_sum > net_payout:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Split total (₹{float(paid_sum):,.0f}) exceeds net payout (₹{float(net_payout):,.0f})",
        )
    po_status = "SETTLED" if paid_sum >= net_payout else ("PARTIAL" if paid_sum > 0 else "PENDING")

    existing = (await db.execute(select(Payout).where(Payout.cycle_id == cycle.id))).scalar_one_or_none()
    if existing:
        existing.cash_amount = payload.cash_amount
        existing.upi_amount = payload.upi_amount
        existing.bank_amount = payload.bank_amount
        existing.utr_reference = payload.utr_reference
        existing.status = po_status
        existing.notes = payload.notes
        existing.disbursed_at = datetime.now(timezone.utc) if paid_sum > 0 else None
        existing.recorded_by = admin.id
        po = existing
    else:
        po = Payout(
            group_id=group.id,
            cycle_id=cycle.id,
            winning_slot_id=slot.id,
            winner_member_id=slot.member_id,
            total_pot=total_pot,
            commission_amount=commission,
            net_payout=net_payout,
            cash_amount=payload.cash_amount,
            upi_amount=payload.upi_amount,
            bank_amount=payload.bank_amount,
            utr_reference=payload.utr_reference,
            status=po_status,
            disbursed_at=datetime.now(timezone.utc) if paid_sum > 0 else None,
            recorded_by=admin.id,
            notes=payload.notes,
        )
        db.add(po)
    db.add(
        Notification(
            user_id=slot.member_id,
            group_id=group.id,
            title="Payout Updated",
            message=f"Payout of ₹{float(paid_sum):,.0f} ({po_status}) recorded for {group.name} Cycle #{cycle.cycle_number}.",
            channel="IN_APP",
            event_type="PAYOUT_SETTLED",
            is_read=False,
        )
    )
    await db.flush()
    return {
        "id": str(po.id),
        "winnerName": slot.display_name,
        "groupName": group.name,
        "groupId": str(group.id),
        "cycleNo": cycle.cycle_number,
        "potAmount": float(net_payout),
        "cashAmount": float(po.cash_amount),
        "upiAmount": float(po.upi_amount),
        "bankAmount": float(po.bank_amount),
        "utr": po.utr_reference or "",
        "date": (po.disbursed_at or po.created_at).strftime("%d %b %Y"),
        "status": po.status,
        "notes": po.notes or "",
    }


@router.patch("/{payout_id}")
async def update_payout(
    payout_id: UUID,
    payload: PayoutUpdateBody,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
) -> dict:
    po = (await db.execute(select(Payout).where(Payout.id == payout_id))).scalar_one_or_none()
    if not po:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Payout not found")
    cash = payload.cash_amount if payload.cash_amount is not None else po.cash_amount
    upi = payload.upi_amount if payload.upi_amount is not None else po.upi_amount
    bank = payload.bank_amount if payload.bank_amount is not None else po.bank_amount
    paid_sum = cash + upi + bank
    if paid_sum > po.net_payout:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Split total (₹{float(paid_sum):,.0f}) exceeds net payout (₹{float(po.net_payout):,.0f})",
        )
    po.cash_amount = cash
    po.upi_amount = upi
    po.bank_amount = bank
    if payload.utr_reference is not None:
        po.utr_reference = payload.utr_reference
    if payload.notes is not None:
        po.notes = payload.notes
    po.status = "SETTLED" if paid_sum >= po.net_payout else ("PARTIAL" if paid_sum > 0 else "PENDING")
    po.disbursed_at = datetime.now(timezone.utc) if paid_sum > 0 else None
    po.recorded_by = admin.id
    await db.flush()
    return {
        "id": str(po.id),
        "cashAmount": float(po.cash_amount),
        "upiAmount": float(po.upi_amount),
        "bankAmount": float(po.bank_amount),
        "utrReference": po.utr_reference or "",
        "notes": po.notes or "",
        "payoutStatus": po.status,
    }
