from __future__ import annotations

import logging
from datetime import date, timedelta

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.core.config import settings
from app.core.database import AsyncSessionLocal
from app.models.entities import BisiGroup, BisiSlot, Cycle, Notification, Payment

logger = logging.getLogger(__name__)

scheduler = AsyncIOScheduler(timezone=settings.SCHEDULER_TIMEZONE)


async def run_reminder_cycle(
    days_list: tuple[int, ...] = (4, 2),
    include_overdue: bool = True,
) -> int:
    """Create pre-due reminders for unpaid slots due in `days_list` days and overdue alerts after due_date + grace."""
    today = date.today()
    created = 0
    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(Cycle)
            .join(BisiGroup, Cycle.group_id == BisiGroup.id)
            .where(Cycle.status.in_(["UPCOMING", "OPEN", "PARTIAL"]))
            .options(selectinload(Cycle.group))
        )
        cycles = result.scalars().all()

        for cycle in cycles:
            if not cycle.group:
                continue
            slots_res = await db.execute(
                select(BisiSlot)
                .where(BisiSlot.group_id == cycle.group_id, BisiSlot.status == "ACTIVE")
                .options(selectinload(BisiSlot.member))
            )
            slots = slots_res.scalars().all()
            paid_res = await db.execute(
                select(Payment.slot_id).where(
                    Payment.cycle_id == cycle.id, Payment.status == "PAID"
                )
            )
            paid_ids = set(paid_res.scalars().all())

            days_diff = (cycle.due_date - today).days
            grace_end = cycle.due_date + timedelta(days=cycle.group.grace_period_days)

            event_type: str | None = None
            title = ""
            body_suffix = ""
            if days_list and days_diff in days_list:
                event_type = "PAYMENT_REMINDER"
                title = f"Payment Reminder ({days_diff}d left) — Cycle #{cycle.cycle_number}"
                body_suffix = f"is due on {cycle.due_date.isoformat()} ({days_diff} days left)."
            elif include_overdue and today > grace_end:
                days_late = (today - cycle.due_date).days
                event_type = "PAYMENT_OVERDUE"
                title = f"Overdue Alert — Cycle #{cycle.cycle_number}"
                body_suffix = f"is overdue by {days_late} day(s) (due {cycle.due_date.isoformat()})."

            if not event_type:
                continue

            for slot in slots:
                if slot.id in paid_ids:
                    continue
                msg = (
                    f"Hi {slot.display_name}, your installment of "
                    f"₹{float(cycle.group.installment_amount):,.0f} for "
                    f"{cycle.group.name} (Cycle #{cycle.cycle_number}) {body_suffix}"
                )
                db.add(
                    Notification(
                        user_id=slot.member_id,
                        group_id=cycle.group_id,
                        title=title,
                        message=msg,
                        channel="IN_APP",
                        event_type=event_type,
                        is_read=False,
                    )
                )
                created += 1

        await db.commit()
    logger.info("Scheduler run complete: %d notifications created on %s", created, today)
    return created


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
        run_reminder_cycle,
        trigger=trigger,
        id="bisi_daily_reminders",
        replace_existing=True,
    )
    if not scheduler.running:
        scheduler.start()
    logger.info("APScheduler started (daily reminders at %02d:%02d %s)", settings.REMINDER_HOUR, settings.REMINDER_MINUTE, settings.SCHEDULER_TIMEZONE)


def shutdown_scheduler() -> None:
    if scheduler.running:
        scheduler.shutdown(wait=False)
        logger.info("APScheduler shut down")
