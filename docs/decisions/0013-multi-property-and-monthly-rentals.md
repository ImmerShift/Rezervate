# 0013 Multi-Property Portfolios and Monthly Rentals

Date: 2026-12-29.
Status: Proposed (pending final approval before migration).
Asked by: Enos.
Extends: [0011-rooms-and-prices.md](0011-rooms-and-prices.md), [0012-hospitality-rbac.md](0012-hospitality-rbac.md), and `packages/domain/src/price.ts`.

## Decision

Support villa management companies operating multiple properties with mixed rental models under one `account_id`:

- **Property A - Whole Villa Rental**: `unit_types.inventory_mode = 'specific_unit'` (and optional whole-or-bedroom hybrid via existing `unit_links`).
- **Property B - Room-by-Room Rental**: `unit_types.inventory_mode = 'pool'` or `'specific_unit'` for individually booked rooms.
- **Property C - Monthly Long-Stay Rental**: Flat monthly pricing (`monthly_30d` or `calendar_month`), per-property tax and service overrides, recurring monthly `payment_schedules`, non-revenue refundable security deposits, metered utilities, and per-property owner management fee percentages.

## Reason

A single Bali villa management company often manages properties owned by different investors with different rental models, tax obligations, and management fee percentages. The existing `accounts -> properties -> unit_types -> units` hierarchy already supports Property A and Property B, including whole-vs-room locking through `unit_links`. Monthly rentals (Property C) fail cleanly today in six areas: nightly-only price math, account-only tax settings, 2-part-only payment schedules, revenue-polluting deposits, utility billing, and short-stay search limits.

---

## 1. Existing Support Reused Without Duplication

| Capability | Existing Table / Mechanism | How Multi-Property Uses It |
| --- | --- | --- |
| One company, many properties | `accounts` -> `properties` (`account_id`) | Property A, B, and C live as separate `properties` rows under one `account_id` with forced RLS. |
| Active property switching | `user_sessions.active_property_id` | Portfolio managers switch between Property A, B, and C without signing out. |
| Property and investor isolation | `users.property_scope`, `users.unit_scope`, `villa_owner` role | Property staff see assigned properties; individual Villa Owners see only their own villas and monthly statements. |
| Whole Villa rental | `unit_types.inventory_mode = 'specific_unit'` | Books the entire villa as one unit with stay cleaning fee and guest limits. |
| Whole-or-Room hybrid villa | `unit_links` (`whole_unit_id`, `part_unit_id`) + `unit_nights.linked_unit_id` | Booking one bedroom auto-blocks the whole villa; booking the whole villa auto-blocks every bedroom. |
| Room-by-Room rental | `unit_types.inventory_mode = 'pool'` or `'specific_unit'` | Sells individual rooms with independent rates, floor rates, photos, and OTA mappings. |

---

## 2. Six Targeted Extensions for Monthly Rentals and Mixed Portfolios

### Extension 1: Monthly Pricing Mode (`rate_plans` and `packages/domain/src/price.ts`)

Add columns to `rate_plans`:
- `billing_mode varchar(16) NOT NULL DEFAULT 'nightly' CHECK (billing_mode IN ('nightly', 'monthly_30d', 'calendar_month'))`
- `monthly_rate_idr bigint CHECK (monthly_rate_idr IS NULL OR monthly_rate_idr >= 10000)`
- `security_deposit_idr bigint NOT NULL DEFAULT 0 CHECK (security_deposit_idr >= 0)`

Pure domain calculation rules in `packages/domain/src/price.ts`:
- Whole-number Rupiah (`bigint`) only.
- `monthly_30d`: `fullMonths = floor(nights / 30)`, `extraDays = nights % 30`. Total accommodation = `fullMonths * monthly_rate_idr + roundStep(extraDays * monthly_rate_idr / 30)`.
- `calendar_month`: counts whole calendar months from `checkIn` (for example 10 March to 10 June = 3 full months) plus pro-rata remaining days divided by 30, rounded to `roundingStepIdr`.
- Monthly billing modes skip nightly weekday surcharges by default and enforce `min_nights >= 28` (or `>= 30` as configured).

### Extension 2: Per-Property and Per-Rate-Plan Tax Overrides

Currently `tax_percent`, `service_charge_percent`, `tax_mode`, and `tax_compounds_on_service` live only on `accounts`. Short-stay villas (Property A and B) typically charge PB1 hotel tax (10%) plus service charge (10%), while residential monthly leases (Property C) often have 0% service charge and different tax rules.

Add nullable override columns to `properties` (and optionally `rate_plans`):
- `tax_percent numeric(5, 2)`
- `service_charge_percent numeric(5, 2)`
- `tax_mode varchar(16) CHECK (tax_mode IN ('added', 'included'))`
- `tax_compounds_on_service boolean`

Resolution order in `packages/domain/src/tax.ts`:
`rate_plan override -> property override -> account default`.
Existing properties leave these `NULL` and keep exact current behavior.

### Extension 3: Recurring Monthly Installments (`payment_schedules` and `apps/worker`)

