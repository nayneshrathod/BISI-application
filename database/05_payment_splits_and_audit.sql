-- ============================================================================
-- BISI Manager — Payment Splits & Full Audit Trail
-- 05_payment_splits_and_audit.sql
-- Stores EVERY individual Cash / UPI / Bank Transfer entry per member/cycle
-- with its own amount, date, UTR/reference, and automatic audit_logs trigger.
-- ============================================================================

CREATE TABLE IF NOT EXISTS payment_splits (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_id      UUID REFERENCES payments (id) ON DELETE CASCADE,
    cycle_id        UUID NOT NULL REFERENCES cycles (id) ON DELETE CASCADE,
    slot_id         UUID NOT NULL REFERENCES bisi_slots (id) ON DELETE CASCADE,
    member_id       UUID NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    payment_mode    VARCHAR(20) NOT NULL
                    CHECK (payment_mode IN ('UPI', 'CASH', 'BANK_TRANSFER')),
    amount          NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
    paid_date       DATE NOT NULL DEFAULT CURRENT_DATE,
    utr_reference   VARCHAR(120),
    notes           TEXT,
    recorded_by     UUID REFERENCES users (id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payment_splits_payment_id ON payment_splits (payment_id);
CREATE INDEX IF NOT EXISTS idx_payment_splits_cycle_slot ON payment_splits (cycle_id, slot_id);
CREATE INDEX IF NOT EXISTS idx_payment_splits_member_id  ON payment_splits (member_id);
CREATE INDEX IF NOT EXISTS idx_payment_splits_paid_date  ON payment_splits (paid_date);

-- Auto-log every INSERT / UPDATE / DELETE on payment_splits into audit_logs
CREATE OR REPLACE FUNCTION fn_audit_payment_splits()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        INSERT INTO audit_logs (entity_type, entity_id, action, old_values, new_values, performed_by)
        VALUES ('PAYMENT_SPLIT', NEW.id, 'INSERT', NULL, to_jsonb(NEW), NEW.recorded_by);
        RETURN NEW;
    ELSIF TG_OP = 'UPDATE' THEN
        INSERT INTO audit_logs (entity_type, entity_id, action, old_values, new_values, performed_by)
        VALUES ('PAYMENT_SPLIT', NEW.id, 'UPDATE', to_jsonb(OLD), to_jsonb(NEW), NEW.recorded_by);
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO audit_logs (entity_type, entity_id, action, old_values, new_values, performed_by)
        VALUES ('PAYMENT_SPLIT', OLD.id, 'DELETE', to_jsonb(OLD), NULL, OLD.recorded_by);
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_payment_splits ON payment_splits;
CREATE TRIGGER trg_audit_payment_splits
    AFTER INSERT OR UPDATE OR DELETE ON payment_splits
    FOR EACH ROW
    EXECUTE FUNCTION fn_audit_payment_splits();
