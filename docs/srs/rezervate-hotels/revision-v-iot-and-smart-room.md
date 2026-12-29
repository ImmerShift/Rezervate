# Revision V - Section 37: IoT, Smart Access, GRMS, Room Sensors and FIAS Edge Bridge

Revision V, 29 December 2026.
Decision source: [0016-iot-and-smart-room-hub.md](../../decisions/0016-iot-and-smart-room-hub.md), [0012-hospitality-rbac.md](../../decisions/0012-hospitality-rbac.md) and [0013-multi-property-and-monthly-rentals.md](../../decisions/0013-multi-property-and-monthly-rentals.md).
Implementation status: Foundation implemented in [0022_iot_smart_room_hub.sql](../../../packages/db/migrations/0022_iot_smart_room_hub.sql), `packages/domain/src/iot.ts`, `packages/integrations/src/iot.ts`, `packages/db/src/iot.ts`, `apps/api/src/hotel/iot-routes.ts` and `apps/worker/src/iot-jobs.ts`.

Each rule uses one number, one action and one test ID (`IOT-01` to `IOT-16`). All money values are whole Rupiah (`BIGINT`). Every tenant table must carry `account_id`, forced PostgreSQL Row Level Security and tenant-scoped foreign keys (`24.2.1`). All external vendor and edge-bridge calls must run strictly outside database transactions (`24.2`, `assertNoOpenTransaction`).

---

## 37.1 Smart access release gate and time windows

- **37.1.1** The domain engine (`canIssueGuestAccess`) must refuse to issue a guest smart-lock PIN, mobile key or RFID card unless `bookingStatus` is `confirmed` or `checked_in`, payment is settled (or an explicit manager override is logged) and required online check-in verification is complete. (Test: `IOT-01`)
- **37.1.2** Smart-lock validity windows (`computeAccessWindow`) must convert local property `check_in_time` and `check_out_time` in the property's IANA timezone to exact UTC boundaries and append the configured checkout grace period (default `30` minutes). (Test: `IOT-02`)
- **37.1.3** Every registered smart-lock device (`iot_unit_devices`) must support an optional encrypted `offline_fallback_pin_enc` sealed with tenant AAD (`sealValue`) so Front Desk can recover guest entry during internet or cloud-lock outages. (Test: `IOT-14`, `IOT-15`)
- **37.1.4** Plaintext PINs, passcodes, API keys and access tokens must be stripped from `iot_commands.payload_redacted` before database persistence and must never appear in staff list responses or error logs. (Test: `IOT-13`)

## 37.2 GRMS energy automation and metered utilities

- **37.2.1** Room energy automation (`desiredRoomEnergyMode`) must command `deep_off` for `out_of_order` rooms, `eco_standby` (default `27 C`) for vacant rooms, `ac_paused` when a balcony or patio door stays open for at least `maxDoorOpenMinutes` (default `5` minutes) and `comfort` (default `22 C`) for occupied rooms with closed doors. (Test: `IOT-03`)
- **37.2.2** GRMS and climate commands sent to external controllers must transmit room code, target mode and temperature only and must never include guest email, phone number, passport details or folio totals. (Test: `IOT-03`, `IOT-13`)
- **37.2.3** Metered electricity or utility charges (`computeMeteredEnergyChargeIdr`) from `power_meter` devices must compute whole-Rupiah `BIGINT` totals from `endKwh - startKwh` rounded to the configured step (default `100 IDR`) and must reject decreasing meter readings or non-integer Rupiah rates. (Test: `IOT-04`)

## 37.3 Standard FIAS edge bridge (legacy hotel hardware)

- **37.3.1** On-premise legacy hardware connectivity (RFID keycard encoders, GRMS controllers, IPTV middleware and PABX) must connect through an outbound-TLS `fias_bridge` agent without requiring inbound firewall ports on the property LAN. (Test: `IOT-05`)
- **37.3.2** The FIAS protocol codec (`encodeFiasRecord`, `parseFiasRecord`, `buildFiasGuestIn`, `buildFiasGuestOut`, `buildFiasKeyRequest`) must frame records with `STX` (`0x02`) and `ETX` (`0x03`), support `GI`, `GO`, `KR`, `RE` and `PS` record types and strip ASCII control bytes and pipe (`|`) delimiters from all values to prevent protocol injection. (Test: `IOT-05`)
- **37.3.3** Check-out must emit `iptv_wipe` and `pabx_state` (FIAS `GO`) commands so guest streaming logins are cleared and outbound telephone trunk lines are restricted automatically. (Test: `IOT-05`, `IOT-12`)

