# Rezervate.com (ImmerShift Hospitality & Lifestyle AI OS) — Full Context Handoff

> **How to use this document in a new chat:** Attach or point the new chat to this file (`c:\Users\ASUS\Enos\INSPIRIT UBUD\IMMERSHIFT-AI-CONCIERGE-HANDOFF.md`) and say what you want to design, plan, or build next. Everything below reflects verified code, live staging status, and technical audits as of **21 Dec 2026**.

---

## 1. Strategic Context & Assets Already Built

You (Enos / **ImmerShift**) are building a multi-tenant hospitality & wellness SaaS ecosystem starting in Bali / SEA, with **two live/built proprietary assets** already in hand:

1. **Booking Engine + PMS Core (`Inspirit-Villa-Reservation-System`)**
   - **Repo path:** `c:\Users\ASUS\Enos\INSPIRIT UBUD\BOOKING ENGINE INSPIRIT\Inspirit-Villa-Reservation-System`
   - **GitHub:** `ImmerShift/InspiritVillaReservationSystem` (latest commit on `main`: `cce0d35`)
   - **Live staging:** `https://hotelbooking.immershift.com` (cPanel `immershi@s4396.sgp1.stableserver.net`, PHP 8.3, MariaDB, currently in staging demo mode)
   - **Stack:** Laravel 12, Blade, MariaDB, multi-tenant (`BelongsToAccount` + `TenantContext`), 5-Keeper architecture, strict CSP script nonces, `203/203` passing tests, `0` PHPStan errors.
   - **What it already owns:**
     - **Guest Storefront (Exely-grade):** Floating-label booking bar, 2-month price calendar, multi-villa self-serve cart, per-child age free-bedding policy, 16 languages, 30 live-synced FX currencies, draggable dual-handle budget slider, nearest available dates recommender, Google OAuth 2.0 autofill, GA4/GTM consent-gated tracking, editable poetic villa descriptions, DOKU checkout + staging demo simulator.
     - **PMS & Revenue Operations:** Tape-chart calendar, pooled Hotel Mode room types + unique Villa Mode units, Rate Plans, Seasons + Copy Year Rates, Inventory Grid, Promos & Add-ons, Group Blocks & Proposals (`/proposal/{token}`), Online Check-In + Registration Card PDF, Housekeeping status & mobile checklist, Night Audit, Cashier Shifts, Owner Portal & Statements, Month-End Accounting Lock, Append-only IDR Folio Ledger + Split Windows (A/B/C), Channel Manager (2-way iCal + Channex API hub), Reviews Hub, Guest Directory (profiles, avatars, venue photos, stay remarks, dietary notes), Guest Portal + Support Ticketing, Abandoned-Checkout Recovery + Pre-Arrival + Balance Reminder crons, `booking:preflight` go-live checker, and AES-256-CBC + HMAC encrypted R2 off-server backups + weekly restore drill.
     - **O(1) Search Scaling:** `AvailabilityChecker::prefetchForUnits()` and `blockedDatesForUnits()` batch search & calendar pricing in constant SQL queries (`<= 8` search queries across 16+ units).

2. **AI Concierge Plugin (`carmala-concierge-v1.0.4.zip`, derived from `Presence Concierge 3.2.0`)**
   - **Extracted source for inspection:** `C:\Users\ASUS\.gemini\antigravity\brain\f5545613-b380-436d-a6e8-fc1d6bc31b97\scratch\carmala-concierge\carmala-concierge\`
   - **Original uploaded zip:** `C:\Users\ASUS\.gemini\antigravity\brain\f5545613-b380-436d-a6e8-fc1d6bc31b97\.user_uploaded\media_1797857248939_21b567b6.zip`
   - Built by ImmerShift as a Chatlyn-inspired WordPress AI Concierge plugin for Carmala Bali Hyperbaric (`balihyperbaric.com`), using Claude (`claude-sonnet-4-6`) and Gemini (`gemini-3.8-flash`).

---

## 2. Study of Inntelo AI/OS — Complete Screenshot-Verified Breakdown

> **Source:** Directly verified from all **22 screenshots** of `inntelo.com/#system`, all 5 AI Agents, all 6 Channels, and all operational OS modules.

### Inntelo's 3-Ring AI/OS Architecture (`inntelo.com/#system`)
Inntelo connects **GUESTS (any channel, any language)** on one side and **TEAMS (any channel, any language)** on the other side through one unified `AI/OS` core:

1. **Outer Ring — 6 Guest & Team Channels (all detailed from screenshots):**
   - **Messaging (WhatsApp / SMS / RCS):** Verified green-tick Meta Business profile, rich interactive messages (images, menus, buttons, payment links, location pins), **voice notes & instant multilingual translation**, opted-in broadcast campaigns, SMS/RCS fallback, instant team handover with full context + task list.
   - **Website Chatbot:** Instant answers on any page, live PMS availability & booking, secure payment in chat, **"Continue on Messaging"** (1-tap thread handoff to WhatsApp preserving continuity), brand-matched no-code widget, consented lead capture & follow-up.
   - **Email Channel:** 24/7 shared reservations/front-desk inbox automation, live PMS rates & payment links in replies, house-style tone & 50+ language matching, **attachment comprehension** (reads booking confirmations, passport IDs, invoices directly from threads), email requests converted to tracked tasks, smart team handover with summary + draft reply.
   - **Guest App / Digital Directory ("1 scan — nothing to download"):** QR-launched living web directory replacing printed villa/hotel compendiums; content adapts automatically by stay stage (booking → arrival → in-stay → departure); dining menus with photos/allergens & instant ordering; instant spa/activity/facility booking; embedded upsells; AI Concierge chat & call button on every screen.
   - **Voice / Phone Channel:** Instant 24/7 call answering (no press-1 IVR menus), natural 50+ language voice AI across full stay journey, live availability checks & phone bookings, in-call requests logged as tracked tasks, works via free web calls or in-room landline.
   - **Kiosk & Booth:** Freestanding lobby or compact tabletop self-service check-in (ID verification + payment), express checkout (<1 min), human-like on-screen AI avatar, built-in digital directory.

