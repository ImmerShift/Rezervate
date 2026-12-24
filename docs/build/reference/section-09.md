# Section 9 Calendar: data, requests and messages

Build only what the requirements of your build file need. Some rows belong to a later release.

This section covers the calendar of rooms and dates. It also covers a move of a booking to a different room and a change of dates, rooms or guests. Bookings that staff make are in 10.2.

## 9.5 Data

This section adds no table. It uses reservations, reservation_items, unit_nights and blocks (3 and 6). The column reservations.original_refund_deadline_at holds the earliest refund deadline of the booking.

## 9.6 Interfaces

#### C01 `GET /admin/calendar`

Returns the rooms and bars of a date range. Access: Staff: owner, manager, front desk, accountant. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `property_id` | query | integer | Y | Hotel of the user. |
| `from` | query | date | N | Default is the business date. |
| `days` | query | integer | N | 14, 30 or 60. |

| Output | Type | Meaning |
|---|---|---|
| `rooms` | list | Code, type and cleaning state. |
| `bars` | list | Booking or closed dates, with dates, kind and text. |
| `no_room_count` | integer | Bookings without a room number. |

- Errors: FORBIDDEN, VALIDATION_FAILED

- Reads: units, unit_nights, reservations, reservation_items, blocks

- Writes: none

#### C02 `POST /admin/bookings/{id}/room`

Moves a booking to a different room, or sets a room number. Access: Staff: owner, manager, front desk. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the booking. |
| `item_id` | body | integer | Y | Room line of the booking. |
| `unit_id` | body | integer | Y | New room. |
| `accept_type_change` | body | boolean | N | True when the user confirmed a different type. |
| `reason` | body | string | N | Required for a checked-in guest. |
| `row_version` | body | integer | Y | Version that the screen showed. |

| Output | Type | Meaning |
|---|---|---|
| `unit_code` | string | New room. |
| `row_version` | integer | New version. |

- Errors: ROOM_TAKEN, TOO_MANY_GUESTS, STATE_NOT_ALLOWED, VERSION_CONFLICT, VALIDATION_FAILED

- Reads: reservations, reservation_items, units, unit_nights

- Writes: reservation_items, unit_nights, units, activity_logs

- All night rows move in one transaction.

#### C03 `POST /admin/bookings/{id}/change/preview`

Returns the price of a change. It writes nothing. Access: Staff: owner, manager, front desk. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the booking. |
| `items` | body | list | Y | item_id, unit_id, check_in, check_out, adults and child_ages for each room. |

| Output | Type | Meaning |
|---|---|---|
| `old_total, new_total, difference` | integer | Amounts in rupiah. |
| `refund_preview` | integer | Refund for removed nights. |
| `price_version` | string | Value to send with C04. |

- Errors: ROOM_TAKEN, TOO_MANY_GUESTS, STATE_NOT_ALLOWED, DATE_PASSED, VALIDATION_FAILED

- Reads: reservations, reservation_items, units, unit_nights, rate_plans, seasons, date_overrides, weekday_rules

- Writes: none

#### C04 `POST /admin/bookings/{id}/change`

Applies a change that C03 showed. Access: Staff: owner, manager, front desk. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the booking. |
| `idempotency_key` | header | string | Y | Value made for one press of the button. |
| `items` | body | list | Y | As C03. |
| `price_version` | body | string | Y | From C03. |
| `pass_rule_reason` | body | string | N | Owner and manager only. |
| `send_payment_link` | body | boolean | N | For a higher total. |
| `row_version` | body | integer | Y | Version that the screen showed. |

| Output | Type | Meaning |
|---|---|---|
| `total_idr, balance_idr` | integer | New amounts. |
| `row_version` | integer | New version. |

- Errors: ROOM_TAKEN, PRICE_CHANGED, STATE_NOT_ALLOWED, DATE_PASSED, VERSION_CONFLICT, IDEMPOTENCY_CONFLICT, CHANGE_ON_SITE, FORBIDDEN

- Reads: reservations, reservation_items, unit_nights, folio_lines, payment_schedules

- Writes: reservations, reservation_items, unit_nights, folio_lines, payment_schedules, refunds, message_logs, activity_logs

- A later arrival date keeps the earlier refund deadline.

#### Messages

| Message | Sent when | Receiver | Content |
|---|---|---|---|
| M20 Booking changed | Staff change dates, rooms or guests | Guest | New dates, rooms, total, amount paid, balance and booking link. |

## 9.7 Error messages

| Code | Condition | Message shown to staff | System action |
|---|---|---|---|
| ROOM_TAKEN | A night of the new room or date is taken | This room is no longer available. Select a different room. | No change. |
| TOO_MANY_GUESTS | The room is too small | These rooms are too small for all guests. | No change. |
| STATE_NOT_ALLOWED | The booking status does not permit the action | This cannot be done for a booking in this status. | No change. |
| VERSION_CONFLICT | A different user changed the booking first | A different user changed this booking. Load it again. | No change. |
| DATE_PASSED | A changed night is before the business date | A past night cannot change. | No change. |

## 9.8 Tests

The example hotel has rooms GV1, GV2, GV3 and PS1. The business date is 8 March 2027.
