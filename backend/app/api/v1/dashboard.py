from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.entities import BisiGroup, BisiSlot, Cycle, LuckyDraw, Notification, Payment, Payout, User
from app.services.helpers import get_accessible_group_ids

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


def _fmt_inr(val: float) -> str:
    n = int(round(val))
    s = str(abs(n))
    if len(s) > 3:
        last3 = s[-3:]
        rest = s[:-3]
        parts = []
        while len(rest) > 2:
            parts.insert(0, rest[-2:])
            rest = rest[:-2]
        if rest:
            parts.insert(0, rest)
        s = ",".join(parts) + "," + last3
    return ("-₹" if n < 0 else "₹") + s


def _rel_time(dt) -> str:
    if not dt:
        return ""
    return dt.strftime("%d %b %Y")


@router.get("")
@router.get("/summary")
async def get_dashboard(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    is_admin = current_user.role == "ADMIN"
    group_ids = await get_accessible_group_ids(db, current_user)

    groups_q = select(BisiGroup).order_by(BisiGroup.start_date.asc())
    if group_ids is not None:
        if not group_ids:
            return {
                "kpis": [],
                "memberSlots": [],
                "activeGroups": [],
                "upcomingDues": [],
                "recentActivity": [],
            }
        groups_q = groups_q.where(BisiGroup.id.in_(group_ids))
    groups = (await db.execute(groups_q)).scalars().all()
    g_map = {g.id: g for g in groups}

    # Fetch cycles for these groups
    cycles_q = select(Cycle).where(Cycle.group_id.in_(list(g_map.keys()))).order_by(Cycle.cycle_number.desc())
    cycles = (await db.execute(cycles_q)).scalars().all() if g_map else []
    cycles_by_group: dict = {}
    for c in cycles:
        cycles_by_group.setdefault(c.group_id, []).append(c)

    # Fetch payments
    payments_q = (
        select(Payment)
        .options(selectinload(Payment.cycle), selectinload(Payment.slot), selectinload(Payment.member))
        .order_by(Payment.created_at.desc())
    )
    if not is_admin:
        payments_q = payments_q.where(Payment.member_id == current_user.id)
    elif g_map:
        cycle_ids = [c.id for c in cycles]
        if cycle_ids:
            payments_q = payments_q.where(Payment.cycle_id.in_(cycle_ids))
        else:
            payments_q = payments_q.where(False)
    all_payments = (await db.execute(payments_q)).scalars().all()

    total_collected = sum(float(p.amount_paid) for p in all_payments)
    total_due_amt = sum(float(p.amount_due) for p in all_payments)
    total_pending = sum(max(0.0, float(p.amount_due) - float(p.amount_paid)) for p in all_payments if p.status != "PAID")
    overdue_count = sum(1 for p in all_payments if p.status == "LATE")

    # Slots
    slots_q = select(BisiSlot).where(BisiSlot.group_id.in_(list(g_map.keys())))
    if not is_admin:
        slots_q = slots_q.where(BisiSlot.member_id == current_user.id)
    slots = (await db.execute(slots_q)).scalars().all() if g_map else []

    active_groups_payload = []
    for g in groups:
        g_cycles = cycles_by_group.get(g.id, [])
        latest_c = g_cycles[0] if g_cycles else None
        collected = float(latest_c.total_collected) if latest_c else 0.0
        target = float(latest_c.total_due) if latest_c and float(latest_c.total_due) > 0 else float(g.installment_amount) * g.total_slots
        paid_cnt = 0
        if latest_c:
            paid_cnt = int(
                (
                    await db.execute(
                        select(func.count(Payment.id)).where(
                            Payment.cycle_id == latest_c.id, Payment.status == "PAID"
                        )
                    )
                ).scalar_one()
                or 0
            )
        active_groups_payload.append(
            {
                "id": str(g.id),
                "name": g.name,
                "cycle": latest_c.cycle_number if latest_c else 0,
                "totalCycles": g.total_slots,
                "collected": collected,
                "target": target,
                "nextDueDate": latest_c.due_date.strftime("%d %b %Y") if latest_c else g.start_date.strftime("%d %b %Y"),
                "paidCount": paid_cnt,
                "totalSlots": g.total_slots,
            }
        )

    member_slots_payload = []
    if not is_admin:
        for s in slots:
            g = g_map.get(s.group_id)
            if not g:
                continue
            g_cycles = cycles_by_group.get(g.id, [])
            latest_c = g_cycles[0] if g_cycles else None
            paid_for_slot = sum(1 for p in all_payments if p.slot_id == s.id and p.status == "PAID")
            member_slots_payload.append(
                {
                    "id": str(s.id),
                    "groupId": str(g.id),
                    "groupName": g.name,
                    "slotLabel": f"Slot #{s.slot_number} • {g.frequency.title()}",
                    "installment": float(g.installment_amount),
                    "nextDueDate": latest_c.due_date.strftime("%d %b %Y") if latest_c else g.start_date.strftime("%d %b %Y"),
                    "paidCycles": paid_for_slot,
                    "totalCycles": g.total_slots,
                    "drawStatus": "WON" if s.has_won else "ELIGIBLE",
                }
            )

    if is_admin:
        active_cnt = sum(1 for g in groups if g.status == "ACTIVE")
        kpis = [
            {"label": "Total BISI Groups", "value": str(len(groups)), "subtext": f"{active_cnt} active • {len(slots)} slots", "tone": "indigo"},
            {"label": "Total Collected", "value": _fmt_inr(total_collected), "subtext": f"of {_fmt_inr(total_due_amt)} billed", "tone": "emerald"},
            {"label": "Pending Dues", "value": _fmt_inr(total_pending), "subtext": f"{sum(1 for p in all_payments if p.status in ('PENDING','PARTIAL','LATE'))} unpaid entries", "tone": "amber"},
            {"label": "Overdue / Late", "value": str(overdue_count), "subtext": "Grace period exceeded", "tone": "rose"},
        ]
    else:
        next_due = next((p for p in all_payments if p.status in ("PENDING", "PARTIAL", "LATE")), None)
        won_cnt = sum(1 for s in slots if s.has_won)
        kpis = [
            {"label": "My Active Slots", "value": str(len(slots)), "subtext": f"Across {len(groups)} BISI group(s)", "tone": "indigo"},
            {"label": "Total Paid So Far", "value": _fmt_inr(total_collected), "subtext": f"{sum(1 for p in all_payments if p.status == 'PAID')} installments paid", "tone": "emerald"},
            {"label": "Pending Amount", "value": _fmt_inr(total_pending), "subtext": f"Due {next_due.cycle.due_date.strftime('%d %b %Y')}" if next_due and next_due.cycle else "All caught up", "tone": "amber"},
            {"label": "Draw Status", "value": "Won" if won_cnt > 0 else "Eligible", "subtext": f"{won_cnt} won • {len(slots) - won_cnt} eligible", "tone": "emerald"},
        ]

    # Upcoming dues
    unpaid = [p for p in all_payments if p.status in ("PENDING", "PARTIAL", "LATE")][:8]
    upcoming_dues = []
    for p in unpaid:
        g = g_map.get(p.cycle.group_id) if p.cycle else None
        upcoming_dues.append(
            {
                "id": str(p.id),
                "memberName": p.member.full_name if p.member else (p.slot.display_name if p.slot else "Member"),
                "groupName": g.name if g else "BISI Group",
                "amount": float(p.amount_due) - float(p.amount_paid),
                "dueDate": p.cycle.due_date.strftime("%d %b") if p.cycle else "",
                "status": "OVERDUE" if p.status == "LATE" else p.status,
            }
        )

    # Recent activity from latest payments, draws, payouts
    activity = []
    for p in all_payments[:4]:
        if p.status == "PAID":
            g = g_map.get(p.cycle.group_id) if p.cycle else None
            activity.append(
                {
                    "id": f"p-{p.id}",
                    "message": f"{p.member.full_name if p.member else 'Member'} paid {_fmt_inr(float(p.amount_paid))} via {p.payment_mode or 'UPI'} for {g.name if g else ''} Cycle #{p.cycle.cycle_number if p.cycle else ''}",
                    "time": _rel_time(p.paid_at or p.created_at),
                    "type": "PAYMENT",
                }
            )
    draws_q = (
        select(LuckyDraw)
        .options(selectinload(LuckyDraw.winning_slot), selectinload(LuckyDraw.cycle), selectinload(LuckyDraw.group))
        .order_by(LuckyDraw.drawn_at.desc())
        .limit(3)
    )
    if g_map:
        draws_q = draws_q.where(LuckyDraw.group_id.in_(list(g_map.keys())))
        for d in (await db.execute(draws_q)).scalars().all():
            activity.append(
                {
                    "id": f"d-{d.id}",
                    "message": f"Lucky Draw #{d.cycle.cycle_number if d.cycle else ''}: Slot #{d.winning_slot.slot_number if d.winning_slot else ''} ({d.winning_slot.display_name if d.winning_slot else ''}) won {d.group.name if d.group else ''}",
                    "time": _rel_time(d.drawn_at),
                    "type": "DRAW",
                }
            )
    payouts_q = (
        select(Payout)
        .options(selectinload(Payout.winner_member))
        .order_by(Payout.created_at.desc())
        .limit(2)
    )
    if g_map:
        payouts_q = payouts_q.where(Payout.group_id.in_(list(g_map.keys())))
        for po in (await db.execute(payouts_q)).scalars().all():
            activity.append(
                {
                    "id": f"po-{po.id}",
                    "message": f"Payout {po.status}: {_fmt_inr(float(po.net_payout))} to {po.winner_member.full_name if po.winner_member else 'Winner'} (Cash {_fmt_inr(float(po.cash_amount))} + UPI {_fmt_inr(float(po.upi_amount))} + Bank {_fmt_inr(float(po.bank_amount))})",
                    "time": _rel_time(po.disbursed_at or po.created_at),
                    "type": "PAYOUT",
                }
            )

    unread_cnt = int(
        (
            await db.execute(
                select(func.count(Notification.id)).where(
                    Notification.user_id == current_user.id, Notification.is_read.is_(False)
                )
            )
        ).scalar_one()
        or 0
    )

    return {
        "kpis": kpis,
        "memberSlots": member_slots_payload,
        "activeGroups": active_groups_payload,
        "upcomingDues": upcoming_dues,
        "recentActivity": activity[:10],
        "unreadNotifications": unread_cnt,
        "today": date.today().isoformat(),
    }
