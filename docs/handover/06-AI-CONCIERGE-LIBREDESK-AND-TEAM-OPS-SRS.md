# Volume 06 — Guest Engagement Hub ("Chatlyn-in-the-Booking-Engine" on Stock LibreDesk), Automation Studio, WhatsApp Newsletters & AI Co-Pilots SRS

- **Document ID:** `RZV-SRS-VOL-06`
- **Version:** `1.1.0`
- **Parent:** [00-MASTER-PRD-AND-PRODUCT-VISION.md](file:///c:/Users/ASUS/Enos/REZERVATE/docs/00-MASTER-PRD-AND-PRODUCT-VISION.md)
- **Schema Reference:** [02-POSTGRESQL-RLS-SCHEMA-AND-MIGRATION-SPEC.md](file:///c:/Users/ASUS/Enos/REZERVATE/docs/02-POSTGRESQL-RLS-SCHEMA-AND-MIGRATION-SPEC.md)
- **Locked Decisions Covered:** `A3` (Shared stock unmodified AGPLv3 LibreDesk container with per-tenant Inboxes/Teams + HMAC bridge), `A5` (Tiered `Gemini 2.5 Flash` default + `Claude Sonnet 4.6` escalation + per-tenant monthly token budget cap)

---

## 1. Strategic Architecture: Building Chatlyn Inside the Booking Engine on Stock LibreDesk

Standalone hospitality messaging platforms (such as Chatlyn) charge properties €150–€600+/month on top of their PMS/Booking Engine and rely on external PMS sync connectors. `Rezervate.com` builds the **entire Chatlyn capability suite natively inside the Booking Engine & PMS**, using **unmodified stock LibreDesk (AGPLv3)** as the real-time agent inbox transport while `Rezervate` powers the hospitality intelligence, PMS context, booking cards, automation flows, and WhatsApp revenue engine:

| Capability Pillar | How Standalone Chatlyn Works | How `Rezervate.com` + Stock `LibreDesk` Delivers It Natively |
|---|---|---|
| **1. Omnichannel + OTA Inbox** | SaaS inbox pulling WhatsApp, Email, Webchat, IG/FB, Booking.com & Airbnb | **Stock LibreDesk** unifies WhatsApp Cloud API, Email (IMAP/SMTP), Webchat, IG/FB, and **Channex 2-Way Booking.com & Airbnb Messaging** in one shared team inbox |
| **2. Live PMS Context Sidebar** | Requires external Mews/Opera/Apaleo API sync | Zero-latency internal sync pushes live `reservations`, `folio_lines` balances, `online_checkins`, and `VIP` CRM badges directly into **LibreDesk Contact & Conversation Custom Attributes** via REST API |
| **3. 30+ Language Translation Layer** | Translates inbound/outbound messages for front-desk staff | Real-time **Two-Way AI Translation Layer**: guests chat in 30+ languages; staff read auto-translated Private Notes and type `/tr <reply>` in Bahasa or English to reply fluently in the guest's native language |
| **4. Conversational Booking Widget** | Embeddable webchat widget with date pickers, room cards & pre-filled booking links | **Native Booking Webchat Widget** renders live `AvailabilityChecker` villa/room photo carousels, interactive date/guest pickers, and **1-click pre-filled direct booking engine checkout links** |
| **5. Automation Studio** | Visual event-driven guest journey builder | **`automation_workflows` Engine** wired directly to live `NightLedger`, hold-abandonment, check-in, `18:00` breakfast cutoff, folio settlement, and review triggers |
| **6. WhatsApp Studio & Newsletters** | Meta template manager + segmented promotional broadcasts | **`whatsapp_templates` & `broadcast_campaigns`** targeting 360° CRM segments (`marketing_opt_in = true`) with strict `STOP` opt-out handling and **exact IDR Direct-Booking Revenue Attribution** |
| **7. Hospitality AI Co-Pilots & Ops** | AI Chatbot, AI Email Assistant, AI Review Assistant | **Full AI Co-Pilot Suite** (24/7 Booking/Concierge Bot, AI Email/Inbox Draft Assistant, AI Review Assistant) **PLUS** Bahasa↔English Voice/Photo **AI Team Concierge** & 15-min SLA `operational_tasks` |

---

## 2. AGPLv3-Clean Stock LibreDesk Integration & Live PMS Context Sidebar (`FR-AI-01`..`FR-AI-05`)

```mermaid
sequenceDiagram
    participant G as Guest (WhatsApp / Booking.com / Airbnb / IG / Email / Webchat)
    participant LD as Stock LibreDesk Container (AGPLv3 Unmodified)
    participant API as Rezervate Fastify Bridge & PMS Sync
    participant AI as Rezervate AI Assistant & Translation Layer
    participant PMS as Deterministic Booking Engine, Folio & Tasks

    G->>LD: Inbound Message (Any of 30+ Languages)
    LD->>API: POST /api/webhooks/libredesk (HMAC X-LibreDesk-Signature)
    API->>PMS: Match Guest CRM & Active Reservation (E.164 / Email / external_booking_id)
    API->>LD: PATCH Contact & Conversation Custom Attributes (Live Dates, Villa, Folio Balance, VIP)
    alt takeover_state == 'human_active'
        API->>AI: Translate Foreign Guest Message -> Staff Language (EN / ID)
        API->>LD: Post Private Note (Translation + 1-Click Suggested AI Draft)
    else takeover_state == 'ai_active'
        API->>AI: Run Stay-Aware Agent Turn (pgvector RAG + Zod Booking/Service Tools)
        opt Availability / Pre-Filled Booking Link / In-Stay Order Tool Called
            AI->>PMS: Execute Deterministic Domain Service
            PMS-->>AI: Exact IDR Quote / Room Cards / Pre-Filled Checkout URL / Task ID
        end
        alt Smart Handover Triggered
            API->>LD: Post Warm Handoff + Private Summary/Translation Note + Assign Team
        else Autonomous Reply
            API->>LD: Post Reply (Rich Cards on Webchat / Native Text+Buttons on WhatsApp & OTA)
            LD->>G: Deliver Instant Response
        end
    end
```

- **`FR-AI-01` (Zero Source Modification Clean-Room Rule):** Stock LibreDesk runs from its official unmodified binary/image against its isolated `libredesk_db`. All integration uses LibreDesk's REST API and HMAC-SHA256 webhooks (`X-LibreDesk-Signature`).
- **`FR-AI-02` (Seven Unified Channels):** (1) **WhatsApp Business Cloud API**, (2) **Email (IMAP/SMTP)**, (3) **2-Way OTA Guest Messaging (`Booking.com` & `Airbnb` via Channex Messaging bridge)**, (4) **Instagram DM**, (5) **Facebook Messenger**, (6) **Rich Storefront & External Webchat Widget**, and (7) **Internal Staff Operations WhatsApp** (`staff_ops_whatsapp`).
- **`FR-AI-03` (Live PMS Context Sidebar via LibreDesk `Custom Attributes`):** Whenever a conversation opens or a guest's reservation/folio mutates, `Rezervate` updates the LibreDesk Contact & Conversation `custom_attributes` via REST API so agents see live PMS context right inside LibreDesk without switching tabs:
  - `reservation_ref` (`INS-2027-00001`), `channel_source` (`Direct` / `Airbnb` / `Booking.com`), `stay_status`, `assigned_unit` (`Villa Mandala` or `Unassigned Pooled Deluxe`), `check_in_out` (`Fri 12 Feb – Tue 16 Feb · 4n`), `folio_balance_idr` (`Rp 4,200,000`), `online_checkin` (`Done` / `Pending`), `guest_tier` (`VIP · 3 Stays`), `dietary_notes`, and `rezervate_admin_url` (1-click deep link to Reservation & Split Folio).
- **`FR-AI-04` (Deterministic Human Takeover & Handback):**
  - Conversations start in `takeover_state = 'ai_active'`.
  - Intent escalation (complaint, refund negotiation, custom group discount, medical/allergy flag, or *"human/agent"*) transitions to `pending_human`, assigns the front-desk team in LibreDesk, and posts a concise **Private Handoff Note**.
  - Any outbound message sent by a human agent in LibreDesk immediately sets `takeover_state = 'human_active'` for `human_takeover_timeout_mins` (default `120m`), muting autonomous AI replies. Applying label `ai:resume` hands the thread back to AI immediately.

---

## 3. Real-Time Two-Way Agent & Guest Translation Layer (30+ Languages) (`FR-AI-06`..`FR-AI-07`)

- **`FR-AI-06` (Autonomous Multilingual Guest Fluency):** The AI Assistant automatically detects and replies in **30+ languages** (including all 16 storefront locales plus Russian, Arabic, Hindi, Polish, Turkish, Hebrew, Vietnamese, etc.) while keeping date formatting day-first and currency disclosures explicit (`Charged in IDR`).
- **`FR-AI-07` (Two-Way Human Staff Translation Bridge in LibreDesk):**
  1. **Inbound Translation for Staff:** When `takeover_state IN ('pending_human', 'human_active')` and `detected_locale` differs from the property's staff languages (`en` / `id`), `Rezervate` automatically posts an instant **Private Note** in LibreDesk containing the **English + Bahasa Indonesia translation** of the guest's message alongside a **Suggested Reply Draft**.
  2. **Outbound Translation for Staff (`/tr` Command & Inbox Composer):** Staff can post a LibreDesk Private Note starting with `/tr ` (e.g., `/tr Kami bisa siapkan early check-in jam 13:00 tanpa biaya tambahan`) or click *Translate & Send* in Rezervate's embedded inbox view. `Rezervate` translates and polishes the reply into polite hospitality-grade guest language (e.g., Japanese, French, German, Russian) and posts it as the official outbound customer message.

---

## 4. Rich Conversational Webchat & Pre-Filled Direct Booking Engine Flow (`FR-AI-08`..`FR-AI-09`)

- **`FR-AI-08` (Structured Hospitality UI Cards in Webchat):** Embeddable via `<script src="https://{host}/widget.js" data-tenant="{slug}" async></script>` on any website as well as built into the Rezervate Storefront. Supports structured message payloads alongside text:
  1. `date_guest_picker_card`: Interactive inline check-in/check-out calendar + adults & child-age selector synced with `blockedDatesForUnits`.
  2. `availability_carousel_card`: Swipeable villa/room category cards displaying sanitized `800w` WebP cover photo, capacity, poetic blurb, `"Only X left"` scarcity badge, and exact `PricingEngineService` IDR + display-FX stay total.
  3. `prefilled_booking_cta_card`: **Maintains Deterministic Booking Engine Control** (just like Chatlyn's best-practice direct booking flow): clicking **"Book Direct Now"** opens Rezervate's checkout pre-populated with exact `check_in`, `check_out`, `adults`, `child_ages`, `unit_codes`, `rate_plan`, and `promo_code`—or mints a `2-hour` `whatsapp_link` DOKU checkout link directly in WhatsApp/IG!
  4. `concierge_upsell_card` & `location_map_card`: Interactive cards for airport transfers, floating breakfast, spa slots, and property GPS pin + quick-reply suggestion chips.
- **`FR-AI-09` (Cross-Channel Graceful Rendering):** The exact same tool output renders as rich interactive React cards in Webchat, interactive CTA URL / Quick-Reply buttons in WhatsApp Cloud API, and clean formatted bullet summaries + pre-filled shortlinks in Airbnb/Booking.com/Email threads.

---

## 5. Automation Studio — Event-Driven Guest Journey Workflows (`FR-AI-10`..`FR-AI-12`)

`Automation Studio` (`automation_workflows` + `automation_enrollments`) orchestrates automated, personalized touchpoints across the entire guest lifecycle directly from live PMS state changes:

| Built-In Journey Template | Trigger Event & Default Timing | Condition Guard (`conditions_json`) | Automated Action & Upsell Goal |
|---|---|---|---|
| **1. Abandoned Hold Recovery** | `hold_abandoned` (`+15m` after unpaid web/chat hold expires) | Nights still available & guest didn't rebook | Sends WhatsApp/Email *"Still planning your Bali stay? Your dates are still open—tap to resume checkout"* with pre-filled booking link |
| **2. Instant Booking Welcome** | `booking_confirmed` (`Immediate`) | All confirmed direct bookings | Sends confirmation summary, magic `/g/:stayToken` Digital Guest Compendium link, and receipt PDF |
| **3. Pre-Arrival Concierge & Transfer Upsell** | `pre_arrival_t7` (`7 days` before check-in, `10:00 WITA`) | No airport transfer ordered yet | Offers 1-tap 3-tier Airport Pickup (`Car / ELF / Hiace`), scooter pre-booking, and dietary preferences capture |
| **4. Express Online Check-In Nudge** | `pre_arrival_t2` (`2 days` before check-in, `10:00 WITA`) | `online_checkins IS NULL` | Sends direct Online Check-In passport + digital signature link so front-desk arrival takes `< 60 seconds` |
| **5. Checked-In Villa Welcome** | `checked_in_welcome` (`+20m` after front-desk `checked_in`) | `status = 'checked_in'` | Unlocks villa Wi-Fi credentials (`BR-41`), shares `22:00–07:00` quiet-hours note, and highlights Floating Breakfast / In-Villa Massage |
| **6. Daily `18:00` Breakfast Cutoff Reminder** | `daily_breakfast_cutoff` (`17:00 WITA` each in-house evening) | Rate includes breakfast & tomorrow's order missing | Friendly WhatsApp/QR tap reminder 60 minutes before the `18:00 WITA` kitchen cutoff |
| **7. Evening-Before Express QRIS Checkout** | `pre_checkout_folio` (`19:00 WITA` evening prior to `check_out`) | `status = 'checked_in'` | Delivers Split Folio Window A/B preview, instant DOKU/QRIS settlement link, departure car offer, and `/g/:stayToken/tip` QR tipping link |
| **8. Post-Stay Sentiment & Review Funnel** | `post_checkout_review` (`+24h` post `checked_out`, `11:00 WITA`) | Not cancelled / no incident flag | Asks 1–5★ pulse: **4–5★** routes to Google Places / ReviewMinder `/r/:slug`; **1–3★** opens private manager recovery ticket |

- **`FR-AI-11` (Idempotency & Channel Fallback):** `UNIQUE (workflow_id, reservation_id, trigger_date)` guarantees zero duplicate messages on worker retries. If primary channel `whatsapp` fails delivery or guest lacks `whatsapp_e164`, the engine automatically falls back to `email`.
- **`FR-AI-12` (Quiet-Hours Guard):** Any non-transactional automation maturing inside **`22:00–07:00 WITA`** automatically defers `scheduled_send_at` to `07:05 WITA`.

---

## 6. WhatsApp Business Studio & Revenue-Attributed Newsletters (`FR-AI-13`..`FR-AI-15`)

- **`FR-AI-13` (Meta WhatsApp Template Manager):** Syncs `whatsapp_templates` (`utility | marketing | authentication`) directly with Meta WhatsApp Business Cloud API, validating localized `{{1}}..{{N}}` merge placeholders (`guest_name`, `property_name`, `check_in`, `prefilled_booking_url`), image/PDF headers, and CTA buttons prior to submission.
- **`FR-AI-14` (Segmented CRM Broadcasts & Strict `STOP` Compliance):**
  - Managers filter `guests` by stay history (*Repeat Direct Guests*, *VIPs*, *Country/Region*, *Stayed in Low Season*, *Retreat Leads*) requiring `marketing_opt_in = true AND whatsapp_opt_out_at IS NULL AND whatsapp_e164 IS NOT NULL`.
  - Inbound WhatsApp replies matching `STOP / UNSUBSCRIBE / BERHENTI` (or Meta opt-out button payloads) immediately set `guests.whatsapp_opt_out_at = NOW()` across the tenant, confirming opt-out and excluding the contact from all future marketing broadcasts.
  - BullMQ `whatsapp-broadcast-sender` paces outbound batches cleanly within Meta tier rate limits and tracks `sent -> delivered -> read` status webhooks on `broadcast_recipients`.
- **`FR-AI-15` (Closed-Loop Direct-Booking Revenue Attribution):** Broadcast CTA buttons append signed campaign attribution (`utm_campaign`, `bc_rid`) into the pre-filled Rezervate Booking Engine link. When a recipient completes a booking within the `14-day` attribution window, `broadcast_recipients.attributed_reservation_id` links automatically and increments `broadcast_campaigns.attributed_bookings_count` and `attributed_revenue_idr`—proving exact Rupiah ROI per WhatsApp newsletter!

---

## 7. Hospitality AI Co-Pilot Suite, Stage-Gated Hybrid RAG & Cost Governance (`FR-AI-16`..`FR-AI-22`)

### 7.1 Four Specialized AI Co-Pilots
1. **24/7 AI Guest & Booking Assistant:** Answers property/compendium questions in `< 4s` via stage-gated RAG and executes typed Zod tools:
   - `search_stay_availability`, `validate_promo_and_quote`, `create_prefilled_booking_or_hold_link`, `request_custom_retreat_proposal`
   - `get_online_checkin_link`, `book_airport_or_zone_transfer`, `order_in_stay_service` (enforcing `18:00` breakfast cutoff, `24h` floating breakfast/cooking class notice, `5`-therapist massage pool, `14`-yoga-mat pool), `report_guest_issue_or_request` (deferring non-emergencies during `22:00–07:00 WITA`, paging night-duty immediately on `isEmergency = true`), `get_split_folio_checkout_link`, and `get_digital_tipping_link`.
2. **AI Email & Inbox Draft Assistant:** For long-form inquiry emails (multi-villa weddings, retreats, custom itineraries) or human-assigned LibreDesk conversations, checks live `NightLedger` availability + `PricingEngineService` totals in the background and posts a complete, ready-to-send **Draft Reply + Price Breakdown** as a LibreDesk Private Note for 1-click staff review.
3. **AI Review Assistant:** Embedded inside ReviewMinder Hub (`FR-UX-37`), generating warm, brand-aligned replies in the reviewer's native language while flagging recurring operational praise/complaints.
4. **AI Team Concierge (Bahasa↔English Multimodal Staff Co-Pilot):** Bound to verified staff `users.phone_e164` on `staff_ops_whatsapp`:
   - Transcribes Bahasa Indonesia voice notes + analyzes broken-fixture photos via `Gemini 2.5 Flash` multimodal audio/vision into structured bilingual (`title_id`/`description_id` + `title_en`/`description_en`) `operational_tasks` and `maintenance_orders` with R2 audio/photo attachments.
   - Executes quick housekeeping voice/text commands (*"Villa 2 sudah bersih"* → updates `housekeeping_status = 'clean'` once 5-point checklist passes).

### 7.2 Stage-Gated Hybrid RAG (`pgvector` + `tsvector`) & Knowledge Studio
- **Reciprocal Rank Fusion (`FR-AI-18`):** Combines `pgvector` (`768-dim` HNSW cosine) + PostgreSQL `tsvector` (`GIN` lexical match for exact villa names, booking refs, and local terms) strictly filtered by `stage_visibility` (`BR-41`: Wi-Fi password and safe instructions locked until `checked_in`), always pinning manager-verified `trained_override` entries on top.
- **Multimodal Document & Menu Ingestion (`FR-AI-19`):** Async BullMQ pipeline ingests PDFs, DOCX, URLs, and photographed spa/restaurant menus via `Gemini 2.5 Flash` Vision OCR into structured markdown tables.
- **Tiered Model Router & Hard Monthly Token Cap (`FR-AI-20..22`, Decision A5):** Routes `~88%` of high-speed chat/translation/voice/OCR turns to **`Gemini 2.5 Flash`** and escalates complex multi-villa sales or complaint recovery (`~12%`) to **`Claude Sonnet 4.6`** with automatic cross-provider failover and hard `ai_token_usage_ledger` monthly turn caps (`80%` owner alert; `100%` graceful fallback to deterministic booking links + LibreDesk human inbox).

---

## 8. Unified Operational Task Engine & 15-Minute SLA Watchdog (`FR-AI-23`..`FR-AI-24`)

- **`FR-AI-23` (Closed-Loop Task Lifecycle):** `new -> assigned -> acknowledged -> in_progress -> resolved -> verified` (plus `cancelled`). Failed items on `housekeeping_tasks` 5-point checklists automatically spawn a linked `operational_tasks(source='checklist_fail', department='maintenance')` ticket.
- **`FR-AI-24` (SLA Escalation Watchdog):** `rzv:watch-task-slas` runs every `2 minutes`; any unacknowledged task past `sla_due_at` (`5m` emergency, `15m` in-stay guest request, `60m` normal) sets `escalated_at = NOW()` and alerts the duty `manager`/`owner` via WhatsApp and LibreDesk priority banner.
