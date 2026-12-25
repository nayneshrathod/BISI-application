from __future__ import annotations

from datetime import date
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.security import get_current_user, require_admin
from app.models.entities import BisiGroup, BisiSlot, Cycle, Payment, SlotTransfer, User
from app.services.helpers import get_accessible_group_ids

router = APIRouter(prefix="/slots", tags=["Slots"])


class SlotTransferBody(BaseModel):
    to_member_id: UUID | None = None
    new_member_name: str | None = None
    new_phone: str | None = None
    reason: str | None = None


@router.get("")
async def list_slots(
    group_id: UUID | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[dict]:
    group_ids = await get_accessible_group_ids(db, current_user)
    query = (
        select(BisiSlot)
        .options(selectinload(BisiSlot.member), selectinload(BisiSlot.group))
        .order_by(BisiSlot.group_id.asc(), BisiSlot.slot_number.asc())
    )
    if group_id:
        if group_ids is not None and group_id not in group_ids:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")
        query = query.where(BisiSlot.group_id == group_id)
    elif group_ids is not None:
        if not group_ids:
            return []
        query = query.where(BisiSlot.group_id.in_(group_ids))

    slots = (await db.execute(query)).scalars().all()
    if not slots:
        return []

    slot_ids = [s.id for s in slots]
    payments = (
        await db.execute(
            select(Payment)
            .where(Payment.slot_id.in_(slot_ids))
            .options(selectinload(Payment.cycle))
            .order_by(Payment.paid_at.desc().nulls_last())
        )
    ).scalars().all()
    pay_by_slot: dict[UUID, list[Payment]] = {}
    for p in payments:
        pay_by_slot.setdefault(p.slot_id, []).append(p)

    transfers = (
        await db.execute(
            select(SlotTransfer)
            .where(SlotTransfer.slot_id.in_(slot_ids))
            .order_by(SlotTransfer.transfer_date.desc())
        )
    ).scalars().all()
    user_ids = {t.from_member_id for t in transfers} | {t.to_member_id for t in transfers}
    users_map = {}
    if user_ids:
        u_res = (await db.execute(select(User).where(User.id.in_(list(user_ids))))).scalars().all()
        users_map = {u.id: u.full_name for u in u_res}
    tr_by_slot: dict[UUID, list[str]] = {}
    for t in transfers:
        fr = users_map.get(t.from_member_id, "Member")
        tr_by_slot.setdefault(t.slot_id, []).append(
            f"Transferred from {fr} on {t.transfer_date.strftime('%d %b %Y')}"
            + (f" ({t.reason})" if t.reason else "")
        )

    out = []
    today = date.today()
    for s in slots:
        g = s.group
        m = s.member
        sp = pay_by_slot.get(s.id, [])
        paid_cycles = sum(1 for p in sp if p.status == "PAID")
        total_paid = sum(float(p.amount_paid) for p in sp)
        pending_amt = sum(max(0.0, float(p.amount_due) - float(p.amount_paid)) for p in sp if p.status != "PAID")
        last_paid = next((p.paid_at.strftime("%d %b %Y") for p in sp if p.paid_at), "-")
        upcoming_c = next((p.cycle for p in sp if p.status != "PAID" and p.cycle), None)
        next_due = upcoming_c.due_date.strftime("%d %b %Y") if upcoming_c else (g.start_date.strftime("%d %b %Y") if g else "-")
        days_left = max(0, (upcoming_c.due_date - today).days) if upcoming_c else 0

        out.append(
            {
                "id": str(s.id),
                "group_id": str(s.group_id),
                "slotNo": s.slot_number,
                "slot_number": s.slot_number,
                "member_id": str(s.member_id),
                "memberName": s.display_name or (m.full_name if m else "Member"),
                "phone": m.phone if m else "",
                "whatsappPhone": (m.whatsapp_phone or m.phone) if m else "",
                "email": m.email if m else "",
                "avatarUrl": m.avatar_url if m else None,
                "address": m.address if m and m.address else "",
                "aadhaarMasked": m.aadhaar_no if m and m.aadhaar_no else "",
                "panNo": m.pan_no if m and m.pan_no else "",
                "kycStatus": "VERIFIED" if (m and m.declaration_accepted and (m.aadhaar_no or m.pan_no)) else "PENDING",
                "signatureOnFile": bool(m and (m.signature_url or m.signature_text)),
                "signatureUrl": m.signature_url if m else None,
                "preferredLang": m.preferred_lang if m else "EN",
                "groupName": g.name if g else "BISI Group",
                "installment": float(g.installment_amount) if g else 0.0,
                "paidCycles": paid_cycles,
                "totalCycles": g.total_slots if g else 0,
                "totalPaid": total_paid,
                "pendingAmount": pending_amt,
                "lastPaidDate": last_paid,
                "nextDueDate": next_due,
                "daysUntilDue": days_left,
                "drawStatus": "WON" if s.has_won else "ELIGIBLE",
                "wonCycle": s.won_cycle_number,
                "status": s.status,
                "transferHistory": tr_by_slot.get(s.id, []),
            }
        )
    return out


@router.post("/{slot_id}/transfer")
async def transfer_slot(
    slot_id: UUID,
    payload: SlotTransferBody,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
) -> dict:
    slot = (await db.execute(select(BisiSlot).where(BisiSlot.id == slot_id))).scalar_one_or_none()
    if not slot:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Slot not found")

    to_user: User | None = None
    if payload.to_member_id:
        to_user = (await db.execute(select(User).where(User.id == payload.to_member_id))).scalar_one_or_none()
    elif payload.new_phone:
        to_user = (await db.execute(select(User).where(User.phone == payload.new_phone.strip()))).scalar_one_or_none()

    if not to_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Select an existing registered member to transfer this slot to.",
        )
    if to_user.id == slot.member_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot transfer slot to the same member.",
        )

    transfer = SlotTransfer(
        slot_id=slot.id,
        from_member_id=slot.member_id,
        to_member_id=to_user.id,
        reason=payload.reason,
        transferred_by=admin.id,
    )
    db.add(transfer)
    slot.member_id = to_user.id
    slot.display_name = to_user.full_name
    await db.flush()

    return {
        "id": str(transfer.id),
        "slot_id": str(slot.id),
        "new_member_name": to_user.full_name,
        "new_phone": to_user.phone,
        "transfer_date": transfer.transfer_date.isoformat(),
    }
