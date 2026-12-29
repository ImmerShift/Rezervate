# 0015 Direct Marketing, Conversion and Growth Suite (SaaS Architecture and Specification)

Date: 2026-12-29.
Status: Proposed (complete technical and commercial blueprint; phased implementation follows Hotels Release 1).
Asked by: Enos.
Extends: [0011-rooms-and-prices.md](0011-rooms-and-prices.md), [0012-hospitality-rbac.md](0012-hospitality-rbac.md), [0013-multi-property-and-monthly-rentals.md](0013-multi-property-and-monthly-rentals.md), [0014-banquet-management-system.md](0014-banquet-management-system.md), [revision-v-opera-foundation.md](../srs/rezervate-hotels/revision-v-opera-foundation.md), `packages/db/migrations/0020_opera_pms_foundation.sql`, and `packages/db/migrations/0021_department_issue_triggers.sql`.

## Decision

Build a native, multi-tenant **Direct Marketing, Conversion and Growth Suite** directly inside Rezervate so hotels, villa portfolios, and 5-star MICE resorts reduce Online Travel Agency (OTA) commission dependency (15% to 20%) without bolting on separate third-party overlay scripts, rate-matching widgets, ticketing platforms, or ad-hoc CRM tools.

Synthesize the highest-leverage mechanics proven by **Triptease**, **Hotelchamp**, **Userguest**, and **The Hotels Network (Lighthouse)** directly on top of Rezervate's native PostgreSQL forced-RLS database (`unit_nights`, `search_logs`, `reservations`, `folio_lines`, `promo_codes`, `consents`, `department_issues`, and `banquet_events`) so every marketing action is powered by live inventory, protected by `floor_rate_idr`, and attributed to exact confirmed Rupiah revenue.

## Reason

Third-party direct-booking vendors (Triptease, Hotelchamp, Userguest, The Hotels Network) charge heavy recurring fees while sitting *outside* the PMS, scraping booking-engine DOMs, guessing live occupancy, and stopping before check-in. Because Rezervate owns the PMS, Booking Engine, Payment Gateway (Xendit/Midtrans/QRIS), Banquet Engine, and AI Concierge in one multi-tenant platform, Rezervate can deliver tighter conversion, authentic occupancy-gated promotions, native WhatsApp recovery, and verified `folio_lines` ROI attribution with zero brittle DOM scripts.

### Explicit SaaS Margin Boundaries (What Rezervate Refuses to Build)

To keep Rezervate an 80%+ gross-margin self-serve Hospitality SaaS (and avoid turning into a low-margin agency or regulated tax reseller), the following are **explicitly out of scope**:
1. **No managed human paid-ad agency operations** (no running Google Paid Search, Display Retargeting, or TikTok ad buying on behalf of tenants like Triptease/Userguest `Ads+`). Instead, provide spotless server-side conversion feeds (Meta CAPI, Google Ads Enhanced Conversions, GA4) and Google Hotel Free Booking Links via Channex.
2. **No direct Sabre, Amadeus, or Travelport certification** (6 to 12 months per network plus hosted 2-letter chain code ownership). Connect strictly through a GDS switch partner bridged by Channex.
3. **No fragile government portal scraping or tax-filing middleware** (no Imigrasi APOA bots, no native DJP Coretax XML generator, no PERURI e-Meterai stamp quota wallets). Deliver compliance-ready checklists and clean tax-split exports instead.
4. **No general-purpose drag-and-drop website CMS** (Wix/Webflow clone). Provide fast, mobile-first hospitality templates (`/offers/:slug`, `/events/:slug`, `/experiences`) plus an embeddable zero-redirect booking widget.
5. **No low-traffic black-box ML personalization (`Autopilot` / `Oraculo`) or AI voice telephony (`KITT` phone calls)** in v1 to v2. Deterministic behavioral + live occupancy rules outperform uncalibrated ML on boutique and mid-size properties from Day 1, and WhatsApp + Webchat dominate SEA guest communications.

---

## 1. End-to-End Attribution Spine and Direct ROI Engine

Every marketing touchpoint feeds one unified attribution spine so every property owner sees exact confirmed direct Rupiah revenue and saved OTA commissions each month.

```mermaid
flowchart LR
    Meta["Metasearch (Google FBL / Ads / TripAdvisor)"] --> Track["visit_id + marketing_touches + source_tags"]
    CTWA["Click-to-WhatsApp Ads + AI Concierge"] --> Track
    LP["Promo Pages (/offers) + Events (/events) + Store (/experiences)"] --> Track
    Web["On-Site Nudges + Price Check + Room Cart + Affiliates"] --> Track
    CRM["WhatsApp / Email Lifecycle & Waitlist Campaigns"] --> Track
    GDS["GDS Switch + B2B Portal"] --> PMS["Rezervate Booking & Folio Engine"]
    Track --> PMS
    PMS -->|"On Settled Payment (H01 / A05)"| CAPI["Async Server-Side GA4 + Meta CAPI + Google Ads"]
    PMS --> ROI["Direct Marketing ROI & Saved OTA Commission Dashboard"]
```

### 1.1 Identity, Session Tracking and Multi-Touch Rules
- **Visitor Identity (`visit_id`):** UUID minted on first storefront load, stored in first-party `localStorage` and cookie (`SameSite=Lax`, 30-day rolling TTL), already present on `reservations.visit_id`.
- **Touchpoint Capture (`marketing_touches`):** Appends an immutable row whenever a session arrives with any attribution parameter (`utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term`, `gclid`, `fbclid`, `ctwa_clid`, `ref`, `promo_page_slug`, `event_slug`, `popup_id`).
- **Deterministic Attribution Model:**
  - **First-Touch Acquisition:** Earliest non-direct touch within `30 days` prior to booking creation (answers: *"What brought this guest to us?"*).
  - **Last-Non-Direct-Touch Conversion:** Most recent non-direct touch within `30 days` prior to booking creation (answers: *"What closed this booking?"*).
  - **On-Site Assist Tags:** Popups, Room Cart recovery, Price Match, Loyalty Login, and `+1 Night` Shoulder Nudges attach as assist flags inside `reservations.source_tags` so conversion widgets never overwrite the originating ad/metasearch source!
- **Privacy Compliance:** `marketing_touches` stores zero raw PII (no email/phone/name) and respects tenant privacy consent settings.

### 1.2 Server-Side Conversion Tracking (Zero Developer Setup for Hotels)
Client-side browser pixels lose 25% to 45% of conversions on iOS Safari, ad-blockers, and asynchronous QRIS/Bank VA redirects. Rezervate fires **verified server-side conversions** strictly outside DB transactions via BullMQ (`marketing-conversion-dispatch`) upon payment settlement (`H01` webhook or `A05` confirmed booking):
- **GA4 Measurement Protocol:** Sends `purchase` with `transaction_id = reservation.reference`, `value = total_idr`, `currency = 'IDR'`, `items[]` (room types + extras), and `client_id`.
- **Meta Pixel + Conversions API (CAPI):** Sends `Purchase` with deterministic `event_id = reservation.reference` (matching browser pixel `eventID` for exact deduplication), SHA-256 hashed guest email/phone (only when consent permits), `fbp`/`fbc`, `ctwa_clid` (for Click-to-WhatsApp ads), and exact `value` in `IDR`.
- **Google Ads Enhanced Conversions:** Sends `gclid` + hashed identifiers + `conversion_value` in `IDR`.
- **Credential Hygiene:** `meta_capi_token_enc` and `ga4_api_secret_enc` are encrypted at rest with tenant AAD via `sealValue()` (`packages/db/src/encryption.ts`), never returned in plaintext to the browser.

