# Volume 05 — Public Storefront, QR Digital Guest App, Guest Portal & Admin PMS UX/WCAG SRS

- **Document ID:** `RZV-SRS-VOL-05`
- **Version:** `1.0.0`
- **Parent:** [00-MASTER-PRD-AND-PRODUCT-VISION.md](file:///c:/Users/ASUS/Enos/REZERVATE/docs/00-MASTER-PRD-AND-PRODUCT-VISION.md)
- **UX Audit Sources Incorporated:** `Design review - booking engine 2026-12-16.md`, `Accessibility audit - Inspirit Ubud demo 2026-12-07.md`, `Exely study`, and `Inspirit Guest Book Nov 2025 FINAL.pdf` / `GUEST BOOK VI 2026.docx`.

---

## 1. Unified Design System, Copy Discipline & WCAG 2.2 AA Mandate (`FR-UX-01`..`FR-UX-07`)

- **`FR-UX-01` (One Shared Design Token System Across Guest & Admin):** Guest Storefront, QR Guest App, Proposals, and Admin PMS MUST consume one unified Tailwind/`shadcn/ui` token layer (`packages/ui`) supporting tenant brand accent/logo customization without forking spacing, typography, focus-ring, or elevation primitives.
- **`FR-UX-02` (Date, Time & Currency Formatting Standards):**
  - All human-readable dates use unambiguous **day-first formatting** (`Fri 12 Feb 2027` or locale-equivalent day-month-year; never ambiguous `02/12/2027`).
  - Times display `24-hour` format with explicit timezone badge (`15:00 WITA`).
  - IDR prices render as `Rp 3,250,000` (or `IDR 3,250,000`); when a foreign display currency is selected (e.g., `AUD 318.50`), every rate card and checkout summary displays `"Approx. AUD 318.50 · Charged in IDR (Rp 3,250,000)"`.
- **`FR-UX-03` (Single Primary Search CTA & Radical Honesty Disclosures):**
  - Primary availability search button uses one consistent label across hero, sticky bar, and unit pages: **`"Check availability"`**.
  - Every unit/category page renders a structured **`"Before you book"`** disclosure block (`units.before_you_book_notes` / `unit_types.before_you_book_notes`) surfacing physical realities upfront (e.g., steep jungle/treehouse stairs, open-air bamboo architecture, natural geckos/frogs, children mobility notes) to eliminate expectation-mismatch bad reviews.
- **`FR-UX-04` (WCAG 2.2 Level AA Hard Gate):**
  - Minimum interactive hit area: **`44 × 44 CSS px`** on all mobile and desktop controls (calendar day cells, guest +/- steppers, modal close buttons, housekeeping checkboxes).
  - Text contrast `>= 4.5:1` (`>= 3:1` large text & UI borders), including hero text overlays over video/photography via guaranteed scrim gradient.
  - Visible `:focus-visible` `2px` high-contrast outline; keyboard-navigable date-range picker; focus trap inside modals/drawers with exact focus restoration to trigger element on close; `"Skip to main content"` link as first focusable DOM node.
  - `aria-live="polite"` announcements for dynamic price recalculations, multi-villa cart updates, promo application, and validation errors.
  - Respect `prefers-reduced-motion: reduce` (pauses autoplay hero MP4/WebM video and disables smooth-scroll/slide transitions).

---

## 2. 16-Language Direct Booking Storefront (`FR-UX-08`..`FR-UX-16`)

### 2.1 Internationalization & Zero-CDN Flag Selector (`FR-UX-08`)
- Supports **16 languages** out of the box: `en` (English), `id` (Bahasa Indonesia), `fr` (French), `de` (German), `nl` (Dutch), `es` (Spanish), `it` (Italian), `pt` (Portuguese), `ru` (Russian), `sv` (Swedish), `ja` (Japanese), `ko` (Korean), `zh` (Simplified Chinese), `th` (Thai), `ms` (Malay), and `ar` (Arabic, with full `dir="rtl"` logical CSS layout `ms-*/me-*/ps-*/pe-*`).
- Language and 30-currency FX switcher renders **inline zero-CDN SVG flags** (zero third-party font/image requests, zero CSP leakage).

### 2.2 Conversion-Engineered Booking Flow (Exely Study + Inspirit Waves 1–4) (`FR-UX-09`..`FR-UX-15`)
1. **Hero & Sticky Search Bar (`FR-UX-09`):** Supports up to `8` sanitized WebP images or muted-loop MP4/WebM slides (`<= 20 MB`), check-in/check-out date picker pre-shading unavailable nights (`blockedDatesForUnits`), adults + children count with **individual child age selectors (`0..17`)** whenever `children > 0`, and optional promo code input.
2. **Dual Inventory Presentation (`FR-UX-10`):**
   - `inventory_mode = 'unique'`: Renders each physical villa with poetic 220-char `short_description`, `card_icon_codes`, bedroom/guest badges, WebP carousel, and exact stay total.
   - `inventory_mode = 'pooled'`: Collapses sibling rooms into one Room Category card with `"Only X rooms left"` scarcity badge (`X <= 3`).
3. **Rate Plan Comparison & LOS Upsell Teasers (`FR-UX-11`):** Expandable rate drawer per unit compares eligible plans (e.g., *Flexible Standard*, *Non-Refundable -15%*, *Bed & Breakfast +Rp 250k*) with clear refund deadline dates (`"Free cancellation until Fri 29 Jan 2027, 15:00 WITA"`) and highlights `ineligible_los_teasers` (`"Add 2 nights to save 10% with Weekly Rate"`).
4. **Smart Empty-State Recovery (`FR-UX-12`):** If requested dates are unavailable or violate `min_nights`/`CTA`, display exact reason (`"3-night minimum stay applies for these dates"`) + nearest +-7 day available alternative date chips + 1-click **"Ask Concierge for Alternatives"** opening the AI Booking Concierge pre-loaded with the guest's search context.
5. **Multi-Villa Cart & Age-Sorted Allocation Preview (`FR-UX-13`):** Guests booking retreats or family groups can add `2..N` villas/rooms into one unified cart, seeing transparent per-villa guest assignment (`PricingEngineService.allocateGuestsAcrossUnits`) and itemized extra-guest fees before checkout.
6. **Three-Step Frictionless Checkout (`FR-UX-14`):**
   - **1-Click Google OAuth Autofill** (`"Continue with Google"` fills verified name & email) or guest form (Full Name, Email, WhatsApp `E.164` with country dial picker, Country, Arrival ETA, Special Requests).
   - Optional Checkout Add-ons (`per_stay`, `per_night`, `per_guest`) with instant total refresh.
   - Payment Schedule breakdown (`Deposit due today: Rp X` vs `Balance due DD MMM YYYY: Rp Y`), `"Charged in IDR"` box, House Rules & Cancellation Policy checkbox, Cloudflare Turnstile token, and redirect to DOKU Checkout / QRIS with live `45-minute` hold countdown banner.
7. **External Website Embeds (`FR-UX-15`):** Lightweight `<script nonce>` / iframe-safe endpoints for embedding the **Direct Availability Search Bar** and **ReviewMinder Verified Reviews Carousel** (`/api/v1/embed/reviews/:code`) onto external WordPress, Webflow, or Framer marketing sites.
8. **Chatlyn-Style Rich Conversational Webchat & Booking Widget (`FR-UX-16`):** Single-line `<script>` widget embedded natively on the Rezervate Storefront and external hotel marketing websites. Goes beyond plain text chat by rendering **interactive date & guest pickers**, **live villa/room photo & price carousels**, **quick-reply intent chips**, **interactive GPS map cards**, and **Pre-Filled 1-Click Direct Booking Links** (`/?check_in=...&check_out=...&adults=...&units=...&rate_plan=...&promo=...`) that drop the guest directly into Rezervate's deterministic checkout with all parameters pre-populated.

---

## 3. Guest Self-Service Portal & Online Check-In (`FR-UX-17`..`FR-UX-20`)

- **`FR-UX-17` (Dual Access — Magic Stay Link + Guest Account Dashboard):** Guests can manage a specific stay via cryptographic magic link (`/portal/stay/:token`) OR sign into their `guest_users` account (`/portal`) to view all upcoming/past bookings. Linking historical bookings by email/phone requires 6-digit OTP verification (`ContactVerificationService`) so unverified accounts can never scrape bookings created under someone else's email.
- **`FR-UX-18` (Digital Online Check-In & Printable Registration Card):**
  - Collects Passport / KTP / KITAS number (encrypted at rest) + optional ID photo upload (stored in private R2 prefix), Nationality, Date of Birth, Flight Number, ETA, Preferred First-Morning Breakfast Time, Companion Full Names, and explicit acceptance of versioned `house_rules`.
  - Captures touch/mouse canvas signature, validates PNG magic bytes + dimensions + `>= 8` non-blank ink pixels, locks `online_checkins`, marks `online_checkin_done = true` on the front-desk manifest, and generates an official **Registration Card PDF**.
- **`FR-UX-19` (Self-Service Stay Actions):** Pay upcoming installment schedule via DOKU/QRIS, retry failed 3DS payment (`-R2`), download Payment Receipt / Tax Invoice / Cancellation PDFs, preview exact `RefundCalculator` entitlement before cancelling, request date/villa modification, and open verified Support Tickets (bridged 2-way into Stock LibreDesk).

---

## 4. QR Digital Guest Compendium & Structured In-Stay Ordering (`/g/:stayToken`) (`FR-UX-21`..`FR-UX-26`)

Grounded directly in `Inspirit Guest Book Nov 2025 FINAL.pdf` and `GUEST BOOK VI 2026.docx`, `/g/:stayToken` is a zero-download mobile web app accessed via booking confirmation link or in-villa bedside QR code.

### 4.1 Stage-Gated Compendium & Bali Cultural/Operational Guardrails (`FR-UX-21`)
| Compendium Section | `confirmed` (Pre-Arrival) | `checked_in` (In-House) | `checked_out` (Post-Stay) |
|---|---|---|---|
| Directions, GPS Map, Airport Transfer Booking, Packing/Weather Tips | Visible | Visible | Visible |
| Online Check-In CTA & Arrival ETA / Dietary Form | Highlighted Primary CTA | Completed Badge | Hidden |
| **Villa Wi-Fi SSID/Password & Room Safe Instructions (`BR-41`)** | **Hidden (Locked until Check-In)** | **Unlocked (1-Tap Copy)** | **Hidden** |
| House Rules, **Banjar Rp 2.5M Noise Penalty after `22:00`**, **`22:00–07:00 WITA` Staff Quiet Hours**, 3-Bin Eco Waste Guide, Tropical Wildlife & Humidity Guide | Visible | Visible | Hidden |
| Structured In-Stay Food, Transport, Massage, Yoga & Laundry Ordering | Pre-Bookable for Stay Dates | Live Ordering Active | Closed |
| Live Split Folio (`Window A & B`), Instant QRIS Settlement, **QR Team Tipping**, & Post-Stay Review CTA | Deposit/Balance Only | Live Balance + Tipping | Final Receipt + Tipping + Review |

### 4.2 Complete Structured In-Stay Service Catalog & Rule Engine (`FR-UX-22`..`FR-UX-25`)
Every orderable service validates real operational constraints deterministically before creating a `guest_service_orders` row and dispatching a departmental `operational_tasks` ticket:

| Category | Reference Items & Pricing Baseline (Tenant-Configurable) | Deterministic Validation & Scheduling Rules Enforced by Engine |
|---|---|---|
| **1. Daily Morning Breakfast** | `08:00–10:00` slot; `Rp 0` for included rate-plan guests (`1 main + beverage`), `Rp 60,000` per extra dish | **Hard `18:00 WITA` prior-evening cutoff** (`prior_day_cutoff_time = '18:00'`); after `18:00`, UI offers Chef's Surprise fallback or paid morning request subject to kitchen confirmation. |
| **2. Floating Breakfast & Flower Mandala** | Floating tray `Rp 300,000–750,000` + `Rp 150,000`/extra pax; Pool Flower Mandala add-on | **`24-hour` minimum advance notice**; mandatory dietary/allergy field; displays *"Flower mandala stays on pool max 3 hours to protect filtration"*. |
| **3. Home-Cooked Dining & Cooking Class** | Balinese Lunch/Dinner `Rp 250,000/pax`; Cooking Class `Rp 350,000/pax` (`07:30` Market Tour or `14:00` Session) | **`min_pax = 2`** enforced; Cooking Class enforces **`24-hour` advance notice**. |
| **4. Scooter Rental** | `Rp 100,000 / calendar day` | Date-range selector within stay dates; helmet count (`1` or `2`); mandatory international riding license & liability waiver checkbox. |
| **5. 3-Tier Private Transport Matrix** | **Vehicles:** `Regular Car (max 5 pax)` \| `ELF Short (max 11 pax)` \| `Toyota Hiace (max 15 pax)` | Enforces `pax + luggage` vehicle capacity; auto-applies **Day (`08:00–18:00`) vs Night (`18:01–07:59`)** airport tariff, destination zone matrix, or `5h / 10h` charter (`+10%/hr` overtime notice) + optional **Baby Car Seat (`+Rp 100,000`)**. |
| **6. In-Villa Massage & Facial** | Balinese Massage `Rp 150,000/hr`, Facial `Rp 220,000` | **`60-minute` minimum lead time**; checks `pool_key = 'massage_therapists'` (**max `5` concurrent therapists** across property during `[slot, slot + duration + 15m buffer)`); offers next available slot if full. |
| **7. Yoga Shala & Mat Rental** | Private Yoga Teacher `Rp 150,000/pax` (`min 4 pax`, `24h` notice); Mat Rental `Rp 25,000/day` or `Rp 50,000/stay` | Mat rental decrements `pool_key = 'yoga_mats'` (**`14-mat` physical inventory**) across requested dates so staff never over-promise mats. |
| **8. Laundry, Grocery & Babysitting** | Regular Laundry `Rp 20,000/kg` (`24–48h`), Express `Rp 40,000/kg` (same-day); Grocery Run `Rp 150,000/trip`; Babysitting `Rp 80,000/hr` or `Rp 500,000/8h` | Laundry records pickup request (`quantity` finalized by housekeeping upon weighing before posting `kg × rate` to Folio Window B); Grocery Run posts `Rp 150k` delivery fee + uploaded store receipt photo. |
| **9. Curated Tours & Social Impact** | Mt. Batur Sunrise (`02:00 AM` pickup), Rafting, E-Bike, Single/Tandem ATV, Fast Boats; **Niti Mandala Club** donation | ATV bookings require explicit checkbox acknowledging **100% same-day cancellation penalty**; Batur bookings auto-trigger early wake-up/breakfast box prompt. |

- **`FR-UX-26` (Quiet-Hours Order Handling & Folio Window B Settlement):**
  - Paid orders let the guest choose **Charge to Villa Folio (Window B)** or **Pay Now via QRIS / Card**.
  - Orders placed during **`22:00–07:00 WITA`** for next-day/future fulfillment confirm immediately to the guest while scheduling staff notification delivery for `07:00 WITA` (`operational_tasks.scheduled_for`), preventing non-emergency overnight staff wake-ups.

---

## 5. Admin Back-Office & Multi-Property PMS UX (`FR-UX-27`..`FR-UX-38`)

### 5.1 Progressive Navigation & Owner Hero KPIs (`FR-UX-27`..`FR-UX-28`)
- **Progressive Sidebar (`FR-UX-27`):** Top-level daily navigation stays capped at **9 primary items** (*Dashboard*, *Calendar*, *Reservations*, *Inbox [LibreDesk]*, *Tasks & Housekeeping*, *Rates & Availability*, *Channels*, *Reports & Forecast*, *More ▾*) plus the **Multi-Property Switcher** in the header (`All Properties` or single property). Secondary setup screens (*Units & Pooled Types*, *Promos & Add-ons*, *Guest Catalog*, *Cashier Shifts*, *Night Audit*, *Villa Owners*, *ReviewMinder*, *AI Concierge Studio*, *Settings & Preflight*) live cleanly grouped under *More / Operations / Finance*.
- **Owner Dashboard Hero KPI (`FR-UX-28`):** Displays **`"Commission saved this month"`** (`SUM(ota_commission_saved_idr)` across direct website, WhatsApp, AI Concierge, and proposal bookings using tenant's configured `ota_avg_commission_pct`, default `17%`) alongside Today's Arrivals, Departures, In-House Guests, Unassigned Pooled Rooms, Open Channel Conflicts, Expiring Holds, and Unacknowledged SLA Tasks.

### 5.2 Core Operational Workspaces (`FR-UX-29`..`FR-UX-38`)
- **`FR-UX-29` (Interactive Tape Chart Calendar):** Virtualized multi-week grid grouped by `UnitType` / `Unit`; color-coded bars for Confirmed, Active Hold (with countdown), Checked-In, Checked-Out, Owner/Maintenance Blocks, and External iCal bookings; top banner highlighting **Unassigned Pooled Reservations** with 1-click drag/assign to physical room `#101..#110`; click-drag empty dates to create Manual Booking, Proposal, or Block.
- **`FR-UX-30` (Reservation Workspace & Split Folio UI):** Tabbed drawer/page showing Stay Items, Guest 360° CRM badges (`VIP`, repeat count, dietary notes, structured remarks), Online Check-In status & Registration Card PDF, **3-Tab Split Folio (`Window A | Window B | Window C`)** with 1-click *"Move line to Window B/C"*, Record Payment, Post Incidental Charge, Issue Signed Payment Auth Link, and Refund Calculator modal.
- **`FR-UX-31` (Manual Booking & CSV Historical Importer):** Staff manual booking supports `website/whatsapp/phone/walk_in/agent` sources, custom price override (`manager`/`owner`), `0`-deposit confirm or `2h–72h` option hold link, and formula-safe CSV historical booking import (`imported_payment` isolation).
- **`FR-UX-32` (Inventory Matrix, Seasons, Rate Plans & Operational Intelligence):** Bulk date-range editor for `date_overrides` (rate, min-stay, CTA, CTD, stop-sell) overlaid with **deterministic `OperationalIntelligenceService` pricing hints** ( zero-LLM: flags `+10% / +15% High Demand` when 30-day occupancy `>= 75%` + 14-day `search_logs` surge, and `-10% Orphan Gap Fill` on 1–2 night unbooked gaps).
- **`FR-UX-33` (Housekeeping Mobile Board & Maintenance OOO):** Mobile-first card list sorted descending by **`turnoverPriority()` (`0..110` score** weighting same-day departure+arrival tight turnovers and guest ETA `< 14:00`); interactive 5-point checklist where marking any item **Failed / Broken** prompts a 1-tap photo upload and **auto-creates a linked `operational_tasks` + `maintenance_orders` ticket**; completing all 5 items transitions unit `dirty -> clean` (`inspected` by supervisor).
- **`FR-UX-34` (Cashier Shifts & Night Audit Wizard):** Shift open/close float reconciliation screen + guided 4-step Night Audit wizard rolling `current_business_date`.
- **`FR-UX-35` (Reports & `30/60/90/180d` Pact-Style Forecast):**
  1. *Owner Revenue & Occupancy Report:* Occupancy %, ADR, RevPAR, Live Net Cash, Channel Mix, 6-Month OTB rollup, and Zero-PII Search Demand (`unmet_pct`, top searched months).
  2. *Daily Check-In / Check-Out Operational Manifest:* Printable & CSV manifest with ETA, Online Check-In badge, Breakfast choice, and batched 1-query `outstanding_idr`.
  3. *Daily Payments & Cash Transactions Ledger:* Filterable by `online | bank_transfer | cash | qris` and `payment | refund | reversal`.
  4. *Revenue & Occupancy Forecast (`30 / 60 / 90 / 180` days):* Dual-layer monthly bars (`Confirmed OTB` vs `Total Pipeline` incl. active holds & tentative retreats) + **`At-Risk` tab** surfacing holds expiring `<= 24h`, overdue payment schedules, unpaid arrivals `<= 7d`, and passing group cutoffs.
- **`FR-UX-36` (Villa Owner Portal Management):** Generate monthly statements across all `villa_owners`, attach maintenance deductions, approve, mark paid, and copy signed `/owner-statement/:token` links.
- **`FR-UX-37` (ReviewMinder Hub):** Sync Google Places API v1 reviews, import OTA CSV reviews, generate branded print-ready QR posters (`/r/:slug`), draft deterministic topic-aware 1-click replies, and toggle featured storefront reviews.
- **`FR-UX-38` (Onboarding Wizard & 25-Point Go-Live Preflight `rzv:preflight`):** Guided setup for new tenants (Property Mode `villa|hotel|resort` → Units/Pooled Rooms → Seasons/Rates/Tax `++` → Policies/House Rules → DOKU Live Keys → Domain/LibreDesk/Channels) culminating in an automated 25-point readiness audit verifying SSL, DOKU webhook reachability, non-zero rates, policies, R2 backup encryption key, and 2FA enrollment on all `owner`/`accountant` users.
- **`FR-UX-39` (Automation Studio Visual Journey Builder):** Admin workspace to configure, toggle, and inspect event-driven Guest Journey workflows (`Abandoned Hold Recovery`, `Booking Confirmation`, `T-7d Transfer & Upsell`, `T-2d Online Check-In Nudge`, `Check-In Welcome`, `17:00 Breakfast Cutoff Reminder`, `19:00 Express QRIS Checkout`, `T+24h Sentiment & Review Funnel`) with delay timers, condition filters, WhatsApp→Email fallback, and per-step delivery metrics.
- **`FR-UX-40` (WhatsApp Business Studio & Revenue-Attributed Newsletters):** Meta WhatsApp Template manager (sync status, merge-field preview, media header upload) + Segmented Broadcast Wizard filtering 360° CRM guests (`marketing_opt_in = true`, `whatsapp_opt_out_at IS NULL`) with live audience count, pre-filled promo deep-link generator, and campaign ROI dashboard tracking Sent / Delivered / Read / **Direct Bookings & IDR Revenue Generated**.
