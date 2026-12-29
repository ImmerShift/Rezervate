# 0016 - IoT and Smart Room Hub (Cloud Adapters and FIAS Edge Bridge)

- **Status:** Implemented Foundation (Migration `0022`, Domain, Adapters, API, Worker) + Specification (`Section 37`)
- **Date:** 29 December 2026
- **Companion Decisions:** [0012-hospitality-rbac.md](0012-hospitality-rbac.md), [0013-multi-property-and-monthly-rentals.md](0013-multi-property-and-monthly-rentals.md)
- **SRS Section:** [Revision V Section 37](../srs/rezervate-hotels/revision-v-iot-and-smart-room.md)

## 1. Context and Strategic Problem

Legacy Indonesian PMS platforms (such as PowerPro and VHP) and enterprise suites (such as Oracle OPERA Cloud OHIP / IFC8) keep hotels locked in largely because of physical room hardware: RFID card encoders (VingCard, Onity, TESA, Dormakaba, D'Lock, Ventaza), in-room energy controllers (GRMS / keycard power switches), PABX telephones, and IPTV welcome screens. Meanwhile, Bali and Southeast Asian boutique villas run on cloud-first Wi-Fi and Bluetooth smart locks (TTLock, Igloohome, Salto KS), Tuya smart AC/breaker controllers, smart kWh sub-meters, and privacy-safe noise/leak sensors (Minut).

To serve both independent villas and 3-to-5-star multi-property hotels without hardware lock-in or local firewall security holes, Rezervate implements a unified **IoT and Smart Room Hub** with two transport lanes behind one idempotent command outbox (`iot_commands`) and one inbound sensor ingestion pipeline.

## 2. Two-Lane SaaS Architecture

```text
Rezervate Cloud (PostgreSQL RLS + BullMQ Worker)
  |
  +-- Lane A: Direct Cloud APIs (villas & modern boutique hotels)
  |     - ttlock, igloohome (offline algo-PIN), salto_ks, tuya, minut
  |     - Outbound HTTPS strictly outside DB transactions (assertNoOpenTransaction)
  |     - Inbound webhooks authenticated via unique SHA-256 business token
  |
  +-- Lane B: Rezervate Edge Bridge (3-5 star hotels with legacy LAN hardware)
        - Lightweight Docker / Windows / Linux agent on hotel LAN
        - Outbound TLS only to Rezervate Cloud (zero inbound firewall ports)
        - Speaks standard FIAS (Fidelio Interface Application Specification) over TCP
        - Connects directly to VingCard, Onity, TESA, Dormakaba, D'Lock, Ventaza,
          Lutron/Honeywell/Schneider GRMS, IPTV middleware, and PABX
```

Because legacy hotel vendors already speak FIAS (`STX <RT>|<Field><Val>|... ETX`), building one clean FIAS protocol codec (`encodeFiasRecord`, `parseFiasRecord`, `buildFiasGuestIn`, `buildFiasGuestOut`, `buildFiasKeyRequest`) allows hotels switching off PowerPro, VHP, or OPERA to keep their existing door locks, encoders, and GRMS wiring on day one.

## 3. Six Core IoT Pillars

### Pillar 1: Smart Access and Key Automation
- **Release Gate (`canIssueGuestAccess`):** PINs, mobile keys, and RFID cards are only issued when `bookingStatus` is `confirmed` or `checked_in`, payment is settled (or an explicit manager override is logged), and required online check-in ID verification is complete.
- **Hotel-Time Access Windows (`computeAccessWindow`):** Computes exact UTC `validFrom` and `validUntil` boundaries from hotel local `check_in_time` and `check_out_time` in the property's IANA timezone, plus configurable checkout grace (default `30` minutes).
- **Lifecycle Hooks:** Check-in issues access; room moves (`0020`) revoke the old room and issue the new room; early check-in, late check-out, or stay extensions emit `extend_access`; check-out or cancellation emits `revoke_access`.
- **Offline Resilience:** Supports Igloohome algo-PIN (works during Bali Wi-Fi outages) and stores an optional per-device encrypted `offline_fallback_pin_enc` (sealed with tenant AAD via `sealValue()`). Plaintext PINs, passcodes, and API tokens are stripped from `iot_commands.payload_redacted` before storage.

### Pillar 2: GRMS and AC Energy Saving
- **Deterministic Energy State (`desiredRoomEnergyMode`):**
  - `out_of_order` room -> `deep_off` (no target temperature).
  - Vacant room -> `eco_standby` (default `27 C`).
  - Occupied room with balcony/sliding door open `>= maxDoorOpenMinutes` (default `5` min) -> `ac_paused`.
  - Occupied room with closed doors -> `comfort` (default `22 C`).
- **Privacy Guarantee:** Hardware controllers receive only room status, mode, and target temperature - never guest email, phone, passport number, or billing details.

### Pillar 3: Metered Utilities and Monthly Long-Stay Billing (`0013`)
- **Whole-Rupiah Metering (`computeMeteredEnergyChargeIdr`):** Converts smart sub-meter (`power_meter`) `startKwh` and `endKwh` readings into whole-Rupiah `BIGINT` charges rounded to a configurable step (default `100 IDR`), ready to post into `folio_lines` under the property's utility charge category (`0020`).

### Pillar 4: Room Safety, Noise, Leak and Anti-Fraud Sensors -> `0021` Issue Triggers
- **Automatic Incident Routing (`classifySensorEvent` + `ingestIotSensorEventInTx`):**
  - `smoke_gas` -> `disaster_emergency` (`emergency` severity -> immediate `M52` broadcast to all operational staff).
  - `water_leak` -> `ac_plumbing_electrical` (`high` severity -> `maintenance` + `front_desk`).
  - `noise_high` -> `guest_complaint` (`high` severity -> `management` + `front_desk` before neighbor complaints).
  - `occupancy_detected` while PMS status is Vacant -> **Sleep Discrepancy** (`billing_refund`, `high` severity -> `management` + Finance/Front Desk anti-fraud check). Suppressed silently when the room is legitimately occupied.
  - `lock_battery_low` -> `broken_thing` (`normal` severity -> `maintenance` preventive battery swap during turnover).
  - `door_open_too_long` -> `general` (`normal` severity -> `front_desk`).
  - `hk_status_clean` (from PABX/FIAS `RE` room-ready dial code) -> updates heartbeat without creating an issue.
- **Deduplication:** Inbound events key `0021` `source_ref` on `iot-sensor:<integrationId>:<eventRef>` so duplicate vendor webhook retries never create duplicate tickets or spam staff.

### Pillar 5: IPTV, PABX and In-Room Guest Experience
- Check-in sends FIAS `GI` (`iptv_welcome`, `pabx_state`) with minimal display name, guest language (`GL`), and `NP` (No-Post) credit control flag.
- Check-out sends FIAS `GO` (`iptv_wipe`, `pabx_state`) to wipe streaming apps (Netflix/YouTube), clear personal settings, and disable external outbound telephone calls.

### Pillar 6: Outbox Reliability and Zero Silent Lockouts
- **Asynchronous Execution:** `iot_commands` acts as a durable, idempotent transactional outbox (`UNIQUE (account_id, idempotency_key)`).
- **Worker Outside DB TX:** `dispatchDueIotCommandsJob` (BullMQ 60-second schedule) opens credentials in short DB transactions, executes vendor/bridge calls strictly outside PostgreSQL transactions, and persists outcomes in a second short transaction.
- **Retry + Dead-Letter Escalation:** Failed commands retry at `+1 min`, `+5 min`, and `+15 min` (`IOT_RETRY_OFFSETS_MINUTES`). Exhausting retries transitions the row to `dead_letter` and automatically files a `high` `0021` department issue (`front_desk` for access commands, `maintenance` for room hardware) so Front Desk immediately hands over a fallback PIN or physical key.

## 4. Schema (`0022_iot_smart_room_hub.sql`)

Three strictly additive tenant tables with forced PostgreSQL RLS, `account_id`-leading indexes, and tenant-scoped composite foreign keys (`24.2.1`):

1. **`iot_integrations`**: Per-property provider config (`ttlock`, `igloohome`, `tuya`, `salto_ks`, `minut`, `fias_bridge`), encrypted `credentials_enc`, masked `key_hints`, encrypted `webhook_secret_enc`, unique `webhook_token_hash` (with single-row `app.lookup_iot_webhook_hash` RLS SELECT policy), `settings`, and `last_heartbeat_at`.
2. **`iot_unit_devices`**: Physical devices mapped to `units` (`smart_lock`, `thermostat_ac`, `power_meter`, `leak_sensor`, `noise_sensor`, `occupancy_sensor`, `smoke_gas_sensor`, `iptv`, `pabx`), `external_device_id`, `label`, and optional `offline_fallback_pin_enc`.
3. **`iot_commands`**: Durable idempotent command outbox (`issue_access`, `extend_access`, `revoke_access`, `set_energy_mode`, `iptv_welcome`, `iptv_wipe`, `pabx_state`), `payload_redacted` (zero plaintext secrets/PINs), retry counters, `next_attempt_at`, `external_ref`, and `last_error`.

## 5. Implemented Code Map

- **Migration:** [`0022_iot_smart_room_hub.sql`](../../packages/db/migrations/0022_iot_smart_room_hub.sql)
- **Domain rules & FIAS codec:** [`packages/domain/src/iot.ts`](../../packages/domain/src/iot.ts)
- **Provider adapter registry:** [`packages/integrations/src/iot.ts`](../../packages/integrations/src/iot.ts)
- **DB outbox & sensor ingestion:** [`packages/db/src/iot.ts`](../../packages/db/src/iot.ts)
- **Staff & public webhook routes:** [`apps/api/src/hotel/iot-routes.ts`](../../apps/api/src/hotel/iot-routes.ts)
- **Background dispatcher:** [`apps/worker/src/iot-jobs.ts`](../../apps/worker/src/iot-jobs.ts)

## 6. Security, Privacy and RBAC Boundaries

- **Credentials & Fallback PINs:** Encrypted with AES-256-GCM + tenant/table/column/row AAD (`sealValue`). Responses return masked `key_hints` and boolean `has_offline_fallback_pin` only.
- **RBAC:** Provider setup and device mapping (`GET/PUT /admin/iot/integrations`, `GET/POST /admin/iot/devices`) require `seeSetup` (`owner`, `manager`). Command viewing and dispatch (`GET/POST /admin/iot/commands`) require `operateIot` (`owner`, `manager`, `reservations`). `housekeeping`, `marketing`, `accountant`, and `it_support` receive `403`.
- **FIAS Injection Defense:** `encodeFiasRecord` strips control characters (`< 0x20`, `0x7F`) and pipe (`|`) delimiters from every field value before framing with `STX`/`ETX`.
- **Webhook Isolation:** `POST /public/iot/webhooks/:provider/:business_token` resolves the tenant exclusively via `findIotIntegrationByWebhookToken` using a hashed single-row RLS setting (`app.lookup_iot_webhook_hash`).

## 7. Acceptance Test Matrix (`IOT-01` to `IOT-16`)

| Test ID | Area | Verification |
| --- | --- | --- |
| `IOT-01` | Access gate | `canIssueGuestAccess` blocks unpaid, unverified, or cancelled bookings unless explicit manager override is set. |
| `IOT-02` | Access window | `computeAccessWindow` calculates exact UTC boundaries in `Asia/Makassar` / `Asia/Jakarta` with `30` min checkout grace. |
| `IOT-03` | Energy automation | `desiredRoomEnergyMode` transitions cleanly across `comfort`, `eco_standby`, `ac_paused` (balcony door open `>= 5` min), and `deep_off` (`out_of_order`). |
| `IOT-04` | Metered utilities | `computeMeteredEnergyChargeIdr` returns exact whole-Rupiah `BIGINT` totals and rejects negative meter deltas or fractional rates. |
| `IOT-05` | FIAS framing | `encodeFiasRecord` and `parseFiasRecord` round-trip `GI`, `GO`, `KR`, `RE`, `PS` records and strip `STX`/`ETX`/`|` injection attempts. |
| `IOT-06` | Smoke/gas safety | `smoke_gas` sensor webhook creates an `emergency` `0021` `disaster_emergency` issue triggering immediate `M52` broadcast. |
| `IOT-07` | Water leak alert | `water_leak` sensor webhook creates a `high` `0021` `ac_plumbing_electrical` issue routed to Maintenance and Front Desk. |
| `IOT-08` | Noise guard | `noise_high` sensor webhook creates a `high` `0021` `guest_complaint` issue including decibel reading. |
| `IOT-09` | Sleep discrepancy | `occupancy_detected` creates a `high` `0021` alert only when PMS shows room vacant; suppressed when room is occupied. |
| `IOT-10` | Preventive battery | `lock_battery_low` creates a `normal` `0021` `broken_thing` maintenance ticket with battery percentage. |
| `IOT-11` | Webhook idempotency | Duplicate inbound sensor webhooks with the same `event_ref` do not create duplicate `0021` issues. |
| `IOT-12` | Outbox idempotency | Re-posting `POST /admin/iot/commands` with the same `idempotency_key` returns the existing command (`200`) without double execution. |
| `IOT-13` | Payload redaction | `POST /admin/iot/commands` strips `pin`, `passcode`, `secret`, `token`, `password`, and `key` before saving `payload_redacted`. |
| `IOT-14` | Retry & dead-letter | Command retries at `+1m`, `+5m`, `+15m`, then transitions to `dead_letter` and files a `high` `0021` Front Desk or Maintenance alert. |
| `IOT-15` | Multi-tenant RLS | Cross-account queries against `iot_integrations`, `iot_unit_devices`, and `iot_commands` return zero rows under `rezervate_app`. |
| `IOT-16` | RBAC enforcement | `housekeeping`, `marketing`, `accountant`, and `it_support` receive `403` on `/admin/iot/*` routes; only `owner`/`manager` configure providers and `owner`/`manager`/`reservations` dispatch commands. |