### 1.3 Direct Marketing ROI and Saved OTA Commission Formulas
All math uses exact whole-rupiah `BIGINT` values computed from settled `folio_lines` (excluding cancelled bookings, refunded lines, and non-revenue `security_deposit` liabilities):
- `direct_net_revenue_idr`: sum of settled accommodation + extras + banquet + experience revenue for direct channels (`source IN ('website', 'whatsapp', 'ai_concierge', 'promo_page', 'event_microsite', 'store')`).
- `saved_ota_commission_idr = round(direct_accommodation_idr * property_benchmark_ota_commission_pct / 100)` (default `18%`, editable per hotel in Marketing Settings).
- **Funnel Conversion Metrics (Feeds Future Regional Benchmarks):**
  - `search_to_offer_pct = offer_views / searches`
  - `search_to_hold_pct = holds_created / searches`
  - `hold_to_paid_pct = paid_bookings / holds_created`
  - `overall_ibe_conversion_pct = paid_bookings / searches`
  - `rev_direct_idr = direct_accommodation_idr / available_room_nights` (THN `RevDirect` equivalent).

---

## 2. RevMarketing Engine (Occupancy-Gated Need-Dates, Full-Price Guest Discipline, Price Match and Shoulder Nudges)

Combines **Triptease's Full-Price Guest + Minimum-Discount Price Match** with **Userguest's Live Occupancy RevMarketing** as pure, deterministic TypeScript logic in `packages/domain/src/marketing-rules.ts` (zero DB/network calls, 100% unit-testable).

### 2.1 Live Occupancy Evaluation (`unit_nights`)
For any guest search `(propertyId, unitTypeId?, checkIn, checkOut)`:
- Compute `occupancy_by_night[d] = occupied_sellable_units(d) / total_sellable_units(d)` for each night `d` in `[checkIn, checkOut)` (excluding `out_of_order` / `maintenance` blocks from denominator; keeping `out_of_service` from `0020` in sellable inventory).
- Compute `avg_occupancy_pct` and `peak_night_occupancy_pct` across the stay.

### 2.2 Occupancy-Gated Promotion Policy (Userguest Pattern)

| Occupancy Band | Default Threshold | Discount Popups and Codes | Storefront Messaging Mode |
| --- | --- | --- | --- |
| **Peak / High Demand** | `avg_occupancy_pct >= 80%` (or any night `>= 90%`) | **Auto-Suppressed** (never show percentage discount popups!) | Authentic scarcity (`roomsLeft <= 2`) + high-margin add-on/upgrade framing |
| **Balanced Demand** | `50% <= avg_occupancy_pct < 80%` | **Full-Price Guest Gate** (show value perks only to first-timers; allow gated member/exit perk for hesitant visitors) | Direct-booking perks (`Free Airport Pickup`, `Instant QRIS`, `Flexible Policy`) |
| **Low / Need-Date** | `avg_occupancy_pct < 50%` (configurable per lead-time window, e.g., `< 30 days` out) | **Need-Date Booster Active** (auto-eligible for targeted discount or value-add promo) | Targeted need-date offer badge + `+1 Night` shoulder nudge |

### 2.3 Full-Price Guest Behavioral Gate (Triptease Pattern)
To prevent eroding ADR on visitors who are already ready to pay full price:
- **Never display a blanket discount modal on first page load.**
- Evaluate behavioral price-sensitivity score from native first-party session signals:
  - `has_exit_intent` (desktop viewport exit or `45s` checkout idle)
  - `visit_count >= 2` (returning visitor without booking)
  - `distinct_search_count >= 3` (actively date/price shopping in current session)
  - `utm_source IN ('google_hotels', 'tripadvisor', 'trivago')` (metasearch price-comparison arrival)
- Only when `avg_occupancy_pct < high_occ_suppress_pct` AND at least one sensitivity condition matches does the storefront unlock a calibrated closed-user-group incentive (or member rate prompt).

### 2.4 Minimum-Discount `Price Match` Formula (Triptease Pattern, Floor-Protected)
When an active, verified OTA undercut is known for `(propertyId, unitTypeId, checkIn, checkOut)` (from configured Channel Parity check or external rate-shopper feed):
- Inputs: `directTotalIdr`, `otaTotalIdr`, `floorTotalIdr` (sum of `unit.floorRateIdr` across stay nights), `maxMatchDiscountPct` (default `10%`), `beatByPct` (default `1%`), `minBeatIdr` (default `Rp 10,000`), `roundingStepIdr`.
- Guard checks:
  1. If `otaTotalIdr >= directTotalIdr` -> no match needed (`0 IDR` discount).
  2. Compute `targetTotalIdr = otaTotalIdr - max(minBeatIdr, roundStep(otaTotalIdr * beatByPct / 100))`.
  3. Compute `minAllowedByCapIdr = roundStep(directTotalIdr * (100 - maxMatchDiscountPct) / 100)`.
  4. Compute `finalMatchedTotalIdr = max(targetTotalIdr, minAllowedByCapIdr, floorTotalIdr)`.
  5. If `finalMatchedTotalIdr >= directTotalIdr` -> cannot safely match without breaching floor; display **Value-Add Match** instead (*"Free Airport Transfer + Breakfast Included"*).
  6. Otherwise apply exact `matchDiscountIdr = directTotalIdr - finalMatchedTotalIdr` cleanly inside `A04 /public/quote` (tagged `source_tags.price_match = 'true'`, never altering base calendar rates!).

### 2.5 In-Funnel "+1 Night" Length-of-Stay (LOS) Shoulder Nudge (Userguest Pattern)
Inside `apps/api/src/hotel/public-search.ts`, when `nights <= 3` and the searched stay has available inventory:
- Inspect both adjacent shoulder nights: `prevNight = addDays(checkIn, -1)` and `nextNight = checkOut`.
- A shoulder night qualifies as a **Shoulder Extension Offer** only if:
  1. At least one matching room of the same `unit_type` is continuously free across the extended `[extCheckIn, extCheckOut)` range,
  2. Extended stay passes all `saleFault` checks (`CTA`, `CTD`, `minStayThrough`, `maxNights` from `0020`),
  3. Occupancy on the shoulder night is below `shoulder_max_occ_pct` (default `60%`).
- Return a structured `shoulder_offer`: `{ direction: 'after' | 'before', extra_night_date, incremental_price_idr, discount_pct, perk_label }` rendered inline as a 1-tap **"Add Sunday night for +Rp 850,000 (Save 15%)"** toggle inside room results!

---

## 3. On-Site Conversion UX (Inline Slots, Smart Notes, Price Check, Room Cart and AI Copywriter)

Combines **Hotelchamp's zero-friction UX** with **THN's non-intrusive format hierarchy** and **Triptease's Price Check**.

### 3.1 Five Strict Placement Formats (Mobile SEO Compliant)
Every widget inherits `accounts.settings.brand_color`, `font`, and `packages/ui` WCAG contrast automatically.

| Format Code | Visual Placement | Allowed Triggers | Frequency Cap | Mobile Interstitial Safe? |
| --- | --- | --- | --- | --- |
| `top_bar` | Slim sticky top strip (`<= 44px`) | Scheduled date window, promo campaign | Dismissible per session | Yes |
| `inline_above_rooms` | Embedded card directly above search results | Occupancy mode, geo/language (`ID` domestic vs. international), metasearch arrival, member tier | Always inline (non-blocking) | Yes |
| `smart_note` | Compact corner card (`<= 280px` desktop, slim bottom pill mobile; never covers primary CTA) | Authentic social proof (*"4 guests booked this week"*), live `roomsLeft <= 2`, review highlight | Max `1` active per page view | Yes |
| `checkout_trust_box` | Inline inside `review-booking-page.tsx` | Verified review summary + `Price Check` + direct perks + local payment badges (`QRIS`, `VA`, `Visa/MC`) | Always inline | Yes |
| `exit_intent` | Modal dialog | Desktop exit-intent OR `45s` checkout idle OR user-clicked *"Unlock Member Rate"* / *"Join Waitlist"* | Max `1` show per `7 days` per browser | Yes (never fires automatically on mobile entry) |

