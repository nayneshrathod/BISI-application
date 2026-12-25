# BISI Management Platform — Backend API

Production-grade FastAPI (Python 3.12+) + SQLAlchemy 2.0 (async) + Alembic + Pydantic v2 + APScheduler backend for managing BISI (Chit/Rotating Savings) groups.

## Key Features
- **Auth & RBAC**: JWT access + refresh tokens, bcrypt password hashing. `ADMIN` (Organizer) has full CRUD; `MEMBER` is read-only for their own groups, ledger, draws, payouts, and notifications.
- **Core Domain**: `User`, `BisiGroup`, `BisiSlot`, `SlotTransfer`, `Cycle`, `Payment`, `LuckyDraw`, `Payout`, `Notification`, `NotificationTemplate`, `AuditLog`, `PushSubscription`.
- **Instant Payment Alerts**: Creating/updating a payment triggers an instant notification and generates a WhatsApp group summary (`"X paid ₹Y via UPI for Cycle #Z | Collected: A/B"`).
- **Cryptographically Fair Lucky Draw**: `IN_APP_RANDOM` uses `secrets.choice` strictly from non-winning active slots and logs the draw in `AuditLog`. Also supports `MANUAL_OFFLINE`.
- **Split Payouts**: Supports Cash / UPI / Bank transfer breakdown with validation against the cycle pool.
- **Automated Reminders**: APScheduler runs daily jobs for 4-day & 2-day pre-due reminders and overdue/late alerts after `due_date + grace_period_days`.
- **Multi-Language Templates**: Zero-cost formatted WhatsApp templates in English, Marathi, and Hindi, plus a pluggable WhatsApp Cloud API adapter and Web Push stub.
- **Reports**: CSV and JSON statements for groups, cycles, and member ledgers.

## Quick Start
```bash
python -m venv .venv
source .venv/bin/activate  # or .venv\Scripts\activate on Windows
pip install -r requirements.txt
cp .env.example .env
alembic upgrade head
uvicorn app.main:app --reload
```
