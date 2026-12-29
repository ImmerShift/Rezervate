# Revision V - Section 36: Direct Marketing, Conversion, Metasearch, B2B/GDS and Indonesia Compliance

Revision V, 29 December 2026.
Decision source: [0015-direct-marketing-and-growth-suite.md](../../decisions/0015-direct-marketing-and-growth-suite.md), [0012-hospitality-rbac.md](../../decisions/0012-hospitality-rbac.md), [0013-multi-property-and-monthly-rentals.md](../../decisions/0013-multi-property-and-monthly-rentals.md) and [0014-banquet-management-system.md](../../decisions/0014-banquet-management-system.md).
Target release: Phased across Starter Villa (Phase 1), Growth Hotel (Phase 2) and Enterprise Resort (Phase 3) after Hotels Release 1.

Each rule uses one number, one action and one test ID (`DMG-01` to `DMG-24`). All money values are whole Rupiah (`BIGINT`). Every tenant table must carry `account_id`, forced PostgreSQL Row Level Security and tenant-scoped foreign keys (`24.2.1`). All external HTTP, email, WhatsApp and ad-network calls must run strictly outside database transactions (`24.2`, `assertNoOpenTransaction`).

---

## 36.1 Unified attribution spine and server-side conversions

- **36.1.1** The storefront must mint a first-party `visit_id` (30-day rolling TTL) and append an immutable `marketing_touches` row without guest PII whenever a session carries attribution parameters (`utm_*`, `gclid`, `fbclid`, `ctwa_clid`, `ref`, `promo_page_slug`, `event_slug`, `popup_id`). (Test: `DMG-01`, `DMG-08`)
- **36.1.2** On payment settlement (`H01` or confirmed `A05`), an asynchronous BullMQ worker (`marketing-conversion-dispatch`) must dispatch server-side conversion events to configured GA4 Measurement Protocol, Meta Conversions API (deduplicated by `event_id = reservation.reference`) and Google Ads Enhanced Conversions strictly outside database transactions. (Test: `DMG-08`)
- **36.1.3** API secrets (`ga4_api_secret_enc`, `meta_capi_token_enc`) must be stored encrypted with tenant AAD via `sealValue()` and must never be returned to browser clients. (Test: `DMG-08`)
- **36.1.4** The Direct Marketing ROI Dashboard must calculate confirmed direct revenue and saved OTA commissions (`direct_accommodation_idr * benchmark_ota_commission_pct / 100`) exclusively from settled `folio_lines` (excluding cancelled bookings, refunds and `security_deposit` liabilities). (Test: `DMG-08`)

## 36.2 RevMarketing engine (occupancy gating, Full-Price Guest, Price Match and shoulder nudges)

- **36.2.1** Before showing any promotional discount widget, the domain engine (`marketing-rules.ts`) must evaluate live `unit_nights` occupancy across the searched dates. When `avg_occupancy_pct >= high_occ_suppress_pct` (default `80%`), the system must suppress percentage discount popups and display scarcity or value-add messaging only. (Test: `DMG-02`)
- **36.2.2** On balanced-occupancy dates (`low_occ_boost_pct <= avg_occupancy_pct < high_occ_suppress_pct`), discount incentives must be gated behind behavioral sensitivity signals (`exit_intent`, `visit_count >= 2`, `distinct_search_count >= 3`, or metasearch arrival) so first-visit high-intent guests convert at full price. (Test: `DMG-03`)
- **36.2.3** When `price_match_enabled = true` and a verified OTA undercut exists, the system must compute the minimum discount needed to beat the OTA (`ota_price - max(10000, beat_pct)`), clamped strictly by `price_match_max_discount_pct` and `floor_rate_idr`. If matching would breach `floor_rate_idr`, the system must show a value-add perk instead. (Test: `DMG-04`)
- **36.2.4** For short stays (`nights <= 3`), `public-search` must check adjacent shoulder nights (`checkIn - 1`, `checkOut`). When an adjacent night is available, below `shoulder_max_occ_pct` and passes all `saleFault` checks (`CTA`, `CTD`, `minStayThrough`, `maxNights`), the API must return an exact-rupiah `+1 Night` shoulder extension offer. (Test: `DMG-05`)

## 36.3 On-site conversion UX, Room Cart, Price Check and AI Copywriter

- **36.3.1** Storefront conversion widgets (`marketing_widgets`) must use 5 controlled placements (`top_bar`, `inline_above_rooms`, `smart_note`, `checkout_trust_box`, `exit_intent`), inherit tenant `brand_color` and WCAG contrast automatically, enforce `max_shows_per_visitor` (default `1` per `7 days` for modals) and never trigger full-screen modals on immediate mobile page entry. (Test: `DMG-02`, `DMG-03`)
- **36.3.2** Returning visitors with an uncompleted cart (`<= 7 days` old and `check_in >= today`) must trigger a silent `A04 /public/quote` check. Available carts must display a 1-tap resume bar; sold-out carts must degrade gracefully to nearby dates or waitlist capture. (Test: `DMG-07`)
- **36.3.3** Social proof and `Price Check` displays must use real PostgreSQL counts (`reservations`, `roomsLeft`, verified `reviews`) and configured/verified OTA prices. The system must never display fabricated viewer counts or synthetic countdowns. (Test: `DMG-02`)
- **36.3.4** `POST /admin/marketing/draft-copy` must run outside DB transactions, produce bilingual EN/ID draft copy suggestions loaded into the editor and never auto-publish any widget, offer or campaign without staff confirmation. (Test: `DMG-24`)