### 3.2 Persistent Multi-Session "Room Cart" Return Loop (Hotelchamp Pattern)
- Whenever a visitor adds rooms/extras or views `/booking/review`, save `{ propertySlug, checkIn, checkOut, adults, childAges, rooms[], extras[], voucherCode, savedAt }` in `localStorage` keyed by `accountSlug` (max age `7 days`).
- When the visitor returns on a new session (`now - savedAt >= 15 minutes` and `checkIn >= today`):
  1. Silently call `A04 /public/quote` in the background.
  2. If still available -> render a clean non-blocking bottom/top resume bar: *"Welcome back - Resume your Pool Villa (12 to 15 Jul) for Rp 6,400,000"* with 1-tap jump to checkout.
  3. If dates sold out -> show *"Your dates just filled up - see 4 nearby dates or join the waitlist."*
- Automatically clears on completed booking confirmation (`A06`).

### 3.3 `Price Check` Widget and Side-by-Side Rate Comparison
- **Inline `Price Check` Card:** Displays Rezervate's direct total alongside OTA reference pricing:
  - *Phase 1 (Zero external API cost):* Shows exact Direct Total + itemized direct perks (*Free Airport Pickup, Instant QRIS, Best Rate Guarantee*) compared against the property's configured OTA channel markup price (clearly labeled *"Est. OTA price"* only when an active markup > 0% exists - never fabricated numbers!).
  - *Phase 2 (With verified rate-shopper feed):* Shows live timestamped prices for Booking.com, Agoda, and Expedia side-by-side.
- **Side-by-Side Rate Plan Matrix:** Groups rate plans per room type cleanly (*Room Only* vs. *Breakfast Included* vs. *Flexible Refundable*) with deterministic badges (`Most Popular` from last 90 days of `reservations`, `Free Cancellation` from `policies`).
- **Checkout Review Proof:** Displays verified average score + 1 short high-rated guest quote (`reviews.is_featured = true`) directly above the payment button.

### 3.4 Built-In AI Persuasion Copywriter and 1-Click Translation (Hotelchamp Pattern)
- Endpoint `POST /admin/marketing/draft-copy` (requires `marketing_site.manage` or `vouchers.manage`; executes Gemini Flash strictly outside DB transactions; rate-limited per account).
- Accepts `{ context_kind: 'popup' | 'promo_page' | 'campaign' | 'announcement', tone: 'luxury' | 'warm_boutique' | 'family' | 'business', framework: 'social_proof' | 'urgency' | 'reciprocity' | 'value', facts: { offer_summary, discount_text, perks[], valid_until }, languages: ['en', 'id'] }`.
- Returns structured JSON drafts (short headline `<= 60 chars`, body `<= 180 chars`, CTA `<= 24 chars`) in both English and Bahasa Indonesia.
- **Hard Guardrail:** AI drafts are strictly suggestions loaded into the form editor - **never auto-published**, and validated to forbid unverified claims or false scarcity.

### 3.5 Zero-Redirect Embeddable Booking Widget (Hotelchamp Pattern)
- Hotels with existing WordPress, Webflow, or Wix marketing sites can drop one lightweight script tag (`<script src="https://{hotel-domain}/embed.js" defer></script>`) rendering a clean date-picker bar or slide-over booking drawer on their own domain.
- Passes parent page `utm_*`, `gclid`, `fbclid`, `ref`, and `visit_id` cleanly into the booking session so conversion attribution never breaks across embeds.

---

## 4. Template-Driven Promo Landing Pages, Ticketed Event Microsites and Standalone Hotel Store

### 4.1 Promo Landing Pages (`/offers/:slug`)
Template-driven hospitality offer pages managed by `director_marcomm` / `digital_mkt_mgr` (`marketing_site.manage`) and styled by `graphic_design_mgr` (`brand_media.manage`, zero PII/money access):
- **Three Built-In Templates:**
  1. `seasonal_retreat` (Hero + Highlights + Room Cards + Itinerary/Inclusions + FAQ + Terms)
  2. `flash_countdown` (Hero + Live server-backed countdown to `expires_at` + Urgency strip + Direct CTA)
  3. `monthly_long_stay` (Hero + Remote-Work/Monthly Amenities + Utility/Deposit transparency + deep link straight to `0013` Monthly Stay search!)
- **Pre-Bound Checkout Linking:** Stores optional `promo_code_id`, `rate_plan_id`, `unit_type_ids[]`, `default_stay_from`, `default_stay_until`, and `min_nights`. Clicking **"Check Dates & Book Offer"** navigates to `/search` with the voucher/rate pre-applied and date picker anchored to the offer window.
- **Auto-Expiry Hygiene:** Once `expires_at < NOW()`, page automatically switches to a graceful *"This offer has ended - explore our current direct offers"* state with `noindex` meta tag (never returning broken 404s to old Instagram links!).

### 4.2 Ticketed Event Registration Microsites (`/events/:slug`, Linked to `0014` Banquets)
Replaces Eventbrite/Megatix for hotel concerts, sunset beach-club sessions, New Year's Eve galas, wellness retreats, and MICE conferences:
- **Direct Link to `0014` Banquets:** Optional `banquet_event_id` ties public ticket sales directly into `banquet_events.actual_pax` / `expected_pax`, Seating Maps, Kitchen Prep Sheets, and Door Check-In!
- **Atomic Pass Tiers (`event_ticket_tiers`):**
  - Supports multiple tiers (*Early Bird*, *General Admission*, *VIP Table for 6*, *All-Access 2-Day Pass*) with `capacity`, `sold_count`, `max_per_order`, `price_idr`, `sales_start_at`, `sales_end_at`, and `charge_category_id` (`0020` tax profile!).
  - Checkout locks `SELECT ... FROM event_ticket_tiers WHERE id = $1 FOR UPDATE`, reserves a 15-minute payment hold (`event_registrations.status = 'hold'`), and settles via Xendit/Midtrans QRIS/VA/Card strictly outside the DB transaction.
