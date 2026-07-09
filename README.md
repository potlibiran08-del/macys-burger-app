# Macy's Burger — Attendance, Payroll & Inventory

MVP web app for Macy's Burger (Marikina, PH): PIN-based staff clock-in/out on a
shared tablet, owner dashboard with late/no-show flags, payroll with CSV
export, and live inventory with low-stock alerts. All times are Asia/Manila;
money is PHP.

## Stack

- **Frontend:** React (Vite) + Tailwind CSS — `client/`
- **Backend:** Node.js + Express — `server/`
- **Database:** SQLite (via better-sqlite3), file lives in `data/macys.db`

One deployable unit: in production, Express serves the built client and the
API from a single port.

## Quick start

```bash
npm install                # server deps
npm --prefix client install
npm run seed               # optional: sample employees (PINs 1111–4444) + stock items
npm run dev                # server on :3000, Vite dev server on :5173
```

Production:

```bash
npm run build              # builds client into client/dist
OWNER_PASSWORD=change-me npm start   # single server on :3000
```

### Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `OWNER_PASSWORD` | `macys123` | Owner login for dashboard/payroll/admin. **Change it in production.** |
| `LOYVERSE_TOKEN` | _(unset)_ | Loyverse Back Office access token. Server-side only — never put it in client code. |
| `PORT` | `3000` | Server port |
| `DATA_DIR` | `./data` | Where the SQLite file lives |

## Screens

| Route | Who | What |
|---|---|---|
| `/kiosk` | Staff | PIN pad → big Clock In / Clock Out buttons, confirmation with late flag and shift length |
| `/login` | Owner | Password login |
| `/dashboard` | Owner | Who's on shift now, today's hours, late & not-yet-clocked-in flags, low-stock alerts |
| `/timesheet` | Owner | All clock entries for a date range; add missed entries, edit or void with a required note (full audit trail) |
| `/payroll` | Owner | Date range → hours × rate → gross pay per employee, CSV export, anomaly flags |
| `/inventory` | Owner + staff | Stock list with low-stock highlighting; staff log received/waste/adjustment movements with their PIN |
| `/employees` | Owner | Add/edit staff, set PIN, hourly rate, and shift times (drives late/no-show flags) |

## Design decisions

- **Auditability:** time entries are append-only. "Editing" voids the original
  (kept, with a note about why) and inserts a linked replacement; payroll only
  counts non-voided entries. Manual entries always require a note.
- **Schedules:** instead of a separate `shifts` table, each employee has
  optional daily `shift_start`/`shift_end` times (Manila local). Late = clock-in
  more than 5 minutes after `shift_start`. This covers the late/no-show
  flagging in the spec with much less admin UI; a full rota table can be added
  later if schedules vary by day.
- **Timestamps** are stored as UTC ISO strings; every display and day-boundary
  computation converts to Asia/Manila (UTC+8, no DST).
- **Stock movements** require the staff member's PIN so every change is
  attributed. `current_qty` is updated in the same transaction as the movement
  row.
- **Payroll** counts only paired IN→OUT segments. Open clock-ins and orphan
  clock-outs are surfaced as flags on the Payroll page instead of being
  silently guessed.

## Loyverse integration

- Set `LOYVERSE_TOKEN` (Back Office → Access Tokens → “+ Add access token”).
- The Employees page then shows **Import from Loyverse**: pulls `GET /employees`
  and imports anyone new as *inactive* with a placeholder PIN — the owner
  assigns a real PIN/rate to activate them. Matching is by Loyverse ID, then name.
- All Loyverse calls retry with exponential backoff (respects the ~60 req/min limit).
- `server/loyverse.js` also ships `fetchReceiptsSince()` — the building block
  for the Phase 2 stretch goal (auto-deducting ingredients per sale via the
  `recipes` BOM table, which already exists in the schema). Wiring receipts →
  recipe → `sale_deduction` movements is the next step once the owner has
  entered recipe mappings.

## Open questions still with the owner

- Build-our-own attendance (this app) vs. Loyverse's paid Time Clock add-on —
  this app assumes build-our-own, per the spec.
- Overtime/holiday pay rules — payroll is plain hours × rate for now.
- Real staff list + PINs, and the full ingredient list with reorder thresholds
  (replace the `npm run seed` sample data).