2. **Middle Ring — 5 Specialized AI Lifecycle Agents** *(not 1 generic chatbot!)*:
   - **AI Booking Agent:** Instant personalised answers, live PMS booking availability & rates, secure payments & deposits *inside the conversation*, pre-arrival upsells, 50+ languages, guest preferences capture (trip purpose, likes/dislikes saved per stay).
   - **AI Arrival Agent:** Contactless online check-in (registration, ID, payment), PMS-ready digital registration cards, digital room keys (smart-lock integration), pre-arrival Q&A (directions, parking, timing), service upsells (transfers, early check-in, upgrades), guest preferences captured (pillow, floor, stay).
   - **AI In-Stay Agent:** 24/7 instant responses, smart task routing to the right department in the team app, **urgent issue escalation (live sentiment flags to managers *before checkout*)**, in-stay service bookings (tables, spa, activities in chat), real-time upselling, continuous 360° guest profile enrichment.
   - **AI Departure Agent:** Express guest checkout (folio, payment, receipts on phone), direct post-stay feedback capture, **smart review routing** (happy guests guided to Google/TripAdvisor; unhappy guests flagged privately for **smart service recovery** before reviews go public), personalised direct rebooking offers, automated **Lost & Found** routing to housekeeping.
   - **AI Team Concierge *(huge win for Bali villa/hotel staff)*:** *"Everything a team member needs to run their shift from the phone already in their pocket — no hardware, no training."* Staff log tasks by **message, voice note, or photo** (snap photo + room/villa name → auto-categorized & timestamped), smart assignment with priority & due time, **50+ team languages** (housekeeping/engineering write in Bahasa Indonesia, GM dashboard shows unified English!), **complete in the thread** (mark done + photo proof → **guest is notified automatically**), live manager progress view.

