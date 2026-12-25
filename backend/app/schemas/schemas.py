from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.models.entities import (
    CycleStatus,
    DrawMethod,
    GroupStatus,
    NotificationChannel,
    NotificationType,
    PaymentMethod,
    PaymentStatus,
    PayoutStatus,
    UserRole,
)


class ORMBase(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---------------------------------------------------------------------------
# Auth & Users
# ---------------------------------------------------------------------------
class UserCreate(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    phone: str = Field(..., min_length=8, max_length=20)
    email: EmailStr | None = None
    password: str = Field(..., min_length=6, max_length=128)
    role: UserRole = UserRole.MEMBER
    preferred_language: str = Field(default="en", pattern="^(en|mr|hi)$")


class UserUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    email: EmailStr | None = None
    preferred_language: str | None = Field(default=None, pattern="^(en|mr|hi)$")
    is_active: bool | None = None


class UserResponse(ORMBase):
    id: UUID
    full_name: str
    phone: str
    email: str | None = None
    role: UserRole
    preferred_language: str
    is_active: bool
    created_at: datetime


class LoginRequest(BaseModel):
    phone: str
    password: str


class RefreshTokenRequest(BaseModel):
    refresh_token: str


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: UserResponse


# ---------------------------------------------------------------------------
# Groups & Slots
# ---------------------------------------------------------------------------
class BisiGroupCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=150)
    description: str | None = None
    total_members: int = Field(..., ge=2, le=100)
    contribution_amount: Decimal = Field(..., gt=0)
    commission_percent: Decimal = Field(default=Decimal("0.00"), ge=0, le=20)
    frequency: str = Field(default="MONTHLY")
    start_date: date
    due_day: int = Field(default=5, ge=1, le=28)
    grace_period_days: int = Field(default=3, ge=0, le=15)
    late_fee_amount: Decimal = Field(default=Decimal("0.00"), ge=0)
    auto_create_cycles: bool = True


class BisiGroupUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=150)
    description: str | None = None
    commission_percent: Decimal | None = Field(default=None, ge=0, le=20)
    due_day: int | None = Field(default=None, ge=1, le=28)
    grace_period_days: int | None = Field(default=None, ge=0, le=15)
    late_fee_amount: Decimal | None = Field(default=None, ge=0)
    status: GroupStatus | None = None


class BisiGroupResponse(ORMBase):
    id: UUID
    name: str
    description: str | None = None
    organizer_id: UUID
    total_members: int
    contribution_amount: Decimal
    commission_percent: Decimal
    frequency: str
    start_date: date
    due_day: int
    grace_period_days: int
    late_fee_amount: Decimal
    status: GroupStatus
    created_at: datetime


class BisiSlotCreate(BaseModel):
    group_id: UUID
    member_id: UUID
    slot_number: int = Field(..., ge=1)


class SlotTransferCreate(BaseModel):
    to_member_id: UUID
    reason: str | None = None


class BisiSlotResponse(ORMBase):
    id: UUID
    group_id: UUID
    member_id: UUID
    slot_number: int
    has_won: bool
    won_cycle_number: int | None = None
    is_active: bool
    member_name: str | None = None
    created_at: datetime


class SlotTransferResponse(ORMBase):
    id: UUID
    slot_id: UUID
    from_member_id: UUID
    to_member_id: UUID
    reason: str | None = None
    transferred_by: UUID
    transferred_at: datetime


# ---------------------------------------------------------------------------
# Cycles
# ---------------------------------------------------------------------------
class CycleCreate(BaseModel):
    group_id: UUID
    cycle_number: int = Field(..., ge=1)
    due_date: date
    pool_amount: Decimal | None = None
    notes: str | None = None


class CycleUpdate(BaseModel):
    due_date: date | None = None
    status: CycleStatus | None = None
    notes: str | None = None


class CycleResponse(ORMBase):
    id: UUID
    group_id: UUID
    cycle_number: int
    due_date: date
    pool_amount: Decimal
    status: CycleStatus
    notes: str | None = None
    created_at: datetime


# ---------------------------------------------------------------------------
# Payments
# ---------------------------------------------------------------------------
class PaymentCreate(BaseModel):
    cycle_id: UUID
    slot_id: UUID
    amount: Decimal = Field(..., gt=0)
    late_fee: Decimal = Field(default=Decimal("0.00"), ge=0)
    method: PaymentMethod = PaymentMethod.UPI
    status: PaymentStatus = PaymentStatus.PAID
    reference_no: str | None = None
    notes: str | None = None


class PaymentUpdate(BaseModel):
    amount: Decimal | None = Field(default=None, gt=0)
    late_fee: Decimal | None = Field(default=None, ge=0)
    method: PaymentMethod | None = None
    status: PaymentStatus | None = None
    reference_no: str | None = None
    notes: str | None = None


