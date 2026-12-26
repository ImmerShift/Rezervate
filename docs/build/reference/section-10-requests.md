# Section 10 Front desk: requests

Build only what the requirements of your build file need. Some rows belong to a later release.

## 10.7 Interfaces

#### C05 `GET /admin/today`

Returns the counts and lists of the day screen. Access: Staff: owner, manager, front desk. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `property_id` | query | integer | Y | Hotel of the user. |

| Output | Type | Meaning |
|---|---|---|
| `business_date` | date | Date of the numbers. |
| `arrivals, departures, in_house` | list | Booking number, guest, room, time and balance. |
| `attention` | object | Counts of the attention cards. |

- Errors: FORBIDDEN

- Reads: reservations, reservation_items, units, folio_lines, online_checkins, payment_schedules

- Writes: none

#### C06 `POST /admin/bookings/quote`

Returns the price of a booking that staff make. It writes nothing. Access: Staff: owner, manager, front desk. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `property_id` | body | integer | Y | Hotel. |
| `check_in, check_out` | body | date | Y | As the guest search. |
| `rooms` | body | list | Y | unit_id or type, rate_plan_id, adults and child_ages. |
| `voucher_code` | body | string | N | At most 40 characters. |

| Output | Type | Meaning |
|---|---|---|
| `total_idr` | integer | Calculated total. |
| `lines` | list | Price lines. |
| `price_version` | string | Value to send with C07. |

- Errors: ROOM_TAKEN, TOO_MANY_GUESTS, VALIDATION_FAILED

- Reads: units, unit_nights, rate_plans, seasons, date_overrides, weekday_rules, promo_codes

- Writes: none

#### C07 `POST /admin/bookings`

Makes a booking for a guest. Access: Staff: owner, manager, front desk. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `idempotency_key` | header | string | Y | Value made for one press of the button. |
| `source` | body | string | Y | walk_in, phone, whatsapp, agent, website or other. |
| `rooms` | body | list | Y | As C06. |
| `price_version` | body | string | Y | From C06. |
| `guest.full_name` | body | string | Y | 2 to 160 characters. |
| `guest.email, guest.phone` | body | string | N | At least one of them. |
| `keep` | body | string | Y | "confirm" or "hold". |
| `hold_hours` | body | integer | N | 2 to 72. |
| `send_link` | body | boolean | N | Sends a payment link. |
| `price_override_idr` | body | integer | N | Owner and manager only. |
| `reason` | body | string | N | Required with an override. |

| Output | Type | Meaning |
|---|---|---|
| `id` | integer | New booking. |
| `reference` | string | Booking number. |
| `status` | string | confirmed or hold. |

- Errors: ROOM_TAKEN, PRICE_CHANGED, TOO_MANY_GUESTS, IDEMPOTENCY_CONFLICT, FORBIDDEN, VALIDATION_FAILED

- Reads: units, unit_nights, rate_plans, promo_codes, guests

- Writes: reservations, reservation_items, guests, unit_nights, folio_lines, payment_schedules, message_logs, activity_logs

#### C08 `POST /admin/bookings/{id}/check-in`

Sets the booking to checked in. Access: Staff: owner, manager, front desk. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the booking. |
| `arrived_at` | body | string | N | HH:MM. Default is now. |
| `note` | body | string | N | Required before the check-in time. |
| `unready_reason` | body | string | N | Owner and manager, for a room that is not ready. |
| `owing_reason` | body | string | N | Required with a balance. |
| `row_version` | body | integer | Y | Version that the screen showed. |

| Output | Type | Meaning |
|---|---|---|
| `status` | string | checked_in. |
| `row_version` | integer | New version. |

- Errors: NO_ROOM_NUMBER, ROOM_NOT_READY, NOT_ARRIVAL_DAY, STATE_NOT_ALLOWED, VERSION_CONFLICT, FORBIDDEN

- Reads: reservations, reservation_items, units, folio_lines

- Writes: reservations, activity_logs

- Staff save ID data of a guest without online check-in with the fields of A11.

#### C09 `POST /admin/bookings/{id}/check-out`

Sets the booking to checked out. Access: Staff: owner, manager, front desk. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the booking. |
| `owing_reason` | body | string | N | Owner and manager, with a balance. |
| `row_version` | body | integer | Y | Version that the screen showed. |

| Output | Type | Meaning |
|---|---|---|
| `status` | string | checked_out. |
| `balance_idr` | integer | Amount still owed. |
| `deposit_open_idr` | integer | Deposit not returned. |

- Errors: BALANCE_OPEN, STATE_NOT_ALLOWED, VERSION_CONFLICT, FORBIDDEN

- Reads: reservations, folio_lines, damage_deposits

- Writes: reservations, units, housekeeping_tasks, activity_logs

#### C10 `POST /admin/bookings/{id}/no-show`

Marks a booking that did not arrive, or undoes the mark. Access: Staff: owner, manager, front desk. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the booking. |
| `undo` | body | boolean | N | Owner and manager only. |
| `row_version` | body | integer | Y | Version that the screen showed. |

| Output | Type | Meaning |
|---|---|---|
| `status` | string | no_show or confirmed. |
| `refund_idr` | integer | Refund request made. |

- Errors: STATE_NOT_ALLOWED, ROOM_TAKEN, VERSION_CONFLICT, FORBIDDEN

- Reads: reservations, reservation_items, unit_nights, folio_lines

- Writes: reservations, unit_nights, folio_lines, refunds, activity_logs

#### C11 `POST /admin/bookings/{id}/check-in/undo`

Returns a checked-in booking to confirmed on the same business date. Access: Staff: owner, manager. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the booking. |
| `reason` | body | string | Y | 3 to 500 characters. |
| `row_version` | body | integer | Y | Version that the screen showed. |

| Output | Type | Meaning |
|---|---|---|
| `status` | string | confirmed. |

- Errors: STATE_NOT_ALLOWED, VERSION_CONFLICT, FORBIDDEN

- Reads: reservations

- Writes: reservations, activity_logs

#### C36 `POST /admin/bookings/{id}/check-out/undo`

Returns a checked-out booking to checked in on the same business date. Access: Staff: owner, manager. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the booking. |
| `reason` | body | string | Y | 3 to 500 characters. |
| `row_version` | body | integer | Y | Version that the screen showed. |

| Output | Type | Meaning |
|---|---|---|
| `status` | string | checked_in. |

- Errors: STATE_NOT_ALLOWED, ROOM_TAKEN, VERSION_CONFLICT, FORBIDDEN

- Reads: reservations, reservation_items, unit_nights, housekeeping_tasks

- Writes: reservations, units, unit_nights, housekeeping_tasks, activity_logs
