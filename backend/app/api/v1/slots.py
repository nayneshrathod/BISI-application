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


class AddMemberBody(BaseModel):
    full_name: str
    phone: str
    email: str | None = None
    password: str = "bisi123"
    preferred_lang: str = "EN"
    group_id: UUID | None = None


@router.post("/add-member", status_code=status.HTTP_201_CREATED)
async def add_member(
    body: AddMemberBody,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
) -> dict:
    from app.core.security import hash_password

    clean_phone = body.phone.strip()
    clean_name = body.full_name.strip()
    if not clean_name or not clean_phone:
        raise HTTPException(status_code=400, detail="Full name and phone are required.")

    lang = body.preferred_lang.upper() if body.preferred_lang.upper() in ("EN", "HI", "MR") else "EN"
    existing = (await db.execute(select(User).where(User.phone == clean_phone))).scalar_one_or_none()
    clean_email = body.email.strip() if body.email and body.email.strip() else None
    if existing:
        user = existing
    else:
        if clean_email:
            email_exists = (
                await db.execute(select(User).where(User.email == clean_email))
            ).scalar_one_or_none()
            if email_exists:
                raise HTTPException(
                    status_code=400,
                    detail=f"A user with email '{clean_email}' already exists. Please use a different email or leave it blank.",
                )
        user = User(
            full_name=clean_name,
            phone=clean_phone,
            email=clean_email,
            password_hash=hash_password(body.password or "bisi123"),
            role="MEMBER",
            preferred_lang=lang,
            is_active=True,
        )
        db.add(user)
        await db.flush()

    assigned_slot = None
    if body.group_id:
        group = (await db.execute(select(BisiGroup).where(BisiGroup.id == body.group_id))).scalar_one_or_none()
        if not group:
            raise HTTPException(status_code=404, detail="BISI group not found.")
        used_nums = set(
            (
                await db.execute(
                    select(BisiSlot.slot_number).where(BisiSlot.group_id == body.group_id)
                )
            ).scalars().all()
        )
        next_num = next((n for n in range(1, group.total_slots + 1) if n not in used_nums), None)
        if next_num is None:
            raise HTTPException(status_code=400, detail="No free slots left in this BISI group.")
        slot = BisiSlot(
            group_id=body.group_id,
            slot_number=next_num,
            member_id=user.id,
            display_name=clean_name,
        )
        db.add(slot)
        await db.flush()
        assigned_slot = {"slot_id": str(slot.id), "slot_number": slot.slot_number, "group_name": group.name}

    await db.commit()
    return {
        "id": str(user.id),
        "full_name": user.full_name,
        "phone": user.phone,
        "email": user.email,
        "role": user.role,
        "preferred_lang": user.preferred_lang,
        "assigned_slot": assigned_slot,
    }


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
    slot_ids = [s.id for s in slots]
    payments = (
        await db.execute(
            select(Payment)
            .where(Payment.slot_id.in_(slot_ids))
            .options(selectinload(Payment.cycle))
            .order_by(Payment.paid_at.desc().nulls_last())
        )
    ).scalars().all() if slot_ids else []
    pay_by_slot: dict[UUID, list[Payment]] = {}
    for p in payments:
        pay_by_slot.setdefault(p.slot_id, []).append(p)

    transfers = (
        await db.execute(
            select(SlotTransfer)
            .where(SlotTransfer.slot_id.in_(slot_ids))
            .order_by(SlotTransfer.transfer_date.desc())
        )
    ).scalars().all() if slot_ids else []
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

    # For Admin viewing "All Groups", also include users not yet assigned to any BISI slot
    if group_id is None and current_user.role == "ADMIN":
        slotted_member_ids = {s.member_id for s in slots}
        u_query = select(User).where(User.role == "MEMBER").order_by(User.created_at.desc())
        if slotted_member_ids:
            u_query = u_query.where(User.id.notin_(list(slotted_member_ids)))
        unassigned_users = (await db.execute(u_query)).scalars().all()
        for m in unassigned_users:
            out.append(
                {
                    "id": str(m.id),
                    "group_id": "",
                    "slotNo": 0,
                    "slot_number": 0,
                    "member_id": str(m.id),
                    "memberName": m.full_name,
                    "phone": m.phone,
                    "whatsappPhone": m.whatsapp_phone or m.phone,
                    "email": m.email or "",
                    "avatarUrl": m.avatar_url,
                    "address": m.address or "",
                    "aadhaarMasked": m.aadhaar_no or "",
                    "panNo": m.pan_no or "",
                    "kycStatus": "VERIFIED" if (m.declaration_accepted and (m.aadhaar_no or m.pan_no)) else "PENDING",
                    "signatureOnFile": bool(m.signature_url or m.signature_text),
                    "signatureUrl": m.signature_url,
                    "preferredLang": m.preferred_lang or "EN",
                    "groupName": "Unassigned",
                    "installment": 0.0,
                    "paidCycles": 0,
                    "totalCycles": 0,
                    "totalPaid": 0.0,
                    "pendingAmount": 0.0,
                    "lastPaidDate": "-",
                    "nextDueDate": "-",
                    "daysUntilDue": 0,
                    "drawStatus": "ELIGIBLE",
                    "wonCycle": None,
                    "status": "ACTIVE" if m.is_active else "INACTIVE",
                    "transferHistory": [],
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