## 36.4 Promo landing pages, ticketed event microsites and hotel store

- **36.4.1** Promo landing pages (`/offers/:slug` in `landing_pages`) must support 3 templates (`seasonal_retreat`, `flash_countdown`, `monthly_long_stay`), pre-bind configured `promo_code_id` and date parameters into `/search`, and render a graceful expired fallback with `noindex` once `expires_at < NOW()`. (Test: `DMG-10`)
- **36.4.2** Ticketed event microsites (`/events/:slug` in `event_microsites`) must link optionally to `banquet_events` (`0014`), lock `event_ticket_tiers` rows with `SELECT ... FOR UPDATE` during checkout to prevent overselling, and settle through Xendit/Midtrans outside the DB transaction. (Test: `DMG-11`)
- **36.4.3** Event registrations must capture `dietary_tags[]` and `allergy_note` (feeding `0014` Kitchen Prep Sheets), support optional group-rate room cross-sell, and issue a signed `qr_token_hash` door badge verifiable offline at check-in. (Test: `DMG-12`)
- **36.4.4** Standalone `/experiences` purchases (`addons.sellable_standalone = true`, `gift_vouchers`, public events) must settle without requiring a room booking and post pre-redemption receipts to `ledger_type = 'deposit'`. (Test: `DMG-16`)

## 36.5 Metasearch, Click-to-WhatsApp ads and AI-search discoverability

- **36.5.1** Metasearch ARI feeds (Google Hotel Free Booking Links and paid metasearch via Channex) must compute `base_price_idr`, `taxes_and_fees_idr` and `total_price_idr` using the same `price.ts` and `tax.ts` functions as `A04 /public/quote` so feed totals and checkout totals have `0 IDR` drift under compound Bali `++` tax. (Test: `DMG-06`)
- **36.5.2** Channel parity health checks must compare configured OTA effective guest prices (after Genius/Mobile discounts) against direct rates and warn staff when an OTA undercuts Direct. (Test: `DMG-04`)
- **36.5.3** Inbound Meta Click-to-WhatsApp webhooks carrying `ctwa_clid` must store the click ID in `marketing_touches`, propagate `visit_id` through AI Concierge booking links, and attach `ctwa_clid` to server-side Meta CAPI `Purchase` events upon payment settlement. (Test: `DMG-09`)
- **36.5.4** Tenant storefronts, room pages, promo pages and event microsites must emit valid `JSON-LD` (`Hotel`, `HotelRoom`, `Offer`, `Event`, `FAQPage`), multilingual `hreflang` links and a rate-limited `/llms.txt` property summary containing zero guest PII. (Test: `DMG-06`)
- **36.5.5** Weekly `marketing-ai-insights` must cluster frequent unanswered pre-stay AI Concierge inquiries (scrubbed of PII and card numbers) so staff can publish verified answers to the storefront FAQ and AI knowledge base in 1 click. (Test: `DMG-09`)

## 36.6 OTA-to-direct capture, recovery, waitlist, CDP-lite and pulse check

- **36.6.1** Online Check-In and Guest Guide flows must capture direct guest email, WhatsApp and an explicit unchecked-by-default `marketing_opt_in` recorded immutably in `consents`. (Test: `DMG-14`)
- **36.6.2** Abandoned checkout and expired-hold recovery (`marketing-cart-recovery` at T+90m and T+18h) must re-check live room availability before sending, enforce `22:00` to `07:00` hotel quiet hours and stop immediately once the guest books. (Test: `DMG-07`)
- **36.6.3** When a cancellation or hold expiry frees nights matching a waiting `date_waitlist_leads` record, `marketing-waitlist-notify` must notify matching leads once (`status -> 'notified'`) and never double-send. (Test: `DMG-13`)
- **36.6.4** CDP-lite campaigns (`marketing_campaigns`) must exclude anonymized guests, `do_not_book` guests, guests without `marketing_opt_in = true`, and WhatsApp recipients with `whatsapp_opt_out_at IS NOT NULL`. Inbound `STOP` / `UNSUBSCRIBE` / `BERHENTI` must opt the guest out immediately. (Test: `DMG-14`)
- **36.6.5** `marketing-pulse-check` must send a 2-option check-in pulse 2 hours after `checked_in_at` (deferred to `09:00` local time when falling in `22:00` to `07:00` quiet hours). Negative replies must create a `high` `0021` `guest_complaint` or `broken_thing` issue immediately and suppress automated public review invites. (Test: `DMG-15`)

## 36.7 Direct loyalty club, gift vouchers and affiliate referrals

