from __future__ import annotations

from decimal import Decimal

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.entities import (
    BisiGroup,
    Cycle,
    CycleStatus,
    GroupStatus,
    Notification,
    Payment,
    PaymentStatus,
    Payout,
    User,
)
from app.schemas.schemas import DashboardSummary
from app.services.bisi_service import get_accessible_group_ids

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/summary", response_model=DashboardSummary)
async def get_summary(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> DashboardSummary:
    group_ids = await get_accessible_group_ids(db, current_user)

    group_query = select(func.count(BisiGroup.id))
    active_group_query = select(func.count(BisiGroup.id)).where(
        BisiGroup.status == GroupStatus.ACTIVE
    )
    payment_query = select(func.coalesce(func.sum(Payment.amount), 0)).where(
        Payment.status == PaymentStatus.PAID
    )
    payout_query = select(func.coalesce(func.sum(Payout.net_payout_amount), 0))
    pending_cycle_query = select(func.count(Cycle.id)).where(
        Cycle.status.in_([CycleStatus.PENDING, CycleStatus.ACTIVE])
    )

    if group_ids is not None:
        if not group_ids:
            unread_res = await db.execute(
                select(func.count(Notification.id)).where(
                    Notification.user_id == current_user.id,
                    Notification.is_read.is_(False),
                )
            )
            return DashboardSummary(
                total_groups=0,
                active_groups=0,
                total_members=0,
                total_collected=Decimal("0.00"),
                total_paid_out=Decimal("0.00"),
                pending_cycles=0,
                unread_notifications=int(unread_res.scalar_one() or 0),
            )
        group_query = group_query.where(BisiGroup.id.in_(group_ids))
        active_group_query = active_group_query.where(BisiGroup.id.in_(group_ids))
        payment_query = payment_query.join(Cycle, Payment.cycle_id == Cycle.id).where(
            Cycle.group_id.in_(group_ids)
        )
        payout_query = payout_query.join(Cycle, Payout.cycle_id == Cycle.id).where(
            Cycle.group_id.in_(group_ids)
        )
        pending_cycle_query = pending_cycle_query.where(Cycle.group_id.in_(group_ids))

    total_groups = int((await db.execute(group_query)).scalar_one() or 0)
    active_groups = int((await db.execute(active_group_query)).scalar_one() or 0)
    total_members = int((await db.execute(select(func.count(User.id)))).scalar_one() or 0)
    total_collected = Decimal(str((await db.execute(payment_query)).scalar_one() or 0))
    total_paid_out = Decimal(str((await db.execute(payout_query)).scalar_one() or 0))
    pending_cycles = int((await db.execute(pending_cycle_query)).scalar_one() or 0)
    unread_notifications = int(
        (
            await db.execute(
                select(func.count(Notification.id)).where(
                    Notification.user_id == current_user.id,
                    Notification.is_read.is_(False),
                )
            )
        ).scalar_one()
        or 0
    )

    return DashboardSummary(
        total_groups=total_groups,
        active_groups=active_groups,
        total_members=total_members,
        total_collected=total_collected,
        total_paid_out=total_paid_out,
        pending_cycles=pending_cycles,
        unread_notifications=unread_notifications,
    )
