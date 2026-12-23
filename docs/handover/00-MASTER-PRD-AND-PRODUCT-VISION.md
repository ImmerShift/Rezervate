# Volume 00 — Master PRD, Product Vision, Business Model & Roadmap

- **System:** `Rezervate.com` (by **ImmerShift**)
- **Document ID:** `RZV-SRS-VOL-00`
- **Version:** `1.0.0`
- **Status:** Baseline Locked (Founder-Approved Architecture & Scope)
- **Target Stack:** PERN / Modern TypeScript (`PostgreSQL 16 + RLS + pgvector`, `Fastify + Drizzle ORM + Zod`, `Next.js App Router`, `Redis 7 + BullMQ`, `Cloudflare R2 + Turnstile`, `DOKU / QRIS`, `Gemini 2.5 Flash + Claude Sonnet 4.6`, and unmodified stock `LibreDesk` AGPLv3 sidecar)
- **Reference Baseline Assets:**
  - Strategic Concept Handover: [PROJECT REZERVATE CONCEPTS.md](file:///c:/Users/ASUS/Enos/REZERVATE/PROJECT%20REZERVATE%20CONCEPTS.md)
  - Production PMS Parity Source (`cce0d35`): `Inspirit-Villa-Reservation-System` (Laravel 12, 47 tables, 69 domain services, 15 scheduled commands)
  - Operational Guest Compendium Grounding: `Inspirit Guest Book Nov 2025 FINAL.pdf` & `GUEST BOOK VI 2026.docx`

---

## 1. Executive Summary & Strategic Mandate

**Rezervate.com** is a multi-tenant **AI Hospitality & Lifestyle Operating System** engineered for independent villas, boutique hotels, resorts, wellness/longevity clinics, spas, and dining/beach-club venues across Bali and Southeast Asia.

Independent hospitality and lifestyle operators currently suffer from fragmented software and 15%–25% OTA commission leakage:
1. Bookings happen on OTAs or manual WhatsApp threads with slow human response times.
2. Guest messaging splits across personal WhatsApp phones, Instagram DMs, email, and OTA extranets with no shared inbox or audit trail.
3. Staff coordinate housekeeping, maintenance, airport drivers, and massage therapists over chaotic Bahasa Indonesia WhatsApp groups where tasks are routinely dropped.
4. Existing Western enterprise tools charge \$150–\$500+/month per module without native Indonesian DOKU/QRIS split-folio accounting, Bali compound `++` tax math, villa-owner management fee statements, or Bahasa↔English voice-note operations.

### 1.1 The Four-Pillar Synthesis
`Rezervate.com` unifies four proven capabilities into one multi-tenant TypeScript platform:
1. **100% Inspirit PMS & Direct Booking Engine Parity (Vertical #1 Core):** Zero-double-booking `NightLedger`, unique villas + pooled hotel room types, 7-step pricing cascade, Bali `++` tax engine, multi-villa cart, DOKU/QRIS checkout, append-only Split Folio (`Windows A/B/C`), Cashier Shifts, Night Audit, Villa Owner Statements, Interactive Proposals, Group/Retreat Blocks, Online Check-In with ink-verified digital signature, ReviewMinder Hub, 2-way SSRF-hardened iCal, and 2-way Channex ARI API sync.
2. **Chatlyn-Grade Omnichannel Engagement, Automation & WhatsApp Hub Built Inside the Booking Engine (on Stock AGPLv3 LibreDesk):** Combines WhatsApp Business Cloud API, Email (IMAP/SMTP), **2-way Booking.com & Airbnb OTA Guest Messaging**, Instagram DM, Facebook Messenger, and a **Rich Conversational Booking Webchat** into one shared team inbox—enriched automatically with live PMS stay/folio Custom Attributes, **30+ language real-time 2-way staff/guest translation**, **Automation Studio** event-driven guest journeys (abandoned-hold recovery, pre-arrival check-in, upsells, express checkout), and **segmented revenue-attributed WhatsApp Newsletters**, with zero modifications to stock LibreDesk source code.
3. **Hospitality AI Co-Pilot Suite & Closed-Loop Team Operations (`Gemini 2.5 Flash` + `Claude Sonnet 4.6`):** 24/7 AI Booking & Concierge Assistant (serving interactive room cards and pre-filled direct booking engine links), AI Email & Inbox Reply Drafter, AI Review Assistant, stage-gated `pgvector` + `tsvector` hybrid RAG, and internal Bahasa↔English Voice/Photo **AI Team Concierge** feeding a 15-minute SLA `operational_tasks` engine.
4. **High-ROI Canary Fintech & In-Stay Revenue Wedges:** No-download **QR Digital Guest Compendium & Structured In-Stay Ordering** (`/g/{stay_token}`), **QR Digital Staff Tipping** via DOKU/QRIS, and **Signed Payment/Deposit Authorization Links**.

---

## 2. Document Suite Map (8-Volume Aerospace Specification)

Every requirement in this specification carries a unique, testable identifier and cross-links across eight modular volumes:

| Volume | File | Scope |
|---|---|---|
| **Vol 00** | [00-MASTER-PRD-AND-PRODUCT-VISION.md](file:///c:/Users/ASUS/Enos/REZERVATE/docs/00-MASTER-PRD-AND-PRODUCT-VISION.md) | Vision, personas, shared-core vs vertical matrix, bootstrap economics, roadmap, ID taxonomy |
| **Vol 01** | [01-SYSTEM-ARCHITECTURE-STACK-AND-SECURITY.md](file:///c:/Users/ASUS/Enos/REZERVATE/docs/01-SYSTEM-ARCHITECTURE-STACK-AND-SECURITY.md) | Turborepo/PERN stack, Namecheap → lean 4 GB Singapore VPS topology, 4-Gate RBAC/RLS, CSP, R2 backups |
| **Vol 02** | [02-POSTGRESQL-RLS-SCHEMA-AND-MIGRATION-SPEC.md](file:///c:/Users/ASUS/Enos/REZERVATE/docs/02-POSTGRESQL-RLS-SCHEMA-AND-MIGRATION-SPEC.md) | Complete PostgreSQL 16 + RLS + triggers + `pgvector` DDL (~64 Phase 1 tables + Phase 2/3 vertical schemas) |
| **Vol 03** | [03-CORE-KEEPERS-BOOKING-PRICING-PAYMENTS-FOLIO-SRS.md](file:///c:/Users/ASUS/Enos/REZERVATE/docs/03-CORE-KEEPERS-BOOKING-PRICING-PAYMENTS-FOLIO-SRS.md) | Keepers 1, 2, 3 & 5: NightLedger, Pricing, DOKU/QRIS, Refunds, Split Folios A/B/C, Night Audit, Owner Portal |
| **Vol 04** | [04-CHANNEL-MANAGER-ICAL-AND-CHANNEX-ARI-SRS.md](file:///c:/Users/ASUS/Enos/REZERVATE/docs/04-CHANNEL-MANAGER-ICAL-AND-CHANNEX-ARI-SRS.md) | Keeper 4: 2-Way SSRF-hardened iCal sync, 5 safety guards, 2-Way Channex ARI outbox & HMAC booking webhooks |
| **Vol 05** | [05-STOREFRONT-DIGITAL-GUEST-APP-AND-ADMIN-UX-SRS.md](file:///c:/Users/ASUS/Enos/REZERVATE/docs/05-STOREFRONT-DIGITAL-GUEST-APP-AND-ADMIN-UX-SRS.md) | 16-lang storefront, QR Digital Guest Compendium & In-Stay Ordering, Guest Portal, Admin PMS UX, WCAG 2.2 AA |
| **Vol 06** | [06-AI-CONCIERGE-LIBREDESK-AND-TEAM-OPS-SRS.md](file:///c:/Users/ASUS/Enos/REZERVATE/docs/06-AI-CONCIERGE-LIBREDESK-AND-TEAM-OPS-SRS.md) | Chatlyn-in-Booking-Engine Hub on Stock LibreDesk: OTA Inbox, 2-Way Translation, Rich Booking Webchat, Automation Studio, WhatsApp Newsletters & AI Co-Pilots |
| **Vol 07** | [07-MULTI-VERTICAL-ENGINES-QA-MATRIX-AND-CUTOVER.md](file:///c:/Users/ASUS/Enos/REZERVATE/docs/07-MULTI-VERTICAL-ENGINES-QA-MATRIX-AND-CUTOVER.md) | Vertical #2 (Wellness/Clinic) & #3 (Dining/Beach Club) specs, 22 BullMQ jobs, `AT-01..AT-75`, Inspirit cutover |

---

## 3. Target Personas, Actors & Tenant Archetypes

### 3.1 External & Internal Actors
| Actor ID | Actor | Primary Interfaces | Key Goals & Constraints |
|---|---|---|---|
| `ACT-GUEST` | **Prospective / In-Stay Guest** | Public Storefront, WhatsApp, IG, Web Chat, Guest Portal, QR Guest App `/g/{token}` | Instant price transparency in local display currency (30 FX), 3-step direct checkout, mobile passport check-in, 24/7 concierge answers, frictionless QRIS/card ordering & tipping without app download |
| `ACT-OWNER` | **Tenant Owner / GM** (`owner`) | Admin Dashboard, Reports, Forecast, Settings, Billing | Direct-booking commission savings KPI, Occupancy/ADR/RevPAR, 180-day forecast, accounting period lock, full tenant control |
| `ACT-MGR` | **Operations / Property Manager** (`manager`) | Calendar, Reservations, Proposals, Groups, Channels, LibreDesk, AI Studio | Resolve channel conflicts, send retreat proposals, monitor SLA escalations, train AI overrides, run Night Audit |
| `ACT-RES` | **Reservations / Front Desk Agent** (`reservations`) | Tape Chart, Reservations, Cashier Shift, LibreDesk Inbox | Assign physical pooled rooms, check guests in/out, collect deposits/incidental folio Windows A/B/C, take over live chat when escalated |
| `ACT-HK` | **Housekeeping & Maintenance Staff** (`housekeeping`) | Mobile Housekeeping Board, Internal WhatsApp (`AI Team Concierge`) | View prioritized room turnovers (`0..110`), complete 5-point checklists, report broken items via Bahasa voice notes or photos |
| `ACT-ACCT` | **Accountant / Finance** (`accountant`) | Daily Cash Ledger, Folio CSV, Cashier Shifts, Owner Statements, Refunds | Formula-safe CSV exports, immutable append-only ledger auditability, monthly period close, prorated villa-owner payouts |
| `ACT-MKT` | **Marketing / Content Lead** (`marketing`) | Promos, Rate Plans, Media, ReviewMinder Hub, AI KB, Search Demand | Manage 16-language storefront copy/photos, promo codes, Google Places review replies, unmet search demand analysis |
| `ACT-VOWNER` | **External Villa Owner** (Signed Portal) | Signed `/owner-statement/{token}` & PDF/CSV | Transparent monthly occupancy, gross room revenue, management fee deduction, and maintenance expense statements (scoped strictly to owned units) |
| `ACT-PLAT` | **ImmerShift Platform Admin** (`developer`) | Tenant Provisioning CLI / Super-Admin, Health, Token Caps, Backups | Onboard new tenants, bind custom domains & LibreDesk inboxes, enforce LLM token budgets, verify weekly R2 backup restore drills |

### 3.2 Multi-Vertical Tenant Archetypes
1. **Archetype V1-A — Boutique Villa Estate (Reference Pilot: Inspirit Ubud):** 8 unique villas + Yoga Shala, individual absentee villa owners (`villa_owners`), multi-villa retreat buyouts, interactive proposals, rich in-stay transport/massage/floating-breakfast catalog.
2. **Archetype V1-B — Boutique Hotel / Resort:** 15–100 rooms grouped into pooled `unit_types` (e.g., *Deluxe Suite × 10*), collapsing identical rooms into 1 storefront category card and deferring physical room `#101..#110` assignment to front desk.
3. **Archetype V2 — Wellness, Spa, Salon & Regulated Clinic:** Multi-seat shared wellness suites/equipment (`seat_capacity >= 1`), private 1-on-1 treatment rooms, and pooled practitioners (e.g., 5 massage therapists or stylists), service duration + room-sanitization buffers, 5x/10x/20x session package credit wallets, tenant-configurable health/allergy/contraindication intake forms, and non-diagnostic clinical AI guardrails.
4. **Archetype V3 — Restaurant, Cafe & Bali Beach Club:** Floor-plan zones (Jungle Deck, Pool Daybeds), combinable tables, 15-minute seating pacing caps, turn-time windows, and DOKU/QRIS minimum-spend or per-cover deposit holds.

---

## 4. Shared Core vs. Pluggable Vertical Resource Engines

Per Founder Decision **A6**, `Rezervate.com` specifies the Shared Core plus all three Vertical Engine contracts upfront so database abstractions, AI tool interfaces, and folio accounting never require architectural rework—while **strictly gating Phase 1 engineering execution to Shared Core + Vertical #1**.

```mermaid
flowchart TD
    subgraph CORE["Shared Multi-Tenant Platform Core (~70% of Codebase)"]
        C1["Identity, 4-Gate RBAC, PostgreSQL RLS, 2FA, Audit & RZV1 R2 Backups"]
        C2["360° Customer CRM (Guests, Preferences, VIP/DNB, Remarks, Consent)"]
        C3["Commerce & Append-Only IDR Split Folio (Windows A/B/C, DOKU/QRIS, Tax ++, Tipping)"]
        C4["Stock LibreDesk Omnichannel Hub (WhatsApp, Email, IG, FB, Web Chat)"]
        C5["Native Hospitality AI Brain (pgvector RAG, Stay-Aware Context, Gemini Flash + Claude Sonnet)"]
        C6["Unified Operational Task Engine + Bahasa/English AI Team Concierge + ReviewMinder"]
    end

    subgraph ENGINES["Pluggable Vertical Resource Engines (~30% via ResourceBookingEngine Interface)"]
        V1["Vertical #1: Hotel, Villa & Resort Engine (Phase 1 Build)\nNightLedger UNIQUE(unit_id, night_date), Pooled UnitTypes, 2-Way iCal & Channex ARI"]
        V2["Vertical #2: Wellness, Spa, Salon & Clinic Engine (Phase 2 Build)\nTime-Slot Multi-Seat/Practitioner Ledger, Session Package Wallets, Health Intake"]
        V3["Vertical #3: Restaurant & Beach Club Engine (Phase 3 Build)\nZones/Tables, Combinable Groups, 15m Pacing, Turn-Time, Min-Spend Deposits"]
    end

    CORE --> V1
    CORE -. "Typed Contract Specified Now / Built in Phase 2" .-> V2
    CORE -. "Typed Contract Specified Now / Built in Phase 3" .-> V3
```

| Capability Domain | Shared Core (All Verticals) | Vertical #1 (Hotel/Villa) | Vertical #2 (Wellness/Clinic) | Vertical #3 (Dining/Beach Club) |
|---|---|---|---|---|
| **Atomic Inventory Lock** | Transaction & cache-version wrapper | `unit_nights` (`unit_id + night_date`) | `slot_allocations` (`resource_id + slot_range`, `seats_used <= seat_capacity`) | `table_reservations` (`table_id + seating_window`) |
| **Pricing & Tax Math** | Integer IDR, Bali `++` compound/additive, promos, FX display | 7-step nightly cascade, extra guest age allocation, LOS plans | Per-treatment / per-pax tier, practitioner tier, package credit redemption | Per-cover deposit, daybed minimum spend, holiday surcharge |
| **Payments & Ledger** | DOKU/QRIS, schedules, `folio_lines` Windows A/B/C, receipts, cashier shifts | Deposit + balance due `N` days pre-arrival, owner payouts | Full prepay, deposit, or 1-click wallet credit deduction | Pre-auth / deposit credited to POS/folio check, cutoff forfeit |
| **AI Concierge Tools** | RAG FAQ, human handoff, task creation, payment link, review capture | `check_stay_availability`, `create_stay_hold`, `order_in_stay_service` | `check_treatment_slots`, `book_treatment`, `check_package_balance` | `check_table_availability`, `book_table_or_daybed`, `join_waitlist` |

---

## 5. Commercial Packaging, Token Economics & Bootstrap Infrastructure Strategy

### 5.1 Bootstrap Infrastructure Policy (Founder Decision A4)
To protect cashflow before SaaS MRR scales:
1. **Zero Disruption During Build (`\$0/mo` extra server spend):** Inspirit Ubud's existing Laravel 12 PMS remains running untouched on **Namecheap shared cPanel hosting** throughout Phase 1 development. All `Rezervate.com` engineering, automated integration suites (`AT-01..AT-75`), and MariaDB → PostgreSQL migration rehearsals run locally via Docker Compose.
2. **Pilot Launch ("Lean Single-VPS Bootstrap Profile" — ~\$12–\$24/mo):** Because shared cPanel hosting cannot run PostgreSQL 16 (`pgvector`), persistent Redis/BullMQ workers, or the Go-based stock LibreDesk binary, pilot launch deploys onto **one affordable `4 GB RAM / 2 vCPU` Singapore (`sgp1`) Linux VPS** (DigitalOcean, Vultr, Linode/Akamai, or Hetzner Singapore) running all containers under strict memory caps (`< 2.8 GB` total RAM) paired with **Cloudflare Free CDN/WAF/Turnstile** and **Cloudflare R2** (10 GB/mo free tier) for media and encrypted off-server backups. Namecheap continues managing domains/DNS.
3. **Revenue-Funded Scale-Up:** Only after paid tenant MRR crosses threshold (`>= 10–15 active properties`) does infrastructure scale vertically to an `8 GB RAM` VPS (`~\$36–\$48/mo`) or split PostgreSQL onto a dedicated managed instance.

### 5.2 Target SaaS Packaging & LLM Cost Guardrails (Founder Decision A5)
| Plan Tier | Target Customer | Included Modules | Monthly AI Token Cap (Hard-Enforced) |
|---|---|---|---|
| **Starter Direct** | Small 1–5 villa operator or single salon/cafe | Direct Booking Engine, PMS/Calendar, DOKU/QRIS, Split Folio, 2-Way iCal | Optional add-on (or 250 AI replies/mo on `Gemini 2.5 Flash`) |
| **Growth AI** | 5–25 unit boutique villa/hotel or wellness clinic | Full PMS + 2-Way Channex OTA Hub + Stock LibreDesk Inbox + 5 AI Agents + QR Guest Compendium & Tipping | `3,000` guest/staff AI turns/mo (~Rp 75,000–150,000 raw LLM cost via `Gemini 2.5 Flash` + capped `Claude Sonnet 4.6` escalations) |
| **Pro / Multi-Property** | Resort, management company (Inspirit + multi-estate), multi-branch clinic/beach club | Multi-property switcher, Villa Owner Portal & Statements, Retreat Proposals & Group Blocks, Custom Domain, Priority SLA | `12,000` AI turns/mo + metered overage pack; optional dedicated LibreDesk container |

---

## 6. Phased Engineering Roadmap & Scope Gates

| Phase | Milestone | Entry Criteria | Exit Gate (Definition of Done) |
|---|---|---|---|
| **Phase 1A** | **Monorepo, PostgreSQL 16 RLS Schema & Deterministic Keepers** | SRS baseline locked | Turborepo boot, all Phase 1 migrations + RLS + folio immutability triggers applied, Keepers 1/2/3/5 unit & concurrency tests green |
| **Phase 1B** | **2-Way Channel Manager (iCal + Channex ARI) & Storefront/Guest Portal** | Phase 1A green | 16-lang storefront, `<300ms` O(1) search, pooled + unique booking checkout, Online Check-In Reg Card PDF, Proposals, iCal + Channex webhook tests green |
| **Phase 1C** | **Admin PMS Back-Office, Night Audit, Owner Portal & MariaDB ETL** | Phase 1B green | Full parity with Inspirit `cce0d35` (`AT-01..AT-60`), lossless MariaDB → Postgres ETL verified against Inspirit snapshot (`rzv:verify-migration`) |
| **Phase 1D** | **Stock LibreDesk Sidecar, 5 AI Agents, QR Guest Compendium & Tipping** | Phase 1C green | Stock LibreDesk HMAC bridge, `pgvector` RAG + Knowledge Studio, 5 AI agents + Bahasa voice/photo Team Concierge, `/g/{stay_token}` ordering & QRIS tipping (`AT-61..AT-75`), Inspirit Ubud production cutover on Singapore VPS |
| **Phase 2** | **Vertical #2 — Wellness, Spa, Salon & Clinic Engine** | Phase 1D live in production | Multi-seat/practitioner `slot_allocations`, 5x/10x/20x package credit wallets, configurable health/consent intake, clinical compliance guardrails, first Wellness/Spa tenant live |
| **Phase 3** | **Vertical #3 — Restaurant, Cafe & Beach Club Engine** | Phase 2 live in production | Floor-plan zones/tables, combinable table solver, 15m cover pacing, turn-time engine, daybed min-spend deposit checkout, walk-in waitlist |

> [!IMPORTANT]
> **Ponytail Anti-Bloat Mandate:** Phase 2 and Phase 3 database tables (`slot_allocations`, `guest_package_wallets`, `dining_tables`, etc.) are fully specified in Vol 02 and Vol 07 so `ResourceBookingEngine`, `folio_lines`, `operational_tasks`, and `guests` never need breaking schema changes—but **zero Phase 2/3 tables or UI screens may be built before Phase 1D ships to production**.

---

## 7. Requirement ID Taxonomy & Master KPIs

### 7.1 Requirement Identifier Prefixes
- `ARCH-xx`: Architecture, Monorepo, Infrastructure, Deployment & Multi-Tenancy
- `SEC-xx`: Authentication, 4-Gate RBAC/RLS, Cryptography, CSP, SSRF & Backups
- `DB-xx`: PostgreSQL Schema, Constraints, Triggers, Indexes & Migration Integrity
- `BR-01..BR-45`: Non-Negotiable Domain Business Invariants (100% superset of Inspirit `BR-01..BR-32`)
- `FR-K1..K5-xx`: Functional Requirements for Core Keepers 1–5 (NightLedger, Pricing, Payments, Channels, Folio/Accounting)
- `FR-UX-xx`: Public Storefront, QR Digital Guest Compendium, Guest Portal & Admin PMS UX Requirements
- `FR-AI-xx`: Stock LibreDesk Bridge, Hybrid RAG, 5 AI Agents, Tool Schemas & Operational Tasks
- `FR-V2-xx` / `FR-V3-xx`: Vertical #2 (Wellness/Clinic) & Vertical #3 (Restaurant/Beach Club) Requirements
- `NFR-xx`: Performance, Reliability, Accessibility (WCAG 2.2 AA), Observability & Cost Targets
- `AT-01..AT-75`: Automated & Pre-Cutover Acceptance Verification Cases

### 7.2 System-Level Success Metrics
1. **Zero Double-Bookings (`0` tolerance):** Database-enforced `UNIQUE(unit_id, night_date)` (and atomic `FOR UPDATE` seat locks in V2) under 50-way parallel race testing.
2. ** Ledger Accuracy (`0 IDR` drift):** 100% integer `BIGINT` IDR arithmetic with database-level `BEFORE UPDATE OR DELETE` immutability triggers on `folio_lines`.
3. **Search & Storefront Latency:** Availability search API `p95 < 150 ms` (`<= 8` SQL queries regardless of unit count); public storefront LCP `< 2.0 s` on 4G Bali mobile connections.
4. **AI Concierge Resolution & Cost:** `>= 75%` Tier-1 guest inquiries answered autonomously within `< 4 s` (`p95`), zero hallucinated prices/availability (100% tool-grounded), and raw LLM cost `< 5%` of tenant subscription MRR.
5. **Direct Conversion & In-Stay Uplift:** Measurable `"Commission saved this month"` tracked per tenant + frictionless QR in-stay ancillary capture posted straight to Folio Window B or paid via instant QRIS.
