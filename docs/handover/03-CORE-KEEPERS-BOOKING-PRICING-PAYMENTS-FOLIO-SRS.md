# Volume 03 — Core Domain Keepers SRS (Night Ledger, Pricing, Payments, Split Folio & Accounting)

- **Document ID:** `RZV-SRS-VOL-03`
- **Version:** `1.0.0`
- **Parent:** [00-MASTER-PRD-AND-PRODUCT-VISION.md](file:///c:/Users/ASUS/Enos/REZERVATE/docs/00-MASTER-PRD-AND-PRODUCT-VISION.md)
- **Schema Reference:** [02-POSTGRESQL-RLS-SCHEMA-AND-MIGRATION-SPEC.md](file:///c:/Users/ASUS/Enos/REZERVATE/docs/02-POSTGRESQL-RLS-SCHEMA-AND-MIGRATION-SPEC.md)
- **Parity Guarantee:** 100% lossless superset of `Inspirit-Villa-Reservation-System` (`cce0d35`) Keepers 1, 2, 3 & 5, Phases A–E, and Canary Fintech Wedges.

---

## 1. Non-Negotiable Domain Business Invariants (`BR-01`..`BR-42`)

| ID | Rule Summary | Enforcement Mechanism |
|---|---|---|
| `BR-01` | A physical `unit_id` can NEVER be occupied by two active stays or blocks on the same `night_date`. | PostgreSQL `UNIQUE (unit_id, night_date)` on `unit_nights`. |
| `BR-02` | Stay intervals are half-open `[check_in, check_out)`: a guest checking out on `2027-03-10` does NOT occupy night `2027-03-10`, enabling same-day turnover arrival. | Loop generates nights `d = check_in` while `d < check_out`. |
| `BR-03` | All financial storage, calculation, tax, schedule splitting, and ledger summarization use 64-bit integer `IDR` (`BIGINT`). | Schema `BIGINT` + TypeScript `bigint` / safe integer guards (`0` floats). |
| `BR-04` | Foreign currencies (30 FX targets) are strictly display estimates; every DOKU/QRIS invoice and folio line settles in `IDR`. | Persistent `"Charged in IDR"` checkout notice + `fx_rate_snapshot` stored for reference only. |
| `BR-05` | Web checkout holds expire after `45 minutes` in DB while DOKU invoices expire at `30 minutes`, leaving a `15-minute` webhook grace buffer. | `hold_expires_at = now + 45m`, DOKU `payment.payment_due_date = 30`. |
| `BR-06` | At most `2` active unpaid `web` holds may exist concurrently per `(account_id, lower(guest_email))`. | Checked inside hold creation transaction before inserting `unit_nights`. |
| `BR-07` | Zero outbound HTTP calls may occur inside an open PostgreSQL transaction. | Hold TX commits first → parallel iCal/ARI check & DOKU HTTP outside TX. |
| `BR-08` | Late payment arriving after a hold expired MUST check if nights are still free: if free, re-claim `unit_nights` and confirm; if taken, transition to `paid_needs_rebooking` and page staff immediately (NEVER drop money silently). | `PaymentsService.markPaid()` inside `SELECT ... FOR UPDATE` on `reservations`. |
| `BR-09` | Late payment arriving on an already `cancelled` reservation MUST NOT resurrect the cancelled booking; it records the payment in `folio_lines` and auto-queues a `pending` `refunds` row (`paid_on_closed_reservation`). | `PaymentsService.markPaid()` closed-status branch. |
| `BR-10..14` | Cancellation refund math strictly evaluates `reservation.policy_snapshot` windows against `account.timezone` check-in date using either `percent_of_total` or `percent_of_paid` (clamped to `[0, net_paid_idr]`). | `RefundCalculator.calculate()` deterministic pure function. |
| `BR-15..19` | Installment schedules (`1..3` rows) sum to exact `total_idr` (any 1-Rupiah remainder placed on the final schedule row). If `check_in <= today + balance_due_days`, `100%` is due immediately (`1` schedule row). | `PaymentScheduleBuilder.build()`. |
| `BR-20..23` | Promo codes lock `promo_codes` `FOR UPDATE` on hold creation, increment `uses_count`, cap percent discounts at `80%`, and decrement `uses_count` automatically if the hold expires or aborts without payment. | `PromoAndAddonService` + `rzv:expire-holds` worker. |
| `BR-24` | Guests flagged `status = 'do_not_book'` cannot initiate public holds (receive polite `"Contact property directly"` message without exposing internal flag). | Checked in `ReservationOrchestrator.initiateOnlineCheckout()`. |
| `BR-25..26` | Children strictly younger than `free_child_max_age` (default `5`) stay free and do not consume `guests_included` bed quota, though total headcount safety warnings respect infant/child notes. | `PricingEngineService.allocateGuestsAcrossUnits()`. |
| `BR-27` | **Frozen Refund Deadline on Modification:** Moving `check_in` to a later date freezes `original_refund_deadline_at = MIN(existing, old_deadline)` so postponing a stay NEVER reopens an expired full-refund window. | `ReservationLifecycleService.modifyStay()`. |
| `BR-28..32` | `folio_lines` is 3-layer immutable (no edit/delete API, ORM guard, Postgres `BEFORE UPDATE OR DELETE` trigger); receipts (`INV-YYYY-NNNNN`) allocate sequentially without gaps via `FOR UPDATE` on `receipt_numbers`. | `FolioService` + `trg_folio_lines_immutable`. |
| `BR-33` | **Pooled Hotel Inventory Fallback:** Pooled `unit_types` collapse sibling rooms into 1 storefront category; checkout claims the first free physical room by `room_number` order with `room_assigned_at = NULL` until front desk assigns/swaps the room. | `ReservationOrchestrator` + `PropertySetupService.assignPhysicalRoom()`. |
| `BR-34` | **Split Folio Windows (`A | B | C`):** Every folio line belongs to Window `A` (Room/Tax), `B` (Incidentals / In-Stay QR Orders), or `C` (Master/Third-Party); window transfers post a zero-net reversal in source + repost in target. | `FolioService.transferLineToWindow()`. |
| `BR-35` | **Accounting Month-End Lock (`closed_months`):** Once `YYYY-MM` is locked in `accounts.settings.closed_months`, backdated postings into that business month are rejected; corrections post on the current open `business_date`. | `FolioService.assertMonthOpen()`. |
| `BR-36` | **Historical Import Cash Isolation:** CSV-imported historical payments carry `category = 'imported_payment'` and are excluded (along with their reversals) from live `net_cash_idr`, Cashier Shifts, and Daily Cash Ledgers. | `FolioService` & `ReportingService`. |
| `BR-37` | **Stats Exclusion vs. Operational Manifest Inclusion:** Units with `exclude_from_stats = true` are excluded from Occupancy/ADR/RevPAR analytics and `otb_snapshots`, but INCLUDED in Daily Check-In/Out Manifests and Housekeeping. | `ReportingService.scopedUnits()` vs `buildOperationsManifest()`. |
| `BR-38` | **Cashier Shift Accountability:** Cash payments/refunds recorded by staff link to the active open `cashier_shifts` session; closing a shift computes `expected_cash_idr` vs `counted_cash_idr` (`variance_idr`). | `CashierShiftService`. |
| `BR-39` | **Night Audit Business Date Rollover:** Running Night Audit records an immutable `night_audit_runs` snapshot for `current_business_date`, optionally marks pending arrivals as `no_show`, and advances `properties.current_business_date` by `+1 day`. | `NightAuditService`. |
| `BR-40` | **Villa Owner Proration & Chargebacks:** Multi-month stays prorate `net_rental_idr` across calendar months by exact overlapping nights (`round(netStay * nightsInMonth / totalNights)`) and deduct `charge_to_owner = true` resolved `maintenance_orders`. | `OwnerStatementService`. |
| `BR-41` | **Stage-Gated Sensitive Villa Data:** Unit `wifi_password_enc` and `safe_instructions_enc` are NEVER returned by API or AI RAG until `reservation.status = 'checked_in'` (or within `2 hours` of confirmed ETA on arrival day if configured). | QR Guest App API & AI RAG `stage_visibility` filter. |
| `BR-42` | **Digital Tipping Isolation:** `tip_transactions` settle into a dedicated staff gratuity liability pool and are NEVER mixed into taxable room revenue, ADR/RevPAR, or villa-owner management fee calculations. | Separate `tip_transactions` table & accounting report. |

---

## 2. Keeper 1 — Night Ledger, Availability & Reservation Lifecycle (`FR-K1-01`..`FR-K1-12`)

### 2.1 Reservation State Machine (`FR-K1-01`)

```mermaid
stateDiagram-v2
    [*] --> quote: Proposal / Draft Quote
    [*] --> hold: Web (45m) / WhatsApp Link (2-24h) / Staff Option (24-72h)
    quote --> hold: Guest Clicks "Accept & Hold" (24h)
    hold --> confirmed: Payment Webhook / Manual Deposit / 0-Deposit Confirm
    hold --> expired: rzv:expire-holds Cron (Releases unit_nights + Decrements Promo)
    expired --> confirmed: Late Payment + Nights Still Free (Re-claims unit_nights)
    expired --> paid_needs_rebooking: Late Payment + Nights Taken (Pages Staff!)
    paid_needs_rebooking --> confirmed: Staff Reassigns Free Villa/Dates
    paid_needs_rebooking --> cancelled: Staff Processes Full Refund
    confirmed --> checked_in: Front Desk Check-In (Requires Physical Room if Pooled)
    confirmed --> no_show: Night Audit / Front Desk No-Show (Releases Remaining Nights per Policy)
    confirmed --> cancelled: Guest/Staff Cancel -> RefundCalculator Queues Refund if Eligible
    checked_in --> checked_out: Front Desk Check-Out (Auto-Marks Unit 'dirty' + Spawns Turnover Task)
```

### 2.2 O(1) Batched Search & `afterCommit` Cache Versioning (`FR-K1-02`)
- Availability search across an entire property or multi-property account MUST execute in **`<= 8` SQL queries** regardless of whether the tenant has 5 villas or 150 rooms (`prefetchForUnits()` batching `units`, `unit_nights`, active non-echo `external_events`, `season_rates`, `date_overrides`, `weekday_rules`, `rate_plans`, and `unit_photos`).
- Results cache in Redis for `20 seconds` under key `avail:v{version}:acct:{id}:{hash(params)}`.
- Any mutation to `unit_nights`, `blocks`, `external_events`, `season_rates`, `date_overrides`, `weekday_rules`, `rate_plans`, or `units` increments `avail:ver:{account_id}` strictly inside the transaction's **`afterCommit` hook** so readers never cache uncommitted state.

### 2.3 Pooled Hotel Room Mode & Physical Room Swap (`FR-K1-03`)
1. When `unit_types.inventory_mode = 'pooled'`, public search groups all active `bookable_online` child `units` into a single `UnitType` card displaying `remaining_count` (`"Only 2 rooms left"` when `<= 3`) and consistent category pricing.
2. At checkout, `ReservationOrchestrator` iterates candidate free physical `units` in `room_number ASC, id ASC` order inside a short transaction. If concurrent checkout took candidate `#101` (`23505 unique_violation` on `uq_unit_night`), it immediately retries `#102` before failing with `NightsUnavailableError`.
3. Pooled online bookings set `reservation_items.room_assigned_at = NULL` (soft-allocated to `#101` in `unit_nights` to guarantee inventory count). Front desk can click **Confirm Room `#101`** or **Swap to Free Sibling `#104`** (`assignPhysicalRoom()` atomically moves `unit_nights` inside one transaction) prior to check-in.

### 2.4 Multi-Villa Cart & Age-Sorted Guest Allocation (`FR-K1-04`)
When a guest selects $K \ge 1$ units for `[check_in, check_out)` with `adults` ($A \ge K$) and `childAges[]`:
1. Partition children into `freeChildren` (`age < free_child_max_age`, default `5`) and `billableChildren` (`age >= free_child_max_age`, sorted descending by age).
2. Reject if $A < K$ (every booked villa requires at least 1 responsible adult) or if $A + |\text{billableChildren}| > \sum_{i=1}^K \text{max\_guests}_i$.
3. Place `1` adult in each unit $1..K$.
4. Fill remaining adults + `billableChildren` across units $1..K$: first up to each unit's `guests_included` threshold (minimizing extra-guest fees fairly for the guest!), then up to each unit's `max_guests`.
5. Attach `freeChildren` metadata to Unit #1 (`extra_guest_idr = 0`).

### 2.5 Reservation Modification, Interactive Proposals & Group Blocks (`FR-K1-05`..`FR-K1-07`)
- **`FR-K1-05` (Modification Workflow):** Supports changing dates, swapping units, or adjusting guest counts. Locks `original_refund_deadline_at` per `BR-27`. If `new_total_idr > paid_idr` and additional deposit is required, stores `pending_change` and issues a DOKU delta invoice while holding new non-overlapping nights; on payment, atomically swaps `unit_nights` and posts delta `folio_lines`.
- **`FR-K1-06` (Proposals `/proposal/{token}`):** Staff builds multi-villa retreat proposals with personal notes, custom discounts, and optional toggleable add-ons. Opening the link transitions `sent -> viewed` (`view_count++`). Clicking **Accept & Hold** atomically claims `unit_nights` for `hold_hours_on_accept` (default `24h`) and redirects to DOKU deposit checkout or bank-transfer instructions.
- **`FR-K1-07` (Group & Retreat Blocks `GRP-YYYY-NNN`):** Supports `tentative | definite | cancelled` blocks with `cutoff_date`, `agreed_discount_percent`, master vs individual billing rollups, and formula-safe Rooming List CSV export.

---

## 3. Keeper 2 — Deterministic Pricing, Tax `++`, Promos & 30-Currency FX (`FR-K2-01`..`FR-K2-07`)

### 3.1 Seven-Step Nightly Rate Cascade (`FR-K2-01`)
For each unit $u$, rate plan $rp$, and night $d \in [\text{check\_in}, \text{check\_out})$:
1. **Base Nightly Lookup:**
   - If `date_overrides(u, d).nightly_rate_idr IS NOT NULL` $\rightarrow r_0 = \text{override}$.
   - Else if one or more `seasons` cover $d$ with a `season_rates(s, u)` row $\rightarrow r_0 = \text{season\_rate}$ of the season with highest `(s.priority DESC, s.id DESC)`.
   - Else $\rightarrow r_0 = u.\text{base\_rate\_idr}$.
2. **Weekday Adjustment:** Apply `weekday_rules(u, isoWeekday(d))`:
   - `percent`: $r_1 = r_0 + \text{round}(r_0 \times \text{val} / 100)$
   - `fixed_idr`: $r_1 = r_0 + \text{val}$
3. **Rate Plan Derivation:** Apply `rp.derivation_type`:
   - `percent`: $r_2 = r_1 + \text{round}(r_1 \times rp.\text{val} / 100)$
   - `fixed_idr`: $r_2 = r_1 + rp.\text{val}$
4. **Rounding:** Apply `RoundingService(r_2, step_idr, mode)` (`nearest`, `up`, `down`, or `none`, default `1,000 IDR`).
5. **Floor / Ceiling Clamp:** $r_{\text{final}}(d) = \min(\text{ceiling} ?? \infty, \max(\text{floor} ?? 0, r_3))$.

### 3.2 Stay Restrictions & LOS Upsell Teasers (`FR-K2-02`..`FR-K2-03`)
- **`FR-K2-02` (Stay Eligibility):** A `(unit, rate_plan, check_in, check_out)` tuple is bookable iff:
  - No night $d$ has `date_overrides.stop_sell = true`;
  - `check_in` does NOT violate `closed_to_arrival` or `weekday_rules.arrival_allowed = false`;
  - `check_out` does NOT violate `closed_to_departure`;
  - `nights >= MAX(effective_date_min_nights(check_in), rp.min_nights)` and `(rp.max_nights IS NULL OR nights <= rp.max_nights)`;
  - Today satisfies `rp.booking_from..booking_until` and `advance_purchase_min_days`, and stay satisfies `rp.stay_from..stay_until`.
- **`FR-K2-03` (LOS Upsell Teasers):** Rate plans that pass all rules *except* `nights < rp.min_nights` (where `rp.min_nights - nights <= 7`) are returned in `ineligible_los_teasers[]` showing `"Stay 7+ nights to unlock Weekly Escape (-10%)"`.

### 3.3 Subtotal, Promo, Add-On & Bali `++` Compound Tax Math (`FR-K2-04`)
Given $\text{accommodation\_idr} = \sum_d r_{\text{final}}(d)$, $\text{extra\_guest\_idr} = \text{extraGuests} \times u.\text{extra\_guest\_fee\_idr} \times \text{nights}$, and $\text{cleaning\_idr} = u.\text{cleaning\_fee\_idr}$:

$$\text{preDiscount} = \text{accommodation\_idr} + \text{extra\_guest\_idr} + \text{cleaning\_idr}$$

$$\text{discount} = \min\left(\text{preDiscount},\; \text{promo\_type} = \text{'percent'} ? \text{round}\left(\frac{\text{preDiscount} \times \min(80, V)}{100}\right) : V\right)$$

$$\text{taxableBase} = (\text{preDiscount} - \text{discount}) + \text{addons\_idr}$$

- **When `tax_mode = 'added'` (Default Bali Villa/Resort `++` Mode):**
  - $\text{service\_charge\_idr} = \text{round}(\text{taxableBase} \times S / 100)$
  - If `tax_compounds_on_service = true` (10% service + 10% gov tax on `(base + service)` = effective `21%`):
    $$\text{tax\_idr} = \text{round}((\text{taxableBase} + \text{service\_charge\_idr}) \times T / 100)$$
  - If `tax_compounds_on_service = false` (effective `20%` additive):
    $$\text{tax\_idr} = \text{round}(\text{taxableBase} \times T / 100)$$
  - $\text{total\_idr} = \text{taxableBase} + \text{service\_charge\_idr} + \text{tax\_idr}$
- **When `tax_mode = 'included'`:**
  - Multiplier $M = \text{compounds} ? (1 + S/100)(1 + T/100) : (1 + (S + T)/100)$.
  - $\text{netBase} = \text{round}(\text{taxableBase} / M)$, $\text{service\_charge\_idr} = \text{round}(\text{netBase} \times S / 100)$, and $\text{tax\_idr} = \text{taxableBase} - \text{netBase} - \text{service\_charge\_idr}$ (guarantees exact sum with `0 IDR` rounding drift).

### 3.4 30-Currency Daily FX Engine (`FR-K2-05`)
- Syncs `30` currencies (`USD, EUR, AUD, SGD, GBP, JPY, KRW, CNY, HKD, TWD, MYR, THB, PHP, VND, INR, NZD, CAD, CHF, SEK, NOK, DKK, AED, SAR, QAR, ZAR, BRL, MXN, RUB, TRY, PLN`) daily at `06:00 WITA` from `cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/idr.min.json` with automatic fallback to `latest.currency-api.pages.dev`.
- Effective display rate = `manual_override_rate ?? rate`. Display formatting uses `0` decimals for `IDR, JPY, KRW, VND` and `2` decimals for all other currencies.

---

## 4. Keeper 3 — Payments, DOKU/QRIS, Refunds, Auth Links & QR Tipping (`FR-K3-01`..`FR-K3-08`)

### 4.1 Zero-HTTP-in-TX Checkout & Pre-Payment Stale-Feed Guard (`FR-K3-01`)
1. **Step 1 (DB TX `< 10 ms`):** Validate rate/promo (`FOR UPDATE`), verify `< 2` active holds for email, insert `reservations(status='hold', hold_expires_at=now+45m)`, `reservation_items`, `payment_schedules`, and `unit_nights`, then `COMMIT`.
2. **Step 2 (Outside TX — Channel Safety Guard):** If any mapped iCal listing on the booked unit(s) has `last_success_at < now - 60m` (stale >1h), perform a synchronous `8-second` live iCal recheck (`SafeIcalFetcher`). If an external OTA booking overlaps `[check_in, check_out)`, immediately release the hold in a clean TX, log a `soft` prevented-conflict record, and inform the guest before taking money!
3. **Step 3 (Outside TX — DOKU Checkout API):** Call DOKU Checkout v1 (`payment_due_date: 30` minutes) with invoice `{REF}-P1`, persist `payments(status='pending', checkout_url)`, and redirect guest.

### 4.2 Idempotent `markPaid()` Webhook & Manual Settlement Matrix (`FR-K3-02`)
Inside `SELECT ... FROM reservations WHERE id = $1 FOR UPDATE`:

| Current `reservation.status` | Condition | Action Taken | Return Outcome |
|---|---|---|---|
| Any | `payment.status = 'paid'` | No-op (idempotent replay) | `already_paid` |
| Any | `webhook.amount_idr !== payment.amount_idr` | Log critical `activity_logs` alert, do NOT mark paid, keep hold alive for review | `amount_mismatch` |
| `cancelled` or `no_show` | Valid new payment | Record `payment` + `folio_lines(payment)` + `receipt_number`; **do NOT reopen reservation**; auto-insert `refunds(status='pending', reason='Late payment on closed reservation')` + page manager | `paid_on_closed_reservation` |
| `hold` or `confirmed` or `checked_in` | Valid payment | Promote `unit_nights.kind = 'confirmed'`, update `payment_schedules`, post `folio_lines` (initial room/addon/tax charges on first confirmation + payment line with sequential `INV-YYYY-NNNNN`), update `payment_status`, enqueue confirmation email/WhatsApp + Channex ARI push | `confirmed` |
| `expired` | Nights in `unit_nights` & `external_events` still free | Re-insert `unit_nights(kind='confirmed')`, post folio + receipt, transition `expired -> confirmed` | `confirmed` |
| `expired` | Any night now occupied by another stay/block | Post payment to `folio_lines` + allocate `INV-YYYY-NNNNN`, transition `expired -> paid_needs_rebooking`, create high-priority `operational_tasks` + instant WhatsApp/email alert to `owner`/`manager` | `paid_needs_rebooking` |

### 4.3 3DS Retry (`-R2`), `supersedePending()`, Schedules & Refund Calculator (`FR-K3-03`..`FR-K3-06`)
- **`FR-K3-03` (`-R2` Retry):** While a hold is unexpired, a guest whose card failed 3DS can click **Retry Payment**, superseding `-P1` and minting `{REF}-P1-R2` (`-R3`, etc.).
- **`FR-K3-04` (`supersedePending`):** When staff records a manual bank transfer, cash, or Wise payment against a pending schedule, any open DOKU `pending` payment row for that schedule transitions to `superseded`.
- **`FR-K3-05` (Automated Payment Reminders):** Daily `09:00 WITA` worker atomically claims `WHERE reminded_3d_at IS NULL` (`T-3d`) and `WHERE reminded_due_at IS NULL` (`T-0`) before sending DOKU balance checkout links so retries never double-send.
- **`FR-K3-06` (`RefundCalculator`):** Evaluates `policy_snapshot.windows` sorted descending by `days_before` against `effective_deadline` (honoring `BR-27` `original_refund_deadline_at`), computes `refundable_idr` under `percent_of_paid` or `percent_of_total` clamped to `net_paid_idr`, and hides already-expired refund tiers on the guest cancellation confirmation screen.

### 4.4 Canary Fintech Wedges: Signed Payment Authorization Links & QR Digital Tipping (`FR-K3-07`..`FR-K3-08`)
- **`FR-K3-07` (`/pay-auth/{token}`):** Front desk generates a signed authorization link for security deposits, third-party corporate/retreat payers, or incidental pre-settlement. Payer reviews itemized purpose, signs digitally (ink-verified PNG), and completes DOKU/QRIS payment in one flow—auto-generating a signed PDF authorization + `folio_lines` receipt.
- **`FR-K3-08` (`/tip/{property_slug}` & `/g/{stay_token}/tip`):** Guests scan an in-villa QR or tap **Leave a Tip for the Team** in the QR Digital Compendium, choose a preset (`Rp 50k | Rp 100k | Rp 250k | Custom`), select recipient pool (`Whole Team | Housekeeping | Driver | Kitchen | Named Staff`), leave a thank-you note, and pay in 10 seconds via **QRIS / Apple Pay / Card (DOKU)**—settling into `tip_transactions` (`BR-42`).

---

## 5. Keeper 5 — Append-Only Split Folio, Cashier Shifts, Night Audit & Owner Portal (`FR-K5-01`..`FR-K5-07`)

### 5.1 Split Folio Windows (`A | B | C`) & Reversal Summarization (`FR-K5-01`..`FR-K5-02`)
- **`FR-K5-01` (Summarization Math):** For any reservation (or individual window `A`, `B`, `C`):
  - `charges_idr` = sum of `charge + service_charge + tax - abs(discount)` plus charge-adjustments.
  - `net_paid_idr` = sum of `payment - refund` plus payment/refund reversal adjustments.
  - `balance_due_idr = charges_idr - net_paid_idr`.
  - Live cash reports (`raw_net_cash_idr`) exclude `category = 'imported_payment'` AND any reversal line whose target `reverses_folio_line_id` had `category = 'imported_payment'` (`BR-36`).
- **`FR-K5-02` (Split Windows & Incidental Posting):**
  - **Window A:** Primary room, extra guest, cleaning, checkout add-ons, and deposit/balance payments.
  - **Window B:** Personal in-stay orders (floating breakfast, massage, transport, laundry, minibar) so corporate/retreat guests can settle personal extras separately at checkout.
  - **Window C:** Group/Retreat master organizer or travel-agent billing routing.
  - `transferLineToWindow(folioLineId, targetWindow)` posts two atomic `folio_lines` rows (`-amount` adjustment in source window referencing `folioLineId` + `+amount` charge in target window) so every window and the reservation total remain 100% balanced and immutable.

### 5.2 Receipts, Accounting Period Lock, Cashier Shifts & Night Audit (`FR-K5-03`..`FR-K5-06`)
- **`FR-K5-03` (PDF Financial Documents):** Generates downloadable **Official Payment Receipt PDF** (`INV-YYYY-NNNNN`), **Tax Invoice PDF** (with guest/company NPWP / tax details & Window A/B/C filter), and **Cancellation Confirmation PDF**.
- **`FR-K5-04` (Month-End Lock):** `owner` or `accountant` can close `YYYY-MM`, preventing any folio line from being posted with `business_date` in that month (`BR-35`).
- **`FR-K5-05` (Cashier Shifts):** `openShift(opening_float_idr)` → tracks live cash/bank/online folio collections during the shift → `closeShift(counted_cash_idr, notes)` records immutable `expected_cash_idr` and `variance_idr`.
- **`FR-K5-06` (Night Audit Wizard):** Displays pre-audit checklist (pending arrivals, pending departures, unassigned pooled rooms, open cashier shifts, unresolved channel conflicts), optionally marks unarrived stays as `no_show`, snapshots daily KPIs into `night_audit_runs`, advances `properties.current_business_date` by `+1 day`, and supports Night Audit CSV export.

### 5.3 Villa Owner Monthly Statements & Signed Owner Portal (`FR-K5-07`)
- For each `villa_owner_id` and `statement_month` (`YYYY-MM`):
  1. Collect all `confirmed | checked_in | checked_out` `reservation_items` and `payout_idr_override` `external_events` on units owned by `villa_owner_id` overlapping `[monthStart, nextMonthStart)`.
  2. Prorate multi-month stays by exact nights inside `YYYY-MM` (`BR-40`).
  3. Compute `management_fee_idr = round(net_rental_idr * coalesce(unit.management_fee_percent, owner.default_management_fee_percent) / 100)`.
  4. Sum resolved `maintenance_orders` where `charge_to_owner = true` and `owner_statement_id IS NULL` in `YYYY-MM`, linking them on approval.
  5. Compute `owner_payout_idr = net_rental_idr - management_fee_idr - maintenance_deductions_idr - other_deductions_idr`.
  6. Workflow: `draft -> approved -> paid`, publishing a read-only signed `/owner-statement/{token}` portal view + downloadable PDF & formula-safe CSV.