- **36.7.1** Direct Guest Loyalty tiers (`member`, `returning`, `vip`) must derive from completed stays and settled rupiah spend; OTP or magic-link verification on `/search` must unlock closed-user-group member rate plans (`distribution_visibility = 'member'`). (Test: `DMG-03`)
- **36.7.2** Digital gift vouchers (`gift_vouchers`) must store codes hashed (`code_hash` + `code_hint`), post purchases to `folio_lines.ledger_type = 'deposit'`, support atomic partial redemptions (`FOR UPDATE`) and recognize revenue only upon redemption. (Test: `DMG-16`)
- **36.7.3** Affiliate referral tracking (`referral_partners`) must block self-referrals (matching partner email or phone) and mark partner commissions `payable` only after completed guest check-out. (Test: `DMG-17`)

## 36.8 Dynamic yield, pre-arrival upgrades and portfolio cross-selling

- **36.8.1** Deterministic `yield_rules` and `auto_fill_orphan_gaps` (relaxing `min_nights` strictly on trapped 1 to 2 night gaps) must clamp combined adjustments within `[-30%, +30%]` and `[floor_rate_idr, ceiling_rate_idr]` and record applied rule IDs in `reservations.price_snapshot`. (Test: `DMG-18`)
- **36.8.2** T-3d automated room upgrade offers must skip bookings with `reservation_items.room_locked = true` (`0020`). Settled upgrades must swap `unit_nights` and `reservation_item_nights` atomically inside `lockHotel`. (Test: `DMG-19`)
- **36.8.3** Dynamic early check-in and late check-out purchases must verify adjacent booking/turnover availability, settle via payment gateway, update `reservations.expected_checkout_time` (`0020`) and alert Housekeeping. (Test: `DMG-19`)
- **36.8.4** When a property returns `none_available` and `enable_portfolio_cross_sell = true`, `GET /public/search` must query sister active properties under the same `account_id` (`0013`) and return up to 3 available alternatives. (Test: `DMG-01`)

## 36.9 GDS switch connectivity and B2B partner portal

- **36.9.1** GDS distribution (`gds_channel_mappings`) must operate through a Channex-bridged switch using `distribution_visibility = 'gds_negotiated'`, structured `gds_short_name` (`<= 45 chars`) and `gds_description` (`<= 135 chars`), and record inbound `iata_number` and `partner_commission_idr`. (Test: `DMG-20`)
- **36.9.2** `partner_allotments` must release unpicked rooms automatically in `b2b-allotment-wash` (`00:15` hotel time) when `night_date - today <= release_days_before_arrival`, keeping picked-up rooms intact. (Test: `DMG-20`)
- **36.9.3** Posting charges to `folio_lines.ledger_type = 'ar'` (`0020`) must check `b2b_accounts.credit_limit_idr`. Exceeding the credit limit must require `director_finance` approval via `approval_requests` (`0012`). AR Aging must bucket unpaid balances into Current, 1 to 30d, 31 to 60d, 61 to 90d and 90+ days. (Test: `DMG-21`)

## 36.10 Indonesia compliance-ready pack, fraud watchdog, offline PWA and RBAC

- **36.10.1** The APOA 24h Queue must list checked-in foreign guests (`country_code <> 'ID'`) with `apoa_checkin_reported_at IS NULL`, raise `staff_alerts` past 18 hours unreported, provide passport download and Banjar PDF export, and protect unreported foreign passport scans from UU-PDP auto-purge for 48 hours after check-in. (Test: `DMG-22`)
- **36.10.2** Monthly PBJT reports must sum `pbjt_service` lines per property and kabupaten; Coretax-ready CSV/Excel exports must isolate `ppn_vat` lines with 16-digit `tax_id_16` (NPWP/NIK) and `nitku`. The system must not scrape government portals or resell PERURI e-Meterai wallets. (Test: `DMG-22`)
- **36.10.3** Room discrepancies where Housekeeping marks `Occupied` while Front Desk shows `Vacant` (Sleep) or vice versa (Skip), or closed cash shift variances exceeding threshold via `expectedCashShiftIdr()` (`0020`), must fire immediate `high` `0021` alerts to Owner, Director of Rooms and Finance. (Test: `DMG-23`)
- **36.10.4** Offline PWA mode must cache read-only daily rosters and Banquet QR badge hashes in IndexedDB (cleared on logout/expiry) and must disable new bookings, rate edits, voids and refunds while offline. (Test: `DMG-12`)
- **36.10.5** Regional Direct Index benchmarks must aggregate strictly anonymized metrics and must only render for destination cohorts containing `>= 10` active properties. (Test: `DMG-01`)
- **36.10.6** RBAC (`0012`) must block `graphic_design_mgr` from `/admin/marketing/roi`, `/admin/marketing/campaigns` and guest PII (`403`) while allowing `brand_media.manage` assets only. (Test: `DMG-24`)

---

## 36.11 Test map (`DMG-01` to `DMG-24`)

The 24 acceptance test cases (`DMG-01` to `DMG-24`) are defined in full in [0015-direct-marketing-and-growth-suite.md Section 14](../../decisions/0015-direct-marketing-and-growth-suite.md).
