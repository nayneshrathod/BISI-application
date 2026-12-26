from __future__ import annotations

import hashlib
import secrets
from datetime import datetime, timezone
from decimal import Decimal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.security import get_current_user, require_admin
from app.models.entities import BisiGroup, BisiSlot, Cycle, LuckyDraw, Notification, Payout, User
from app.services.helpers import add_cycle_interval, get_accessible_group_ids

router = APIRouter(prefix="/draws", tags=["Lucky Draws"])


class ExecuteDrawBody(BaseModel):
    group_id: UUID
    cycle_id: UUID | None = None
    draw_type: str = "IN_APP_RANDOM"
    manual_winning_slot_id: UUID | None = None
    notes: str | None = None


@router.get("")
async def list_draws_overview(
    group_id: UUID | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    group_ids = await get_accessible_group_ids(db, current_user)
    groups_q = select(BisiGroup).order_by(BisiGroup.start_date.asc())
    if group_ids is not None:
        if not group_ids:
            return {"groups": [], "activeGroup": None, "eligibleSlots": [], "history": [], "pendingCycles": []}
        groups_q = groups_q.where(BisiGroup.id.in_(group_ids))
    groups = (await db.execute(groups_q)).scalars().all()
    if not groups:
        return {"groups": [], "activeGroup": None, "eligibleSlots": [], "history": [], "pendingCycles": []}

    selected_group = next((g for g in groups if g.id == group_id), groups[0])
    # Prefer an active group with slots if no explicit group_id was given
    if not group_id:
        for g in groups:
            has_slots = (
                await db.execute(select(BisiSlot.id).where(BisiSlot.group_id == g.id).limit(1))
            ).scalar_one_or_none()
            if has_slots and g.status == "ACTIVE":
                selected_group = g
                break

    slots = (
        await db.execute(
            select(BisiSlot)
            .where(BisiSlot.group_id == selected_group.id, BisiSlot.status == "ACTIVE")
            .order_by(BisiSlot.slot_number.asc())
        )
    ).scalars().all()
    draws = (
        await db.execute(
            select(LuckyDraw)
            .where(LuckyDraw.group_id == selected_group.id)
            .options(selectinload(LuckyDraw.winning_slot), selectinload(LuckyDraw.cycle))
            .order_by(LuckyDraw.drawn_at.desc())
        )
    ).scalars().all()
    drawn_cycle_ids = {d.cycle_id for d in draws}
    won_slot_ids = {d.winning_slot_id for d in draws}

    eligible = [
        {"id": str(s.id), "slotNo": s.slot_number, "memberName": s.display_name}
        for s in slots
        if not s.has_won and s.id not in won_slot_ids
    ]

    cycles = (
        await db.execute(
            select(Cycle)
            .where(Cycle.group_id == selected_group.id)
            .order_by(Cycle.cycle_number.asc())
        )
    ).scalars().all()

    payouts = (
        await db.execute(select(Payout).where(Payout.group_id == selected_group.id))
    ).scalars().all()
    payout_by_cycle = {po.cycle_id: po for po in payouts}

    pot_amount = float(selected_group.installment_amount) * selected_group.total_slots
    history = []
    for d in draws:
        po = payout_by_cycle.get(d.cycle_id)
        history.append(
            {
                "id": str(d.id),
                "cycleId": str(d.cycle_id),
                "cycleNo": d.cycle.cycle_number if d.cycle else 0,
                "winnerName": d.winning_slot.display_name if d.winning_slot else "Winner",
                "slotNo": d.winning_slot.slot_number if d.winning_slot else 0,
                "method": d.draw_type,
                "date": d.drawn_at.strftime("%d %b %Y") if d.drawn_at else "",
                "totalPot": float(po.total_pot) if po else pot_amount,
                "cashAmount": float(po.cash_amount) if po else 0.0,
                "upiAmount": float(po.upi_amount) if po else 0.0,
                "bankAmount": float(po.bank_amount) if po else 0.0,
                "utrReference": po.utr_reference if po and po.utr_reference else "",
                "notes": (po.notes if po and po.notes else (d.notes or "")),
                "payoutStatus": po.status if po else "PENDING",
                "payoutId": str(po.id) if po else None,
            }
        )

    pending_cycles = [
        {"id": str(c.id), "cycleNo": c.cycle_number, "dueDate": c.due_date.isoformat()}
        for c in cycles
        if c.id not in drawn_cycle_ids
    ]

    end_date = add_cycle_interval(
        selected_group.start_date, selected_group.frequency, selected_group.total_slots
    )
    next_cycle_due = add_cycle_interval(
        selected_group.start_date, selected_group.frequency, len(draws) + 1
    ).isoformat()

    return {
        "serverDate": datetime.now(timezone.utc).date().isoformat(),
        "groups": [{"id": str(g.id), "name": g.name, "status": g.status} for g in groups],
        "activeGroup": {
            "id": str(selected_group.id),
            "name": selected_group.name,
            "startDate": selected_group.start_date.strftime("%d %b %Y"),
            "endDate": end_date.strftime("%d %b %Y"),
            "totalSlots": selected_group.total_slots,
            "potAmount": pot_amount,
            "expectedDraws": len(cycles),
            "nextDrawDate": next_cycle_due,
            "nextCycleId": pending_cycles[0]["id"] if pending_cycles else None,
            "nextCycleNo": pending_cycles[0]["cycleNo"] if pending_cycles else None,
        },
        "eligibleSlots": eligible,
        "history": history,
        "pendingCycles": pending_cycles,
    }


@router.post("", status_code=status.HTTP_201_CREATED)
@router.post("/execute", status_code=status.HTTP_201_CREATED)
async def execute_draw(
    payload: ExecuteDrawBody,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
) -> dict:
    group = (await db.execute(select(BisiGroup).where(BisiGroup.id == payload.group_id))).scalar_one_or_none()
    if not group:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Group not found")

    # Resolve target cycle
    if payload.cycle_id:
        cycle = (await db.execute(select(Cycle).where(Cycle.id == payload.cycle_id))).scalar_one_or_none()
    else:
        existing_draws = (
            await db.execute(select(LuckyDraw.cycle_id).where(LuckyDraw.group_id == group.id))
        ).scalars().all()
        cycle_q = select(Cycle).where(Cycle.group_id == group.id).order_by(Cycle.cycle_number.asc())
        if existing_draws:
            cycle_q = cycle_q.where(Cycle.id.notin_(list(existing_draws)))
        cycle = (await db.execute(cycle_q.limit(1))).scalar_one_or_none()

    if not cycle:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No pending cycle available for draw")

    eligible_slots = (
        await db.execute(
            select(BisiSlot).where(
                BisiSlot.group_id == group.id,
                BisiSlot.has_won.is_(False),
                BisiSlot.status == "ACTIVE",
            )
        )
    ).scalars().all()
    if not eligible_slots:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No eligible slots left")

    draw_type = payload.draw_type.upper()
    seed_hash: str | None = None
    if draw_type == "MANUAL_OFFLINE":
        if not payload.manual_winning_slot_id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Select a winning slot for offline draw")
        winning_slot = next((s for s in eligible_slots if s.id == payload.manual_winning_slot_id), None)
        if not winning_slot:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Selected slot is not eligible")
    else:
        draw_type = "IN_APP_RANDOM"
        winning_slot = secrets.choice(eligible_slots)
        raw_seed = f"{group.id}:{cycle.id}:{winning_slot.id}:{secrets.token_hex(16)}"
        seed_hash = hashlib.sha256(raw_seed.encode("utf-8")).hexdigest()

    draw = LuckyDraw(
        group_id=group.id,
        cycle_id=cycle.id,
        winning_slot_id=winning_slot.id,
        draw_type=draw_type,
        random_seed=seed_hash,
        eligible_slot_ids=[str(s.id) for s in eligible_slots],
        notes=payload.notes,
        drawn_by=admin.id,
        drawn_at=datetime.now(timezone.utc),
    )
    db.add(draw)

    # Create PENDING payout record only if one does not already exist for this cycle
    total_pot = Decimal(group.total_slots) * group.installment_amount
    commission = (total_pot * group.commission_percent / Decimal("100")).quantize(Decimal("0.01"))
    net_payout = total_pot - commission
    existing_payout = (
        await db.execute(select(Payout).where(Payout.cycle_id == cycle.id))
    ).scalar_one_or_none()
    if existing_payout:
        payout = existing_payout
        payout.winning_slot_id = winning_slot.id
        payout.winner_member_id = winning_slot.member_id
    else:
        payout = Payout(
            group_id=group.id,
            cycle_id=cycle.id,
            winning_slot_id=winning_slot.id,
            winner_member_id=winning_slot.member_id,
            total_pot=total_pot,
            commission_amount=commission,
            net_payout=net_payout,
            cash_amount=Decimal("0.00"),
            upi_amount=Decimal("0.00"),
            bank_amount=Decimal("0.00"),
            status="PENDING",
            recorded_by=admin.id,
            notes=payload.notes,
        )
        db.add(payout)

    # Notify winner
    db.add(
        Notification(
            user_id=winning_slot.member_id,
            group_id=group.id,
            title="Lucky Draw Winner!",
            message=f"Congratulations {winning_slot.display_name}! You won Cycle #{cycle.cycle_number} of {group.name} (Pot: ₹{float(total_pot):,.0f}).",
            channel="IN_APP",
            event_type="DRAW_WINNER",
            is_read=False,
        )
    )
    await db.flush()

    return {
        "id": str(draw.id),
        "cycleId": str(cycle.id),
        "cycleNo": cycle.cycle_number,
        "winnerName": winning_slot.display_name,
        "slotNo": winning_slot.slot_number,
        "method": draw.draw_type,
        "date": draw.drawn_at.strftime("%d %b %Y"),
        "totalPot": float(net_payout),
        "cashAmount": 0.0,
        "upiAmount": 0.0,
        "bankAmount": 0.0,
        "utrReference": "",
        "notes": payload.notes or "",
        "payoutStatus": "PENDING",
        "payoutId": str(payout.id),
    }
