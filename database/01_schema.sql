-- ============================================================================
-- BISI (Chit Fund / Rotating Savings & Lucky Draw) Management Platform
-- 01_schema.sql — Core PostgreSQL Schema
-- ============================================================================

-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. USERS
-- ============================================================================
CREATE TABLE IF NOT EXISTS users (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name       VARCHAR(150) NOT NULL,
    phone           VARCHAR(20) NOT NULL UNIQUE,
    email           VARCHAR(180) UNIQUE,
    password_hash   TEXT NOT NULL,
    role            VARCHAR(20) NOT NULL DEFAULT 'MEMBER'
                    CHECK (role IN ('ADMIN', 'MEMBER')),
    preferred_lang       VARCHAR(5) NOT NULL DEFAULT 'EN'
                         CHECK (preferred_lang IN ('EN', 'HI', 'MR')),
    avatar_url           TEXT,
    whatsapp_phone       VARCHAR(20),
    address              TEXT,
    aadhaar_no           VARCHAR(20),
    pan_no               VARCHAR(20),
    declaration_accepted BOOLEAN NOT NULL DEFAULT FALSE,
    signature_text       VARCHAR(150),
    signature_url        TEXT,
    is_active            BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_role ON users (role);
CREATE INDEX IF NOT EXISTS idx_users_is_active ON users (is_active);

-- ============================================================================
-- 2. BISI GROUPS
-- ============================================================================
CREATE TABLE IF NOT EXISTS bisi_groups (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name                VARCHAR(150) NOT NULL,
    description         TEXT,
    installment_amount  NUMERIC(12, 2) NOT NULL CHECK (installment_amount > 0),
    frequency           VARCHAR(20) NOT NULL
                        CHECK (frequency IN ('WEEKLY', 'BIWEEKLY', 'MONTHLY')),
    total_slots         INTEGER NOT NULL CHECK (total_slots >= 2),
    start_date          DATE NOT NULL,
    grace_period_days   INTEGER NOT NULL DEFAULT 3 CHECK (grace_period_days >= 0),
    late_fee_amount     NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (late_fee_amount >= 0),
    commission_percent  NUMERIC(5, 2) NOT NULL DEFAULT 0.00
                        CHECK (commission_percent >= 0 AND commission_percent <= 100),
    whatsapp_group_link TEXT,
    status              VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'
                        CHECK (status IN ('DRAFT', 'ACTIVE', 'COMPLETED', 'ARCHIVED')),
    created_by          UUID REFERENCES users (id) ON DELETE SET NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bisi_groups_status ON bisi_groups (status);
CREATE INDEX IF NOT EXISTS idx_bisi_groups_created_by ON bisi_groups (created_by);

-- ============================================================================
-- 3. BISI SLOTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS bisi_slots (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id         UUID NOT NULL REFERENCES bisi_groups (id) ON DELETE CASCADE,
    slot_number      INTEGER NOT NULL CHECK (slot_number >= 1),
    member_id        UUID NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    display_name     VARCHAR(150) NOT NULL,
    has_won          BOOLEAN NOT NULL DEFAULT FALSE,
    won_cycle_number INTEGER CHECK (won_cycle_number IS NULL OR won_cycle_number >= 1),
    status           VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'
                     CHECK (status IN ('ACTIVE', 'TRANSFERRED', 'DEFAULTED', 'CLOSED')),
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (group_id, slot_number)
);

CREATE INDEX IF NOT EXISTS idx_bisi_slots_group_id ON bisi_slots (group_id);
CREATE INDEX IF NOT EXISTS idx_bisi_slots_member_id ON bisi_slots (member_id);
CREATE INDEX IF NOT EXISTS idx_bisi_slots_has_won ON bisi_slots (group_id, has_won);

-- ============================================================================
-- 4. SLOT TRANSFERS
-- ============================================================================
CREATE TABLE IF NOT EXISTS slot_transfers (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slot_id        UUID NOT NULL REFERENCES bisi_slots (id) ON DELETE CASCADE,
    from_member_id UUID NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    to_member_id   UUID NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    transfer_date  DATE NOT NULL DEFAULT CURRENT_DATE,
    reason         TEXT,
    transferred_by UUID REFERENCES users (id) ON DELETE SET NULL,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (from_member_id <> to_member_id)
);

CREATE INDEX IF NOT EXISTS idx_slot_transfers_slot_id ON slot_transfers (slot_id);
CREATE INDEX IF NOT EXISTS idx_slot_transfers_from_member ON slot_transfers (from_member_id);
CREATE INDEX IF NOT EXISTS idx_slot_transfers_to_member ON slot_transfers (to_member_id);

-- ============================================================================
-- 5. CYCLES
-- ============================================================================
CREATE TABLE IF NOT EXISTS cycles (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id        UUID NOT NULL REFERENCES bisi_groups (id) ON DELETE CASCADE,
    cycle_number    INTEGER NOT NULL CHECK (cycle_number >= 1),
    due_date        DATE NOT NULL,
    total_due       NUMERIC(14, 2) NOT NULL DEFAULT 0.00 CHECK (total_due >= 0),
    total_collected NUMERIC(14, 2) NOT NULL DEFAULT 0.00 CHECK (total_collected >= 0),
    status          VARCHAR(20) NOT NULL DEFAULT 'UPCOMING'
                    CHECK (status IN ('UPCOMING', 'OPEN', 'PARTIAL', 'COLLECTED', 'DRAW_DONE', 'CLOSED')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (group_id, cycle_number)
);

CREATE INDEX IF NOT EXISTS idx_cycles_group_id ON cycles (group_id);
CREATE INDEX IF NOT EXISTS idx_cycles_status ON cycles (status);
CREATE INDEX IF NOT EXISTS idx_cycles_due_date ON cycles (due_date);

-- ============================================================================
-- 6. PAYMENTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS payments (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cycle_id      UUID NOT NULL REFERENCES cycles (id) ON DELETE CASCADE,
    slot_id       UUID NOT NULL REFERENCES bisi_slots (id) ON DELETE RESTRICT,
    member_id     UUID NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    amount_due    NUMERIC(12, 2) NOT NULL CHECK (amount_due >= 0),
    amount_paid   NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (amount_paid >= 0),
    late_fee      NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (late_fee >= 0),
    payment_mode  VARCHAR(20)
                  CHECK (payment_mode IS NULL OR payment_mode IN ('UPI', 'CASH', 'BANK_TRANSFER')),
    utr_reference VARCHAR(100),
    receipt_url   TEXT,
    status        VARCHAR(20) NOT NULL DEFAULT 'PENDING'
                  CHECK (status IN ('PENDING', 'PARTIAL', 'PAID', 'LATE')),
    paid_at       TIMESTAMPTZ,
    recorded_by   UUID REFERENCES users (id) ON DELETE SET NULL,
    notes         TEXT,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (cycle_id, slot_id)
);

CREATE INDEX IF NOT EXISTS idx_payments_cycle_id ON payments (cycle_id);
CREATE INDEX IF NOT EXISTS idx_payments_slot_id ON payments (slot_id);
CREATE INDEX IF NOT EXISTS idx_payments_member_id ON payments (member_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments (status);

-- ============================================================================
-- 7. LUCKY DRAWS
-- ============================================================================
CREATE TABLE IF NOT EXISTS lucky_draws (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id          UUID NOT NULL REFERENCES bisi_groups (id) ON DELETE CASCADE,
    cycle_id          UUID NOT NULL UNIQUE REFERENCES cycles (id) ON DELETE CASCADE,
    winning_slot_id   UUID NOT NULL REFERENCES bisi_slots (id) ON DELETE RESTRICT,
    draw_type         VARCHAR(30) NOT NULL
                      CHECK (draw_type IN ('IN_APP_RANDOM', 'MANUAL_OFFLINE')),
    random_seed       TEXT,
    eligible_slot_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    photo_url         TEXT,
    notes             TEXT,
    drawn_by          UUID REFERENCES users (id) ON DELETE SET NULL,
    drawn_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lucky_draws_group_id ON lucky_draws (group_id);
CREATE INDEX IF NOT EXISTS idx_lucky_draws_winning_slot ON lucky_draws (winning_slot_id);

-- ============================================================================
-- 8. PAYOUTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS payouts (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id          UUID NOT NULL REFERENCES bisi_groups (id) ON DELETE CASCADE,
    cycle_id          UUID NOT NULL UNIQUE REFERENCES cycles (id) ON DELETE CASCADE,
    winning_slot_id   UUID NOT NULL REFERENCES bisi_slots (id) ON DELETE RESTRICT,
    winner_member_id  UUID NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    total_pot         NUMERIC(14, 2) NOT NULL CHECK (total_pot >= 0),
    commission_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (commission_amount >= 0),
    net_payout        NUMERIC(14, 2) NOT NULL CHECK (net_payout >= 0),
    cash_amount       NUMERIC(14, 2) NOT NULL DEFAULT 0.00 CHECK (cash_amount >= 0),
    upi_amount        NUMERIC(14, 2) NOT NULL DEFAULT 0.00 CHECK (upi_amount >= 0),
    bank_amount       NUMERIC(14, 2) NOT NULL DEFAULT 0.00 CHECK (bank_amount >= 0),
    utr_reference     VARCHAR(100),
    status            VARCHAR(20) NOT NULL DEFAULT 'PENDING'
                      CHECK (status IN ('PENDING', 'PARTIAL', 'SETTLED')),
    disbursed_at      TIMESTAMPTZ,
    recorded_by       UUID REFERENCES users (id) ON DELETE SET NULL,
    notes             TEXT,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payouts_group_id ON payouts (group_id);
CREATE INDEX IF NOT EXISTS idx_payouts_winner_member ON payouts (winner_member_id);
CREATE INDEX IF NOT EXISTS idx_payouts_status ON payouts (status);

-- ============================================================================
-- 9. NOTIFICATION TEMPLATES
-- ============================================================================
CREATE TABLE IF NOT EXISTS notification_templates (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_type    VARCHAR(50) NOT NULL,
    language      VARCHAR(5) NOT NULL CHECK (language IN ('EN', 'HI', 'MR')),
    template_body TEXT NOT NULL,
    is_active     BOOLEAN NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (event_type, language)
);

-- ============================================================================
-- 10. NOTIFICATIONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS notifications (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    group_id        UUID REFERENCES bisi_groups (id) ON DELETE SET NULL,
    title           VARCHAR(200) NOT NULL,
    message         TEXT NOT NULL,
    channel         VARCHAR(20) NOT NULL
                    CHECK (channel IN ('IN_APP', 'WHATSAPP', 'WEB_PUSH')),
    event_type      VARCHAR(50) NOT NULL,
    is_read         BOOLEAN NOT NULL DEFAULT FALSE,
    whatsapp_status VARCHAR(30)
                    CHECK (whatsapp_status IS NULL OR whatsapp_status IN ('QUEUED', 'SENT', 'DELIVERED', 'FAILED', 'READ')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications (user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_notifications_group_id ON notifications (group_id);
CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON notifications (created_at DESC);

-- ============================================================================
-- 11. AUDIT LOGS
-- ============================================================================
CREATE TABLE IF NOT EXISTS audit_logs (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entity_type  VARCHAR(50) NOT NULL,
    entity_id    UUID NOT NULL,
    action       VARCHAR(20) NOT NULL CHECK (action IN ('INSERT', 'UPDATE', 'DELETE')),
    old_values   JSONB,
    new_values   JSONB,
    performed_by UUID REFERENCES users (id) ON DELETE SET NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs (entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs (created_at DESC);

-- ============================================================================
-- 12. PUSH SUBSCRIPTIONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS push_subscriptions (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    endpoint   TEXT NOT NULL UNIQUE,
    p256dh     TEXT NOT NULL,
    auth       TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user_id ON push_subscriptions (user_id);