3. **Inner Ring — 11 Operational & Commercial OS Modules:**
   - **Guest Experience:** Live sentiment monitoring, sentiment flags, AI service-recovery coaching tips, guest personalisation tips surfaced before face-to-face moments, service analytics.
   - **Task Management:** Automatic task creation from any channel/agent, smart department/floor/shift routing, priorities & SLAs with late escalation, live ownership, automatic guest confirmation on completion, resolution analytics.
   - **Housekeeping Management:** Daily balanced task sheet allocations, live PMS room status, attendant mobile view (in staff's own language with photos & notes), supervisor inspection scoring & room release, cleaning-time productivity analytics, linen counts & Lost & Found.
   - **Engineering & Maintenance:** Reactive work orders, Planned Preventive Maintenance (PPM) schedules by asset & location, Asset Register & History (warranties, parts, costs), statutory compliance records, engineer mobile view, downtime/out-of-order & repeat-fault cost reporting.
   - **Customer Data Platform (CDP):** Real-time 360° unified guest profiles updated live from chats & stays, GDPR voluntary consent/opt-in, smart behavioural/value segments, commercial campaign manager, PMS/CRM sync, repeat-loyalty & LTV insights.
   - **Upselling & Personalisation:** Journey-triggered offers (booking, arrival, in-stay, departure), AI hyper-personalisation from 360° profile, dynamic upgrades/F&B/spa/late-checkout offers, **auto payment in chat**, incremental revenue-per-guest attribution.
   - **Audits & Checklists:** Daily/weekly/ad-hoc digital checklists with photo evidence & sign-off, scheduled audits, auto scoring & trends, **Failed Items → Auto-Routed Tasks**, safety/compliance (fire, legionella, food safety) & brand standard audits.
   - **Workforce Suite (Time & Attendance + Rotas & Scheduling + Labour Planning & Forecasting):** Mobile/device clock-in with location check, rota matching, late/overtime exception approvals, payroll export, absence/holiday balances; **Labour Planning**: PMS/event-driven workload forecasting (hours by dept/day), productivity standards (min/room/cover/task), staffing recommendations pushed into rota, live & forecast **Cost per Occupied Room (CPOR)**, budget tracking, and occupancy/rate scenario planning.
   - **Energy & Sustainability:** Energy/water/waste consumption tracking, Scope 1 & 2 carbon reporting, drift alerts, guest green opt-outs counted, meter/invoice import, ESG certification reports.

4. **Pricing Model Observed:** **Per Room / Per Month** modular pricing for Individual Hotels + **Group Pricing** (multi-property deployment & central reporting) for Hotel Groups.

### Inspirit Already-Built Coverage vs. Inntelo AI/OS (Why You Have a Massive Head Start)

| Inntelo AI/OS Pillar | Inspirit PMS Status Today | What Combining Carmala Brain + LibreDesk Adds |
|---|---|---|
| **AI Booking Agent** | ✅ Live availability, dynamic pricing, promos, multi-villa cart, DOKU checkout (`AvailabilityChecker`, `PricingEngineService`) | Add conversational LLM tool-calling + pre-filled checkout/payment links inside WhatsApp & Web Chat |
| **AI Arrival Agent** | ✅ Online Check-In, ID/Passport capture, signed Registration Card PDF, pre-arrival cron, dietary notes | Trigger interactively via WhatsApp/Chat + preference capture into Guest CDP (smart locks later) |
| **AI In-Stay Agent** | ✅ Add-on catalog, Folio posting, Guest Remarks, Support Tickets | Add 24/7 multilingual AI + live sentiment detection + automatic internal task routing + in-chat upsell payment links |
| **AI Departure Agent** | ✅ Folio balance/receipt PDF, Review Hub + moderation + AI reply drafting | Add express checkout ping, **sentiment-gated Google/TripAdvisor review routing** + private recovery alert + Lost & Found |
| **AI Team Concierge** | 🟡 Mobile-friendly Housekeeping status & notes only | **Build!** WhatsApp/LibreDesk voice+photo task logging in Bahasa Indonesia → English GM board → photo proof auto-notifies guest |
| **Task Mgmt & Engineering** | 🟡 Maintenance blocks & housekeeping notes only | **Build!** Unified `operational_tasks` + reactive work orders + SLA escalation + simple PPM & asset register |
| **Housekeeping Mgmt** | ✅ Clean/Dirty/Inspected/OOO + daily view | Add morning auto-allocation, supervisor inspection score, Lost & Found log |
| **Guest CDP & Upselling** | ✅ Guest profiles, avatars, venue photos, remarks, dietary notes, marketing opt-in, add-ons, promos | Add live chat-extracted preference tags, smart segments, journey-triggered WhatsApp upsells, incremental upsell attribution |
| **Digital Guest App (QR Directory)** | 🟡 Manage Booking + Online Check-In + Add-ons exist (plus printed `Inspirit Guest Book Nov 2025 FINAL.pdf`) | **Quick High-ROI Win!** Turn `/manage/{ref}` + QR villa cards into a zero-download living Digital Villa Compendium (stage-aware, dining/spa menus, instant folio ordering, AI chat) |
| **Email + WhatsApp + Web Channels** | 🟡 Outbound transactional email + basic web Support tickets | **LibreDesk covers all 3 natively!** 1 Laravel AI Brain answers Web Chat, WhatsApp (incl. voice notes via Gemini audio/Whisper), and Reservations Email (incl. reading PDF/ID attachments via Vision) |
| **Voice AI & Lobby Kiosks** | ❌ Not built | **Phase 4+ optional add-ons:** Voice via Gemini Live / Twilio / ElevenLabs reusing the *exact same* PMS tool layer; Kiosk is just a tablet wrapper around your existing Online Check-In & Express Checkout views |
| **Audits & Checklists** | ❌ Not built | High-ROI Phase 4 module: villa pre-arrival inspection checklist where any failed item auto-spawns a task |
| **Workforce (Rota/Labour/CPOR) & ESG** | ❌ Not built | **Intentionally defer (YAGNI):** Bali boutique villas/hotels don't buy PMS for payroll, CPOR labour planning, or Scope 2 carbon reports; add only when enterprise hotel chains demand it |

### Why This Is Strategically Crucial for ImmerShift
- **Defensibility & Pricing Power:** Standalone FAQ chatbots are commoditized ($19–$49/mo, high churn). A vertically integrated **Booking Engine + PMS + 5 Lifecycle AI Agents + Team Concierge + Task Dispatch** commands modular **per-room/per-villa monthly SaaS pricing** ($150–$500+/property/mo) with near-zero churn.
- **Vertical Integration Advantage:** Inntelo, Chatlyn, and Canary all pay integration taxes to sit atop third-party PMSs (OPERA, Mews, Cloudbeds). **ImmerShift already owns the PMS, Booking Engine, Folio Ledger, Housekeeping, Guest CRM, and Reviews natively.**
- **Repeatable Multi-Vertical Playbook:** The same 3-layer architecture (Booking/Scheduling Core + AI Concierge Brain + Omnichannel Inbox & Task Dispatch) serves luxury villas, boutique hotels, retreats, spas, and wellness/HBOT clinics (like Carmala) across Bali & SEA.

### Competitive Matrix: Enterprise Suites vs. AI Point-Solutions vs. ImmerShift

| Platform | Segment & Superpower | Signature Features to Borrow for ImmerShift | Gap That ImmerShift Exploits |
|---|---|---|---|
| **Oracle OPERA Cloud + Shiji (Daylight PMS + ReviewPro)** | **Enterprise Chains (100–1,000+ rooms)** — master PMS + OHIP APIs + Shiji ReviewPro reputation/NPS/case ticketing + AI review replies & messaging | Unified **Reputation + NPS Surveys + Operational Case Ticketing** loop (ReviewPro), centralized multi-property guest profile | Built for 5-star chains: $2k–$15k+/mo across multiple vendor contracts, months of onboarding, OHIP API tax, requires dedicated IT/revenue teams — completely out of reach for 5–80 room villas & boutique hotels |
| **Chatlyn** | **Add-on Messaging & WhatsApp AI** | 2-way translation, AI Drafts, Thread Summaries, Needs-Review self-learning queue (already started in Carmala!), WhatsApp broadcast studio | No native PMS, Booking Engine, or Folio Ledger; extra per-property SaaS bill on top of PMS |
| **Inntelo AI** | **Add-on Guest-to-Operations AI/OS** | **5 Lifecycle AI Agents**, **AI Team Concierge** (WhatsApp voice/photo tasks in staff's native language), Sentiment Escalation, Failed-Audit → Auto-Task | No native Direct Booking Engine or local Indonesia/DOKU fintech; requires third-party PMS |
| **Canary Technologies** *(20,000+ hotels)* | **Add-on Guest Fintech & Revenue Capture** | **QR Digital Tipping** (staff/housekeeping tips via QRIS/card, zero app), **Digital Payment / Authorization Links** (anti-chargeback signed evidence), **Dynamic Auto-Upsells** (auto-updates PMS & charges folio), **Digital Compendium**, **Smart Checkout → Review Booster**, **Group/Event Digital Contracts** | US/global enterprise card-auth focus; requires third-party PMS; not a native all-in-one PMS + Direct Booking Engine for Bali/SEA |
| **ImmerShift** *(Target Positioning)* | **All-in-One Direct Booking + PMS + AI/OS for Bali/SEA Villas, Boutique Hotels & Wellness (5–80 units)** | **"5-Star OPERA/Shiji/Inntelo/Canary stack in ONE box":** Direct Booking Engine + PMS + Folio + Reviews (Inspirit) + 5-Agent AI Brain (Carmala) + Stock LibreDesk Omnichannel Desk + QR Compendium/Tipping/DOKU Links + AI Team Concierge & Tasks | Needs Stage 1–3 execution (port Carmala Brain → attach LibreDesk → add Ops Tasks, Team Concierge, QR Compendium & Tipping) |

**Two Canary-inspired high-ROI wedges tailored for Bali/SEA:**
1. **QR Digital Tipping (via DOKU / QRIS / Card):** Guests scan a villa QR code or tap a link at Express Checkout to tip housekeepers/butlers/drivers with zero cash required — huge staff-retention win and an instant demo hook for villa/hotel owners.
2. **Signed Payment / Security Deposit / Group Retreat Contract Links:** Extend existing `/proposal/{token}` + DOKU checkout with 1-click payment/deposit links carrying timestamped signed policy acceptance (anti-chargeback proof) sendable straight inside WhatsApp/LibreDesk chat.

---

## 3. Code Audit of Your AI Concierge (`carmala-concierge-v1.0.4.zip`)

### File Inventory (14 files, WordPress plugin)
- `carmala-concierge.php` — Activation, 7 MySQL tables (`carmala_knowledge`, `carmala_contacts`, `carmala_conversations`, `carmala_messages`, `carmala_booking_clicks`, `carmala_train_log`, `carmala_appointments`), default options, 14 seeded HBOT KB entries, 90-day cleanup cron.
- `includes/helpers.php` — `carmala_build_prompt()` (system prompt + Permenkes 1787/2010 medical compliance + allow/block topics + escalation rules + top-priority trained Q&A + full KB), `carmala_call_claude()` & `carmala_call_gemini()` (with role-alternation normalization and `max_tokens` continuation), EN/ID language detector, `pdftotext` PDF parser, Klaviyo profile/list sync.
- `includes/rest-api.php` — WP REST API (`carmala/v1/*`) for KB CRUD, multi-format document upload (PDF, DOCX via `ZipArchive`, image OCR via Claude Haiku Vision), Contacts CRUD + CSV export, Dashboard + Click analytics, Conversations + Takeover/Handback/Agent Reply, Test & Train (`/train/ask`, `/train/approve`, `/train/correct`), public `/chat`, `/lead`, `/track-click`, `/widget-config`.
- `includes/scheduler.php` — Native time-slot availability + `.ics` generator + external iCal busy-feed conflict avoidance or Calendly handoff (off by default because it blocks whole slots without multi-seat chamber capacity).
- `admin/admin-page.php`, `admin/admin.js`, `admin/admin.css` — Chart.js analytics dashboard, Inbox, Contacts, KB, Test & Train, AI Behavior, Settings, Scheduler/Appointments.
- `public/widget.php`, `public/widget.js`, `public/widget.css` — Floating chat widget, bilingual chips, progressive lead capture after N messages, inline WhatsApp booking form triggered by `[[WHATSAPP]]`, inline scheduler triggered by `[[SCHEDULER]]`, GA4/GTM/Meta Pixel events.

### Strengths Worth Keeping & Porting into SaaS
1. **Prompt & Compliance Architecture:** Hard regulatory guardrails, topic allow/block lists, escalation rules, dual-LLM support (Claude + Gemini), truncation recovery, and EN/ID auto-detection.
2. **Chatlyn-Style "Test & Train" Self-Learning Loop:** Managers test questions, approve or correct weak AI responses, and corrections become `category='trained'` entries injected at **highest priority** above standard KB entries.
3. **Multi-Format KB Ingestion:** PDF, DOCX, TXT, plus **Vision OCR** to turn photos of printed price lists / menus into structured KB articles automatically.
4. **Structured UI Action Tokens (`[[WHATSAPP]]`, `[[SCHEDULER]]`):** Clean deterministic pattern where the LLM emits an intent token and the UI renders an interactive booking card/form rather than hallucinated URLs.
5. **Conversion Attribution:** Click tracking (`carmala_booking_clicks`) + GA4/GTM/Meta Pixel events + full chat transcript emailed on lead submission + Klaviyo sync.

### Architectural Ceilings & Specific Bugs Found
1. **No true 2-way WhatsApp / Email / Omnichannel inbox:** `[[WHATSAPP]]` kicks visitors out to a `wa.me/` link on a staff phone. Once they leave the widget, AI replies stop, transcript history breaks, and SLA tracking disappears.
2. **Live Agent Takeover doesn't push replies to the visitor:** `rest-api.php:677` switches `mode='agent'` and stores staff replies in `carmala_messages`, but `widget.js` never polls or uses WebSockets — visitors only see *"A team member is replying... reach us on WhatsApp"* and never receive typed agent replies inside the chat widget.
3. **Full-KB prompt stuffing & zero live PMS/business tools:** Every enabled KB row is stuffed into every LLM call (fine for 14 entries, costly/noisy at 200+ FAQs or multi-property catalogs). More importantly, the AI cannot query real-time availability, calculate dynamic prices, read booking status, post upsells, or create internal staff tasks.
4. **Single-tenant WordPress coupling:** Hardcoded `carmala_*` options/tables, hardcoded HBOT prompt strings, single WP admin permission (`manage_options`), no tenant isolation or role scoping.
5. **Small bugs/gotchas to fix in Carmala itself if deployed to clients:**
   - `carmala-concierge.php:142` & `219` set `'gemini-3.8-flash'` as the default/migrated Gemini model — verify that exact model slug against Google's live Gemini API before switching off Claude.
   - `carmala_rest_save_lead` runs `wp_mail()` + Klaviyo HTTP calls synchronously inside the visitor's POST request (slow if SMTP lags).
   - `carmala_extract_pdf_text()` calls PHP `exec()`, which is disabled on many shared hosts.
   - `carmala_rest_get_convs()` lacks pagination (`LIMIT`).

---

## 4. Study of LibreDesk (`github.com/abhinavxd/libredesk`)

- **What it is:** Modern, open-source, self-hosted omnichannel customer support platform (lightweight alternative to Intercom / Zendesk / Chatwoot, backed by Zerodha Tech).
- **Tech Stack:** Single **Go** binary backend + **Vue 3 / shadcn/ui** frontend + **PostgreSQL** (durable storage) + **Redis** (WebSockets, real-time state, queues). Runs via Docker Compose, single binary, or Railway (cannot run on shared cPanel PHP hosting).
- **Built-in Features:**
  - Unified Shared Inbox for **Email**, real-time **WebSocket Live Chat**, and **WhatsApp (Meta Cloud API)** (Telegram & Customer Portal on roadmap).
  - Teams, tags, custom statuses, custom contact/conversation attributes, snoozing, private internal notes, full-text search.
  - Automations (conditional tag/route rules), Macros, capacity-based Auto-Assignment, SLA targets + breach alerts, CSAT surveys.
  - Multilingual Help Center, built-in basic AI Assistant & Agent Copilot, granular RBAC, activity logs, OIDC/Google/Microsoft SSO.
  - **HTTP/JSON REST API** + **HMAC-signed Webhooks** with configurable retries (`Admin → Integrations → Webhooks`).

### Critical Startup Legal Rule: **GNU AGPLv3 License**
- LibreDesk is licensed under **AGPLv3**.
- **NEVER fork/modify LibreDesk's own Go/Vue source code** and host it closed-source as a SaaS — AGPLv3 requires disclosing source code for any modified network server software.
- **DO run stock, unmodified LibreDesk** as an external microservice/container and integrate strictly via its **REST API + signed Webhooks**. Your entire Laravel PMS, Booking Engine, and AI Concierge Orchestrator remain **100% proprietary closed-source IP**.

---

## 5. Combined Architecture: PMS (Inspirit) + AI Brain (Carmala) + LibreDesk

### Clean Separation of Responsibilities (3 Layers)

| Layer | System | Owns (Single Source of Truth) |
|---|---|---|
| **1. Core PMS & Commerce** *(Body)* | **Laravel App** (Inspirit / ImmerShift Core) | Multi-tenant accounts, live villa/room/slot inventory, pricing engine, DOKU payments, append-only Folio ledger, Guest CDP (preferences, dietary notes, stay history, remarks), Housekeeping & Operational Tasks, Reviews. |
| **2. Omnichannel Messaging & Human Desk** *(Mouth & Ears)* | **Stock LibreDesk** (Unmodified Go + Postgres + Redis sidecar) | Real-time WebSocket Live Chat, official WhatsApp Meta Cloud API, Email, Team routing, Auto-assignment, SLA timers, Macros, Internal Notes, CSAT, Agent UI. |
| **3. AI Concierge Orchestrator** *(Brain)* | **Multi-Tenant Laravel Module** (Evolved from Carmala / Presence) | Per-tenant persona & compliance guardrails, Claude/Gemini router, hybrid KB + Test & Train self-learning queue, **Live PMS Tool Calling**, and Proactive WhatsApp Journey automation. |

### Runtime Event Loop (The "Inntelo + Chatlyn" Flow)

```mermaid
sequenceDiagram
    participant Guest as Guest (WhatsApp / Web Chat / Email)
    participant LD as Stock LibreDesk (AGPLv3 Sidecar)
    participant AI as Laravel AI Brain (Evolved Carmala)
    participant PMS as Laravel PMS & Operations Core

    Guest->>LD: Sends message ("Need extra towels & late checkout?" or "Available 4-7 Jan?")
    LD->>AI: HMAC-signed Webhook (message.created)
    AI->>LD: Check tags/assignee (if human_takeover -> stay silent)
    AI->>PMS: Match Guest by E.164 phone/email + load active reservation
    AI->>LD: Sync PMS context to Contact/Conversation Custom Attributes (Chatlyn sidebar)
    AI->>PMS: Execute LLM Tool Calls (search_availability / lookup_reservation / create_task / request_addon)
    alt AI can resolve
        AI->>LD: Post AI reply via LibreDesk REST API
        LD->>Guest: Delivers reply natively on WhatsApp / Live Chat / Email
    else Escalation rule / low confidence / complaint
        AI->>LD: Tag human_takeover + Post AI Thread Summary Internal Note + Assign Team
        AI->>PMS: Log item into Manager "Test & Train / Needs Review" queue
    end
```

### Live PMS Tools to Expose to the AI Brain
1. **Pre-Stay Sales Tools:**
   - `search_availability_and_quote(checkin, checkout, adults, children, child_ages)` → calls `AvailabilityChecker` + `PricingEngineService` (zero hallucinated rates!) and returns a pre-filled `/checkout?...` deep link.
   - `nearest_available_dates(unit_code, checkin, checkout, guests)` → calls `AvailabilityChecker::nearestAvailableRanges()`.
2. **In-Stay & Post-Stay Service Tools (Inntelo Loop):**
   - `lookup_reservation(reference_or_phone)` → returns villa, dates, check-in/out time, balance due, Online Check-In link, or Manage Booking link.
   - `create_operational_task(unit_id, department, priority, summary, guest_request_id)` → creates a real tracked task for Housekeeping / Maintenance / Front Desk in Laravel Admin (with mobile staff view + completion ping back to guest!).
   - `quote_and_request_addon(reservation_id, addon_id, preferred_time)` → quotes active add-ons (floating breakfast, airport transfer, spa, late checkout) and logs/charges via Folio or sends payment link.
3. **Human Handoff & Learning Tools:**
   - `escalate_to_human(team, urgency, summary)` → adds `human_takeover` tag in LibreDesk, writes an internal bullet-point summary note for staff, routes to the team inbox, starts SLA timer, and queues the conversation in Laravel's **Test & Train** moderation queue.

### Proactive Guest Journeys (Laravel Scheduler → LibreDesk / WhatsApp Cloud API)
- Wire existing Laravel cron jobs (`booking:send-pre-arrival`, `booking:send-balance-reminders`, `booking:send-abandoned-recovery`, plus post-stay review invites) to also dispatch approved WhatsApp Business templates anchored to the guest's LibreDesk conversation — so any reply from the guest lands straight back in the AI + Staff unified inbox.

---

## 6. Lean 3-Stage Implementation Roadmap

### Stage 1 — Port Carmala Brain into Inspirit Laravel (0 New Infrastructure)
- Build a multi-tenant `App\Domain\Concierge` module (`concierge_kb_entries`, `concierge_train_logs`, `concierge_settings`, `concierge_conversations`) using `BelongsToAccount` & existing `TenantContext`.
- Port Carmala's dual Claude/Gemini client, prompt builder, compliance guardrails, multi-format KB upload, and **Test & Train** Admin UI into Inspirit Admin.
- Give the AI **read-only PMS tools** (`search_availability_and_quote`, `nearest_available_dates`, `lookup_reservation`) and embed the chat widget on Inspirit's guest storefront (`strict-CSP` nonce-safe!).
- *Outcome:* Immediate direct-booking conversion lift on existing cPanel staging with zero extra monthly server cost.

### Stage 2 — Connect Unmodified LibreDesk + WhatsApp Meta Cloud API
- Deploy stock **LibreDesk** (Docker Compose: Go binary + PostgreSQL + Redis) on a small Singapore VPS (`sgp1`, ~$10–$15/mo) or Railway.
- Connect Meta WhatsApp Cloud API, support Email (IMAP/SMTP), and LibreDesk WebSocket Live Chat.
- Build the bidirectional HMAC-verified webhook bridge (`POST /api/v1/concierge/webhooks/libredesk`) connecting LibreDesk to Stage 1's Laravel AI Brain.
- Sync PMS reservation & guest CRM fields (villa, stay dates, balance due, VIP/dietary notes) into LibreDesk Custom Attributes so agents see full PMS context beside every chat.
- *Outcome:* True 2-way WhatsApp + real-time human takeover + SLA tracking + multi-agent routing, keeping 100% AGPLv3 compliance.

### Stage 3 — Inntelo Operational Loop: Task Dispatch, AI Team Concierge & Departure/Recovery
- Add unified `operational_tasks` (departments: Housekeeping, Engineering/Maintenance, Front Desk, Concierge, Lost & Found; linked to `unit_id`, `reservation_id`, `libredesk_conversation_id`, assignee, priority, SLA due time, completion photo proof) + villa pre-arrival inspection checklists where **failed checklist items auto-spawn tasks**.
- Launch **AI Team Concierge** (same Laravel AI Brain on a staff WhatsApp/LibreDesk channel): Bali housekeepers/engineers send voice notes or photos in Bahasa Indonesia → AI creates/updates tasks in unified English on the manager dashboard → photo proof of completion automatically messages the guest in the guest's language!
- Enable **In-Stay Sentiment Flags** (urgent manager escalation before checkout) + **Departure Agent Review Routing** (happy guests guided to Google/TripAdvisor, unhappy guests routed privately to manager service recovery before reviews go public) + proactive WhatsApp upsells with in-chat payment links and incremental revenue attribution.
- *Outcome:* Full vertically integrated **AI Hospitality Operating System** (Booking Engine + PMS + Channel Manager + 5 Lifecycle AI Agents + Omnichannel Desk + Team Concierge & Task Dispatch) ready for modular per-room/per-villa SaaS pricing.

---

## 7. Multi-Vertical Platform Vision (Hotel/Villa → Restaurant → Spa → Salon → Clinic)

Your long-term roadmap expands beyond Hotels/Villas into **Restaurant Management**, **Spa Management**, **Salon Management**, and **Wellness/Clinics** (like Carmala HBOT).

### The Core Architectural Principle: **1 Shared Core + Pluggable Vertical Engines**
Never rebuild auth, payments, CRM, reviews, AI Concierge, or omnichannel messaging 5 separate times. Roughly **70% of every hospitality/lifestyle SaaS is identical**:

| Layer | Shared Across ALL Verticals (Build Once, Reuse Everywhere) | Vertical-Specific Module (Swaps Per Business Type) |
|---|---|---|
| **Identity & SaaS Core** | Multi-tenant `Account`, RBAC, Email 2FA, Audit Logs, Encrypted Backups, Preflight | — |
| **360° Customer CRM** | Unified contact profile (E.164 WhatsApp, email, allergies/dietary, preferences, visit history, LTV, marketing consent) | Vertical custom attributes (hotel stay prefs vs. salon hair formula vs. spa/clinic health screening) |
| **Fintech & Ledger** | Append-only IDR Folio Ledger, DOKU / QRIS / Cash, Tax & Service (++), Receipts, Cashier Shifts, Month-End Lock, **QR Digital Tipping** | Cross-charge to Villa/Room Folio (when Hotel + Spa + Restaurant share one resort!) |
| **Omnichannel Desk** | **Stock LibreDesk** (WhatsApp Cloud API + Web Chat + Email + SLAs + Human Takeover) | Department/team routing per vertical |
| **AI Concierge Brain** | Claude/Gemini router, guardrails, Test & Train loop, Vision OCR KB, Sentiment Recovery, Review Routing, **AI Team Concierge** | **Vertical Toolset** injected into the same AI Brain (`search_villas` vs. `search_tables` vs. `search_spa_slots`) |
| **Resource & Booking Engine** | *(Varies by vertical)* | **1. Hotel/Villa** *(built)*: Nightly `Unit`/`UnitType` ledger + OTA iCal/Channex<br>**2. Spa / Salon / Clinic**: Time-slot + practitioner/chair/chamber-seat capacity (`duration + buffer`), package/session credits, health/consent intake<br>**3. Restaurant / Beach Club**: Floor plan, table/zone covers, turn-time pacing, min-spend deposits, waitlist, F&B menu & kitchen tickets |

### Why This Compounding Strategy Wins in Bali & SEA
1. **Standalone SMBs (fast sales):** A Canggu salon, Ubud spa, Seminyak restaurant, or Denpasar HBOT clinic buys just their vertical + AI Concierge + LibreDesk WhatsApp inbox + DOKU/QRIS.
2. **Integrated Resorts (massive expansion ACV):** A Bali resort running your **Hotel/Villa PMS + Restaurant + Spa** gets **one guest profile, one WhatsApp AI Concierge, and one unified Split Folio** (room + dining + spa charges in one checkout) — something fragmented point solutions can't match.
3. **Ponytail Guardrail (avoid premature over-engineering):** Ship & monetize **Hotel/Villa + Stage 1–2 AI Concierge/LibreDesk** first. When designing the new AI Concierge module (`App\Domain\Concierge`) and Task Engine, simply keep the **Tool Interface** clean (`ConciergeToolContract`) so adding Restaurant/Spa/Salon tools later is plug-in, not a rewrite — do **not** build empty Restaurant/Spa/Salon tables until Hotel/Villa is live with paying clients.

---

## 8. `Rezervate.com` Locked Tech Stack (**PERN / Modern TypeScript + PostgreSQL**) & Laravel Conversion Mandate

**Decisions locked by founder:**
1. **`Rezervate.com` runs on PERN / Modern TypeScript** (PostgreSQL + Node.js/TypeScript API + Next.js/React + Redis + Stock LibreDesk).
2. **Full Laravel → PERN Conversion Mandate:** The existing battle-tested Laravel 12 app (`c:\Users\ASUS\Enos\INSPIRIT UBUD\BOOKING ENGINE INSPIRIT\Inspirit-Villa-Reservation-System`, commit `cce0d35`, `203` passing tests) **WILL be converted completely into `Rezervate.com`'s PERN stack** as **Vertical #1 (Hotel & Villa Booking Engine + PMS)** — with **100% feature & business-rule parity**, zero regressions, and a clean MariaDB → PostgreSQL cutover migration for Inspirit Ubud once parity tests pass. Meanwhile, Laravel stays live for Inspirit Ubud during the port so bookings never pause.

### Mandatory Laravel → PERN Parity Checklist (Do Not Drop Anything During Conversion)
Every single domain invariant & module from `Inspirit-Villa-Reservation-System` must port 1:1 into TypeScript + PostgreSQL:
- **5-Keeper Invariants:** Atomic night ledger (`UNIQUE(account_id, unit_id, night_date)` + expired-hold cleanup), deterministic integer-IDR pricing engine (Override > Season > Base + WeekdayRule + RatePlan + Bali ++ tax/rounding + child-age free bedding), append-only immutable Folio Ledger + Split Windows (A/B/C) + gap-free receipt numbering (`SELECT ... FOR UPDATE`), Month-End Accounting Lock, and idempotent DOKU webhook + refund workflows.
- **Guest Storefront (Exely-grade):** Floating-label booking bar, 2-month price calendar, self-serve multi-villa cart, nearest available dates finder, draggable dual-handle budget slider, 16 languages, 30 live-synced FX currencies, Google OAuth 2.0 autofill, GA4/GTM consent-gated tracking, editable poetic villa descriptions, Booking Terms & Cancellation Policy modals, strict CSP nonces.
- **Admin PMS & Revenue Ops:** Tape-chart calendar, Villa Mode + pooled Hotel Mode room types, Inventory Grid, Rate Plans, Seasons + Copy Year Rates, Promos & Add-ons, Group Blocks & Proposals (`/proposal/{token}`), Online Check-In + Registration Card PDF, Housekeeping mobile checklist, Night Audit, Cashier Shifts, Owner Portal & Statements, Channel Manager (2-way iCal with SSRF guard + Channex API hub), Reviews Hub, Guest Directory (avatars, venue photos, remarks, dietary notes), Guest Portal + Support Tickets (upgraded to Stock LibreDesk).
- **Reliability & Security:** PostgreSQL RLS multi-tenancy (upgrading `BelongsToAccount`), RBAC + unit-scope Gate 4, Email 2FA, abandoned-checkout + pre-arrival + balance-reminder crons, `preflight` readiness check, AES-256-CBC + HMAC encrypted R2 backups + weekly restore drill, and O(1) batched search queries.

### Why PostgreSQL beats MongoDB ("M" in MERN) for `Rezervate.com`
1. **Zero double-bookings & real money:** Night ledgers (`UNIQUE(tenant_id, unit_id, date)`), spa/table slot locks (`SELECT ... FOR UPDATE` / exclusion constraints), gap-free invoice numbers, and append-only financial folios require strict relational ACID transactions.
2. **Native Multi-Tenant Security (RLS):** PostgreSQL Row-Level Security isolates tenants at the database engine layer.
3. **`JSONB` + `pgvector` built in:** Gives MongoDB-style flexible schemas for per-vertical custom fields (hotel stay prefs, salon formulas, clinic intake) **plus** vector search for the AI Concierge knowledge base — zero extra database to operate.
4. **Same infra as LibreDesk:** Stock LibreDesk already runs on **PostgreSQL + Redis**.

### Locked `Rezervate.com` Stack & Secured Assets
- **Domain & Email:** `Rezervate.com` domain secured + Gmail/workspace email being claimed; shared hosting secured for initial build trial.
- **Trial Hosting Reality Check (verify in next chat):** Standard shared cPanel hosting rarely supports **PostgreSQL + Redis + LibreDesk (Go binary)** together. During the build trial, keep DNS on **Cloudflare Free**, verify whether the shared host exposes PostgreSQL/Node.js, and if not, run the PERN + LibreDesk trial on zero/low-cost cloud tiers (e.g., Neon/Supabase Postgres + Upstash Redis + Railway/Vercel/Singapore VPS) under `app.rezervate.com` / `desk.rezervate.com` while keeping the static/marketing site or Laravel staging on shared hosting.
- **Web / Storefront / Admin:** Next.js (App Router) + React + TypeScript + Tailwind + shadcn/ui
- **API & Workers:** Node.js / TypeScript (Express / Fastify / NestJS — confirm exact framework + Drizzle/Prisma in next chat) + BullMQ on Redis
- **Data:** **PostgreSQL** (ACID + RLS + `JSONB` + `pgvector`) + **Redis** (locks, caching, queues, real-time)
- **AI Brain:** TypeScript AI Concierge Orchestrator (Claude + Gemini + typed Zod vertical tools)
- **Omnichannel Desk:** Stock **LibreDesk** (unmodified AGPLv3 sidecar over REST API + HMAC webhooks)
- **Payments & Storage:** Cloudflare R2 + DOKU/QRIS + Cloudflare Turnstile

---

## 9. Open Architectural Decisions to Confirm in the Next Chat
1. **Node/TS Backend & ORM picks:** Express/Fastify vs. NestJS, and Drizzle vs. Prisma (for clean monorepo sharing with Next.js + Zod).
2. **Multi-tenant LibreDesk topology:** One shared LibreDesk instance using Teams/Inboxes per tenant (cheaper early on, weaker strict tenant isolation) vs. 1 lightweight LibreDesk container per paying hotel/brand (stronger isolation, clean custom domain/SSO).
3. **Hosting target:** Managed Singapore VPS (Docker Compose: Next.js + API + Postgres + Redis + LibreDesk) vs. PaaS (Vercel/Railway/Fly.io + managed Postgres/Redis).
4. **LLM default & cost control:** Claude Sonnet / Haiku vs. Gemini Flash for high-volume WhatsApp/voice/email chats, plus per-tenant monthly token budgets / rate caps.
5. **Vertical build order on `Rezervate.com`:** Hotel/Villa first (with Inspirit Ubud as flagship pilot) → Spa/Salon/Clinic (with Carmala as pilot) → Restaurant, or another order?
