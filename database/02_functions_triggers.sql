-- ============================================================================
-- BISI (Chit Fund / Rotating Savings & Lucky Draw) Management Platform
-- 02_functions_triggers.sql — Functions & Triggers
-- ============================================================================

-- ============================================================================
-- 1. AUTO-UPDATE updated_at TIMESTAMP
-- ============================================================================
CREATE OR REPLACE FUNCTION fn_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$;

DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'users',
        'bisi_groups',
        'bisi_slots',
        'cycles',
        'payments',
        'lucky_draws',
        'payouts',
        'notification_templates'
    ]
    LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON %I;', tbl, tbl);
        EXECUTE format(
            'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();',
            tbl, tbl
        );
    END LOOP;
END;
$$;

-- ============================================================================
-- 2. CYCLE TOTAL_COLLECTED & STATUS RECALCULATION ON PAYMENT CHANGE
-- ============================================================================
CREATE OR REPLACE FUNCTION fn_recalculate_cycle_totals()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_cycle_id UUID;
    v_total_collected NUMERIC(14, 2);
    v_total_due NUMERIC(14, 2);
    v_current_status VARCHAR(20);
    v_new_status VARCHAR(20);
BEGIN
    v_cycle_id := COALESCE(NEW.cycle_id, OLD.cycle_id);

    SELECT COALESCE(SUM(amount_paid), 0.00)
    INTO v_total_collected
    FROM payments
    WHERE cycle_id = v_cycle_id;

    SELECT total_due, status
    INTO v_total_due, v_current_status
    FROM cycles
    WHERE id = v_cycle_id;

    -- Do not regress cycles where draw is already done or closed
    IF v_current_status IN ('DRAW_DONE', 'CLOSED') THEN
        v_new_status := v_current_status;
    ELSIF v_total_due > 0 AND v_total_collected >= v_total_due THEN
        v_new_status := 'COLLECTED';
    ELSIF v_total_collected > 0 THEN
        v_new_status := 'PARTIAL';
    ELSE
        v_new_status := 'OPEN';
    END IF;

    UPDATE cycles
    SET total_collected = v_total_collected,
        status = v_new_status,
        updated_at = NOW()
    WHERE id = v_cycle_id;

    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_payments_recalc_cycle ON payments;
CREATE TRIGGER trg_payments_recalc_cycle
AFTER INSERT OR UPDATE OR DELETE ON payments
FOR EACH ROW
EXECUTE FUNCTION fn_recalculate_cycle_totals();

-- ============================================================================
-- 3. AUDIT LOG TRIGGER (payments, lucky_draws, payouts)
-- ============================================================================
CREATE OR REPLACE FUNCTION fn_audit_log_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_entity_id UUID;
    v_old JSONB;
    v_new JSONB;
    v_performed_by UUID;
BEGIN
    IF TG_OP = 'DELETE' THEN
        v_entity_id := OLD.id;
        v_old := to_jsonb(OLD);
        v_new := NULL;
        v_performed_by := NULL;
    ELSIF TG_OP = 'UPDATE' THEN
        v_entity_id := NEW.id;
        v_old := to_jsonb(OLD);
        v_new := to_jsonb(NEW);
        v_performed_by := COALESCE(
            NULLIF(v_new ->> 'recorded_by', '')::UUID,
            NULLIF(v_new ->> 'drawn_by', '')::UUID
        );
    ELSE
        v_entity_id := NEW.id;
        v_old := NULL;
        v_new := to_jsonb(NEW);
        v_performed_by := COALESCE(
            NULLIF(v_new ->> 'recorded_by', '')::UUID,
            NULLIF(v_new ->> 'drawn_by', '')::UUID
        );
    END IF;

    INSERT INTO audit_logs (entity_type, entity_id, action, old_values, new_values, performed_by)
    VALUES (TG_TABLE_NAME, v_entity_id, TG_OP, v_old, v_new, v_performed_by);

    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_payments ON payments;
CREATE TRIGGER trg_audit_payments
AFTER INSERT OR UPDATE OR DELETE ON payments
FOR EACH ROW
EXECUTE FUNCTION fn_audit_log_changes();

DROP TRIGGER IF EXISTS trg_audit_lucky_draws ON lucky_draws;
CREATE TRIGGER trg_audit_lucky_draws
AFTER INSERT OR UPDATE OR DELETE ON lucky_draws
FOR EACH ROW
EXECUTE FUNCTION fn_audit_log_changes();

DROP TRIGGER IF EXISTS trg_audit_payouts ON payouts;
CREATE TRIGGER trg_audit_payouts
AFTER INSERT OR UPDATE OR DELETE ON payouts
FOR EACH ROW
EXECUTE FUNCTION fn_audit_log_changes();

-- ============================================================================
-- 4. SLOT has_won GUARD TRIGGER
-- Prevents a slot from winning twice in lucky_draws and marks slot as won
-- ============================================================================
CREATE OR REPLACE FUNCTION fn_guard_slot_has_won()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_has_won BOOLEAN;
    v_cycle_number INTEGER;
    v_slot_group_id UUID;
BEGIN
    SELECT has_won, group_id
    INTO v_has_won, v_slot_group_id
    FROM bisi_slots
    WHERE id = NEW.winning_slot_id
    FOR UPDATE;

    IF v_slot_group_id IS NULL THEN
        RAISE EXCEPTION 'Winning slot % does not exist.', NEW.winning_slot_id;
    END IF;

    IF v_slot_group_id <> NEW.group_id THEN
        RAISE EXCEPTION 'Winning slot % does not belong to group %.', NEW.winning_slot_id, NEW.group_id;
    END IF;

    IF v_has_won THEN
        RAISE EXCEPTION 'Slot % has already won in a previous cycle.', NEW.winning_slot_id;
    END IF;

    SELECT cycle_number INTO v_cycle_number
    FROM cycles
    WHERE id = NEW.cycle_id;

    UPDATE bisi_slots
    SET has_won = TRUE,
        won_cycle_number = v_cycle_number,
        updated_at = NOW()
    WHERE id = NEW.winning_slot_id;

    UPDATE cycles
    SET status = 'DRAW_DONE',
        updated_at = NOW()
    WHERE id = NEW.cycle_id;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_lucky_draws_slot_won_guard ON lucky_draws;
CREATE TRIGGER trg_lucky_draws_slot_won_guard
BEFORE INSERT ON lucky_draws
FOR EACH ROW
EXECUTE FUNCTION fn_guard_slot_has_won();

-- ============================================================================
-- Auto-hash plain-text passwords on INSERT/UPDATE into users
-- Leaves existing bcrypt hashes ($2a$, $2b$, $2y$) untouched.
-- Requires pgcrypto extension (enabled in 01_schema.sql).
-- ============================================================================
CREATE OR REPLACE FUNCTION fn_auto_hash_user_password()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.password_hash IS NOT NULL
       AND NEW.password_hash <> ''
       AND NEW.password_hash !~ '^\$2[aby]\$[0-9]{2}\$' THEN
        NEW.password_hash := crypt(NEW.password_hash, gen_salt('bf', 12));
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_auto_hash_user_password ON users;
CREATE TRIGGER trg_auto_hash_user_password
    BEFORE INSERT OR UPDATE OF password_hash ON users
    FOR EACH ROW
    EXECUTE FUNCTION fn_auto_hash_user_password();
