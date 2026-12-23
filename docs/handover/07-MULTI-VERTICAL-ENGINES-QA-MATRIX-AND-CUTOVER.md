# Volume 07 — Multi-Vertical Engines, Worker Registry, Acceptance Matrix (`AT-01..AT-75`) & Cutover Plan

- **Document ID:** `RZV-SRS-VOL-07`
- **Version:** `1.0.0`
- **Parent:** [00-MASTER-PRD-AND-PRODUCT-VISION.md](file:///c:/Users/ASUS/Enos/REZERVATE/docs/00-MASTER-PRD-AND-PRODUCT-VISION.md)
- **Locked Decision Covered:** `A6` (Specify Shared Core + all 3 Vertical contracts now; gate Phase 1 build strictly to Shared Core + Vertical #1; build Vertical #2 in Phase 2 and Vertical #3 in Phase 3 without refactoring Shared Core).

---

## 1. Pluggable `ResourceBookingEngine` Contract (`ARCH-09`)

Every vertical resource engine (`AccommodationNightEngine`, `WellnessSlotEngine`, `DiningTableEngine`) implements one shared TypeScript contract in `packages/domain` so `PaymentsService`, `FolioService`, `guests`, `operational_tasks`, `ai_conversations`, and Stock `LibreDesk` require **zero breaking schema or service changes** when Phase 2 and Phase 3 activate:

```typescript
export type VerticalKind = 'accommodation' | 'wellness_clinic' | 'dining_beach_club';

export interface ResourceBookingEngine<TSearchInput, TQuoteInput, THoldInput> {
  readonly vertical: VerticalKind;

  searchAvailability(ctx: TenantTxContext, input: TSearchInput): Promise<AvailabilityResult>;
  calculateQuote(ctx: TenantTxContext, input: TQuoteInput): Promise<DeterministicQuoteIDR>;
  initiateHold(ctx: TenantTxContext, input: THoldInput): Promise<HoldCreatedResult>;
  confirmOnPayment(ctx: TenantTxContext, bookingId: bigint, paymentId: bigint): Promise<ConfirmOutcome>;
  releaseExpiredHold(ctx: TenantTxContext, bookingId: bigint): Promise<void>;
  cancelAndComputeRefund(ctx: TenantTxContext, bookingId: bigint, actor: ActorRef): Promise<RefundDecision>;
  getAIConciergeTools(): readonly RegisteredZodTool[];
}
```

---

## 2. Vertical #2 Specification — Wellness, Spa, Salon & Regulated Clinic (`FR-V2-01`..`FR-V2-05`) *(Phase 2 Build)*

Engineered as a general-purpose appointment, multi-seat resource, and package-credit engine for spas, salons, bathhouses, recovery studios, and regulated wellness/aesthetic clinics (reusing pure scheduling concepts with zero external client content):

- **`FR-V2-01` (Multi-Seat & Pooled Practitioner Capacity):**
  - Models equipment/rooms with `seat_capacity >= 1` (e.g., a **`6-seat` shared thermal/recovery suite or group session**, a **`1-seat` private treatment room**) and practitioner pools (e.g., **`5` simultaneous massage therapists or stylists**).
  - Booking requests accept `pax` (`1..seat_capacity`). Inside a `SELECT ... FROM service_resources WHERE id = $1 FOR UPDATE` transaction, the engine verifies `SUM(seats_reserved) + pax <= seat_capacity` across overlapping `slot_allocations` (`status IN ('hold','confirmed')` where `hold_expires_at > NOW()`).
- **`FR-V2-02` (Per-Service Duration & Post-Session Sanitization Buffer):**
  - Each `treatment_services` row defines `duration_minutes` + `buffer_minutes` (e.g., *90-Min Signature Ritual*: `90m + 15m room sanitization/turnover = 105m` blocked window; *30-Min Express Recovery*: `30m + 10m = 40m`).
- **`FR-V2-03` (Session Package Wallets & Append-Only Credit Ledger):**
  - Supports multi-session bundles (`5x`, `10x`, `20x` session packs) plus **bundled complimentary cross-service credits** (e.g., purchasing a `10x Primary Treatment` pack mints `+10` primary credits and `+5` complimentary add-on session credits into `guest_package_wallets` via `package_credit_ledger` with `expires_at`).
  - Supports optional `is_shareable` flag allowing family/companion redemption under the wallet owner's verified OTP/approval.
  - Booking with credits atomically posts `-pax` credit hold; timely cancellation (`>= cutoff_hours` prior) restores `+pax` credits; late cancellation / no-show forfeits credit per policy.
- **`FR-V2-04` (Configurable Health, Allergy & Contraindication Intake Gate):**
  - For services flagged `requires_health_intake = true`, first-time guests (or guests whose last intake is `> 90 days` old) MUST complete `health_intake_submissions` using the tenant's configured JSON screening checklist (*allergies, pregnancy, recent surgery, cardiovascular/skin sensitivities, or clinical contraindications*) + ink-verified digital consent signature.
  - Any flagged contraindication blocks instant self-confirmation, transitions the booking to `pending_practitioner_clearance`, and escalates to staff in LibreDesk.
- **`FR-V2-05` (Regulated Clinic Non-Diagnostic AI Guardrail):** Enforces `compliance_mode = 'regulated_health_clinic'` across all AI turns for medical/aesthetic/wellness clinic tenants (Section 3.1 of Vol 06).

---

## 3. Vertical #3 Specification — Restaurant, Cafe & Bali Beach Club (`FR-V3-01`..`FR-V3-06`) *(Phase 3 Build)*

- **`FR-V3-01` (Zones, Weather Contingency & Combinable Table Solver):**
  - Venues define `dining_zones` (*Indoor Dining*, *Jungle River Deck [outdoor]*, *Infinity Pool Daybeds*, *VIP Sunset Cabanas*). Outdoor zones carry `is_weather_exposed = true` so managers can toggle rain-contingency capacity caps in 1 click without cancelling existing indoor covers.
  - Tables carry `(min_covers, max_covers, combinable_group_code)`; parties larger than a single table automatically solve against adjacent tables sharing `combinable_group_code`.
- **`FR-V3-02` (15-Minute Kitchen Pacing & Party-Size Turn-Time Windows):**
  - Even when empty tables exist, `pacing_max_covers_per_15m` prevents slamming the kitchen with 60 simultaneous arrivals at `19:00`.
  - Occupied `seating_window` duration scales automatically by party size (`1–2 pax = 90m`, `3–5 pax = 120m`, `6+ pax = 150m`, `beach_club_daybed = session_block`).
- **`FR-V3-03` (Minimum-Spend & Per-Cover DOKU/QRIS Deposits):**
  - Sunset cabanas, daybeds, peak dinner slots, or groups `>= 6 pax` require a flat minimum-spend deposit or per-cover deposit via DOKU/QRIS (`15-minute` hold TTL). Upon check-in, the deposit posts as a pre-payment credit on the guest's Folio/POS check; late cancellations/no-shows forfeit per policy.
- **`FR-V3-04` (No-Show Grace Timer & WhatsApp Walk-In Waitlist):**
  - Flags unseated reservations `+15 minutes` past seating time; walk-in guests scan a host-stand QR to join the live waitlist and receive an automated LibreDesk/WhatsApp *"Your table is ready — held for 10 minutes"* ping.

---

## 4. Complete BullMQ Worker & Scheduled Job Registry (`24` Jobs)

All 15 scheduled commands from `Inspirit-Villa-Reservation-System` are preserved 1:1 and expanded with 7 Rezervate operational/AI workers inside `apps/worker` (all guarded by Redis distributed locks so overlapping runs never collide):

| # | Job / CLI Name | Schedule (`WITA` / `Asia/Makassar`) | Origin | Exact Responsibility |
|---|---|---|---|---|
| 1 | `rzv:expire-holds` | Every `1 minute` | Inspirit #1 | Expires overdue `reservations(status='hold')`, deletes `unit_nights`, decrements `promo_codes.uses_count`, bumps `AvailabilityCache` version, queues ARI push |
| 2 | `rzv:sync-ical-channels` | Every `15 minutes` | Inspirit #2 | Runs `SafeIcalFetcher` across active `channel_listings` applying all 5 anti-corruption guards |
| 3 | `rzv:push-channel-ari` | Event-driven + Every `5 minutes` | Inspirit #3 | Drains `channel_push_jobs` to Channex/ARI with range compression & 5-attempt exponential backoff (5/15/30/60m) |
| 4 | `rzv:sync-fx-rates` | Daily `06:00 WITA` | Inspirit #4 | Updates `30` currencies in `fx_rates` (jsDelivr primary + `pages.dev` fallback), preserving `manual_override_rate` |
| 5 | `rzv:generate-housekeeping` | Daily `05:30 WITA` | Inspirit #5 | Generates daily `housekeeping_tasks` (`turnover`, `stayover`, `pre_arrival`) scored `0..110` by `turnoverPriority()` |
| 6 | `rzv:send-payment-reminders` | Daily `09:00 WITA` | Inspirit #6 | Atomically claims `reminded_3d_at` (`T-3d`) and `reminded_due_at` (`T-0`) on pending `payment_schedules` and sends DOKU links |
| 7 | `rzv:send-pre-arrival` | Daily `10:00 WITA` | Inspirit #7 | Dispatches Arrival Concierge (`T-7d` & `T-2d`) Online Check-In, airport transfer & `/g/:stayToken` links |
| 8 | `rzv:send-review-requests` | Daily `11:00 WITA` | Inspirit #8 | Triggers Departure Concierge `T+24h` post-checkout sentiment check & ReviewMinder link |
| 9 | `rzv:sync-google-reviews` | Daily `04:30 WITA` | Inspirit #9 | Pulls latest reviews from Google Places API v1 into `reviews` and drafts deterministic reply suggestions |
| 10 | `rzv:snapshot-otb` | Daily `02:00 WITA` | Inspirit #10 | Upserts 365-day forward `otb_snapshots` per active stats-included unit via `projectOccupiedNights()` |
| 11 | `rzv:backup-database` | Daily `03:15 WITA` | Inspirit #11 | Streams `pg_dump` through `1 MB` chunked AES-256-GCM / Encrypt-then-MAC (`RZV1`) to Cloudflare R2 + prunes retention |
| 12 | `rzv:verify-backup-restore` | Weekly Sun `04:00 WITA` | Inspirit #12 | Downloads latest R2 `.rzv1` backup, verifies MAC, restores into scratch DB, validates row/folio checksums, drops scratch DB |
| 13 | `rzv:prune-logs` | Daily `03:45 WITA` | Inspirit #13 | Prunes `sync_logs` (`>30d`), `channel_push_jobs` (`>30d`), `search_logs` (`>12m`), `otb_snapshots` (`>24m`), expired sessions/tokens |
| 14 | `rzv:preflight` | On-Demand CLI & Admin UI | Inspirit #14 | Runs 25-point go-live readiness & security check per tenant or platform |
| 15 | `rzv:anonymize-guest` | On-Demand CLI & Admin Action | Inspirit #15 | Executes GDPR / Indonesian UU-PDP PII erasure while preserving immutable `folio_lines` |
| 16 | `rzv:watch-task-slas` | Every `2 minutes` | **New (RZV)** | Escalates unacknowledged `operational_tasks` past `sla_due_at` (`5m` emergency / `15m` high / `60m` normal) |
| 17 | `rzv:release-quiet-tasks` | Daily `07:00 WITA` | **New (RZV)** | Releases non-emergency `operational_tasks` & orders queued overnight during `22:00–07:00 WITA` quiet hours |
| 18 | `rzv:send-checkout-preview` | Daily `19:00 WITA` | **New (RZV)** | Sends Departure Concierge Window A/B folio preview, instant QRIS settlement, departure transfer & QR tipping link |
| 19 | `rzv:expire-human-takeovers` | Every `5 minutes` | **New (RZV)** | Transitions `ai_conversations` where `human_active_until < NOW()` back to `ai_active` (if auto-resume enabled) |
| 20 | `ai-rag-ingest` | Async Queue | **New (RZV)** | Parses PDF/DOCX/URLs, runs `Gemini 2.5 Flash` Vision OCR on low-text/image menus, chunks, embeds (`768-dim`), indexes `pgvector` |
| 21 | `ai-post-turn-events` | Async Queue | **New (RZV)** | Updates `ai_token_usage_ledger` and logs direct-booking conversion & GA4/Meta attribution events |
| 22 | `rzv:run-automation-studio` | Event-driven + Every `2 minutes` | **New (RZV)** | Evaluates `automation_workflows` triggers/conditions, respects `22:00–07:00 WITA` quiet hours, and dispatches WhatsApp/Email guest journey steps |
| 23 | `whatsapp-broadcast-sender` | Async Queue (Rate-Paced) | **New (RZV)** | Sends segmented `broadcast_campaigns` via Meta WhatsApp templates, skips `whatsapp_opt_out_at` contacts, and tracks delivery/read/revenue attribution |
| 24 | `rzv:migrate-inspirit-mariadb` | Cutover CLI | **New (RZV)** | Lossless MariaDB → PostgreSQL ETL + 100% row/folio/NightLedger reconciliation verifier |

---

## 5. Non-Functional Requirements (`NFR-01`..`NFR-08`)

- **`NFR-01` (Availability Search Speed):** `GET /api/v1/public/search` `p95 < 150 ms` warm / `< 300 ms` cold (`<= 8` SQL queries).
- **`NFR-02` (Hold Lock Contention):** Hold creation DB transaction lock time `< 15 ms` (`0` external I/O inside TX).
- **`NFR-03` (Storefront Core Web Vitals):** Public storefront & `/g/:stayToken` QR app LCP `< 2.0 s`, CLS `< 0.05`, INP `< 150 ms` on simulated 4G mobile.
- **`NFR-04` (AI Concierge Turn Latency):** First response posted to Web Chat / LibreDesk `p95 < 4.0 s` (`Gemini 2.5 Flash`), `< 7.5 s` (`Claude Sonnet 4.6` with tool execution).
- **`NFR-05` (Bootstrap RAM Ceiling):** Total 7-container Docker Compose footprint `< 3.2 GB` hard limit (`~1.4 GB` steady) on a `4 GB` Singapore Linux VPS.
- **`NFR-06` (RPO / RTO):** Daily encrypted R2 backup + WAL/binlog option gives `RPO <= 24h` (`<= 15m` when WAL archiving enabled on R2) and `RTO <= 30 minutes` on a fresh VPS.
- **`NFR-07` (Accessibility):** Automated `axe-core` zero-violation gate + manual keyboard/screen-reader verification against WCAG 2.2 AA.
- **`NFR-08` (Test Suite Execution):** Full deterministic domain + RLS + concurrency + parity test suite (`AT-01..AT-75`) runs in CI against a real PostgreSQL 16 + `pgvector` service container (never SQLite mocks, so RLS, triggers, and `FOR UPDATE` locks are genuinely tested!).

---

## 6. Master Aerospace Acceptance Test Matrix (`AT-01`..`AT-75`)

### 6.1 Core Inspirit Keepers & Security Baseline (`AT-01`..`AT-42`)
| Test IDs | Verification Target | Pass Criterion |
|---|---|---|
| `AT-01..AT-05` | **NightLedger Concurrency & Half-Open Dates** | 50 parallel checkout requests for overlapping dates on the same `unit_id` yield **exactly `1` winner** and `49` clean `NightsUnavailableError` responses; checkout date `D` allows new check-in on `D`. |
| `AT-06..AT-10` | **Hold Caps, Expiry & Promo Release** | 3rd concurrent unpaid web hold for same email rejected (`BR-06`); `rzv:expire-holds` releases `unit_nights` and decrements `promo_codes.uses_count` (`BR-22`); `do_not_book` guest blocked (`BR-24`). |
| `AT-11..AT-17` | **7-Step Pricing Cascade & Bali `++` Tax Math** | `DateOverride > highest-priority SeasonRate (id tie-break) > Base → Weekday → RatePlan → Rounding → Floor/Ceiling` matches exact Rupiah snapshots; `21%` compound `++` vs `20%` additive and `included` back-calculation produce `0 IDR` drift; LOS upsell teasers surface accurately. |
| `AT-18..AT-24` | **DOKU Webhooks, Late Payment & Refund Calculator** | Raw-body HMAC tamper rejected `401`; duplicate webhook returns `already_paid`; amount mismatch alerts without confirming; late payment on free nights re-claims & confirms; late payment on taken nights sets `paid_needs_rebooking`; late payment on cancelled booking queues refund without resurrection (`BR-09`); `RefundCalculator` honors `BR-27` frozen deadline. |
| `AT-25..AT-31` | **2-Way iCal & 5 Safety Guards** | `SafeIcalFetcher` blocks private/metadata IPs & DNS rebinding; `external_events` never writes `unit_nights`; 20-min 2-fetch deletion, `>50%` drop quarantine, echo suppression, 3-fail single alert, and `>1h` stale pre-payment live recheck all pass deterministic fault-injection tests. |
| `AT-32..AT-37` | **Append-Only Folio & Sequential Receipts** | Direct SQL `UPDATE` or `DELETE` on `folio_lines` fails with `SQLSTATE 55000`; reversal math balances to exact Rupiah; concurrent payments allocate gap-free `INV-YYYY-NNNNN`; `imported_payment` + its reversals excluded from live net cash (`BR-36`). |
| `AT-38..AT-42` | **4-Gate RBAC, CSP, Formula Guard & R2 Restore Drill** | Staff/Guest session cross-use fails `401`; out-of-scope `unit_scope` access/CSV/manifest fails `403`; `=cmd|` CSV cells prefixed with `'`; `SecretRedactor` scrubs audit logs; `RZV1` R2 backup encrypts, verifies MAC, and restores cleanly in `rzv:verify-backup-restore`. |

### 6.2 Inspirit Phases A–E & Storefront Waves 1–4 Parity (`AT-43`..`AT-60`)
| Test IDs | Verification Target | Pass Criterion |
|---|---|---|
| `AT-43..AT-45` | **Pooled Hotel Room Mode & Swap** | Pooled `UnitType` shows 1 card with remaining count; concurrent checkout falls back from `#101` to `#102` with `room_assigned_at = NULL`; front-desk room swap moves `unit_nights` atomically. |
| `AT-46..AT-47` | **Multi-Villa Cart & Age-Sorted Guest Allocation** | Children `< 5` stay free; older kids sorted descending; 1 adult/villa placed first; `guests_included` filled before overflowing extra-guest fees. |
| `AT-48..AT-50` | **Online Check-In, Proposals & Group Blocks** | Blank PNG signature (`< 8` ink pixels) rejected; valid check-in generates Reg Card PDF; `/proposal/:token` tracks views & locks 24h `NightLedger` on accept; `GRP-YYYY-NNN` exports formula-safe Rooming List CSV. |
| `AT-51..AT-55` | **Split Folio Windows A/B/C, Month Lock, Cashier & Night Audit** | `transferLineToWindow('A','B')` posts zero-net pair; posting into `closed_months` rejected; Cashier Shift calculates exact cash variance; Night Audit snapshots KPIs and rolls `current_business_date` `+1 day`. |
| `AT-56..AT-57` | **Villa Owner Statements** | Multi-month booking prorates exact nights inside `YYYY-MM`; `charge_to_owner` maintenance order deducts once and links `owner_statement_id`; signed `/owner-statement/:token` renders scoped PDF/CSV. |
| `AT-58..AT-60` | **Channex 2-Way ARI, ReviewMinder & 16-Locale WCAG** | Range-compressed ARI delta pushes on booking/rate change with 5-attempt backoff; inbound Channex `new` claims `unit_nights` (or raises `Hard` conflict if full), `cancelled` releases nights; 16 locales (incl. Arabic `rtl`) pass `axe-core` WCAG 2.2 AA with zero CDN calls. |

### 6.3 Rezervate Multi-Tenant RLS, LibreDesk, AI Agents & Wedges (`AT-61`..`AT-75`)
| Test IDs | Verification Target | Pass Criterion |
|---|---|---|
| `AT-61..AT-62` | **PostgreSQL `FORCE ROW LEVEL SECURITY` Proof** | Querying any tenant table with Tenant A's `app.current_account_id` returns `0` rows of Tenant B; querying with unset `app.current_account_id` returns `0` rows and blocks `INSERT`. |
| `AT-63..AT-64` | **Stock LibreDesk Live PMS Sidebar, OTA Messaging & 2-Way Translation** | Inbound WhatsApp / Booking.com / Airbnb message populates LibreDesk Contact & Conversation `custom_attributes` with live stay/folio data; staff reply sets `human_active`; foreign guest thread generates staff translation Private Note and `/tr` command sends fluent guest-language reply. |
| `AT-65..AT-67` | **Rich Booking Webchat, Stage-Gated RAG & Automation Studio** | Webchat renders live villa availability carousel + pre-filled direct booking engine link; pre-arrival guest asking for Wi-Fi password gets check-in unlock notice (`BR-41`); `hold_abandoned` and `pre_arrival_t2` (`online_checkins IS NULL`) Automation Studio flows fire idempotently once. |
| `AT-68..AT-69` | **WhatsApp Broadcast `STOP` Compliance, ROI Attribution & Token Cap** | Replying `STOP` sets `guests.whatsapp_opt_out_at` and blocks future campaigns; booking via campaign CTA increments `attributed_revenue_idr`; `503` LLM failover and `100%` monthly token cap degrade gracefully to deterministic booking links + LibreDesk human inbox. |
| `AT-70..AT-72` | **QR Guest Compendium Cutoffs & Concurrency Pools** | Ordering next-day breakfast after `18:00 WITA` enforces cutoff; 6th simultaneous massage request against `5`-therapist pool offers next free slot; 15th yoga mat request blocked against `14`-mat pool; airport transfer switches tariff automatically between Day (`08:00–18:00`) and Night (`18:01–07:59`). |
| `AT-73` | **Quiet-Hours Deferral vs. Emergency Pager** | Non-emergency guest towel request at `23:30 WITA` sets `scheduled_for = 07:00 WITA` without paging staff; water-leak emergency at `23:35 WITA` fires instant emergency escalation. |
| `AT-74` | **AI Team Concierge Bahasa Voice/Photo → Bilingual Task** | Staff Bahasa voice note + broken AC photo creates `operational_tasks` with accurate `unit_id`, `priority`, `title_id` + `title_en`, and R2 media attachments; failed housekeeping checklist item auto-spawns maintenance task. |
| `AT-75` | **QR Digital Tipping & Inspirit MariaDB Cutover Parity** | Paid QRIS tip settles in `tip_transactions` with `0 IDR` effect on room ADR/RevPAR/owner fees (`BR-42`); `rzv:migrate-inspirit-mariadb` passes 100% row-count and per-reservation `folio_lines` balance assertions. |

---

## 7. Zero-Downtime Inspirit Ubud Cutover Runbook

Moving Inspirit Ubud from **Laravel 12 + MariaDB on Namecheap shared hosting** to **Rezervate.com PERN + Stock LibreDesk on the Singapore (`sgp1`) Bootstrap VPS**:

1. **`T - 7 Days` (Shadow Rehearsal):**
   - Provision the `4 GB RAM` Singapore Ubuntu 24.04 VPS, deploy `docker-compose.prod.yml`, configure Cloudflare R2 bucket, and run `rzv:verify-backup-restore`.
   - Export a non-locking snapshot of Inspirit's Namecheap MariaDB + `storage/` media and run `rzv:migrate-inspirit-mariadb` on the VPS. Verify `AT-75` reconciliation report (`0 IDR` folio delta across 100% of historical & future bookings).
   - Lower DNS TTL on `book.inspiritubud.com` (or booking subdomain) in Namecheap/Cloudflare to `60 seconds`.
2. **`T - 24 Hours` (Go-Live Preflight):**
   - Execute `rzv:preflight --account=inspirit-ubud` and confirm all `25` checks pass (TLS, DOKU production credentials, Channex/iCal endpoints, 2FA on `owner`/`accountant`, LibreDesk WhatsApp Cloud API webhook, R2 backup encryption).
3. **`T - 0` (`02:30–02:45 WITA` Low-Traffic `15-Minute` Cutover Window):**
   - Put Namecheap Laravel app into read-only maintenance banner (`php artisan down`).
   - Dump final MariaDB state + incremental storage files (`~90 seconds`), stream to Singapore VPS, run `rzv:migrate-inspirit-mariadb --verify-strict` (`~2 minutes`).
   - Update DOKU Notification URL, Channex Webhook URL, and OTA iCal export URLs (keeping legacy `/ical/{token}.ics` path 100% identical so Airbnb/VRBO require **zero URL edits**!).
   - Point DNS `A`/`AAAA` record to the Singapore VPS (Caddy serves instant TLS) and run live smoke checkout + webhook + QR Guest App verification.
4. **Instant `5-Minute` Rollback Plan:**
   - Keep Namecheap Laravel + MariaDB frozen (not deleted) for `14 days` post-cutover. If any critical P0 blocker surfaces during the cutover window, repoint DNS `A` record back to Namecheap (`60s` TTL) and run `php artisan up`.