- **Dietary Intake and Room Cross-Sell in One Cart:**
  - Captures per-attendee name, email, WhatsApp, `marketing_opt_in`, and structured `dietary_tags[]` + `allergy_note` (auto-counted on `0014` Kitchen Prep Sheets!).
  - Optional `linked_room_promo_code_id` renders a 1-click **"Stay On-Site at the Special Event Rate"** card right inside registration confirmation (or pre-filled link to the event's group room block).
- **Auto-Issued QR Door Badge:**
  - On payment settlement, mints a cryptographically random badge token (stored hashed as `qr_token_hash`), emailed and sent on WhatsApp as a scannable QR pass verified online or offline (`Section 11.3`) at the banquet entrance!

### 4.3 Standalone Hotel eCommerce Store (`/experiences`)
Lets locals, walk-ins, and gift buyers purchase resort experiences **without booking an overnight room**:
- Surfaces eligible public items from `addons` (flagged `sellable_standalone = true`, such as *Day Pass*, *Couples Spa Ritual*, *Floating Breakfast*, *Sunset Dinner*), `gift_vouchers`, and upcoming public `event_microsites`.
- Settles via Xendit/Midtrans QRIS, issues a digital redemption voucher/QR code, and posts cleanly to `folio_lines` (`ledger_type = 'deposit'` until redeemed, then revenue recognized on redemption date under the item's `charge_category_id`!).

---

## 5. Metasearch Engine and Rate-Parity Health Guard

### 5.1 Shared ARI Feed (Google Hotel Free Booking Links + Paid Metasearch)
- **Google Hotel Free Booking Links (FBL):** Enabled by default for every connected tenant through Rezervate's Channex channel pipe, showing the hotel's official direct rate on Google Search and Google Maps at **0% commission**.
- **Paid Metasearch Extension (Growth/Enterprise):** Same ARI feed supports Google Hotel Ads, TripAdvisor, Trivago, and Bing Hotel Ads.
- **Exact Deep-Link Contract:**
  ```text
  https://{hotel-domain}/search?check_in={CHECKIN}&check_out={CHECKOUT}&adults={ADULTS}&rooms={ROOMS}&rate_plan={RATE_PLAN_ID}&currency={CURRENCY}&utm_source={META_SOURCE}&utm_medium=metasearch
  ```

### 5.2 Zero-Drift Rupiah `++` Price Accuracy Guard
Google suspends hotel metasearch links when the landing-page final price differs from the ARI feed price (most commonly caused by Bali's 21% compound `++` tax/service rules).
- The metasearch feed generator MUST call the exact same `stayTotal()` and `withTax()` functions in `packages/domain/src/price.ts` and `tax.ts` used by `A04 /public/quote`.
- Emits explicit whole-rupiah `base_price_idr`, `taxes_and_fees_idr`, and `total_price_idr` per `(unit_type, rate_plan, night_date, occupancy)` so feed price and checkout price reconcile to `0 IDR` drift.

### 5.3 Parity Health Gate (Before Spending Ad Budget)
- **Layer 1 (Zero External Cost - Built-In Channel Math):** Compares each active OTA channel's effective guest-facing price (accounting for configured markup % AND hotel-entered OTA discount programs like Booking.com Genius 10% or Agoda Member 10%) against the Direct website price. Flags any date where `effective_ota_price_idr < direct_price_idr` in red on the Marketing & Channel dashboard.
- **Layer 2 (Optional Enterprise Add-On - Rate-Shopper Webhook):** Accepts periodic scraped parity snapshots (`parity_snapshots`) from a third-party rate-shopper partner (Lighthouse/MakCorps), surfacing `staff_alerts` (`alert_type = 'ota_rate_undercut'`) to `sales_ecommerce_mgr` and optionally feeding `Section 2.4` floor-protected `Price Match`.

---

## 6. Click-to-WhatsApp Ad Funnel (CTWA), AI Inquiry Insights and AI-Search Discovery (`Connect AI`)

### 6.1 Click-to-WhatsApp Ad Funnel (Indonesia / SEA High-Converter)
1. **Inbound Ad Click:** Meta WhatsApp Cloud API webhook delivers an inbound message containing `referral: { source_url, source_id, headline, body, ctwa_clid }`.
2. **Attribution Binding:** Rezervate creates a `marketing_touches` record with `channel = 'ctwa'`, `ctwa_clid`, and `campaign_ref = referral.source_id`, linked to a fresh `visit_id`.
3. **AI Concierge Assisted Quote:** AI Concierge receives the ad's `headline` + live PMS availability (`A02`/`A04`), answers questions in English or Bahasa Indonesia, and sends a pre-filled checkout link carrying `?visit_id={visit_id}&utm_source=meta_ctwa&utm_campaign={source_id}`.
4. **Closed-Loop Meta CAPI Signal:** When the guest pays via QRIS/Xendit (`H01`), BullMQ dispatches a server-side Meta CAPI `Purchase` event with `ctwa_clid` and exact `IDR` booking value, training Meta's ad delivery on **actual paid stays** rather than chat starts!

### 6.2 AI Concierge Inquiry Insights Loop (THN `KITT` Pattern)
- Weekly background job (`marketing-ai-insights`) aggregates guest pre-stay chats from AI Concierge and tags top recurring questions / unanswered topics (scrubbed of all guest PII and card numbers via `scrubCardNumbers`).
- Surfaces an **"Inquiry Gaps"** card in Marketing Dashboard: e.g., *"34 guests asked whether airport pickup is included and 18 asked about vegan breakfast this week."*
- Offers a **1-click "Draft FAQ & Publish to Storefront"** action (using the AI copywriter in `Section 3.4`) that updates both the storefront FAQ block (and `FAQPage` JSON-LD!) and the AI Concierge knowledge base simultaneously.

### 6.3 SEO and AI-Search Discoverability (`JSON-LD` + `hreflang` + `/llms.txt`)
Inspired by THN's `Connect AI`, every Rezervate tenant storefront is natively readable by both search engines and AI travel assistants (ChatGPT, Gemini, Perplexity):
- **Structured `JSON-LD` Injection (Auto-Generated from Live PMS Data):**
  - Storefront root: `Hotel` / `LodgingBusiness` (name, geo coordinates, check-in/out times, phone/WhatsApp, verified aggregate review rating, starting IDR price range).
  - Room detail (`/offers/:offer_id`): `HotelRoom` + `Offer` (bed/occupancy limits, amenities, live starting rate).
  - Promo pages (`/offers/:slug`): `Offer` with validity window.
  - Event microsites (`/events/:slug`): `Event` with venue, dates, and ticket tier `Offer` prices.
  - Property FAQ section: `FAQPage`.
- **Multilingual `hreflang` and Canonical Links:** Clean `en` and `id` alternate URLs on custom domains (`book.hotel.com`).
- **Machine-Readable `/llms.txt` and Read-Only AI Discovery Feed:** Serves a clean Markdown/JSON summary per property (location, room types, amenities, starting nightly rates, policies, FAQ summary, and direct `/search` deep-link template), strictly rate-limited with zero guest PII, so AI assistants cite and route travelers directly to the hotel's booking engine instead of Booking.com!

---

## 7. "Flip the OTA Guest", Recovery Loops, Sold-Out Waitlist, CDP-Lite and Review Shield

### 7.1 "Flip the OTA Guest" Data Capture
- OTA reservations arrive with masked relay addresses (`@guest.booking.com`).
- During **Online Check-In** and **In-Room Guest Guide QR**, Rezervate requests the guest's direct email, WhatsApp number, and an explicit unchecked-by-default `marketing_opt_in` checkbox (logged in `consents` with `type IN ('marketing', 'whatsapp')`, timestamp, IP, and text version).
- Merges cleanly into the canonical `guests` row so future direct offers reach the guest at 0% OTA commission.

### 7.2 Two-Stage Abandoned Checkout and Expired Hold Recovery
- **Stage 1 (`+3 minutes`, Existing `M02`):** Payment link reminder while the 45-minute hold is still active.
- **Stage 2 (`+90 minutes` and `+18 hours`, New Recovery Worker):**
  - Targets unpaid expired holds (`status = 'expired'`) or abandoned checkout leads (`checkout_abandonments`) where the guest provided email/WhatsApp and has NOT since completed a booking for overlapping dates.
  - **Live Availability Pre-Check:** Re-runs availability check before sending; if exact room is still free, sends a 1-tap resume link (via WhatsApp or Email, respecting `22:00` to `07:00` quiet hours from `0021`!). If sold out, offers nearby date alternatives or suppresses send.

### 7.3 Sold-Out Date Waitlist (`date_waitlist_leads`)
- Captures `(property_id, unit_type_id?, check_in, check_out, adults, children, guest_email, guest_whatsapp, locale)` whenever a visitor hits `none_available` on peak dates (Nyepi, Eid, Christmas, July to August).
- **Event-Driven Back-in-Stock Trigger:** Whenever a confirmed booking cancels or a hold expires (`releaseExpiredHoldsInTx`), a worker checks matching `waiting` leads where the freed nights now satisfy the full requested stay, and sends an automated WhatsApp/Email alert (`status -> 'notified'`) with a 1-click booking link.

### 7.4 Hospitality CDP-Lite (6 Zero-Setup Live PMS Segments) and Lifecycle Campaigns
Provides 6 pre-built live segments (plus simple attribute filters: `country_code`, `min_stays`, `min_spend_idr`, `last_checkout_days_ago`, `has_children`, `source`):
1. **Flipped OTA Guests** (booked via OTA, opted into direct marketing during stay)
2. **Same-Month-Last-Year Guests** (checked in `10` to `12` months ago - strongest seasonal repeat converter!)
3. **VIP and Repeat Guests** (`>= 2` completed stays or top 10% lifetime rupiah spend)
4. **Domestic Weekend Guests** (`country_code = 'ID'` - ideal for low-season mid-week/weekend promos)
5. **Family Travelers** (`children > 0` on prior bookings - school-holiday packages)
6. **Past Banquet and Corporate Organizers** (from `0014` `banquet_blocks` - Q4 retreats & year-end galas)

**Compliance and Sending Rules:**
- Strictly filters `guests.marketing_opt_in = true`, `guests.anonymized_at IS NULL`, `guests.status <> 'do_not_book'`, and `whatsapp_opt_out_at IS NULL` (for WhatsApp).
- Inbound WhatsApp `STOP` / `UNSUBSCRIBE` / `BERHENTI` immediately sets `whatsapp_opt_out_at = NOW()` and logs a consent withdrawal in `consents`.
- Respects `22:00` to `07:00` hotel quiet hours (queuing until `07:05` local time) and rate-paces BullMQ sends so Meta WhatsApp quality scores stay green.
- Every outbound link stamps `?utm_campaign=camp_{id}` -> `marketing_campaigns.attributed_bookings_count` and `attributed_revenue_idr` update automatically on payment settlement.

### 7.5 Proactive "First-2-Hours" In-Stay Pulse Check (Review Shield)
- BullMQ worker scans bookings where `checked_in_at <= NOW() - 2 hours` and `pulse_check_sent_at IS NULL`.
- Applies hotel quiet hours (`22:00` to `07:00` shifts send to `09:00` next hotel morning so late-night arrivals are never woken up).
- Sends a 2-button WhatsApp / Guest Guide prompt: *"Welcome to {Room}! Is everything comfortable?"* -> `[Everything is great]` / `[I need help]`.
  - **`Everything is great`:** Sets `pulse_check_response = 'great'` -> qualifies booking for the `T+24h` post-checkout Google/TripAdvisor review request!
  - **`I need help` (or any negative text reply):** Immediately calls `reportDepartmentIssueInTx` (`0021`) creating a `high` priority `guest_complaint` or `broken_thing` alert routed straight to Duty Manager + Maintenance/Housekeeping (15-minute SLA, bypassing quiet hours!) and suppresses the automated public review ask until resolved!

---

## 8. 3-Tier Direct Loyalty Club, Digital Gift Vouchers and Affiliate Tracking

### 8.1 Lightweight 3-Tier Direct Guest Loyalty Club
Zero points-accounting liability bloat; pure tier recognition computed deterministically from completed stays and settled rupiah spend on `guests`:

| Tier | Default Qualification (Configurable per Property) | Automatic Direct Perks |
| --- | --- | --- |
| `member` | Signed up via email/WhatsApp OTP (closed user group) | `5%` to `10%` Member Rate (100% OTA rate-parity legal) |
| `returning` | `>= 2` completed stays (any channel) | `10%` to `12%` off + complimentary Early Check-In (subject to availability) |
| `vip` | `>= 4` completed stays OR `>= Rp 50,000,000` lifetime spend | `15%` off + priority room upgrade + welcome amenity |

- **Seamless Recognition:** Entering an email/WhatsApp on `/search` (or clicking a magic link from any hotel email/WhatsApp) verifies via 6-digit OTP or signed link and unlocks the guest's tier rate automatically with a personalized inline welcome banner.

### 8.2 Digital Gift Vouchers and Experience Cards (`gift_vouchers`)
- Supports **Monetary Vouchers** (*"Rp 2,500,000 Stay Gift Card"*) and **Experience Vouchers** (*"Couples Spa & Sunset Dinner"*).
- **Strict Liability Accounting (`0020` Reuse):**
  - Purchase settles via Xendit/Midtrans and posts to `folio_lines` with `ledger_type = 'deposit'` (non-revenue deferred liability - never prematurely taxed as room revenue or paid into Villa Owner statements!).
  - Redemption locks `SELECT ... FROM gift_vouchers WHERE code_hash = $1 FOR UPDATE`, verifies `status = 'active'`, `expires_at > NOW()`, and `remaining_amount_idr > 0`, supports **partial redemptions**, writes an immutable `gift_voucher_redemptions` row, and transfers credit onto the guest's stay/experience folio where tax and revenue recognize accurately!
- Codes are stored as SHA-256 `code_hash` + `code_hint` (last 4 chars) so database leaks never expose redeemable cash codes.

### 8.3 Affiliate, Influencer, Driver and Planner Referral Tracking (`referral_partners`)
- Generates unique tracked links (`?ref=wayan-driver`, `?ref=bali-wedding-co`) and printable QR cards (optionally paired with a `promo_code_id`).
- Validates against self-referral (blocks commission if guest email/phone matches partner contact).
- Tracks `clicks_count`, `confirmed_bookings_count`, and `commission_idr` (`percent` of pre-tax accommodation subtotal OR `flat_idr` per completed stay), transitioning `pending -> payable` strictly after guest check-out (so cancelled stays never pay commission!).

---

## 9. Built-In Deterministic Dynamic Yield, Pre-Arrival Upgrades and Portfolio Cross-Selling

### 9.1 Deterministic Yield Matrix and Orphan Gap Filler (`packages/domain/src/price.ts`)
Evaluated cleanly right before `[floor_rate_idr, ceiling_rate_idr]` clamping:
- **Occupancy x Lead-Time Rules (`yield_rules`):** Each rule specifies `(min_days_ahead, max_days_ahead, min_occupancy_pct, max_occupancy_pct, adjustment_pct)` scoped to a property or `unit_type`.
- **Orphan Gap Filler (`auto_fill_orphan_gaps`):** Detects `1` or `2` consecutive unsold nights strictly trapped between booked/blocked nights on a specific unit where `min_nights > gap_length`. Automatically relaxes effective `min_nights = gap_length` for searches matching that exact gap and optionally applies a configured gap discount (clamped at `floor_rate_idr`).
- **Hard Guardrails:** Combined yield adjustments are clamped to `[-30%, +30%]` max daily swing, never breach `[floor_rate_idr, ceiling_rate_idr]`, and record `applied_yield_rule_ids` inside `reservations.price_snapshot`.

### 9.2 Automated T-3d Room Upgrades and Dynamic Early Check-In / Late Check-Out
- **T-3d Vacant Room Upgrade Offers:** Daily worker scans confirmed stays arriving in `72 hours` where `reservation_items.room_locked = false` (`0020`) and a higher-tier `unit_type` (defined in `upgrade_paths`) is available across all nights. Sends a 1-click WhatsApp/Email upgrade link; payment confirmation atomically locks the hotel (`lockHotel`), claims upgraded nights (`takeNights`), updates `reservation_items` + `reservation_item_nights` (`0020`), releases old nights, posts `folio_lines`, and alerts Front Desk + Housekeeping.
- **Dynamic Early Check-In / Late Check-Out Solver:** Evaluates prior-night departure or next-night arrival + `housekeeping_turnover_minutes` (checking pooled peer rooms if the current unit has a same-day arrival and isn't `room_locked`). Offers instant QRIS purchase in Guest Guide / AI Concierge, updates `reservations.expected_checkout_time` (`0020`), and re-prioritizes the Housekeeping board.

### 9.3 Multi-Property Portfolio Cross-Selling (`0013`)
- When `GET /public/search` returns `none_available` on Property A and `accounts.settings.allow_portfolio_cross_sell = true`, automatically evaluates sister active properties under the same `account_id` for the same dates and party size, returning up to 3 available sister-property cards (with kabupaten/area label) so multi-property operators never lose direct bookings to OTAs.

---

## 10. GDS Switch Connectivity and B2B Partner Portal *(Enterprise Resort Tier)*

### 10.1 GDS Switch Integration (Sabre, Amadeus, Travelport)
- Connects via a Channex-bridged GDS switch (Reconline, DerbySoft, or SiteMinder GDS) reusing the existing 2-way ARI + Reservation sync pipeline.
- **Internal Rezervate Hooks:**
  1. `rate_plans.distribution_visibility ('public' | 'member' | 'b2b' | 'gds_negotiated')` and `gds_rate_access_code`.
  2. `gds_channel_mappings` storing switch provider, chain code, property GDS code, `gds_short_name` (`<= 45 chars`), `gds_description` (`<= 135 chars`), meal plan code (`RO/BB/HB/FB`), and default `commission_pct`.
  3. Inbound GDS bookings store `iata_number`, `agency_name`, `commission_pct`, and `commission_status` for monthly payout / Onyx export.

### 10.2 B2B Travel Agent and Corporate Portal, Allotments and AR Aging
- **`b2b_accounts`:** Models `travel_agent`, `corporate`, `wedding_organizer`, and `retreat_organizer` partners with either **Confidential Net Rate Plans** or **Gross-minus-Commission %**, plus `credit_limit_idr`, `payment_terms_days`, and Indonesia tax identifiers (`tax_id_16` NPWP/NIK, `nitku`).
- **Allotment Pools and Nightly Wash (`partner_allotments`):** Reserves contracted room blocks per `(b2b_account_id, unit_type_id, start_date..end_date, contracted_rooms, release_days_before_arrival)`. Nightly worker at `00:15` hotel time releases unpicked rooms once `night_date - today <= release_days_before_arrival` back to general/OTA inventory.
- **AR Aging (`folio_lines.ledger_type = 'ar'` from `0020`):** Enforces `current_ar_balance_idr + new_charge_idr <= credit_limit_idr` (over-limit routes to `Director of Finance` via `0012` `approval_requests`) and buckets unpaid corporate/TA/banquet invoices into `Current`, `1 to 30d`, `31 to 60d`, `61 to 90d`, and `90+ days` with consolidated monthly statement PDF + Xendit/Midtrans payment link.

---

## 11. Local Compliance-Ready Pack, Fraud Watchdog, Offline PWA and Direct Index Benchmarks

### 11.1 Indonesia / Bali Compliance-Ready Pack *(Zero Gov-API Maintenance)*
- **APOA 24-Hour Foreign Guest Queue:** Lists checked-in foreign guests (`country_code <> 'ID'`) with `apoa_checkin_reported_at IS NULL`, live 24-hour countdown (`Green < 12h`, `Amber 12 to 18h`, `Red + staff_alerts > 18h`), 1-click resized passport scan download, copy-ready APOA fields, `apoa_receipt_number` recording, and check-out APOA reminder. **UU-PDP Guard:** Auto-purge of ID photos (`id_photo_keep_days`) skips foreign guests whose `apoa_checkin_reported_at IS NULL` within 48 hours of check-in.
- **Banjar / Local Police Manifest PDF:** 1-click A4 PDF + formula-safe CSV grouped by date and unit.
- **Monthly PBJT Summary and Coretax-Ready Tax-Split Export:** Monthly report per property/kabupaten summing `charge_categories.tax_profile = 'pbjt_service'` (Gross Accommodation, Gross F&B, Service Charge, Taxable Base, PBJT 10%, Net Revenue), plus a clean Excel/CSV of `ppn_vat` lines carrying 16-digit NPWP/NIK and NITKU for Accurate/Jurnal/DJP Excel-to-XML converter, and an optional informational `PPh 4(2) 10%` line on `0013` Monthly Lease Owner Statements.

### 11.2 Skip / Sleep Room Discrepancy and Cashier Fraud Watchdog
- **Sleep Discrepancy (Cash-Skimming Guard):** Housekeeping marks a room `Occupied` while Front Desk shows `Vacant` -> instant `high` `0021` alert to `Owner`, `Director of Rooms`, and `Finance`.
- **Skip Discrepancy (Walk-Out Guard):** Front Desk shows `Checked In` while Housekeeping marks `Vacant` -> instant alert to Front Desk.
- **Cashier and Void Anomaly Digest:** Reuses `expectedCashShiftIdr()` (`0020`) to alert on shift cash variance `> Rp 50,000` (configurable), `> 3` voids/adjustments by 1 user in 24h, or unapproved below-floor overrides.

### 11.3 Offline-Resilient Front Desk and Banquet Door Check-In (PWA Snapshot)
- Refreshes an IndexedDB snapshot every 15 minutes (scoped to `account_id` and staff RBAC, cleared strictly on logout/session expiry): Today's Arrivals/Departures/In-House Roster (no raw passport scans) and Banquet Attendee SHA-256 QR badge hashes (`0014`).
- Offline mode permits viewing rosters, scanning Banquet QR badges (0ms local verification), and queueing Housekeeping `Clean` / `broken_thing` drafts; explicitly blocks new bookings, rate edits, refunds, and folio voids until reconnected.

### 11.4 Rezervate Direct Index *(Scale Moat - THN `BenchDirect` Pattern)*
- Aggregates anonymized tenant funnel metrics (`searches`, `holds`, `paid_bookings`, `direct_revenue_idr`, `avg_lead_time_days`, `ota_parity_win_pct`) grouped by `(province, property_type, room_count_band)` ONLY when a cohort has `>= 10` active properties (strict k-anonymity so no hotel can reverse-engineer a neighbor!).
- Unlocked once Rezervate passes 50+ active properties in a destination, giving every tenant live anonymized direct-conversion benchmarks inside their Marketing Dashboard.

---

## 12. PostgreSQL Forced-RLS Schema Blueprint (14 Additive Tables + Column Extensions)

All new tables MUST enforce `account_id BIGINT NOT NULL`, `ENABLE` + `FORCE ROW LEVEL SECURITY`, `tenant_isolation_policy`, tenant-scoped composite foreign keys including `account_id`, `account_id`-leading indexes, whole-rupiah `BIGINT` money, and minimal `rezervate_app` grants (never `TRUNCATE`).

### Column Extensions on Existing Tables
- `guests`: `loyalty_tier VARCHAR(16) NOT NULL DEFAULT 'none'`, `whatsapp_opt_out_at TIMESTAMPTZ`, `tax_id_16 VARCHAR(20)`, `nitku VARCHAR(32)`, `tax_legal_name VARCHAR(160)`
- `reservations`: `pulse_check_sent_at TIMESTAMPTZ`, `pulse_check_response VARCHAR(16)`, `apoa_checkin_reported_at TIMESTAMPTZ`, `apoa_checkout_reported_at TIMESTAMPTZ`, `apoa_receipt_number VARCHAR(64)`, `apoa_reported_by BIGINT`, `b2b_account_id BIGINT`, `iata_number VARCHAR(24)`, `partner_commission_idr BIGINT NOT NULL DEFAULT 0`
- `rate_plans`: `distribution_visibility VARCHAR(20) NOT NULL DEFAULT 'public' CHECK (distribution_visibility IN ('public', 'member', 'b2b', 'gds_negotiated'))`, `gds_rate_access_code VARCHAR(32)`, `b2b_account_id BIGINT`
- `addons`: `sellable_standalone BOOLEAN NOT NULL DEFAULT FALSE`, `charge_category_id BIGINT`

### 14 Additive Tenant Tables
1. `marketing_tracking_settings` - `(id, account_id, property_id, ga4_measurement_id, ga4_api_secret_enc, meta_pixel_id, meta_capi_token_enc, google_ads_id, google_ads_label, benchmark_ota_commission_pct, price_match_enabled, price_match_max_discount_pct, price_match_beat_pct, high_occ_suppress_pct, low_occ_boost_pct, enable_portfolio_cross_sell, show_pph42_estimate)`
2. `marketing_touches` - `(id, account_id, property_id, visit_id, channel, utm_source, utm_medium, utm_campaign, utm_content, gclid, fbclid, ctwa_clid, referral_partner_id, landing_path, created_at)`
3. `marketing_widgets` - `(id, account_id, property_id, format ['top_bar'|'inline_above_rooms'|'smart_note'|'checkout_trust_box'|'exit_intent'], trigger_rules_json, occupancy_gate ['any'|'low_only'|'non_peak'|'peak_only'], promo_code_id, title, body, cta_label, translations, starts_at, ends_at, max_shows_per_visitor, is_active)`
4. `landing_pages` - `(id, account_id, property_id, slug, template_code ['seasonal_retreat'|'flash_countdown'|'monthly_long_stay'], title, subtitle, hero_photo_id, content_blocks_json, translations, promo_code_id, rate_plan_id, unit_type_ids[], stay_from, stay_until, min_nights, expires_at, seo_title, seo_description, status)`
5. `event_microsites` - `(id, account_id, property_id, banquet_event_id, slug, title, subtitle, hero_photo_id, starts_at, ends_at, venue_label, description_json, translations, linked_room_promo_code_id, status)`
6. `event_ticket_tiers` - `(id, account_id, event_microsite_id, name, capacity, sold_count, max_per_order, price_idr, charge_category_id, sales_start_at, sales_end_at, is_active)`
7. `event_registrations` - `(id, account_id, property_id, event_microsite_id, ticket_tier_id, guest_id, quantity, total_idr, status ['hold'|'paid'|'cancelled'|'checked_in'], hold_expires_at, dietary_tags[], allergy_note, qr_token_hash, checked_in_at, payment_id)`
8. `date_waitlist_leads` - `(id, account_id, property_id, unit_type_id, check_in, check_out, adults, children, guest_email, guest_whatsapp, locale, status ['waiting'|'notified'|'booked'|'expired'], notified_at, expires_at)`
9. `marketing_campaigns` and `marketing_campaign_sends` - `(id, account_id, property_id, name, channel ['whatsapp'|'email'], segment_key, segment_filter_json, promo_code_id, template_key, scheduled_at, status, sent_count, attributed_bookings_count, attributed_revenue_idr)` + per-recipient send log with idempotency `(campaign_id, guest_id)`.
10. `gift_vouchers` and `gift_voucher_redemptions` - `(id, account_id, property_id, kind ['monetary'|'experience'], code_hash, code_hint, purchaser_name, recipient_name, recipient_email, original_amount_idr, remaining_amount_idr, addon_id, expires_at, status, purchase_folio_line_id)` + immutable redemption ledger.
11. `referral_partners` - `(id, account_id, property_id, code, name, partner_type, contact_email, contact_whatsapp, commission_type ['percent'|'flat_idr'], commission_value, promo_code_id, clicks_count, is_active)`
12. `yield_rules` and `upgrade_paths` - occupancy x lead-time yield matrix rules + auto-orphan-gap settings + room tier upgrade fee paths.
13. `b2b_accounts` and `partner_allotments` - corporate/TA contracts, credit limits, payment terms, NPWP/NITKU, and nightly wash allotments.
14. `gds_channel_mappings` and `parity_snapshots` - Enterprise GDS switch mappings and optional external rate-shopper snapshots.

---

## 13. RBAC Mapping (`0012`), API Endpoints, Worker Jobs and SaaS Rollout

### 13.1 RBAC Alignment with [0012-hospitality-rbac.md](0012-hospitality-rbac.md)
- `director_marcomm` & `digital_mkt_mgr`: Manage `landing_pages`, `event_microsites`, `marketing_widgets`, `marketing_campaigns`, AI Copywriter, and `gift_vouchers` (discounts strictly above `floor_rate_idr`).
- `graphic_design_mgr`: `brand_media.manage` (images, banners, copy translations on promo/event pages - **hard-blocked from guest PII, revenue dashboards, and rates**).
- `sales_ecommerce_mgr`: Metasearch FBL/Ads settings, GA4/Meta CAPI keys, Parity Health Gate, `Price Match` caps (above floor), `referral_partners`, and Direct ROI dashboard.
- `sales_revenue_mgr`: Manages `yield_rules`, `upgrade_paths`, `gds_channel_mappings`, `partner_allotments`, and approves any promo/price-match below `floor_rate_idr` via `approval_requests`.
- `director_finance`: Reviews Gift Voucher deposit liability, B2B AR Aging / credit limit overrides, Affiliate & IATA commission payouts, and Monthly PBJT / Coretax-ready tax exports.

### 13.2 Key API Surface
- **Public Storefront:** `POST /public/marketing/touch`, `GET /public/marketing/widgets`, `GET /public/offers/:slug`, `GET /public/events/:slug`, `POST /public/events/:slug/register`, `GET /public/experiences`, `POST /public/vouchers/purchase`, `POST /public/waitlist`, `POST /public/loyalty/verify`, `GET /llms.txt`.
- **Staff Admin:** `GET/PUT /admin/marketing/settings`, `GET /admin/marketing/roi`, `CRUD /admin/marketing/widgets`, `CRUD /admin/marketing/offers`, `CRUD /admin/marketing/events`, `POST /admin/marketing/draft-copy`, `GET /admin/marketing/ai-insights`, `CRUD /admin/marketing/campaigns`, `CRUD /admin/marketing/vouchers`, `CRUD /admin/marketing/partners`, `CRUD /admin/yield-rules`, `GET /admin/compliance/apoa`, `GET /admin/compliance/pbjt-summary`, `GET /admin/compliance/tax-export`, `CRUD /admin/b2b/accounts`, `GET /admin/b2b/ar-aging`.

### 13.3 Background Worker Jobs (`apps/worker`)
1. `marketing-conversion-dispatch` (async queue): fires GA4, Meta CAPI (incl. `ctwa_clid`), and Google Ads on settled payments outside DB transactions.
2. `marketing-cart-recovery` (every 15m): runs T+90m / T+18h abandoned hold/checkout recovery with live availability pre-check and quiet hours.
3. `marketing-waitlist-notify` (event-driven + every 5m): alerts `date_waitlist_leads` when cancelled/expired nights reopen a full requested stay.
4. `marketing-pulse-check` (every 10m): sends T+2h post-check-in pulse check (quiet-hours shifted to `09:00`) wired to `0021` issue triggers.
5. `marketing-prearrival-upgrades` (daily `09:30 WITA`): sends T-3d vacant tier upgrade offers (`room_locked = false`).
6. `marketing-campaign-sender` (async rate-paced queue): sends WhatsApp/Email campaigns enforcing `STOP` opt-outs and quiet hours.
7. `marketing-ai-insights` (weekly): clusters top unanswered AI Concierge inquiries for 1-click FAQ publishing.
8. `b2b-allotment-wash` (daily `00:15 WITA`): releases unpicked B2B allotment rooms past `release_days_before_arrival`.
9. `compliance-apoa-watchdog` (hourly): raises `staff_alerts` for foreign guests unreported past 18h of check-in.

### 13.4 SaaS Tier Packaging and 3-Phase Build Order
- **Starter Villa Tier (Phase 1 - Core Conversion and Local Moat):** Google Hotel Free Booking Links (via Channex + exact `++` Price Accuracy Guard), GA4/Meta CAPI + Direct ROI Dashboard, Persistent Room Cart, Inline `Price Check` & Scarcity Smart Notes, SEO `JSON-LD` + `/llms.txt`, First-2-Hours Pulse Check (`0021`), APOA 24h Queue + Banjar PDF + Monthly PBJT Summary, Skip/Sleep & Cashier Fraud Watchdog.
- **Growth Hotel Tier (Phase 2 - RevMarketing, Recovery and Direct Store):** Occupancy-Gated Need-Date Boosters, Full-Price Guest Behavioral Gate, Floor-Protected `Price Match`, `+1 Night` Shoulder Nudges, Dynamic Yield & Orphan Gap Rules, Promo Landing Pages (`/offers/:slug`), AI Persuasion Copywriter (EN/ID), CTWA Ad Funnel, AI Inquiry Insights, OTA-to-Direct Capture, Abandoned Recovery, Sold-Out Waitlist, CDP-Lite Campaigns, 3-Tier Direct Loyalty, Digital Gift Vouchers, Standalone `/experiences` Store, Affiliates, T-3d Upgrades & Dynamic Late Checkout, Portfolio Cross-Selling.
- **Enterprise Resort and MICE Tier (Phase 3 - MICE, B2B and GDS):** Ticketed Event Microsites (`/events/:slug` linked to `0014` Banquets + Room Cross-Sell + Offline QR Door Check-In PWA), B2B TA/Corporate Portal + Allotments + AR Aging, GDS Switch Add-On (Sabre/Amadeus/Travelport via Channex) + IATA Commission Ledger, Optional External Rate-Shopper Parity Feed, and Anonymized Rezervate Direct Index Benchmarks (at 50+ regional properties).

---

## 14. Required Verification Tests (`DMG-01` to `DMG-24`)

| Test ID | Scenario | Expected Result |
| --- | --- | --- |
| `DMG-01` | Forced RLS isolation across all 14 new marketing/B2B tables | Tenant A sees `0` rows of Tenant B and cannot insert/update/delete across tenants. |
| `DMG-02` | High occupancy (`>= 80%`) date search with active discount popup | Discount popup automatically suppressed; scarcity/perk framing shown instead. |
| `DMG-03` | Full-Price Guest gate on first-time balanced-occupancy search vs. exit-intent / 3rd search | First visit sees full price + perks; hesitant visitor unlocks closed-user-group offer. |
| `DMG-04` | `Price Match` against OTA undercut that would breach `floor_rate_idr` | Clamped strictly at `floor_rate_idr` (or falls back to value-add perk), zero floor violation. |
| `DMG-05` | `+1 Night` shoulder extension when adjacent night is soft vs. booked / CTD blocked | Offered only when free, low-occupancy, and passing `saleFault`; exact Rupiah delta verified. |
| `DMG-06` | Metasearch ARI feed total vs. `A04 /public/quote` total under 21% compound Bali `++` tax | Exact `0 IDR` drift across all nights and room counts. |
| `DMG-07` | Persistent Room Cart returns after dates sold out | Silent `A04` re-check detects unavailability and degrades to nearby dates/waitlist cleanly. |
| `DMG-08` | Server-side Meta CAPI (`Purchase`) & GA4 dispatch on `H01` webhook | Fires outside DB transaction (`assertNoOpenTransaction`), deduplicated by `reservation.reference`. |
| `DMG-09` | Click-to-WhatsApp (`ctwa_clid`) -> AI Concierge link -> QRIS settlement | `reservations.source_tags` preserves `ctwa_clid` and attributes exact settled IDR to Meta campaign. |
| `DMG-10` | Promo landing page past `expires_at` | Renders graceful expired-offer fallback with `noindex`, never 404 or applying expired promo. |
| `DMG-11` | 20 concurrent registrations for last 2 VIP tickets on `/events/:slug` | `FOR UPDATE` tier lock yields exactly 2 paid winners and 18 clean sold-out conflicts. |
| `DMG-12` | Event ticket registration with `nut_free` allergy + room cross-sell | Allergy appears on `0014` Kitchen Prep Sheet; signed QR badge validates offline; room books at group rate. |
| `DMG-13` | Sold-out booking cancels freeing 3 peak nights | Waitlist worker alerts matching `date_waitlist_leads` once (`status -> 'notified'`), never double-sends. |
| `DMG-14` | Guest replies `STOP` on WhatsApp before scheduled campaign | `whatsapp_opt_out_at` set + `consents` updated; campaign sender strictly skips guest. |
| `DMG-15` | Late-night check-in at `23:15` local time triggers First-2-Hours Pulse Check | Quiet-hours scheduler defers send to `09:00` next morning; negative reply creates `0021` `guest_complaint`. |
| `DMG-16` | Gift voucher purchase (`Rp 2,000,000`) and partial redemption (`Rp 750,000`) | Purchase posts to `deposit` liability (`0` room revenue); redemption leaves `Rp 1,250,000` atomically. |
| `DMG-17` | Affiliate self-referral attempt (partner email matches guest email) | Booking succeeds normally; partner commission blocked (`0 IDR`). |
| `DMG-18` | Dynamic yield + orphan gap filler on 2-night gap with `min_nights = 3` | Gap opens for 2-night search only, rate clamped within `±30%` and `[floor_rate_idr, ceiling_rate_idr]`. |
| `DMG-19` | T-3d automated room upgrade paid while `room_locked = true` vs. `false` | Locked room excluded from upgrade offers; unlocked room swaps `unit_nights` + `reservation_item_nights` atomically. |
| `DMG-20` | B2B allotment wash job at `T - release_days` | Unpicked allotment rooms return to public availability; picked-up rooms remain intact. |
| `DMG-21` | Corporate checkout posting to `ar` ledger exceeding `credit_limit_idr` | Blocked for standard desk; creates `approval_requests` for `Director of Finance`. |
| `DMG-22` | Foreign guest APOA unreported at `T + 19h` vs. passport auto-purge job | `staff_alerts` fired at 18h+; passport scan protected from UU-PDP purge until reported or 48h elapsed. |
| `DMG-23` | Housekeeping marks vacant room `Occupied` (Sleep Discrepancy) | Immediate `high` `0021` alert sent to Owner, Director of Rooms, and Finance. |
| `DMG-24` | `Graphic Design Manager` calls `/admin/marketing/roi` or `/admin/marketing/campaigns` | `403 forbidden`; allowed strictly on `brand_media.manage` assets with zero guest PII or money. |
