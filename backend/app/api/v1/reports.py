from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import require_admin
from app.models.entities import Payment, Payout, User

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
    return {
        "totalCollected": total_collected,
        "totalDue": total_due,
        "totalPaidOut": total_paid_out,
        "totalNetPot": total_net_pot,
        "collectionPercent": round((total_collected / total_due) * 100) if total_due > 0 else 0,
        "payoutPercent": round((total_paid_out / total_net_pot) * 100) if total_net_pot > 0 else 0,
    }
