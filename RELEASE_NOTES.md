# BISI Manager — Release Notes

## v1.2.0 — 25 December 2026
**Theme: Slate + Indigo Design System, A4 PDF Reports, Scroll UX & Angular 22 Animations**

### ✨ New Features
- **Reports & Printable A4 PDF**
  - Added `GET /api/v1/reports` with group-wise financial summary (`totalDue`, `totalCollected`, `pendingAmount`, `totalPaidOut`, `balance`) and winner payout disbursements.
  - Added `GET /api/v1/reports/groups/{group_id}` returning complete single-group data: group info, KPIs, all members/slots, lucky draws, payouts, and every cycle transaction.
  - Added standalone, print-ready **A4 PDF** viewer for both **Download / Print All PDF** and per-row **Group PDF** (clean white layout, emerald/indigo header, striped tables, page-break safe).
  - Enhanced **Export CSV** to include Group Summary, Payouts, and Audit Trail.
- **Group Detail — Transactions & PDF**
  - Added a new **Transactions** tab showing every cycle payment (`Cycle`, `Slot/Member`, `Due`, `Paid`, `Mode`, `UTR/Ref`, `Status`, `Paid Date`).
  - Added **Print Group PDF** button directly on the group detail screen.
- **Payments Ledger — Advanced Filtering**
  - Added **Group**, **Cycle** (scoped to selected group), **Status**, **Mode**, and **Search** filters.
  - Added live filtered summary badge (record count + total INR amount).
- **Angular 22 Animations & SEO**
  - Installed `tw-animate-css` and `@formkit/auto-animate`.
  - Created SSR-safe `AutoAnimateDirective` (`[appAutoAnimate]`) using `afterNextRender()`.
  - Added Indigo SVG title icon (`favicon.svg`) and complete SEO, Open Graph, and Twitter Card metadata in `index.html`.

### 🎨 Design System & UI/UX
- Applied global **Slate + Indigo** CSS tokens in `styles.css`:
  - **Light Mode:** `#F8FAFC` canvas, `#FFFFFF` cards, `#E2E8F0` borders, `#4F46E5` Indigo primary.
  - **Dark Mode:** `#0F172A` canvas, `#1E293B` cards, `#334155` borders, `#6366F1` Indigo primary (eye-friendly, no harsh pure black).
- Typography pairing: **Plus Jakarta Sans** (Headings), **Inter** (Body), **JetBrains Mono** (Tabular financial numbers).
- Replaced remaining hardcoded `#FF5841` / `#C53678` hex colors across 9 feature components.
- Fixed viewport scrolling:
  - **Payments:** locked page container so header and filters stay pinned while only table rows scroll.
  - **Dashboard:** matched `max-h-[420px] overflow-y-auto` on **Active BISI Groups** and **Pending & Overdue Dues** for balanced side-by-side heights.
  - **Reports:** added `whitespace-nowrap` to all numeric columns and **Group PDF** buttons.

---

## v1.1.0 — Full-Stack Live Database & KYC
- Connected FastAPI + PostgreSQL (`bisi_db`) async backend with SQLAlchemy 2.0 across all 12 API modules.
- Removed hardcoded mock data from all 12 Angular features; wired live CRUD to backend APIs.
- Implemented **Member Profile & KYC** (`avatar_url`, `signature_url`, `whatsapp_phone`, `address`, `aadhaar_no`, `pan_no`, `declaration_accepted`) persisted in PostgreSQL.
- Built **Lucky Draw** online/offline tracking with duplicate-winner prevention and read-only payout history.
- Built **Split Payouts** modal with over-pot validation and live member payment status.
- Added **Automated Notification Scheduler** (pre-due 4 days, 2 days, overdue grace + 2 days) and Marathi/Hindi/English WhatsApp templates.

---

## v1.0.0 — Initial Release
- Angular 22 (standalone, zoneless, signals, `OnPush`, Tailwind CSS v4, PWA) + FastAPI + PostgreSQL monorepo.
- Role-based access control (**Admin / Organizer** and **Member** read-only transparency portal).
- Core BISI lifecycle: Groups, Slots, Cycles, Payments, Lucky Draws, Payouts, Members, Notifications, Reports.
