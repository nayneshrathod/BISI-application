from __future__ import annotations

from datetime import date
from decimal import Decimal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.security import get_current_user, require_admin
from app.models.entities import BisiGroup, BisiSlot, Cycle, LuckyDraw, Payment, Payout, User
from app.services.helpers import add_cycle_interval, get_accessible_group_ids, serialize_group

router = APIRouter(prefix="/groups", tags=["Groups"])


class GroupCreateBody(BaseModel):
    name: str = Field(..., min_length=2, max_length=150)
    description: str | None = None
    installment_amount: Decimal = Field(..., gt=0)
    frequency: str = Field(default="MONTHLY")
    total_slots: int = Field(..., ge=2, le=100)
    start_date: date | None = None
    grace_period_days: int = Field(default=3, ge=0, le=30)
    late_fee_amount: Decimal = Field(default=Decimal("0.00"), ge=0)
    commission_percent: Decimal = Field(default=Decimal("0.00"), ge=0, le=100)
    whatsapp_group_link: str | None = None
    status: str = Field(default="ACTIVE")
    member_ids: list[UUID] = Field(default_factory=list)


class GroupUpdateBody(BaseModel):
    name: str | None = None
    description: str | None = None
    installment_amount: Decimal | None = Field(default=None, gt=0)
    frequency: str | None = None
    total_slots: int | None = Field(default=None, ge=2, le=100)
    start_date: date | None = None
    grace_period_days: int | None = Field(default=None, ge=0, le=30)
    late_fee_amount: Decimal | None = Field(default=None, ge=0)
    commission_percent: Decimal | None = Field(default=None, ge=0, le=100)
    whatsapp_group_link: str | None = None
    status: str | None = None


@router.get("")
async def list_groups(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[dict]:
    group_ids = await get_accessible_group_ids(db, current_user)
    query = select(BisiGroup).order_by(BisiGroup.start_date.asc())
    if group_ids is not None:
        if not group_ids:
            return []
        query = query.where(BisiGroup.id.in_(group_ids))
    groups = (await db.execute(query)).scalars().all()

    out = []
    for g in groups:
        max_c = (
            await db.execute(select(func.max(Cycle.cycle_number)).where(Cycle.group_id == g.id))
        ).scalar_one() or 0
        tot_col = (
            await db.execute(
                select(func.coalesce(func.sum(Cycle.total_collected), 0)).where(Cycle.group_id == g.id)
            )
        ).scalar_one() or Decimal("0")
        out.append(serialize_group(g, current_cycle=int(max_c), total_collected=Decimal(str(tot_col))))
    return out


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_group(
    payload: GroupCreateBody,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
) -> dict:
    if len(payload.member_ids) > payload.total_slots:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Selected members cannot exceed total slots",
        )
    freq = payload.frequency.upper() if payload.frequency.upper() in ("WEEKLY", "BIWEEKLY", "MONTHLY") else "MONTHLY"
    st = payload.status.upper() if payload.status.upper() in ("DRAFT", "ACTIVE", "COMPLETED", "ARCHIVED") else "ACTIVE"
    start = payload.start_date or date.today()
    group = BisiGroup(
        name=payload.name.strip(),
        description=payload.description,
        installment_amount=payload.installment_amount,
        frequency=freq,
        total_slots=payload.total_slots,
        start_date=start,
        grace_period_days=payload.grace_period_days,
        late_fee_amount=payload.late_fee_amount,
        commission_percent=payload.commission_percent,
        whatsapp_group_link=payload.whatsapp_group_link,
        status=st,
        created_by=admin.id,
    )
    db.add(group)
    await db.flush()

    if payload.member_ids:
        users = (
            await db.execute(select(User).where(User.id.in_(payload.member_ids)))
        ).scalars().all()
        user_by_id = {u.id: u for u in users}
        for slot_number, member_id in enumerate(payload.member_ids, start=1):
            member = user_by_id.get(member_id)
            if not member:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Member {member_id} not found",
                )
            db.add(
                BisiSlot(
                    group_id=group.id,
                    member_id=member.id,
                    slot_number=slot_number,
                    display_name=member.full_name,
                )
            )
        await db.flush()

    # Auto-create first cycle so group is immediately actionable
    first_cycle = Cycle(
        group_id=group.id,
        cycle_number=1,
        due_date=add_cycle_interval(start, freq, 0),
        total_due=Decimal(group.total_slots) * group.installment_amount,
        total_collected=Decimal("0.00"),
        status="OPEN" if st == "ACTIVE" else "UPCOMING",
    )
    db.add(first_cycle)
    await db.flush()
    return serialize_group(group, current_cycle=1, total_collected=Decimal("0"))