Extend `paymentParts()` in `packages/domain/src/price.ts` for `monthly_30d` and `calendar_month` stays:
- `sequence = 1`: Month 1 rent + refundable security deposit (due immediately at booking/signing).
- `sequence = 2..N`: Month 2..N rent, each with `due_date = cycleStartDate - 5 days` (configurable `monthly_invoice_lead_days`, default `5`).

Add a scheduled BullMQ job in `apps/worker`:
- Scans `payment_schedules` where `status = 'pending'` and `due_date <= today + lead_days` with no active `payments` link.
- Outside any open DB transaction (`assertNoOpenTransaction`), creates a Xendit or Midtrans payment link via `packages/integrations/src/payment-gateway.ts` and queues the guest email/WhatsApp reminder.
- Raises a `staff_alerts` row (`alert_type = 'monthly_rent_overdue'`) if a monthly schedule remains unpaid past `due_date`.

### Extension 4: Refundable Security Deposit Accounting (Non-Revenue Liability)

A refundable security deposit must never inflate revenue, tax, or Villa Owner payouts.

Extend `folio_lines.line_type` allowed values with:
- `'security_deposit'` - Deposit collected from tenant (tracked as held liability).
- `'security_deposit_refund'` - Deposit returned to tenant at check-out.
- `'deposit_forfeiture'` - Portion retained for verified damage or unpaid utilities (converts into taxable/owner-allocable recovery line).

Strict accounting rules in `packages/domain`:
- `security_deposit` and `security_deposit_refund` are excluded from PB1/service tax calculations, Occupancy/ADR/RevPAR revenue reports, and owner revenue-share payouts.
- Check-out screen (`check-out`) displays a dedicated **Security Deposit Settlement** box: Held amount minus verified damage/utility deductions equals Refund due.

### Extension 5: Metered Utilities and Per-Property Owner Management Fees

- **Utilities**: Staff record periodic or check-out utility charges (for example PLN electricity kWh `start_reading -> end_reading * rate_per_kwh_idr`, water, laundry) as `folio_lines` with `category = 'utilities'` and optional meter metadata.
- **Management Fee Split**: Add `management_fee_pct numeric(5, 2)` and `owner_user_id bigint REFERENCES users(id)` on `properties` (with optional override on `units`). A villa management company can charge 20% on daily short-stay Property A/B and 10% on passive monthly Property C in the same automated owner statement run.

### Extension 6: Monthly Search UX, Horizon, and Portfolio Websites

- **Booking Horizon**: Allow `public-search.ts` and `unit_nights` holds up to 365 nights when a property has an active monthly rate plan. Always lock `unit_nights` rows in ascending `(unit_id, night_date)` order inside transactions to prevent deadlocks.
- **Public Booking Engine UX**:
  - Properties with monthly plans expose a **Monthly Stay** tab (`Move-in Date` + `1 / 2 / 3 / 6 / 12 months`).
  - Portfolio accounts can run **one unified booking site** filtering `Whole Villas`, `Rooms`, and `Monthly Rentals`, OR attach an optional `properties.custom_domain varchar(255)` so individual properties run under their own white-label domains.
- **Channel Sync Control**: Property C can disable nightly OTA sync (`channels` opt-in per property) while keeping `.ics` calendar feeds or Airbnb Monthly active.

---

## 3. Required Verification Tests

| Test ID | Scenario | Expected Result |
| --- | --- | --- |
| `MPR-01` | 3-month `monthly_30d` booking (`90 nights` at `Rp 35,000,000/mo`) + 5 extra days | Exact whole-Rupiah total (`Rp 105,000,000` + rounded 5/30 pro-rata), zero weekday surcharge applied. |
| `MPR-02` | Mixed-tax portfolio: Property A (`10% + 10%` default) vs Property C (`0%` service, `0%` PB1 override) under same `account_id` | Each property calculates independent tax lines without affecting the other. |
| `MPR-03` | 3-month booking generates `payment_schedules` | Emits 3 rows: Seq 1 (Month 1 + Deposit due today), Seq 2 and Seq 3 due 5 days before each subsequent month. |
| `MPR-04` | Monthly worker job creates Month 2 Xendit/Midtrans payment link | Calls gateway outside DB transaction (`assertNoOpenTransaction`), idempotent on re-run, alerts staff if overdue. |
| `MPR-05` | `Rp 10,000,000` `security_deposit` collected, `Rp 1,500,000` forfeited for damage, `Rp 8,500,000` refunded | Held deposit and refund excluded from tax, revenue reports, and owner fee; only `Rp 1,500,000` forfeiture enters recovery ledger. |
| `MPR-06` | Concurrent 180-night and 30-night holds on overlapping dates for Property C | Sorted `(unit_id, night_date)` locking succeeds for one and fails cleanly with conflict for the other, zero deadlocks. |
| `MPR-07` | Owner statement run across Property A (`20%` fee) and Property C (`10%` fee) | Separate owner statements generated with exact per-property management fees and zero cross-owner leakage under RLS. |
| `MPR-08` | Whole-or-Room hybrid villa (`unit_links`) books Bedroom 1 | Whole Villa automatically unavailable on overlapping dates; Bedroom 2 remains bookable. |
