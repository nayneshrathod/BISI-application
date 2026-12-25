-- ============================================================
-- BISI Manager — 3 Realistic Sample BISI Groups
-- 1) COMPLETED Group (6/6 cycles done)
-- 2) ACTIVE Mid-Way Group (6/12 cycles done)
-- 3) UPCOMING Group (Starting next month — 0/10 cycles done)
-- Safe to run in DBeaver on bisi_db (idempotent).
-- ============================================================

-- Ensure Admin exists for created_by FK
INSERT INTO users (id, full_name, phone, email, password_hash, role, preferred_lang, is_active)
VALUES
    ('00000000-0000-0000-0000-000000000098', 'Admin Organizer', '9000000001', 'admin', '$2b$12$4IFr4WyGx2IsCjZSRVu9OOJ4ZvYFCCRytvEEaQ2yUg91MvUP3COBy', 'ADMIN', 'EN', true)
ON CONFLICT (phone) DO NOTHING;

-- 1) Completed Group (6/6 Cycles Done)
INSERT INTO bisi_groups (
    id, name, description, installment_amount, frequency, total_slots,
    start_date, grace_period_days, late_fee_amount, commission_percent,
    status, created_by
)
VALUES (
    '10000000-0000-0000-0000-000000000101',
    'Monsoon Savings BISI 2026 (Completed)',
    '6-month savings circle — all 6 cycles collected & drawn.',
    5000.00, 'MONTHLY', 6,
    '2026-06-05', 3, 100.00, 0.00,
    'COMPLETED',
    '00000000-0000-0000-0000-000000000098'
)
ON CONFLICT (id) DO NOTHING;

-- 2) Active Mid-Way Group (6/12 Cycles Done)
INSERT INTO bisi_groups (
    id, name, description, installment_amount, frequency, total_slots,
    start_date, grace_period_days, late_fee_amount, commission_percent,
    status, created_by
)
VALUES (
    '10000000-0000-0000-0000-000000000102',
    'Diwali Gold BISI 2026 (6/12 Active)',
    '12-month gold savings BISI — currently at cycle 6 of 12.',
    10000.00, 'MONTHLY', 12,
    '2026-07-05', 3, 200.00, 0.00,
    'ACTIVE',
    '00000000-0000-0000-0000-000000000098'
)
ON CONFLICT (id) DO NOTHING;

-- 3) Upcoming Group (Starts Next Month — 0/10 Cycles Done)
INSERT INTO bisi_groups (
    id, name, description, installment_amount, frequency, total_slots,
    start_date, grace_period_days, late_fee_amount, commission_percent,
    status, created_by
)
VALUES (
    '10000000-0000-0000-0000-000000000103',
    'New Year 2027 BISI (Upcoming)',
    '10-month savings circle starting next month (05 Jan 2027).',
    10000.00, 'MONTHLY', 10,
    '2027-01-05', 2, 150.00, 0.00,
    'ACTIVE',
    '00000000-0000-0000-0000-000000000098'
)
ON CONFLICT (id) DO NOTHING;

-- Quick Verification Query (Shows Start Date, Computed End Date, Total Pool & Status)
SELECT
    name,
    status,
    installment_amount,
    total_slots,
    (installment_amount * total_slots) AS total_pot,
    start_date,
    (start_date + ((total_slots - 1) || ' months')::interval)::date AS end_date
FROM bisi_groups
ORDER BY start_date;
