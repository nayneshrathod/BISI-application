from __future__ import annotations

import calendar
from datetime import date, timedelta
from decimal import Decimal
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.entities import BisiGroup, BisiSlot, User


def add_cycle_interval(start_date: date, frequency: str, offset: int) -> date:
    """Compute a cycle due date from start_date + offset cycles."""
    freq = frequency.upper()
    if freq == "WEEKLY":
        return start_date + timedelta(days=7 * offset)
    if freq == "BIWEEKLY":
        return start_date + timedelta(days=15 * offset)
    # MONTHLY
    total_months = (start_date.month - 1) + offset
    year = start_date.year + total_months // 12
    month = (total_months % 12) + 1
    day = min(start_date.day, calendar.monthrange(year, month)[1])
    return date(year, month, day)


async def get_accessible_group_ids(
    db: AsyncSession, current_user: User
) -> list[UUID] | None:
    """Return None for ADMIN (access to all groups) or list of group UUIDs for MEMBER."""
    if current_user.role == "ADMIN":
        return None
    result = await db.execute(
        select(BisiSlot.group_id)
        .where(BisiSlot.member_id == current_user.id)
        .distinct()
    )
    return list(result.scalars().all())


def serialize_user(u: User) -> dict:
    parts = (u.full_name or "").strip().split(None, 1)
    first_name = parts[0] if parts else ""
    last_name = parts[1] if len(parts) > 1 else ""
    return {
        "id": str(u.id),
        "full_name": u.full_name,
        "first_name": first_name,
        "last_name": last_name,
        "phone": u.phone,
        "email": u.email,
        "role": u.role,
        "preferred_lang": u.preferred_lang,
        "preferred_language": u.preferred_lang,
        "avatar_url": u.avatar_url,
        "whatsapp_phone": u.whatsapp_phone or u.phone,
        "address": u.address or "",
        "aadhaar_no": u.aadhaar_no or "",
        "pan_no": u.pan_no or "",
        "declaration_accepted": bool(u.declaration_accepted),
        "signature_text": u.signature_text or "",
        "signature_url": u.signature_url,
        "is_active": u.is_active,
        "created_at": u.created_at.isoformat() if u.created_at else None,
    }


def serialize_group(g: BisiGroup, current_cycle: int = 0, total_collected: Decimal = Decimal("0")) -> dict:
    end_date = add_cycle_interval(g.start_date, g.frequency, max(0, g.total_slots - 1))
    pool = float(g.installment_amount) * g.total_slots
    return {
        "id": str(g.id),
        "name": g.name,
        "description": g.description,
        "installment_amount": float(g.installment_amount),
        "frequency": g.frequency,
        "total_slots": g.total_slots,
        "total_pool": pool,
        "start_date": g.start_date.isoformat(),
        "end_date": end_date.isoformat(),
        "due_day": g.start_date.day,
        "grace_period_days": g.grace_period_days,
        "late_fee_amount": float(g.late_fee_amount),
        "commission_percent": float(g.commission_percent),
        "whatsapp_group_link": g.whatsapp_group_link,
        "status": g.status,
        "current_cycle": current_cycle,
        "total_collected": float(total_collected),
        "created_by": str(g.created_by) if g.created_by else None,
        "created_at": g.created_at.isoformat() if g.created_at else None,
    }