@router.get("/{group_id}")
async def get_group_detail(
    group_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    group_ids = await get_accessible_group_ids(db, current_user)
    if group_ids is not None and group_id not in group_ids:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")
    group = (await db.execute(select(BisiGroup).where(BisiGroup.id == group_id))).scalar_one_or_none()
    if not group:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Group not found")

    cycles = (
        await db.execute(
            select(Cycle).where(Cycle.group_id == group.id).order_by(Cycle.cycle_number.asc())
        )
    ).scalars().all()
    slots = (
        await db.execute(
            select(BisiSlot)
            .where(BisiSlot.group_id == group.id)
            .options(selectinload(BisiSlot.member))
            .order_by(BisiSlot.slot_number.asc())
        )
    ).scalars().all()
    draws = (
        await db.execute(
            select(LuckyDraw)
            .where(LuckyDraw.group_id == group.id)
            .options(selectinload(LuckyDraw.winning_slot), selectinload(LuckyDraw.cycle))
            .order_by(LuckyDraw.drawn_at.desc())
        )
    ).scalars().all()
    payouts = (
        await db.execute(
            select(Payout)
            .where(Payout.group_id == group.id)
            .options(selectinload(Payout.winner_member), selectinload(Payout.cycle))
            .order_by(Payout.created_at.desc())
        )
    ).scalars().all()

    cycles_out = []
    total_collected = 0.0
    for c in cycles:
        paid_cnt = int(
            (
                await db.execute(
                    select(func.count(Payment.id)).where(
                        Payment.cycle_id == c.id, Payment.status == "PAID"
                    )
                )
            ).scalar_one()
            or 0
        )
        cycle_paid_sum = float(
            (
                await db.execute(
                    select(func.coalesce(func.sum(Payment.amount_paid), 0)).where(
                        Payment.cycle_id == c.id
                    )
                )
            ).scalar_one()
            or 0
        )
        total_collected += cycle_paid_sum
        cycles_out.append(
            {
                "id": str(c.id),
                "no": c.cycle_number,
                "dueDate": c.due_date.strftime("%d %b %Y"),
                "status": c.status,
                "paid": paid_cnt,
                "totalSlots": group.total_slots,
            }
        )

    total_paid_out = sum(
        float(p.cash_amount or 0) + float(p.upi_amount or 0) + float(p.bank_amount or 0)
        for p in payouts
    )
    pool_amount = float(group.installment_amount) * group.total_slots
    eligible_left = sum(1 for s in slots if not s.has_won and s.status == "ACTIVE")

    data = serialize_group(group, current_cycle=len(cycles), total_collected=Decimal(str(total_collected)))
    data.update(
        {
            "installmentAmount": float(group.installment_amount),
            "totalSlots": group.total_slots,
            "poolAmount": pool_amount,
            "totalCollected": total_collected,
            "totalPaidOut": total_paid_out,
            "eligibleSlotsLeft": eligible_left,
            "cycles": cycles_out,
            "slots": [
                {
                    "id": str(s.id),
                    "no": s.slot_number,
                    "member": s.display_name,
                    "phone": s.member.phone if s.member else "",
                    "won": s.has_won,
                }
                for s in slots
            ],
            "draws": [
                {
                    "id": str(d.id),
                    "cycle": d.cycle.cycle_number if d.cycle else 0,
                    "winner": d.winning_slot.display_name if d.winning_slot else "",
                    "method": d.draw_type,
                    "date": d.drawn_at.strftime("%d %b %Y") if d.drawn_at else "",
                    "amount": pool_amount,
                }
                for d in draws
            ],
            "payouts": [
                {
                    "id": str(po.id),
                    "member": po.winner_member.full_name if po.winner_member else "",
                    "details": f"Cycle #{po.cycle.cycle_number if po.cycle else ''} • Cash ₹{float(po.cash_amount):,.0f} • UPI ₹{float(po.upi_amount):,.0f} • Bank ₹{float(po.bank_amount):,.0f}",
                    "status": po.status,
                }
                for po in payouts
            ],
        }
    )
    return data


@router.patch("/{group_id}")
async def update_group(
    group_id: UUID,
    payload: GroupUpdateBody,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
) -> dict:
    group = (await db.execute(select(BisiGroup).where(BisiGroup.id == group_id))).scalar_one_or_none()
    if not group:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Group not found")
    updates = payload.model_dump(exclude_unset=True)
    # Lock core financial fields once a group has started (ACTIVE / COMPLETED)
    if group.status in ("ACTIVE", "COMPLETED"):
        locked_fields = ("installment_amount", "total_slots", "frequency", "start_date")
        for field in locked_fields:
            if field in updates:
                incoming = updates[field].upper() if field == "frequency" and updates[field] else updates[field]
                if incoming != getattr(group, field):
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail=f"Cannot modify '{field}' after the group has started ({group.status}).",
                    )
    for k, v in updates.items():
        if k == "frequency" and v:
            v = v.upper()
        if k == "status" and v:
            v = v.upper()
        setattr(group, k, v)
    await db.flush()
    return serialize_group(group)


@router.delete("/{group_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_group(
    group_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
) -> None:
    group = (await db.execute(select(BisiGroup).where(BisiGroup.id == group_id))).scalar_one_or_none()
    if not group:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Group not found")
    await db.delete(group)
    await db.flush()
