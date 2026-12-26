from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.entities import Cycle, Payment, User
from app.services.helpers import get_accessible_group_ids

router = APIRouter(prefix="/cycles", tags=["Cycles"])


@router.get("")
async def list_cycles(
    group_id: UUID | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[dict]:
    group_ids = await get_accessible_group_ids(db, current_user)
    query = (
        select(Cycle)
        .options(selectinload(Cycle.group))
        .order_by(Cycle.due_date.desc(), Cycle.cycle_number.desc())
    )
    if group_id:
        if group_ids is not None and group_id not in group_ids:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")
        query = query.where(Cycle.group_id == group_id)
    elif group_ids is not None:
        if not group_ids:
            return []
        query = query.where(Cycle.group_id.in_(group_ids))

    cycles = (await db.execute(query)).scalars().all()
    out = []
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
        paid_sum = float(
            (
                await db.execute(
                    select(func.coalesce(func.sum(Payment.amount_paid), 0)).where(
                        Payment.cycle_id == c.id
                    )
                )
            ).scalar_one()
            or 0
        )
        computed_target = (
            float(c.group.installment_amount) * int(c.group.total_slots)
            if c.group and c.group.installment_amount and c.group.total_slots
            else float(c.total_due)
        )
        ui_status = (
            "CLOSED"
            if c.status in ("CLOSED", "DRAW_DONE", "COLLECTED")
            else ("UPCOMING" if c.status == "UPCOMING" else "OPEN")
        )
        out.append(
            {
                "id": str(c.id),
                "groupId": str(c.group_id),
                "groupName": c.group.name if c.group else "BISI Group",
                "cycleNumber": c.cycle_number,
                "dueDate": c.due_date.strftime("%d %b %Y"),
                "collected": paid_sum,
                "target": computed_target,
                "paidSlots": paid_cnt,
                "totalSlots": c.group.total_slots if c.group else 0,
                "status": ui_status,
                "rawStatus": c.status,
            }
        )
    return out
