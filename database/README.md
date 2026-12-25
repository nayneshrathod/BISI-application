# BISI Management Platform — Database Layer

PostgreSQL schema, functions, triggers, reporting views, and seed data for the BISI (Chit Fund / Rotating Savings & Lucky Draw) Management Platform.

## Files

| Order | File | Purpose |
|-------|------|---------|
| 1 | `01_schema.sql` | Tables, PKs, FKs, constraints, indexes, and timestamps (`users`, `bisi_groups`, `bisi_slots`, `slot_transfers`, `cycles`, `payments`, `lucky_draws`, `payouts`, `notification_templates`, `notifications`, `audit_logs`, `push_subscriptions`). |
| 2 | `02_functions_triggers.sql` | `updated_at` auto-updater, cycle `total_collected`/status recalculation, audit logging for `payments`/`lucky_draws`/`payouts`, and `has_won` guard trigger on `lucky_draws`. |
| 3 | `03_views.sql` | Reporting views: `v_group_summary`, `v_cycle_collection_progress`, `v_member_ledger`, `v_overdue_payments`, `v_eligible_draw_slots`. |
| 4 | `04_seed_data.sql` | Seed data: 1 admin, 10 members, 2 active groups, cycles, payments (`PAID`/`PARTIAL`/`PENDING`/`LATE`), 2 completed lucky draws, 2 split Cash+UPI payouts, EN/HI/MR templates, and sample notifications. |

## Applying the Scripts

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f 01_schema.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f 02_functions_triggers.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f 03_views.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f 04_seed_data.sql
```
