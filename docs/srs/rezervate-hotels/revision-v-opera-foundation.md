# Revision V addendum: OPERA PMS foundation and department issue triggers

Revision V, 29 December 2026.
This addendum lists the Phase A structural PMS rules (`0020`) and department-routed issue notification triggers (`0021`) implemented in code after Revision U.
Companion Revision V specification sections:
- [Section 35: Banquet and Event Management](revision-v-banquet-management.md) (from [0014-banquet-management-system.md](../../decisions/0014-banquet-management-system.md))
- [Section 36: Direct Marketing, Conversion, Metasearch, B2B/GDS and Indonesia Compliance](revision-v-direct-marketing-and-growth.md) (from [0015-direct-marketing-and-growth-suite.md](../../decisions/0015-direct-marketing-and-growth-suite.md))
- [Section 37: IoT, Smart Access, GRMS, Room Sensors and FIAS Edge Bridge](revision-v-iot-and-smart-room.md) (from [0016-iot-and-smart-room-hub.md](../../decisions/0016-iot-and-smart-room-hub.md), migration `0022`)
- Multi-tier RBAC and Multi-Property/Monthly Rentals decisions: [0012-hospitality-rbac.md](../../decisions/0012-hospitality-rbac.md) and [0013-multi-property-and-monthly-rentals.md](../../decisions/0013-multi-property-and-monthly-rentals.md).

Migrations [0020_opera_pms_foundation.sql](../../../packages/db/migrations/0020_opera_pms_foundation.sql) and [0021_department_issue_triggers.sql](../../../packages/db/migrations/0021_department_issue_triggers.sql) add the tables and columns below without breaking Release 1 behavior.

## Phase A rules applied in code and schema

