# Rezervate.com — Aerospace-Grade SRS / PRD & Architecture Repository

**Rezervate.com** (by **ImmerShift**) is a multi-tenant **AI Hospitality & Lifestyle Operating System** built for independent villas, boutique hotels, resorts, wellness/longevity clinics, spas, and dining/beach-club venues across Bali and Southeast Asia.

---

## Locked Architecture Baseline

- **Monorepo & Stack:** `pnpm` + `Turborepo` · `Next.js App Router` (TypeScript, Tailwind CSS, `shadcn/ui`) · `Fastify` + `Drizzle ORM` + `Zod` · `PostgreSQL 16` (`FORCE ROW LEVEL SECURITY`, append-only financial triggers, `pgvector` HNSW + `tsvector` GIN) · `Redis 7` + `BullMQ`.
- **Omnichannel & Engagement Hub ("Chatlyn-in-the-Booking-Engine"):** Stock unmodified **LibreDesk** (`GNU AGPLv3` clean-room sidecar over REST API + HMAC webhooks) unifying **WhatsApp Cloud API, Email, Booking.com & Airbnb OTA Messaging, Instagram, Messenger, and Rich Conversational Webchat** with live PMS Custom-Attribute sidebars, **30+ language 2-way staff translation**, **Automation Studio** lifecycle workflows, and **revenue-attributed WhatsApp Newsletters**.
- **Hospitality AI Co-Pilot Suite:** Tiered **`Gemini 2.5 Flash`** default + **`Claude Sonnet 4.6`** escalation, stage-gated `pgvector` + `tsvector` hybrid RAG, rich interactive room/villa cards with pre-filled direct booking links, AI Email & Review Drafters, Bahasa↔English Voice/Photo **AI Team Concierge**, and hard per-tenant monthly token budget caps.
- **Payments, Channels & Storage:** Indonesian **DOKU Checkout & QRIS**, 2-way SSRF-hardened **iCal** + 2-way **Channex ARI API**, **Cloudflare CDN / Turnstile / R2** (`RZV1` streaming AES-256 encrypted backups + weekly automated restore drills).
- **Bootstrap Hosting Strategy:** Zero disruption to live Namecheap shared hosting during Phase 1 build → pilot launch on a single memory-budgeted **`4 GB RAM` Singapore (`sgp1`) Linux VPS** (`~\$12–\$24/mo`, `< 2.8 GB` total container footprint) → revenue-funded scale-up.

---

## Complete Specification Suite (`docs/`)

| Volume | Specification Document | Key Contents |
|---|---|---|
| **Concept** | [PROJECT REZERVATE CONCEPTS.md](file:///c:/Users/ASUS/Enos/REZERVATE/PROJECT%20REZERVATE%20CONCEPTS.md) | Original strategic handover, market thesis (Inntelo, Canary, Exely), and asset inventory |
| **Vol 00** | [00-MASTER-PRD-AND-PRODUCT-VISION.md](file:///c:/Users/ASUS/Enos/REZERVATE/docs/00-MASTER-PRD-AND-PRODUCT-VISION.md) | Product vision, personas, Shared Core (~70%) vs Vertical Engines (~30%), SaaS tiers, bootstrap economics, phased roadmap (`Phase 1A–1D` → `Phase 2` → `Phase 3`) |
| **Vol 01** | [01-SYSTEM-ARCHITECTURE-STACK-AND-SECURITY.md](file:///c:/Users/ASUS/Enos/REZERVATE/docs/01-SYSTEM-ARCHITECTURE-STACK-AND-SECURITY.md) | Container diagrams, Turborepo layout, `4 GB` Singapore VPS memory budget, 4-Gate RBAC/RLS security, CSP nonces, SSRF firewall, `RZV1` R2 backups |
| **Vol 02** | [02-POSTGRESQL-RLS-SCHEMA-AND-MIGRATION-SPEC.md](file:///c:/Users/ASUS/Enos/REZERVATE/docs/02-POSTGRESQL-RLS-SCHEMA-AND-MIGRATION-SPEC.md) | Complete PostgreSQL 16 DDL (`73` Phase 1 tables + `10` Phase 2/3 vertical tables), RLS policies, `folio_lines` immutability trigger, lossless MariaDB → Postgres ETL |
| **Vol 03** | [03-CORE-KEEPERS-BOOKING-PRICING-PAYMENTS-FOLIO-SRS.md](file:///c:/Users/ASUS/Enos/REZERVATE/docs/03-CORE-KEEPERS-BOOKING-PRICING-PAYMENTS-FOLIO-SRS.md) | Invariants `BR-01..BR-42`, `NightLedger`, Pooled Rooms, Multi-Villa Cart, 7-step Pricing, Bali `++` tax, DOKU/QRIS, Split Folios `A/B/C`, Cashier Shifts, Night Audit, Owner Statements |
| **Vol 04** | [04-CHANNEL-MANAGER-ICAL-AND-CHANNEX-ARI-SRS.md](file:///c:/Users/ASUS/Enos/REZERVATE/docs/04-CHANNEL-MANAGER-ICAL-AND-CHANNEX-ARI-SRS.md) | Keeper 4: `SafeIcalFetcher`, 5 iCal anti-corruption safety guards, 2-way Channex ARI outbox & HMAC booking webhooks, analytics OTA deduplication |
| **Vol 05** | [05-STOREFRONT-DIGITAL-GUEST-APP-AND-ADMIN-UX-SRS.md](file:///c:/Users/ASUS/Enos/REZERVATE/docs/05-STOREFRONT-DIGITAL-GUEST-APP-AND-ADMIN-UX-SRS.md) | Unified design tokens, WCAG 2.2 AA, 16-language storefront, Guest Portal & Online Check-In, `/g/:stayToken` QR Digital Compendium & In-Stay Ordering, Admin PMS UX |
| **Vol 06** | [06-AI-CONCIERGE-LIBREDESK-AND-TEAM-OPS-SRS.md](file:///c:/Users/ASUS/Enos/REZERVATE/docs/06-AI-CONCIERGE-LIBREDESK-AND-TEAM-OPS-SRS.md) | Chatlyn-grade Guest Engagement Hub on Stock LibreDesk: OTA + Omnichannel Inbox, Live PMS Sidebar, 2-Way Translation, Rich Booking Webchat, Automation Studio, WhatsApp Newsletters & AI Co-Pilots |
| **Vol 07** | [07-MULTI-VERTICAL-ENGINES-QA-MATRIX-AND-CUTOVER.md](file:///c:/Users/ASUS/Enos/REZERVATE/docs/07-MULTI-VERTICAL-ENGINES-QA-MATRIX-AND-CUTOVER.md) | `ResourceBookingEngine` interface, Vertical #2 (Wellness/Clinic) & #3 (Dining/Beach Club), `22` BullMQ jobs, Acceptance Matrix `AT-01..AT-75`, Zero-Downtime Inspirit Cutover Runbook |
