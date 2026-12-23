# Volume 04 — Keeper 4: Two-Way Channel Manager (SSRF-Safe iCal & Channex ARI API Hub) SRS

- **Document ID:** `RZV-SRS-VOL-04`
- **Version:** `1.0.0`
- **Parent:** [00-MASTER-PRD-AND-PRODUCT-VISION.md](file:///c:/Users/ASUS/Enos/REZERVATE/docs/00-MASTER-PRD-AND-PRODUCT-VISION.md)
- **Schema Reference:** [02-POSTGRESQL-RLS-SCHEMA-AND-MIGRATION-SPEC.md](file:///c:/Users/ASUS/Enos/REZERVATE/docs/02-POSTGRESQL-RLS-SCHEMA-AND-MIGRATION-SPEC.md)

---

## 1. Dual-Mode Channel Strategy

Independent villas and boutique hotels in Bali operate across two tiers of OTA connectivity. `Rezervate.com` provides both natively inside Keeper 4:
1. **Tier A — Zero-Fee Two-Way Hardened iCal Engine:** Built-in for small villa owners connecting Airbnb, VRBO, or secondary niche portals with \$0 middleman fee, fortified by five defensive anti-corruption guards and pre-payment live recheck.
2. **Tier B — Real-Time Two-Way OTA API Hub (`ChannexAdapter` / Generic ARI):** Sub-minute push of availability, nightly rates, `min_stay_arrival`, `stop_sell`, `CTA`, and `CTD` to Booking.com, Airbnb API, Expedia, Agoda, and Trip.com, paired with HMAC-verified inbound booking/modification/cancellation webhooks supporting both unique villas and pooled hotel `UnitType` inventory.

```mermaid
flowchart TD
    NL[("Keeper 1: unit_nights\n& Keeper 2: Rates/Overrides")]
    EXT[("external_events\n(iCal Shadow Table)")]
    CONF[("conflicts Queue\nhard | soft | feed | check_listing")]

    subgraph ICAL["Subsystem A: 2-Way Hardened iCal"]
        IFETCH["SafeIcalFetcher (15m Cron + Pre-Pay 8s Check)\nHTTPS:443, Host Allowlist, DNS Private-IP Block"]
        IEXP["Tokenized Export /ical/{128bit_token}.ics"]
    end

    subgraph ARI["Subsystem B: 2-Way Channex ARI Hub"]
        OUTBOX["channel_push_jobs Outbox (5m Drain + Instant Queue)\nRange-Compressed Availability + Rates/Restrictions"]
        WHOOK["HMAC Webhook /api/webhooks/channex/{token}\nnew -> Claim NightLedger | cancelled -> Release"]
    end

    IFETCH --> EXT
    EXT -. "Overlap Check (Never Mutates unit_nights!)" .-> NL
    EXT --> CONF
    NL --> IEXP
    NL --> OUTBOX
    WHOOK --> NL
    WHOOK --> CONF
```

---

## 2. Subsystem A — Two-Way SSRF-Safe iCal Sync Engine (`FR-K4-01`..`FR-K4-08`)

### 2.1 `SafeIcalFetcher` Network & SSRF Firewall (`FR-K4-01`)
Every iCal fetch (background cron, manual `"Sync Now"`, or checkout pre-payment recheck) MUST enforce:
1. **Protocol & Port:** `https://` strictly on port `443` (plain `http://` and custom ports rejected).
2. **Domain Allowlist:** Hostname MUST match tenant-approved OTA domains (`airbnb.com`, `*.airbnb.*`, `vrbo.com`, `*.vrbo.com`, `admin.booking.com`, `ical.booking.com`, `expedia.com`, `agoda.com`, `tripadvisor.com`, `calendar.google.com`, plus platform-admin audited additions).
3. **Pre-Connect DNS Resolution & IP Pinning:** Resolve all `A` and `AAAA` records prior to opening TCP socket; reject if *any* IP falls in private, loopback, link-local, CGNAT, multicast, or cloud-metadata space (`127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `100.64.0.0/10`, `169.254.0.0/16`, `::1`, `fc00::/7`, `fe80::/10`). Pin the validated IP on the HTTPS agent to defeat DNS-rebinding TOCTOU attacks.
4. **Redirect & Size Caps:** Maximum `2` HTTP `301/302/307/308` redirects (every redirect target re-validated through steps 1–3); connect timeout `4s`, total timeout `8s`, streaming body abort at `2,097,152 bytes` (`2 MB`); validate `BEGIN:VCALENDAR` header.

### 2.2 Shadow-Table Isolation & Availability Union (`FR-K4-02`)
- **Golden Isolation Rule:** External iCal imports write **ONLY** to `external_events` and **NEVER** insert or delete rows in `unit_nights`.
- `AvailabilityChecker` treats a `(unit_id, night_date)` as unavailable if **either**:
  1. A row exists in `unit_nights` (`confirmed`, `block`, or unexpired `hold`), **OR**
  2. An active row exists in `external_events` (`removed_at IS NULL AND is_echo = false AND start_date <= night_date AND night_date < end_date`).

### 2.3 The Five iCal Anti-Corruption Safety Guards (`FR-K4-03`)
1. **Guard 1 — Two-Fetch `20-Minute` Deletion Guard:** When a previously active `UID` disappears from an OTA feed, set `missing_since = NOW()` on the first missing fetch and **keep the dates blocked**. Only set `removed_at = NOW()` if the `UID` remains absent on a subsequent successful fetch `>= 20 minutes` after `missing_since`. (Protects against transient truncated Airbnb/Booking.com iCal responses.)
2. **Guard 2 — `> 50%` Sudden Event-Drop Quarantine:** If `channel_listings.last_event_count >= 4` and a fetch returns `< 50%` of `last_event_count` future events, abort removals, set `drop_hold_active = true`, log `sync_logs(status='drop_held')`, create a `feed` conflict alert, and require staff 1-click confirmation before applying mass deletions.
3. **Guard 3 — Echo Suppression (`is_echo = true`):** OTAs often re-export our own exported `.ics` blocks back to us. An incoming `VEVENT` whose `UID` carries our `@rezervate.com` / `@inspirit` domain signature OR whose summary matches OTA generic block strings (`"Not available"`, `"Airbnb (Not available)"`, `"CLOSED - Not available"`) on dates that were *already* occupied in `unit_nights` when first seen (`our_state_at_first_seen != 'free'`) is flagged `is_echo = true` so releasing our own hold/block later does not remain ghost-locked by our own echo!
4. **Guard 4 — Three-Failure Single-Alert Deduplication:** Increment `consecutive_failures` on fetch errors. Only emit a `feed` alert + staff email/WhatsApp once `consecutive_failures === 3` (`failure_alerted_at IS NULL`), auto-resolving and clearing `failure_alerted_at` on the next clean `200 OK` sync.
5. **Guard 5 — `> 1 Hour` Stale-Feed Pre-Payment Kill Switch:** If any active iCal listing on a unit being checked out has `last_success_at < NOW() - INTERVAL '60 minutes'`, `ReservationOrchestrator` forces a live synchronous `SafeIcalFetcher` check before creating a DOKU payment link (Section 4.1 of Vol 03).

### 2.4 Conflict Classification, Resolution & `block_now_reminders` (`FR-K4-04`..`FR-K4-06`)
- **`hard` conflict:** Newly discovered non-echo external booking overlaps a `confirmed` or `checked_in` reservation in `unit_nights`. Triggers immediate high-priority alert to `owner`/`manager` + LibreDesk ops notification.
- **`soft` conflict:** External booking overlaps an unpaid `hold` or `owner_stay`/`option_hold` block (unpaid web hold can be cleanly aborted before payment).
- **`feed` conflict:** `consecutive_failures >= 3` or `> 50%` drop quarantine triggered.
- **`check_listing` conflict:** Modified external dates or suspicious `SUMMARY` mismatch requiring human verification on the OTA extranet.
- **`block_now_reminders` (`FR-K4-05`):** Because Airbnb/Booking.com only poll iCal exports every 1–6 hours, confirming a direct booking on a unit that uses iCal (without active Channex API mapping) creates an actionable `block_now` banner in Admin with deep link + exact dates until acknowledged or the OTA poll hits `/ical/{export_token}.ics`.
- **Tokenized `.ics` Export (`FR-K4-06`):** `GET /ical/{128bit_export_token}.ics` outputs RFC 5545 `VCALENDAR` containing `VEVENT` blocks (`VALUE=DATE`, privacy-safe `SUMMARY:Reserved` with zero guest PII!) for all `confirmed`, `checked_in`, active `hold`, and `block` rows in `unit_nights` (never re-exporting `external_events` to prevent cross-OTA infinite echo loops!). Token rotation invalidates old URLs immediately.

---

## 3. Subsystem B — Two-Way Real-Time Channex / Generic ARI API Hub (`FR-K4-09`..`FR-K4-14`)

### 3.1 Connection Security & Pooled/Unique Mapping (`FR-K4-09`..`FR-K4-10`)
- **`FR-K4-09` (Credential Encryption & Sandbox Firewall):** `api_key_enc` and `webhook_secret_enc` are encrypted with `AES-256-GCM`. In production (`NODE_ENV=production`), `base_url` is validated through `SafeUrlFetcher` and blocked from pointing to localhost/private hosts; in non-production staging, production Channex endpoints (`app.channex.io`) are blocked unless explicitly unlocked to prevent staging tests from overwriting live OTA inventory!
- **`FR-K4-10` (Flexible Room & Rate Mapping):** Each `channel_mappings` row maps an `external_room_type_id` + `external_rate_plan_id` to **either**:
  - A single unique `unit_id` (`availability` pushed as `0` or `1` per date), **OR**
  - A pooled `unit_type_id` (`availability` pushed as `COUNT(free active units in unit_type)` per date, `0..N`),
  plus optional `rate_plan_id` and `markup_percent` (e.g., `+18%` OTA markup so direct booking on `Rezervate.com` always wins best-rate parity automatically!).

### 3.2 Transactional Outbox & Range-Compressed ARI Delta Push (`FR-K4-11`)
- Whenever `unit_nights`, `blocks`, `units`, `season_rates`, `date_overrides`, `weekday_rules`, or `rate_plans` change on a mapped unit/type, an `afterCommit` hook enqueues a `channel_push_jobs` row covering `[range_start, range_end)` and wakes the BullMQ `channel-ari-push` worker immediately (with a `5-minute` sweep cron catching any queued retries).
- **Contiguous Range Compression:** Identical consecutive nightly values (`availability`, `rate`, `min_stay_arrival`, `stop_sell`, `closed_to_arrival`, `closed_to_departure`) are compressed into `[{ date_from, date_to, ... }]` segments to minimize payload size and respect Channex rate limits.
- **5-Attempt Exponential Backoff:** Failed pushes increment `attempts` (`max 5`) with backoff `5m -> 15m -> 30m -> 60m`; after attempt `5`, `status = 'failed'` raises an immediate `feed` conflict alert for staff.

### 3.3 HMAC Inbound Booking Webhooks (`new`, `modified`, `cancelled`) (`FR-K4-12`)
Endpoint: `POST /api/webhooks/channex/:webhookToken`
1. **Signature Check:** Verify `x-channex-signature` (`HMAC-SHA256` of raw request body using decrypted `webhook_secret_enc`) with `crypto.timingSafeEqual` before parsing JSON.
2. **Idempotency:** Insert `(channel_connection_id, external_event_id)` into `channel_webhook_events` (`ON CONFLICT DO NOTHING`); return `200 OK` immediately on duplicate replay.
3. **`booking_new` Processing:**
   - Resolve mapped `unit_id` (or iterate free sibling physical units in `room_number` order if mapped to a pooled `unit_type_id`).
   - Upsert `guests` profile and create `reservations(source='channex_ota', status='confirmed', external_booking_id=...)` + `reservation_items` + `unit_nights(kind='confirmed')` inside one ACID transaction.
   - **Collision Handling:** If *every* candidate mapped physical unit is already occupied on one or more nights, **do NOT drop the webhook**: record the reservation with `status = 'hold'` (unallocated) or log payload + insert a `conflicts(conflict_type='hard')` row and page `owner`/`manager` immediately!
   - Enqueue ARI availability push so all other connected OTAs decrement remaining count within seconds.
4. **`booking_cancelled` Processing:** Locate reservation by `external_booking_id`, transition to `cancelled`, delete `unit_nights`, log activity, and enqueue ARI availability push to reopen nights across all channels.
5. **`booking_modified` Processing:** Attempt atomic date/room swap in `unit_nights` if target dates/units are free; if unavailable or complex multi-room split change, keep existing nights locked, flag a `conflicts(conflict_type='check_listing')` alert with full before/after diff, and notify reservations staff.

### 3.4 Two-Way OTA Guest Messaging Bridge (`Booking.com` & `Airbnb` ↔ Stock LibreDesk) (`FR-K4-14`)
- Inbound Channex `message_received` webhooks (for **Booking.com** and **Airbnb** guest threads) match `external_booking_id` to `reservations`, upsert a conversation inside the tenant's Stock LibreDesk `ota_messaging` inbox via REST API, attach live PMS reservation & folio Custom Attributes, and trigger the AI Assistant (or route directly to on-duty human agents).
- Outbound replies posted by AI or human staff inside Stock LibreDesk trigger a LibreDesk webhook to `Rezervate`, which relays the message back through Channex's Messaging API (`POST /api/v1/messages`) so staff never need to open Airbnb or Booking.com extranet tabs to chat with OTA guests.

---

## 4. Analytics & Owner Statement OTA Deduplication (`FR-K4-13`)

When a property runs both direct/Channex bookings (`reservation_items`) and legacy iCal feeds (`external_events`) during transition:
- `ReportingService.projectOccupiedNights()` and `OwnerStatementService` project occupied `(unit_id, night_date)` cells with **strict precedence**:
  1. Confirmed / Checked-In / Checked-Out `reservation_items` win first (`netStay / nights`).
  2. Non-echo active `external_events` fill a `(unit_id, night_date)` cell **only if no `reservation_item` occupies that cell**, contributing `(payout_idr_override ?? 0) / eventNights` to room revenue and channel mix.
- Consequently, no villa-night can ever exceed `100.0%` occupancy or double-count OTA revenue.