| ID | Area | Requirement | Code and migration |
| --- | --- | --- | --- |
| IMP-1.2 | Out of service | `blocks.block_type` must allow `out_of_service` so minor touch-ups stay apart from out of order closures. | `0020_opera_pms_foundation.sql`, `closed-date-routes.ts` |
| IMP-2.1 | Rate-plan overrides and chaining | `rate_plans` must allow a `parent_rate_plan_id`, and `rate_plan_date_overrides` must store `(unit_id, rate_plan_id, night_date)` overrides merged on top of `date_overrides` without bypassing a room stop-sell. | `0020_opera_pms_foundation.sql`, `calendar.ts`, `search.ts`, `public-booking.ts` |
| IMP-2.2 | Stay-through and max nights | `date_overrides` and `rate_plan_date_overrides` must support `min_stay_through` and `max_nights`. Any booking touching a restricted night must meet those limits. | `0020_opera_pms_foundation.sql`, `sale.ts`, `calendar.ts`, `price-routes.ts` |
| IMP-3.1 | Per-night stay details | `reservation_item_nights` must store `(night_date, unit_id, unit_type_id, rate_plan_id, adults, children, rate_idr, extra_guest_idr)` for each booked night, updated atomically when a room moves. | `0020_opera_pms_foundation.sql`, `public-booking.ts` |
| IMP-3.6 | Do Not Move room lock | `reservation_items` must store `room_locked` and `room_lock_reason`. Automatic room packing must never move a locked room, and manual moves require owner or manager approval with a reason. | `0020_opera_pms_foundation.sql`, `booking.ts`, `public-booking.ts` |
| IMP-4.1 | Queue rooms and ETD | `reservations` must store `queued_at` for early arrivals waiting on room cleaning and `expected_checkout_time` for departure planning. | `0020_opera_pms_foundation.sql` |
| IMP-4.2 | Guarded state recovery | `canRecoverBooking` must guard undo check-in (same business date, zero post-check-in charges), undo check-out (same business date, room free), undo no-show (nights free) and reinstate cancelled (nights free) for owner and manager only, with a reason of 3 to 500 characters. | `booking.ts`, `booking.test.ts` |
| IMP-5.1 | Ledger separation | `folio_lines` must record `ledger_type` (`deposit`, `guest`, `ar`) and `earned_night_date`. Pre-stay payments must post to the `deposit` ledger. | `0020_opera_pms_foundation.sql`, `folio.ts`, `payments.ts` |
| IMP-5.2 | Per-category tax profiles | `charge_categories` must store `tax_profile` (`pbjt_service`, `ppn_vat`, `exempt`), `default_window`, `is_paid_out`, `allowed_roles` and `max_amount_idr`. | `0020_opera_pms_foundation.sql`, `folio.ts` |
| IMP-5.3 | Post-stay and pre-stay folio flags | `reservations` must store `folio_state` (`open`, `open_post_stay`, `closed`) and `allow_pre_stay_charges`. | `0020_opera_pms_foundation.sql` |
| IMP-5.7 | Cash paid-outs | `folio_lines.line_type` must allow `paid_out`, and expected shift cash must subtract `cashPaidOutsIdr`. | `0020_opera_pms_foundation.sql`, `folio.ts` |
| IMP-5.11 | PCI card number scrubbing | Free-text guest requests, remarks and references must redact Luhn-valid payment card numbers before storage. | `folio.ts`, `public-booking.ts` |
| IMP-6.5 | Department issue notification triggers | Issues reported through AI Concierge, Guest Guide or staff must route automatically to the owning and related departments (`broken_thing` -> `maintenance` and `front_desk`, plus `housekeeping` for broken glass; `guest_complaint` -> `management` and `front_desk`, plus `housekeeping`/`fnb_kitchen`/`maintenance` when referenced; `health_emergency` -> `management`, `front_desk`, `housekeeping` and all active in-scope operational staff; `disaster_emergency` -> all 8 departments and all active staff/external contacts; `security_emergency` -> `management`, `front_desk`, `housekeeping` and all operational staff) with idempotent `source_ref`, hotel quiet-hours holding (22:00 to 07:00 released at 07:05 local time for `normal` and `low`), immediate emergency broadcast (`M52`, 5-minute SLA), department alerts (`M51`), housekeeping guest-PII redaction (`12.3.2`), per-hotel routing rules (`GET/PUT /admin/department-routing`), and automatic SLA breach escalation to owner and manager (`M53`). | `0021_department_issue_triggers.sql`, `department-routing.ts`, `issues.ts`, `issue-routes.ts`, `issue-jobs.ts` |

## Rollback and data safety

- Existing rows stay valid because all new columns are nullable or carry safe defaults (`open`, `guest`, `false`).
- To undo `0020_opera_pms_foundation.sql` before Phase B uses the new tables, drop `rate_plan_date_overrides`, `reservation_item_nights`, `charge_categories` and the added columns in reverse order after checking no rows rely on them.
- To undo `0021_department_issue_triggers.sql`, drop `department_issues`, `department_notification_rules`, `staff_alerts.department`, and `users.department` after checking no active issues rely on them.

## Next phases (not built yet)

- **Phase B (Stage 2 and 3):** House overbooking protection, negative OTA channel sell limits, LOS rate tiers, free-night posting rhythms, child age brackets, scheduled room moves, back-to-back stay links, atomic room swap, batch room assign, pro-forma invoice, void vs. credit bill, skip/sleep room discrepancies, vacant villa refresh aging, 7-tier housekeeping auto-priority with credits and turndown, VCC activation alerts, domain event outbox and the 5 daily GM and accountant reports.
- **Phase C (Stage 4 to 7):** Room features and connecting pairs, villa owner room rotation points, borrowable crib and rollaway pool, day-use bookings, upgrade pricing ladder, AI turnaway classification, waitlist, shared retreat rooms, reservation traces, auto-attach rules, luggage tagging, house posting accounts, auto-routing with caps, owner fraud anomaly audit, package revenue split, multi-tier VIP profiles, block shoulder dates and wash schedules, multi-property setup copy and OPERA cutover mapper.
