from __future__ import annotations

import logging
from typing import Any
from uuid import UUID

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.entities import (
    Notification,
    NotificationChannel,
    NotificationType,
    PushSubscription,
)

logger = logging.getLogger(__name__)


class NotificationService:
    """Handles in-app notifications, zero-cost Marathi/Hindi/English WhatsApp
    formatted messages, pluggable WhatsApp Cloud API delivery, and Web Push stub.
    """

    def format_payment_group_message(
        self,
        member_name: str,
        amount: float,
        method: str,
        cycle_number: int,
        collected_count: int,
        total_slots: int,
    ) -> str:
        amt_str = f"{amount:,.0f}" if float(amount).is_integer() else f"{amount:,.2f}"
        return (
            f"{member_name} paid ₹{amt_str} via {method} "
            f"for Cycle #{cycle_number} | Collected: {collected_count}/{total_slots}"
        )

    def format_reminder_message(
        self,
        member_name: str,
        group_name: str,
        cycle_number: int,
        amount: float,
        due_date: str,
        days_before: int,
        language: str = "en",
    ) -> str:
        amt_str = f"{amount:,.0f}" if float(amount).is_integer() else f"{amount:,.2f}"
        if language == "mr":
            return (
                f"नमस्कार {member_name}, {group_name} (सायकल #{cycle_number}) साठी "
                f"₹{amt_str} ची रक्कम {due_date} पर्यंत भरणे बाकी आहे. "
                f"({days_before} दिवस बाकी आहेत.) कृपया वेळेवर भरा."
            )
        if language == "hi":
            return (
                f"नमस्ते {member_name}, {group_name} (साइकिल #{cycle_number}) के लिए "
                f"₹{amt_str} का भुगतान {due_date} तक बाकी है। "
                f"({days_before} दिन शेष हैं।) कृपया समय पर भुगतान करें।"
            )
        return (
            f"Hello {member_name}, your BISI contribution of ₹{amt_str} for "
            f"{group_name} (Cycle #{cycle_number}) is due on {due_date} "
            f"({days_before} days remaining). Please pay on time."
        )

    def format_overdue_message(
        self,
        member_name: str,
        group_name: str,
        cycle_number: int,
        amount: float,
        due_date: str,
        days_late: int,
        language: str = "en",
    ) -> str:
        amt_str = f"{amount:,.0f}" if float(amount).is_integer() else f"{amount:,.2f}"
        if language == "mr":
            return (
                f"स्मरणपत्र: {member_name}, {group_name} (सायकल #{cycle_number}) चे "
                f"₹{amt_str} देय दिनांक {due_date} नंतर {days_late} दिवस उशीर झाले आहेत. "
                f"कृपया त्वरित भरा."
            )
        if language == "hi":
            return (
                f"अनुस्मारक: {member_name}, {group_name} (साइकिल #{cycle_number}) का "
                f"₹{amt_str} देय तिथि {due_date} के बाद {days_late} दिन विलंबित है। "
                f"कृपया तुरंत भुगतान करें।"
            )
        return (
            f"Overdue Alert: {member_name}, your ₹{amt_str} contribution for "
            f"{group_name} (Cycle #{cycle_number}) due on {due_date} is {days_late} "
            f"days overdue. Please clear it immediately."
        )

    def format_draw_result_message(
        self,
        winner_name: str,
        slot_number: int,
        group_name: str,
        cycle_number: int,
        method: str,
        language: str = "en",
    ) -> str:
        if language == "mr":
            return (
                f"अभिनंदन! {group_name} सायकल #{cycle_number} च्या लकी ड्रॉमध्ये "
                f"{winner_name} (स्लॉट #{slot_number}) विजयी झाले आहेत. पद्धत: {method}"
            )
        if language == "hi":
            return (
                f"बधाई हो! {group_name} साइकिल #{cycle_number} के लकी ड्रा में "
                f"{winner_name} (स्लॉट #{slot_number}) विजेता रहे हैं। तरीका: {method}"
            )
        return (
            f"Lucky Draw Result — {group_name} Cycle #{cycle_number}: "
            f"Winner is {winner_name} (Slot #{slot_number}) | Method: {method}"
        )

    async def send_whatsapp_cloud_message(
        self, to_phone: str, text: str
    ) -> dict[str, Any]:
        """Pluggable WhatsApp Cloud API adapter. Gracefully no-ops in zero-cost mode."""
        if not settings.WHATSAPP_PHONE_NUMBER_ID or not settings.WHATSAPP_ACCESS_TOKEN:
            logger.info("WhatsApp Cloud API not configured; using zero-cost formatted text.")
            return {"sent": False, "mode": "zero_cost_formatted", "text": text}

        url = f"{settings.WHATSAPP_API_URL}/{settings.WHATSAPP_PHONE_NUMBER_ID}/messages"
        headers = {
            "Authorization": f"Bearer {settings.WHATSAPP_ACCESS_TOKEN}",
            "Content-Type": "application/json",
        }
        payload = {
            "messaging_product": "whatsapp",
            "to": to_phone,
            "type": "text",
            "text": {"body": text},
        }
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(url, json=payload, headers=headers)
                resp.raise_for_status()
                return {"sent": True, "mode": "cloud_api", "response": resp.json()}
        except httpx.HTTPError as exc:
            logger.warning("WhatsApp Cloud API send failed: %s", exc)
            return {"sent": False, "mode": "cloud_api_error", "error": str(exc)}

    async def send_web_push_stub(
        self, db: AsyncSession, user_id: UUID, title: str, body: str
    ) -> int:
        """Web Push stub — counts active subscriptions and logs delivery."""
        result = await db.execute(
            select(PushSubscription).where(
                PushSubscription.user_id == user_id,
                PushSubscription.is_active.is_(True),
            )
        )
        subs = result.scalars().all()
        if subs:
            logger.info(
                "Web Push stub: would deliver '%s' (%s) to %d subscription(s) for user %s",
                title,
                body,
                len(subs),
                user_id,
            )
        return len(subs)

    async def create_notification(
        self,
        db: AsyncSession,
        user_id: UUID,
        title: str,
        message: str,
        notification_type: NotificationType = NotificationType.GENERAL,
        channel: NotificationChannel = NotificationChannel.IN_APP,
        group_id: UUID | None = None,
        cycle_id: UUID | None = None,
        whatsapp_text: str | None = None,
    ) -> Notification:
        notification = Notification(
            user_id=user_id,
            group_id=group_id,
            cycle_id=cycle_id,
            title=title,
            message=message,
            whatsapp_text=whatsapp_text or message,
            notification_type=notification_type,
            channel=channel,
        )
        db.add(notification)
        await db.flush()
        return notification


notification_service = NotificationService()
