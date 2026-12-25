from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import require_admin
from app.models.entities import BisiGroup, BisiSlot, Cycle, LuckyDraw, Payment, Payout, User

router = APIRouter(prefix="/reports", tags=["Reports"])


@router.get("")
async def get_reports_summary(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
) -> dict:
    total_collected = float(
        (await db.execute(select(func.coalesce(func.sum(Payment.amount_paid), 0)))).scalar_one() or 0
    )
    total_due = float(
        (await db.execute(select(func.coalesce(func.sum(Payment.amount_due), 0)))).scalar_one() or 0
    )
    total_paid_out = float(
        (
            await db.execute(
                select(
                    func.coalesce(
                        func.sum(Payout.cash_amount + Payout.upi_amount + Payout.bank_amount), 0
                    )
                )
            )
        ).scalar_one()
        or 0
    )
    total_net_pot = float(
        (await db.execute(select(func.coalesce(func.sum(Payout.net_payout), 0)))).scalar_one() or 0
    )

    # Group-wise breakdown
    groups = (await db.execute(select(BisiGroup).order_by(BisiGroup.created_at.desc()))).scalars().all()
    group_rows = []
    for g in groups:
        cycle_ids = (
            await db.execute(select(Cycle.id).where(Cycle.group_id == g.id))
        ).scalars().all()
        g_due = 0.0
        g_collected = 0.0
        g_pending_count = 0
        if cycle_ids:
            g_due = float(
                (
                    await db.execute(
                        select(func.coalesce(func.sum(Payment.amount_due), 0)).where(
                            Payment.cycle_id.in_(cycle_ids)
                        )
                    )
                ).scalar_one()
                or 0
            )
            g_collected = float(
                (
                    await db.execute(
                        select(func.coalesce(func.sum(Payment.amount_paid), 0)).where(
                            Payment.cycle_id.in_(cycle_ids)
                        )
                    )
                ).scalar_one()
                or 0
            )
            g_pending_count = int(
                (
                    await db.execute(
                        select(func.count(Payment.id)).where(
                            Payment.cycle_id.in_(cycle_ids),
                            Payment.status.in_(["PENDING", "PARTIAL", "LATE"]),
                        )
                    )
                ).scalar_one()
                or 0
            )
        g_paid_out = float(
            (
                await db.execute(
                    select(
                        func.coalesce(
                            func.sum(Payout.cash_amount + Payout.upi_amount + Payout.bank_amount), 0
                        )
                    ).where(Payout.group_id == g.id)
                )
            ).scalar_one()
            or 0
        )
        g_draws = int(
            (
                await db.execute(
                    select(func.count(LuckyDraw.id)).where(LuckyDraw.group_id == g.id)
                )
            ).scalar_one()
            or 0
        )
        group_rows.append(
            {
                "id": str(g.id),
                "name": g.name,
                "status": g.status,
                "frequency": g.frequency,
                "totalSlots": g.total_slots,
                "installmentAmount": float(g.installment_amount),
                "cyclesCreated": len(cycle_ids),
                "drawsDone": g_draws,
                "totalDue": g_due,
                "totalCollected": g_collected,
                "pendingAmount": max(g_due - g_collected, 0.0),
                "pendingEntries": g_pending_count,
                "totalPaidOut": g_paid_out,
                "balance": g_collected - g_paid_out,
            }
        )

    # Recent draws & payouts
    payout_rows = (
        await db.execute(select(Payout).order_by(Payout.disbursed_at.desc()).limit(50))
    ).scalars().all()
    users_map = {
        u.id: u.full_name
        for u in (await db.execute(select(User))).scalars().all()
    }
    groups_map = {g.id: g.name for g in groups}
    cycles_map = {
        c.id: c.cycle_number
        for c in (await db.execute(select(Cycle))).scalars().all()
    }
    payout_items = [
        {
            "id": str(p.id),
            "groupName": groups_map.get(p.group_id, "—"),
            "cycleNumber": cycles_map.get(p.cycle_id, 0),
            "winnerName": users_map.get(p.winner_member_id, "—"),
            "netPayout": float(p.net_payout),
            "cashAmount": float(p.cash_amount),
            "upiAmount": float(p.upi_amount),
            "bankAmount": float(p.bank_amount),
            "utrReference": p.utr_reference or "—",
            "status": p.status,
            "disbursedAt": p.disbursed_at.strftime("%d %b %Y") if p.disbursed_at else "—",
        }
        for p in payout_rows
    ]

    return {
        "totalCollected": total_collected,
        "totalDue": total_due,
        "totalPending": max(total_due - total_collected, 0.0),
        "totalPaidOut": total_paid_out,
        "totalNetPot": total_net_pot,
        "collectionPercent": round((total_collected / total_due) * 100) if total_due > 0 else 0,
        "payoutPercent": round((total_paid_out / total_net_pot) * 100) if total_net_pot > 0 else 0,
        "groups": group_rows,
        "payouts": payout_items,
    }


