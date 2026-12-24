# Section 10 Front desk: data, requests and messages

Build only what the requirements of your build file need. Some rows belong to a later release.

This section covers the day screen, bookings that staff make, arrival, departure and guests who do not arrive. Bills, payments and day closing are in section 11.

## 10.1 Day screen

Screen or flow: Day screen on a computer and on a phone

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Business date | Date of all numbers on the screen. | 10.1.1 |
| 2 | Count cards | Arrivals, departures and guests in house. | 10.1.3 |
| 3 | Attention cards | No room number, rooms not ready, balances and holds that end. | 10.1.2 |
| 4 | Arrival list | Guest, room, time, balance and check-in state. | 10.1.4 |
| 5 | Search | Number, name, email or phone. | 10.1.5 |
| 6 | New booking button | Opens the form of 10.2. | 10.2.1 |

## 10.3 Arrival

Screen or flow: Arrival screen of one booking

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Guest and stay | Names, dates and room. | 10.3.1 |
| 2 | Room state | Warning when the room is not ready. | 10.3.3 |
| 3 | ID data | Online forms, or enter the data here. | 10.3.5 |
| 4 | Balance | Amount to collect and record. | 10.3.8 |
| 5 | Damage deposit | Record the amount and way. | 10.3.10 |
| 6 | Registration card | Print or sign on screen. | 10.3.7 |
| 7 | Check in button | Sets the status. | 10.3.11 |
| 8 | Contact and offers | Email, phone and consent of the booker. | 15.9.1 |
| 9 | Level and benefit | From the loyalty levels. | 15.13.8 |

## 10.4 Departure

Screen or flow: Departure screen of one booking

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Bill | Balance to collect. | 10.4.2 |
| 2 | Late departure | Adds a fee as a charge. | 10.4.8 |
| 3 | Damage deposit | Return or keep it. | 10.4.4 |
| 4 | Bill by email | Sends the bill. | 10.4.9 |
| 5 | Balance warning | Only owner and manager can continue. | 10.4.3 |
| 6 | Check out button | Sets the status and dirties the room. | 10.4.5 |

## 10.5 Guest who does not arrive

Screen or flow: Mark a booking as no show

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Dialog | Opens from the booking page. | 10.5.1 |
| 2 | Amounts | Paid, kept and refund. | 10.5.6 |
| 3 | Refund request | Staff approve it before money goes back. | 10.5.4 |
| 4 | Free night | Sold again at once. | 10.5.3 |
| 5 | No show button | Writes all values or none. | 10.5.2 |
| 6 | Undo note | While the nights are free. | 10.5.5 |

## 10.6 Data

This section adds no table. It uses reservations (checked_in_at, checked_out_at), reservation_items, unit_nights and online_checkins.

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

## 10.8 Error messages

| Code | Condition | Message shown to staff | System action |
|---|---|---|---|
| NO_ROOM_NUMBER | Check-in of a booking without a room | Give this booking a room number first. | No check-in. |
| ROOM_NOT_READY | The room is dirty or out of order | This room is not ready. | Warns. An owner or manager can continue with a reason. |
| BALANCE_OPEN | Money is still owed at check-out | The guest still owes {amount}. | An owner or manager can continue with a reason. |
| NOT_ARRIVAL_DAY | Check-in before the arrival date | This guest arrives on {date}. | No check-in. |
| ROOM_TAKEN | A night is taken | This room is no longer available. Select a different room. | No change. |
| PRICE_CHANGED | The price changed since the form opened | The price changed. Look at the new total. | Shows the new total. |

## 10.9 Tests

The business date is 12 March 2027. The example booking is EXV-2027-00001 with room GV1.