class PaymentResponse(ORMBase):
    id: UUID
    cycle_id: UUID
    slot_id: UUID
    member_id: UUID
    amount: Decimal
    late_fee: Decimal
    method: PaymentMethod
    status: PaymentStatus
    reference_no: str | None = None
    paid_at: datetime | None = None
    recorded_by: UUID
    notes: str | None = None
    whatsapp_group_message: str | None = None
    created_at: datetime


# ---------------------------------------------------------------------------
# Lucky Draws
# ---------------------------------------------------------------------------
class LuckyDrawExecute(BaseModel):
    cycle_id: UUID
    method: DrawMethod = DrawMethod.IN_APP_RANDOM
    manual_winning_slot_id: UUID | None = None
    notes: str | None = None


class LuckyDrawResponse(ORMBase):
    id: UUID
    cycle_id: UUID
    winning_slot_id: UUID
    winning_member_id: UUID
    method: DrawMethod
    eligible_slot_ids: list[str]
    seed_hash: str | None = None
    drawn_by: UUID
    drawn_at: datetime
    notes: str | None = None
    whatsapp_group_message: str | None = None


# ---------------------------------------------------------------------------
# Payouts
# ---------------------------------------------------------------------------
class PayoutCreate(BaseModel):
    cycle_id: UUID
    winner_slot_id: UUID
    cash_amount: Decimal = Field(default=Decimal("0.00"), ge=0)
    upi_amount: Decimal = Field(default=Decimal("0.00"), ge=0)
    bank_amount: Decimal = Field(default=Decimal("0.00"), ge=0)
    commission_amount: Decimal | None = Field(default=None, ge=0)
    reference_no: str | None = None
    notes: str | None = None


class PayoutUpdate(BaseModel):
    cash_amount: Decimal | None = Field(default=None, ge=0)
    upi_amount: Decimal | None = Field(default=None, ge=0)
    bank_amount: Decimal | None = Field(default=None, ge=0)
    reference_no: str | None = None
    status: PayoutStatus | None = None
    notes: str | None = None


class PayoutResponse(ORMBase):
    id: UUID
    cycle_id: UUID
    winner_slot_id: UUID
    winner_member_id: UUID
    total_amount: Decimal
    commission_amount: Decimal
    net_payout_amount: Decimal
    cash_amount: Decimal
    upi_amount: Decimal
    bank_amount: Decimal
    reference_no: str | None = None
    status: PayoutStatus
    paid_by: UUID
    paid_at: datetime
    notes: str | None = None


# ---------------------------------------------------------------------------
# Notifications & Templates & Push Subscriptions
# ---------------------------------------------------------------------------
class NotificationCreate(BaseModel):
    user_id: UUID
    group_id: UUID | None = None
    cycle_id: UUID | None = None
    title: str
    message: str
    notification_type: NotificationType = NotificationType.GENERAL
    channel: NotificationChannel = NotificationChannel.IN_APP


class NotificationResponse(ORMBase):
    id: UUID
    user_id: UUID
    group_id: UUID | None = None
    cycle_id: UUID | None = None
    title: str
    message: str
    whatsapp_text: str | None = None
    notification_type: NotificationType
    channel: NotificationChannel
    is_read: bool
    sent_at: datetime


class NotificationTemplateCreate(BaseModel):
    code: str = Field(..., min_length=2, max_length=80)
    language: str = Field(default="en", pattern="^(en|mr|hi)$")
    title: str
    body: str
    is_active: bool = True


class NotificationTemplateUpdate(BaseModel):
    title: str | None = None
    body: str | None = None
    is_active: bool | None = None


class NotificationTemplateResponse(ORMBase):
    id: UUID
    code: str
    language: str
    title: str
    body: str
    is_active: bool
    created_at: datetime


class PushSubscriptionCreate(BaseModel):
    endpoint: str
    p256dh: str
    auth: str


class PushSubscriptionResponse(ORMBase):
    id: UUID
    user_id: UUID
    endpoint: str
    is_active: bool
    created_at: datetime


# ---------------------------------------------------------------------------
# Audit Logs & Dashboard & Reports
# ---------------------------------------------------------------------------
class AuditLogResponse(ORMBase):
    id: UUID
    actor_id: UUID | None = None
    action: str
    entity_type: str
    entity_id: str | None = None
    details: dict[str, Any]
    created_at: datetime


class DashboardSummary(BaseModel):
    total_groups: int
    active_groups: int
    total_members: int
    total_collected: Decimal
    total_paid_out: Decimal
    pending_cycles: int
    unread_notifications: int


class GroupStatementRow(BaseModel):
    cycle_number: int
    due_date: date
    slot_number: int
    member_name: str
    payment_status: str
    amount_paid: Decimal
    late_fee: Decimal
    method: str | None = None
    paid_at: datetime | None = None


class GroupStatementResponse(BaseModel):
    group_id: UUID
    group_name: str
    total_collected: Decimal
    total_pending: Decimal
    rows: list[GroupStatementRow]
