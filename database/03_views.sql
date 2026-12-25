-- ============================================================================
-- BISI (Chit Fund / Rotating Savings & Lucky Draw) Management Platform
-- 03_views.sql — Reporting Views
-- ============================================================================

-- 1. Group Summary
CREATE OR REPLACE VIEW v_group_summary AS
SELECT
    g.id AS group_id,
    g.name AS group_name,
    g.installment_amount,
    g.frequency,
    g.total_slots,
    (g.installment_amount * g.total_slots) AS pot_amount,
    g.commission_percent,
    g.start_date,
    g.grace_period_days,
    g.late_fee_amount,
    g.status,
    COUNT(DISTINCT s.id) AS filled_slots,
    COUNT(DISTINCT s.id) FILTER (WHERE s.has_won = TRUE) AS winners_count,
    COUNT(DISTINCT s.id) FILTER (WHERE s.has_won = FALSE AND s.status = 'ACTIVE') AS remaining_eligible_slots,
    COUNT(DISTINCT c.id) AS total_cycles,
    COUNT(DISTINCT c.id) FILTER (WHERE c.status IN ('DRAW_DONE', 'CLOSED')) AS completed_draws,
    COALESCE((SELECT SUM(cy.total_due) FROM cycles cy WHERE cy.group_id = g.id), 0.00) AS total_due_all_cycles,
    COALESCE((SELECT SUM(cy.total_collected) FROM cycles cy WHERE cy.group_id = g.id), 0.00) AS total_collected_all_cycles
FROM bisi_groups g
LEFT JOIN bisi_slots s ON s.group_id = g.id
LEFT JOIN cycles c ON c.group_id = g.id
GROUP BY g.id;

-- 2. Cycle Collection Progress
CREATE OR REPLACE VIEW v_cycle_collection_progress AS
SELECT
    c.id AS cycle_id,
    c.group_id,
    g.name AS group_name,
    c.cycle_number,
    c.due_date,
    c.total_due,
    c.total_collected,
    GREATEST(c.total_due - c.total_collected, 0.00) AS total_pending,
    CASE
        WHEN c.total_due > 0 THEN ROUND((c.total_collected / c.total_due) * 100, 2)
        ELSE 0.00
    END AS collection_percent,
    c.status AS cycle_status,
    COUNT(p.id) AS payment_rows,
    COUNT(p.id) FILTER (WHERE p.status = 'PAID') AS paid_count,
    COUNT(p.id) FILTER (WHERE p.status = 'PARTIAL') AS partial_count,
    COUNT(p.id) FILTER (WHERE p.status = 'PENDING') AS pending_count,
    COUNT(p.id) FILTER (WHERE p.status = 'LATE') AS late_count,
    ld.winning_slot_id,
    po.status AS payout_status
FROM cycles c
JOIN bisi_groups g ON g.id = c.group_id
LEFT JOIN payments p ON p.cycle_id = c.id
LEFT JOIN lucky_draws ld ON ld.cycle_id = c.id
LEFT JOIN payouts po ON po.cycle_id = c.id
GROUP BY c.id, g.name, ld.winning_slot_id, po.status;

-- 3. Member Ledger
CREATE OR REPLACE VIEW v_member_ledger AS
SELECT
    u.id AS member_id,
    u.full_name AS member_name,
    u.phone,
    g.id AS group_id,
    g.name AS group_name,
    s.id AS slot_id,
    s.slot_number,
    s.display_name,
    s.has_won,
    s.won_cycle_number,
    c.cycle_number,
    c.due_date,
    p.id AS payment_id,
    p.amount_due,
    p.amount_paid,
    p.late_fee,
    GREATEST((p.amount_due + p.late_fee) - p.amount_paid, 0.00) AS balance_due,
    p.payment_mode,
    p.utr_reference,
    p.status AS payment_status,
    p.paid_at
FROM users u
JOIN bisi_slots s ON s.member_id = u.id
JOIN bisi_groups g ON g.id = s.group_id
LEFT JOIN payments p ON p.slot_id = s.id
LEFT JOIN cycles c ON c.id = p.cycle_id;

-- 4. Overdue Payments
CREATE OR REPLACE VIEW v_overdue_payments AS
SELECT
    p.id AS payment_id,
    p.cycle_id,
    g.id AS group_id,
    g.name AS group_name,
    c.cycle_number,
    c.due_date,
    g.grace_period_days,
    (c.due_date + g.grace_period_days) AS grace_deadline,
    GREATEST(CURRENT_DATE - (c.due_date + g.grace_period_days), 0) AS days_overdue,
    s.id AS slot_id,
    s.slot_number,
    s.display_name,
    u.id AS member_id,
    u.full_name AS member_name,
    u.phone AS member_phone,
    p.amount_due,
    p.amount_paid,
    p.late_fee,
    GREATEST((p.amount_due + p.late_fee) - p.amount_paid, 0.00) AS pending_amount,
    p.status
FROM payments p
JOIN cycles c ON c.id = p.cycle_id
JOIN bisi_groups g ON g.id = c.group_id
JOIN bisi_slots s ON s.id = p.slot_id
JOIN users u ON u.id = p.member_id
WHERE p.status IN ('PENDING', 'PARTIAL', 'LATE')
  AND CURRENT_DATE > (c.due_date + g.grace_period_days);

-- 5. Eligible Draw Slots (active slots that have not yet won)
CREATE OR REPLACE VIEW v_eligible_draw_slots AS
SELECT
    s.id AS slot_id,
    s.group_id,
    g.name AS group_name,
    s.slot_number,
    s.display_name,
    s.member_id,
    u.full_name AS member_name,
    u.phone AS member_phone,
    s.status AS slot_status
FROM bisi_slots s
JOIN bisi_groups g ON g.id = s.group_id
JOIN users u ON u.id = s.member_id
WHERE s.has_won = FALSE
  AND s.status = 'ACTIVE';
