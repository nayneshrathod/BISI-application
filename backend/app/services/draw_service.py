from __future__ import annotations

import hashlib
import secrets
from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.entities import (
    AuditLog,
    BisiSlot,
    Cycle,
    CycleStatus,
    DrawMethod,
    LuckyDraw,
    NotificationChannel,
    NotificationType,
    User,
)
from app.schemas.schemas import LuckyDrawExecute, LuckyDrawResponse
from app.services.notification_service import notification_service


async def execute_lucky_draw(
    db: AsyncSession, payload: LuckyDrawExecute, actor: User
) -> LuckyDrawResponse:
    cycle_res = await db.execute(
        select(Cycle)
        .where(Cycle.id == payload.cycle_id)
        .options(selectinload(Cycle.group), selectinload(Cycle.lucky_draw))
    )
    cycle = cycle_res.scalar_one_or_none()
    if not cycle:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Cycle not found")
    if cycle.lucky_draw is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A lucky draw has already been executed for this cycle",
        )

    eligible_res = await db.execute(
        select(BisiSlot)
        .where(
            BisiSlot.group_id == cycle.group_id,
            BisiSlot.is_active.is_(True),
            BisiSlot.has_won.is_(False),
        )
        .options(selectinload(BisiSlot.member))
    )
    eligible_slots = list(eligible_res.scalars().all())
    if not eligible_slots:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No eligible non-winning slots remain in this group",
        )

    eligible_ids = [str(s.id) for s in eligible_slots]
    seed_hash: str | None = None

    if payload.method == DrawMethod.IN_APP_RANDOM:
        winning_slot = secrets.choice(eligible_slots)
        entropy = f"{cycle.id}:{','.join(sorted(eligible_ids))}:{winning_slot.id}:{secrets.token_hex(16)}"
        seed_hash = hashlib.sha256(entropy.encode("utf-8")).hexdigest()
    else:
        if not payload.manual_winning_slot_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="manual_winning_slot_id is required for MANUAL_OFFLINE draw",
            )
        winning_slot = next(
            (s for s in eligible_slots if s.id == payload.manual_winning_slot_id),
            None,
        )
        if not winning_slot:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Selected slot is not eligible (already won or not in group)",
            )

    winning_slot.has_won = True
    winning_slot.won_cycle_number = cycle.cycle_number
    cycle.status = CycleStatus.DRAWN

    draw = LuckyDraw(
        cycle_id=cycle.id,
        winning_slot_id=winning_slot.id,
        winning_member_id=winning_slot.member_id,
        method=payload.method,
        eligible_slot_ids=eligible_ids,
        seed_hash=seed_hash,
        drawn_by=actor.id,
        drawn_at=datetime.now(timezone.utc),
        notes=payload.notes,
    )
    db.add(draw)
    await db.flush()

    db.add(
        AuditLog(
            actor_id=actor.id,
            action="LUCKY_DRAW_EXECUTED",
            entity_type="LuckyDraw",
            entity_id=str(draw.id),
            details={
                "cycle_id": str(cycle.id),
                "cycle_number": cycle.cycle_number,
                "method": payload.method.value,
                "winning_slot_id": str(winning_slot.id),
                "winning_member_id": str(winning_slot.member_id),
                "eligible_count": len(eligible_ids),
                "seed_hash": seed_hash,
            },
        )
    )

    winner_name = (
        winning_slot.member.full_name
        if winning_slot.member
        else f"Slot #{winning_slot.slot_number}"
    )
    wa_msg = notification_service.format_draw_result_message(
        winner_name=winner_name,
        slot_number=winning_slot.slot_number,
        group_name=cycle.group.name,
        cycle_number=cycle.cycle_number,
        method=payload.method.value,
        language=winning_slot.member.preferred_language if winning_slot.member else "en",
    )

    await notification_service.create_notification(
        db=db,
        user_id=winning_slot.member_id,
        group_id=cycle.group_id,
        cycle_id=cycle.id,
        title=f"Lucky Draw Winner — Cycle #{cycle.cycle_number}",
        message=wa_msg,
        whatsapp_text=wa_msg,
        notification_type=NotificationType.DRAW_RESULT,
        channel=NotificationChannel.IN_APP,
    )
    await db.flush()

    response = LuckyDrawResponse.model_validate(draw)
    response.whatsapp_group_message = wa_msg
    return response
