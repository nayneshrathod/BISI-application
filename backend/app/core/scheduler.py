from __future__ import annotations

import logging
from datetime import date, timedelta

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.core.config import settings
from app.core.database import AsyncSessionLocal
from app.models.entities import (
    BisiGroup,
    BisiSlot,
    Cycle,
    CycleStatus,
    NotificationChannel,
    NotificationType,
    Payment,
    PaymentStatus,
)
from app.services.notification_service import notification_service

logger = logging.getLogger(__name__)

scheduler = AsyncIOScheduler(timezone=settings.SCHEDULER_TIMEZONE)


async def _send_cycle_reminders(days_before: int) -> None:
    """Send pre-due reminders for unpaid slots in cycles due in `days_before` days."""
    target_date = date.today() + timedelta(days=days_before)
    notif_type = (
        NotificationType.REMINDER_4D if days_before == 4 else NotificationType.REMINDER_2D
    )

    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(Cycle)
            .where(
                Cycle.due_date == target_date,
                Cycle.status.in_([CycleStatus.PENDING, CycleStatus.ACTIVE]),
            )
            .options(selectinload(Cycle.group))
        )
        cycles = result.scalars().all()

        for cycle in cycles:
            slots_res = await db.execute(
                select(BisiSlot)
                .where(BisiSlot.group_id == cycle.group_id, BisiSlot.is_active.is_(True))
                .options(selectinload(BisiSlot.member))
            )
            slots = slots_res.scalars().all()

            paid_res = await db.execute(
                select(Payment.slot_id).where(
                    Payment.cycle_id == cycle.id,
                    Payment.status == PaymentStatus.PAID,
                )
            )
            paid_slot_ids = set(paid_res.scalars().all())

            for slot in slots:
                if slot.id in paid_slot_ids:
                    continue
                member_name = slot.member.full_name if slot.member else f"Slot #{slot.slot_number}"
                lang = slot.member.preferred_language if slot.member else "en"
                message = notification_service.format_reminder_message(
                    member_name=member_name,
                    group_name=cycle.group.name,
                    cycle_number=cycle.cycle_number,
                    amount=float(cycle.group.contribution_amount),
                    due_date=cycle.due_date.isoformat(),
                    days_before=days_before,
                    language=lang,
                )
                await notification_service.create_notification(
                    db=db,
                    user_id=slot.member_id,
                    group_id=cycle.group_id,
                    cycle_id=cycle.id,
                    title=f"BISI Reminder ({days_before}d left) — Cycle #{cycle.cycle_number}",
                    message=message,
                    notification_type=notif_type,
                    channel=NotificationChannel.IN_APP,
                )
        await db.commit()
    logger.info("Completed %d-day pre-due reminder job for %s", days_before, target_date)


async def send_4day_reminders() -> None:
    await _send_cycle_reminders(days_before=4)


async def send_2day_reminders() -> None:
    await _send_cycle_reminders(days_before=2)


async def send_overdue_alerts() -> None:
    """Send overdue / late alerts for unpaid slots past due_date + grace_period_days."""
    today = date.today()

    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(Cycle)
            .join(BisiGroup, Cycle.group_id == BisiGroup.id)
            .where(Cycle.status.in_([CycleStatus.PENDING, CycleStatus.ACTIVE]))
            .options(selectinload(Cycle.group))
        )
        cycles = result.scalars().all()

        for cycle in cycles:
            grace_days = cycle.group.grace_period_days if cycle.group else 0
            overdue_date = cycle.due_date + timedelta(days=grace_days)
            if today <= overdue_date:
                continue

            slots_res = await db.execute(
                select(BisiSlot)
                .where(BisiSlot.group_id == cycle.group_id, BisiSlot.is_active.is_(True))
                .options(selectinload(BisiSlot.member))
            )
            slots = slots_res.scalars().all()

            paid_res = await db.execute(
                select(Payment.slot_id).where(
                    Payment.cycle_id == cycle.id,
                    Payment.status == PaymentStatus.PAID,
                )
            )
            paid_slot_ids = set(paid_res.scalars().all())

            for slot in slots:
                if slot.id in paid_slot_ids:
                    continue
                member_name = slot.member.full_name if slot.member else f"Slot #{slot.slot_number}"
                lang = slot.member.preferred_language if slot.member else "en"
                days_late = (today - cycle.due_date).days
                message = notification_service.format_overdue_message(
                    member_name=member_name,
                    group_name=cycle.group.name,
                    cycle_number=cycle.cycle_number,
                    amount=float(cycle.group.contribution_amount),
                    due_date=cycle.due_date.isoformat(),
                    days_late=days_late,
                    language=lang,
                )
                await notification_service.create_notification(
                    db=db,
                    user_id=slot.member_id,
                    group_id=cycle.group_id,
                    cycle_id=cycle.id,
                    title=f"Overdue Alert — Cycle #{cycle.cycle_number}",
                    message=message,
                    notification_type=NotificationType.OVERDUE,
                    channel=NotificationChannel.IN_APP,
                )
        await db.commit()
    logger.info("Completed overdue alert job for %s", today)


def start_scheduler() -> None:
    if not settings.SCHEDULER_ENABLED:
        logger.info("Scheduler disabled via settings")
        return

    trigger = CronTrigger(
        hour=settings.REMINDER_HOUR,
        minute=settings.REMINDER_MINUTE,
        timezone=settings.SCHEDULER_TIMEZONE,
    )
    scheduler.add_job(
        send_4day_reminders,
        trigger=trigger,
        id="bisi_4day_reminders",
        replace_existing=True,
    )
    scheduler.add_job(
        send_2day_reminders,
        trigger=trigger,
        id="bisi_2day_reminders",
        replace_existing=True,
    )
    scheduler.add_job(
        send_overdue_alerts,
        trigger=trigger,
        id="bisi_overdue_alerts",
        replace_existing=True,
    )
    if not scheduler.running:
        scheduler.start()
    logger.info("APScheduler started with daily BISI reminder & overdue jobs")


def shutdown_scheduler() -> None:
    if scheduler.running:
        scheduler.shutdown(wait=False)
        logger.info("APScheduler shut down")