## 37.4 Room safety, comfort and anti-fraud sensors (`0021` routing)

- **37.4.1** Inbound sensor and bridge webhooks (`POST /public/iot/webhooks/:provider/:business_token`) must authenticate the tenant using a hashed per-integration secret (`webhook_token_hash`) under single-row RLS (`app.lookup_iot_webhook_hash`) and update `iot_integrations.last_heartbeat_at`. (Test: `IOT-06`, `IOT-15`)
- **37.4.2** A `smoke_gas` sensor event must create an `emergency` `0021` `disaster_emergency` issue and dispatch an immediate `M52` broadcast outside the database transaction. (Test: `IOT-06`)
- **37.4.3** A `water_leak` sensor event must create a `high` `0021` `ac_plumbing_electrical` issue routed to Maintenance and Front Desk. (Test: `IOT-07`)
- **37.4.4** A `noise_high` sensor event must create a `high` `0021` `guest_complaint` issue including the measured decibel value (`dB`) so staff can intervene before neighbor complaints. (Test: `IOT-08`)
- **37.4.5** An `occupancy_detected` event must create a `high` `0021` Sleep Discrepancy alert when the room has no `checked_in` reservation in the PMS and must suppress alert creation when the room is legitimately occupied. (Test: `IOT-09`)
- **37.4.6** A `lock_battery_low` event must create a `normal` `0021` `broken_thing` maintenance ticket including battery percentage, and duplicate webhooks carrying the same `event_ref` must deduplicate via `0021` `source_ref` without raising duplicate tickets. (Test: `IOT-10`, `IOT-11`)

## 37.5 Idempotent command outbox, retry and dead-letter escalation

- **37.5.1** All outbound hardware actions must be persisted in `iot_commands` with a tenant-scoped `UNIQUE (account_id, idempotency_key)` constraint so duplicate requests return the existing command without double-issuing keys or toggling hardware twice. (Test: `IOT-12`)
- **37.5.2** The background dispatcher (`dispatchDueIotCommandsJob`, 60-second schedule) must execute provider and bridge calls strictly outside PostgreSQL transactions (`assertNoOpenTransaction`). (Test: `IOT-14`)
- **37.5.3** Failed hardware commands must retry at `+1`, `+5` and `+15` minutes (`nextIotRetryAt`). Exhausting all retries must transition the command to `dead_letter` and file a `high` `0021` department issue (`front_desk` for access commands, `maintenance` for room hardware) so guests are never silently locked out. (Test: `IOT-14`)

## 37.6 Multi-tenant isolation and RBAC

- **37.6.1** Provider integration management (`GET/PUT /admin/iot/integrations`) and room device registration (`GET/POST /admin/iot/devices`) must require `seeSetup` (`owner` or `manager`). Command inspection and dispatch (`GET/POST /admin/iot/commands`) must require `operateIot` (`owner`, `manager` or `reservations`). `housekeeping`, `marketing`, `accountant` and `it_support` must receive `403`. (Test: `IOT-16`)
- **37.6.2** `iot_integrations`, `iot_unit_devices` and `iot_commands` must enforce PostgreSQL forced Row Level Security (`FORCE ROW LEVEL SECURITY`) with composite tenant foreign keys (`account_id, id`) and must verify zero cross-account leakage in `separation.test.ts`. (Test: `IOT-15`)

---

## 37.7 Test map (`IOT-01` to `IOT-16`)

The 16 acceptance test cases (`IOT-01` to `IOT-16`) are defined in full in [0016-iot-and-smart-room-hub.md Section 7](../../decisions/0016-iot-and-smart-room-hub.md).
