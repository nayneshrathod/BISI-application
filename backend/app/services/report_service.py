from __future__ import annotations

import csv
import io
from decimal import Decimal
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.entities import BisiGroup, BisiSlot, Cycle, Payment
from app.schemas.schemas import GroupStatementResponse, GroupStatementRow


async def generate_group_statement(
    db: AsyncSession, group_id: UUID
) -> GroupStatementResponse:
    group_res = await db.execute(select(BisiGroup).where(BisiGroup.id == group_id))
    group = group_res.scalar_one_or_none()
    if not group:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Group not found")

    cycles_res = await db.execute(
        select(Cycle)
        .where(Cycle.group_id == group_id)
        .order_by(Cycle.cycle_number.asc())
    )
    cycles = cycles_res.scalars().all()

    slots_res = await db.execute(
        select(BisiSlot)
        .where(BisiSlot.group_id == group_id)
        .options(selectinload(BisiSlot.member))
        .order_by(BisiSlot.slot_number.asc())
    )
    slots = slots_res.scalars().all()

    payments_res = await db.execute(
        select(Payment).join(Cycle, Payment.cycle_id == Cycle.id).where(Cycle.group_id == group_id)
    )
    payments = {(p.cycle_id, p.slot_id): p for p in payments_res.scalars().all()}

    rows: list[GroupStatementRow] = []
    total_collected = Decimal("0.00")
    total_pending = Decimal("0.00")

    for cycle in cycles:
        for slot in slots:
            payment = payments.get((cycle.id, slot.id))
            if payment:
                rows.append(
                    GroupStatementRow(
                        cycle_number=cycle.cycle_number,
                        due_date=cycle.due_date,
                        slot_number=slot.slot_number,
                        member_name=slot.member.full_name if slot.member else "",
                        payment_status=payment.status.value,
                        amount_paid=payment.amount,
                        late_fee=payment.late_fee,
                        method=payment.method.value,
                        paid_at=payment.paid_at,
                    )
                )
                total_collected += payment.amount + payment.late_fee
            else:
                rows.append(
                    GroupStatementRow(
                        cycle_number=cycle.cycle_number,
                        due_date=cycle.due_date,
                        slot_number=slot.slot_number,
                        member_name=slot.member.full_name if slot.member else "",
                        payment_status="PENDING",
                        amount_paid=Decimal("0.00"),
                        late_fee=Decimal("0.00"),
                        method=None,
                        paid_at=None,
                    )
                )
                total_pending += group.contribution_amount

    return GroupStatementResponse(
        group_id=group.id,
        group_name=group.name,
        total_collected=total_collected,
        total_pending=total_pending,
        rows=rows,
    )


def statement_to_csv(statement: GroupStatementResponse) -> str:
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "Cycle #",
            "Due Date",
            "Slot #",
            "Member Name",
            "Status",
            "Amount Paid",
            "Late Fee",
            "Method",
            "Paid At",
        ]
    )
    for row in statement.rows:
        writer.writerow(
            [
                row.cycle_number,
                row.due_date.isoformat(),
                row.slot_number,
                row.member_name,
                row.payment_status,
                f"{row.amount_paid:.2f}",
                f"{row.late_fee:.2f}",
                row.method or "",
                row.paid_at.isoformat() if row.paid_at else "",
            ]
        )
    return output.getvalue()