@router.get("/groups/{group_id}")
async def get_group_report(
    group_id: str,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
) -> dict:
    from uuid import UUID
    from fastapi import HTTPException

    try:
        gid = UUID(group_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid group id") from exc

    group = (await db.execute(select(BisiGroup).where(BisiGroup.id == gid))).scalar_one_or_none()
    if not group:
        raise HTTPException(status_code=404, detail="Group not found")

    users_map = {u.id: u for u in (await db.execute(select(User))).scalars().all()}
    slots = (
        await db.execute(
            select(BisiSlot).where(BisiSlot.group_id == gid).order_by(BisiSlot.slot_number.asc())
        )
    ).scalars().all()
    cycles = (
        await db.execute(
            select(Cycle).where(Cycle.group_id == gid).order_by(Cycle.cycle_number.asc())
        )
    ).scalars().all()
    cycle_ids = [c.id for c in cycles]
    cycles_map = {c.id: c for c in cycles}

    payments = []
    if cycle_ids:
        payments = (
            await db.execute(
                select(Payment).where(Payment.cycle_id.in_(cycle_ids))
            )
        ).scalars().all()

    draws = (
        await db.execute(select(LuckyDraw).where(LuckyDraw.group_id == gid).order_by(LuckyDraw.drawn_at.asc()))
    ).scalars().all()
    won_slot_ids = {d.winning_slot_id for d in draws}

    payouts = (
        await db.execute(select(Payout).where(Payout.group_id == gid).order_by(Payout.disbursed_at.asc()))
    ).scalars().all()

    slots_map = {s.id: s for s in slots}

    # Member summary
    member_rows = []
    for s in slots:
        u = users_map.get(s.member_id)
        slot_payments = [p for p in payments if p.slot_id == s.id]
        paid = sum(float(p.amount_paid) for p in slot_payments)
        due = sum(float(p.amount_due) for p in slot_payments)
        cycles_paid = sum(1 for p in slot_payments if p.status == "PAID")
        member_rows.append(
            {
                "slotNumber": s.slot_number,
                "memberName": s.display_name or (u.full_name if u else "—"),
                "phone": u.phone if u else "—",
                "hasWon": s.id in won_slot_ids,
                "cyclesPaid": cycles_paid,
                "totalDue": due,
                "totalPaid": paid,
                "totalPending": max(due - paid, 0.0),
            }
        )

    # Transaction details sorted by cycle, slot
    tx_rows = []
    for p in payments:
        c = cycles_map.get(p.cycle_id)
        s = slots_map.get(p.slot_id)
        u = users_map.get(p.member_id)
        tx_rows.append(
            {
                "cycleNumber": c.cycle_number if c else 0,
                "dueDate": c.due_date.strftime("%d %b %Y") if c and c.due_date else "—",
                "slotNumber": s.slot_number if s else 0,
                "memberName": (s.display_name if s else None) or (u.full_name if u else "—"),
                "amountDue": float(p.amount_due),
                "amountPaid": float(p.amount_paid),
                "lateFee": float(p.late_fee or 0),
                "paymentMode": p.payment_mode or "—",
                "utrReference": p.utr_reference or "—",
                "status": p.status,
                "paidAt": p.paid_at.strftime("%d %b %Y") if p.paid_at else "—",
            }
        )
    tx_rows.sort(key=lambda r: (r["cycleNumber"], r["slotNumber"]))

    draw_rows = []
    for d in draws:
        c = cycles_map.get(d.cycle_id)
        s = slots_map.get(d.winning_slot_id)
        u = users_map.get(s.member_id) if s else None
        draw_rows.append(
            {
                "cycleNumber": c.cycle_number if c else 0,
                "slotNumber": s.slot_number if s else 0,
                "winnerName": (s.display_name if s else None) or (u.full_name if u else "—"),
                "drawType": d.draw_type,
                "drawnAt": d.drawn_at.strftime("%d %b %Y") if d.drawn_at else "—",
            }
        )

    payout_rows = []
    for p in payouts:
        c = cycles_map.get(p.cycle_id)
        u = users_map.get(p.winner_member_id)
        payout_rows.append(
            {
                "cycleNumber": c.cycle_number if c else 0,
                "winnerName": u.full_name if u else "—",
                "netPayout": float(p.net_payout),
                "cashAmount": float(p.cash_amount),
                "upiAmount": float(p.upi_amount),
                "bankAmount": float(p.bank_amount),
                "utrReference": p.utr_reference or "—",
                "status": p.status,
                "disbursedAt": p.disbursed_at.strftime("%d %b %Y") if p.disbursed_at else "—",
            }
        )

    total_due = sum(r["totalDue"] for r in member_rows)
    total_collected = sum(r["totalPaid"] for r in member_rows)
    total_paid_out = sum(
        r["cashAmount"] + r["upiAmount"] + r["bankAmount"] for r in payout_rows
    )

    return {
        "group": {
            "id": str(group.id),
            "name": group.name,
            "frequency": group.frequency,
            "totalSlots": group.total_slots,
            "installmentAmount": float(group.installment_amount),
            "startDate": group.start_date.strftime("%d %b %Y") if group.start_date else "—",
            "status": group.status,
            "commissionPercent": float(group.commission_percent or 0),
            "lateFeeAmount": float(group.late_fee_amount or 0),
        },
        "summary": {
            "totalDue": total_due,
            "totalCollected": total_collected,
            "totalPending": max(total_due - total_collected, 0.0),
            "totalPaidOut": total_paid_out,
            "balance": total_collected - total_paid_out,
            "cyclesCount": len(cycles),
            "drawsDone": len(draws),
        },
        "members": member_rows,
        "transactions": tx_rows,
        "draws": draw_rows,
        "payouts": payout_rows,
    }
