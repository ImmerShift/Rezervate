# Section 8 Staff work on bookings and refunds: data, requests and messages

Build only what the requirements of your build file need. Some rows belong to a later release.

This section covers the staff screens that find bookings, answer guest requests, cancel bookings, record money received at the hotel and record refunds. The calendar and the desk work at arrival are in sections 9 and 10.

## 8.8 Data

#### `staff_alerts`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `property_id` | BIGINT | no |  | points to properties | Hotel. |
| `kind` | VARCHAR(32) | no |  | one of: guest_request, paid_needs_rebooking, amount_mismatch, late_payment, unknown_payment, balance_overdue, data_check | Why it needs a person. |
| `reservation_id` | BIGINT | yes |  | points to reservations | Booking of the record. |
| `payment_id` | BIGINT | yes |  | points to payments | Payment. |
| `message` | VARCHAR(500) | no |  |  | Text shown. |
| `status` | VARCHAR(8) | no | 'open' | one of: open, done | open or done. |
| `note` | VARCHAR(500) | yes |  |  | Staff note. |
| `done_by` | BIGINT | yes |  | points to users | Staff member. |
| `done_at` | TIMESTAMPTZ | yes |  |  | Close time. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |

#### `activity_logs`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `actor_user_id` | BIGINT | yes |  | points to users | Staff member, if any. |
| `actor_type` | VARCHAR(24) | no | 'staff' |  | staff, guest or system. |
| `action` | VARCHAR(80) | no |  |  | Such as booking.cancel. |
| `subject_type` | VARCHAR(64) | no |  |  | Table name. |
| `subject_id` | BIGINT | yes |  |  | Row. |
| `metadata_redacted` | JSONB | no | '{}'::jsonb |  | Old and new values without secrets or ID numbers. |
| `ip_address` | INET | yes |  |  | Address. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |
| `property_id` | BIGINT | yes |  | new column | Hotel. |
| `reservation_id` | BIGINT | yes |  | new column | Booking of the record. |

Later sections add 15 values to staff_alerts.kind: closed_room_booked, day_not_closed, booking_site_problem, chat_handover, low_rating, data_request_due, offer_room_taken, group_release, guest_order, guest_report, support_access_request, data_failure, web_address_failed, fault_overdue and door_code_failed.

Tables booking_requests and refunds are in 4.8.

## 8.9 Interfaces

#### B09 `GET /admin/bookings`

Booking list of the active hotel. Access: Staff: owner, manager, front desk, accountant. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `q` | query | str | N | Booking number, guest name, email or phone, 2 to 80 characters |
| `status` | query | list of str | N | Booking states |
| `date_field` | query | str | N | check_in (default), check_out or created |
| `from` | query | date | N |  |
| `to` | query | date | N | Not before from, at most 366 days |
| `payment_status` | query | str | N | Payment state |
| `sort` | query | str | N | check_in (default), created, total |
| `page` | query | int | N | Default 1 |
| `per_page` | query | int | N | Default 25, maximum 100 |

| Output | Type | Meaning |
|---|---|---|
| `items` | list | id, reference, guest_name, room names, check_in, check_out, nights, status, payment_status, total_idr, due_idr, source, created_at |
| `page` | int |  |
| `per_page` | int |  |
| `total` | int |  |

- Errors: UNAUTHENTICATED, FORBIDDEN

- Reads: reservations, reservation_items, units, unit_types, guests, payment_schedules, folio_lines

- Writes: none

#### B16 `GET /admin/bookings/export`

The booking list as a CSV file, with the same filters as B09. Access: Staff: owner, manager, accountant. Limit: 5 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `status` | query | list of str | N | As B09 |
| `date_field` | query | str | N | As B09 |
| `from` | query | date | Y |  |
| `to` | query | date | Y | At most 366 days after from |

| Output | Type | Meaning |
|---|---|---|
| `file` | file | CSV, UTF-8, one row for each booking |

- Errors: UNAUTHENTICATED, FORBIDDEN

- Reads: reservations, reservation_items, guests, folio_lines

- Writes: activity_logs

- Cells that start with = + - or @ get a leading apostrophe.

#### B10 `GET /admin/bookings/{id}`

Everything about one booking. Access: Staff: owner, manager, front desk, accountant. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | int | Y |  |

| Output | Type | Meaning |
|---|---|---|
| `booking` | object | reference, status, payment_status, source, dates, total_idr, paid_idr, due_idr, created_at, hold_expires_at, version |
| `guest` | object | name, email, phone, country, locale, status, marketing_opt_in |
| `rooms` | list | item id, room name, type, rate plan, adults, children, child_ages, nightly prices |
| `extras` | list | name, quantity, total_idr |
| `price` | object | The stored price lines |
| `policy` | object | The stored cancel rule |
| `payment_parts` | list | label, amount_idr, due_date, status |
| `payments` | list | invoice_number, provider, amount_idr, status, created_at, paid_at, recorded_by |
| `folio` | list | date, type, description, amount_idr, receipt_number |
| `refunds` | list | id, status, calculated_idr, approved_idr |
| `request` | object | Open guest request |
| `messages` | list | channel, key, recipient, status, time |
| `history` | list | time, who, action |
| `checkin` | object | done, guest names, house rules version, signed time |

- Errors: NOT_FOUND, UNAUTHENTICATED, FORBIDDEN

- Reads: reservations, reservation_items, reservation_addons, units, unit_types, rate_plans, guests, payment_schedules, payments, folio_lines, refunds, booking_requests, message_logs, activity_logs, online_checkins, stay_guests

- Writes: none

#### B11 `PATCH /admin/bookings/{id}`

Correct guest contact details and arrival notes. Access: Staff: owner, manager, front desk. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | int | Y |  |
| `version` | body | int | Y | The version from B10 |
| `full_name` | body | str | N | 2 to 160 characters |
| `email` | body | email | N |  |
| `phone` | body | phone | N |  |
| `arrival_time` | body | str | N | HH:MM |
| `special_requests` | body | str | N | At most 1000 characters |

| Output | Type | Meaning |
|---|---|---|
| `version` | int | New version |

- Errors: NOT_FOUND, VERSION_CONFLICT, UNAUTHENTICATED, FORBIDDEN

- Reads: reservations

- Writes: reservations, guests, activity_logs

- Dates, rooms and prices do not change here.

- A change of the email address stops the old private link and sends a new one.

#### B12 `POST /admin/bookings/{id}/cancel`

Cancel a booking and open a refund when money is due back. Access: Staff: owner, manager, front desk. Limit: 30 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | int | Y |  |
| `version` | body | int | Y |  |
| `reason` | body | str | Y | 3 to 500 characters |
| `request_date` | body | date | N | Date the guest asked. Default today. Not in the future |
| `refund_override_idr` | body | int | N | 0 to paid amount. Owner or manager only |

| Output | Type | Meaning |
|---|---|---|
| `status` | str | cancelled |
| `refund_id` | int | Empty when nothing is due |
| `refund_idr` | int |  |

- Errors: NOT_FOUND, STATE_NOT_ALLOWED, VERSION_CONFLICT, REFUND_TOO_LARGE, UNAUTHENTICATED, FORBIDDEN, CHANGE_ON_SITE

- Reads: reservations, folio_lines

- Writes: folio_lines, reservations, reservation_items, unit_nights, promo_codes, payment_schedules, payments, refunds, booking_requests, activity_logs, message_logs

- The refund uses the saved cancel rule and request_date. Add bill lines that reverse the charges not paid. Free the nights, give back the voucher use, cancel open payment parts and links, close the guest request. Send M04.

#### B13 `POST /admin/bookings/{id}/payments`

Record money the hotel received itself. Access: Staff: owner, manager, front desk, accountant, with Idempotency-Key. Limit: 30 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | int | Y |  |
| `provider` | body | str | Y | manual_bank, manual_cash, wise or card_terminal |
| `amount_idr` | body | int | Y | 1 to the balance due |
| `received_on` | body | date | Y | Not in the future |
| `note` | body | str | N | At most 200 characters, such as a bank reference |
| `approval_code` | body | str | N | Required for card_terminal. From the machine slip. |
| `card_kind` | body | str | N | Required for card_terminal. visa, mastercard, jcb, gpn or other. |
| `card_last4` | body | str | N | Required for card_terminal. Last 4 digits only. |

| Output | Type | Meaning |
|---|---|---|
| `receipt_number` | str |  |
| `due_idr` | int |  |
| `status` | str | Booking state after the payment |

- Errors: NOT_FOUND, STATE_NOT_ALLOWED, AMOUNT_TOO_LARGE, ROOM_TAKEN, IDEMPOTENCY_CONFLICT, UNAUTHENTICATED, FORBIDDEN, CARD_DATA_REFUSED

- Reads: reservations, payment_schedules

- Writes: payments, payment_schedules, folio_lines, receipt_numbers, reservations, unit_nights, idempotency_keys, activity_logs, message_logs

- The system does the same work as for an online payment (3.5). Open payment links close. Send M03, or M01 when the booking becomes confirmed.

#### B14 `POST /admin/bookings/{id}/rebook`

Give a paid booking that lost its room another free room. Access: Staff: owner, manager, front desk. Limit: 30 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | int | Y |  |
| `version` | body | int | Y |  |
| `rooms` | body | list | Y | item_id and offer_id for each room |

| Output | Type | Meaning |
|---|---|---|
| `status` | str | confirmed |

- Errors: NOT_FOUND, STATE_NOT_ALLOWED, ROOM_TAKEN, TOO_MANY_GUESTS, VERSION_CONFLICT, UNAUTHENTICATED, FORBIDDEN

- Reads: reservations, units

- Writes: reservations, reservation_items, unit_nights, staff_alerts, activity_logs, message_logs

- Only for paid_needs_rebooking. Price stays as the guest paid it. Send M01.

#### B15 `POST /admin/bookings/{id}/messages`

Send a booking message again. Access: Staff: owner, manager, front desk. Limit: 5 each minute for one booking.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | int | Y |  |
| `message` | body | str | Y | confirmation, payment_link or checkin_invite |
| `email` | body | email | N | Default is the guest email |

| Output | Type | Meaning |
|---|---|---|
| `queued` | bool | True |

- Errors: NOT_FOUND, STATE_NOT_ALLOWED, UNAUTHENTICATED, FORBIDDEN

- Reads: reservations, guests

- Writes: message_logs, activity_logs

#### B17 `POST /admin/bookings/{id}/reset-link`

Stop the old private link and email a new one. Access: Staff: owner, manager. Limit: 10 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | int | Y |  |

| Output | Type | Meaning |
|---|---|---|
| `done` | bool | True |

- Errors: NOT_FOUND, UNAUTHENTICATED, FORBIDDEN

- Reads: reservations

- Writes: reservations, message_logs, activity_logs

- Increase link_version and store the new token hash. Send M01.

#### B18 `GET /admin/alerts`

Things that need a person. Access: Staff: owner, manager, front desk, accountant. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `status` | query | str | N | open (default) or done |
| `page` | query | int | N |  |

| Output | Type | Meaning |
|---|---|---|
| `items` | list | id, kind, message, booking_id, reference, created_at, request_id, request_type, request_message |
| `page` | int |  |
| `per_page` | int |  |
| `total` | int |  |

- Errors: UNAUTHENTICATED, FORBIDDEN

- Reads: staff_alerts, booking_requests, reservations

- Writes: none

#### B19 `POST /admin/alerts/{id}/done`

Close an alert. Access: Staff: owner, manager, front desk, accountant. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | int | Y |  |
| `note` | body | str | N | At most 500 characters |

| Output | Type | Meaning |
|---|---|---|
| `status` | str | done |

- Errors: NOT_FOUND, UNAUTHENTICATED, FORBIDDEN

- Reads: none

- Writes: staff_alerts, activity_logs

#### B20 `POST /admin/requests/{id}/close`

Answer a guest request. Access: Staff: owner, manager, front desk. Limit: 30 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | int | Y |  |
| `outcome` | body | str | Y | done or declined |
| `reply` | body | str | Y | 3 to 1000 characters, sent to the guest |

| Output | Type | Meaning |
|---|---|---|
| `status` | str | Same as outcome |

- Errors: NOT_FOUND, STATE_NOT_ALLOWED, UNAUTHENTICATED, FORBIDDEN

- Reads: booking_requests

- Writes: booking_requests, staff_alerts, message_logs, activity_logs

- Send M06.

#### B21 `GET /admin/bookings/{id}/checkin`

Full online check-in data. Access: Staff: owner, manager, front desk. Limit: 30 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | int | Y |  |

| Output | Type | Meaning |
|---|---|---|
| `guests` | list | id, full_name, nationality, birth_date, id_type, id_number, has_photo |
| `arrival_time` | str |  |
| `flight_number` | str |  |
| `signed_at` | moment |  |
| `registration_card_ready` | bool |  |

- Errors: NOT_FOUND, UNAUTHENTICATED, FORBIDDEN

- Reads: online_checkins, stay_guests

- Writes: activity_logs

- Every call is logged.

#### B22 `GET /admin/bookings/{id}/files/{file}`

ID photo, signature or registration card. Access: Staff: owner, manager, front desk. Limit: 30 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | int | Y |  |
| `file` | path | str | Y | id-photo-{guest_id}, signature or registration-card |

| Output | Type | Meaning |
|---|---|---|
| `url` | str | Link that works for 5 minutes |

- Errors: NOT_FOUND, UNAUTHENTICATED, FORBIDDEN

- Reads: online_checkins, stay_guests

- Writes: activity_logs

#### B25 `GET /admin/refunds`

Refunds by state. Access: Staff: owner, manager, accountant. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `status` | query | str | N | pending (default), approved, processed or rejected |
| `page` | query | int | N |  |

| Output | Type | Meaning |
|---|---|---|
| `items` | list | id, booking_id, reference, guest_name, paid_idr, calculated_idr, approved_idr, percent, status, reason, created_at |
| `page` | int |  |
| `per_page` | int |  |
| `total` | int |  |

- Errors: UNAUTHENTICATED, FORBIDDEN

- Reads: refunds, reservations, guests

- Writes: none

#### B26 `POST /admin/refunds/{id}/approve`

Approve the amount to pay back. Access: Staff: owner, manager, accountant. Limit: 30 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | int | Y |  |
| `amount_idr` | body | int | Y | 1 to the paid amount |
| `note` | body | str | N | Required when the amount differs from the calculated one, 3 to 500 characters |

| Output | Type | Meaning |
|---|---|---|
| `status` | str | approved |

- Errors: NOT_FOUND, STATE_NOT_ALLOWED, REFUND_TOO_LARGE, VALIDATION_FAILED, UNAUTHENTICATED, FORBIDDEN

- Reads: refunds, folio_lines

- Writes: refunds, activity_logs

#### B27 `POST /admin/refunds/{id}/processed`

Record that the money left the hotel bank. Access: Staff: owner, manager, accountant. Limit: 30 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | int | Y |  |
| `reference_note` | body | str | Y | 3 to 200 characters |
| `paid_on` | body | date | Y | Not in the future |
| `approval_code` | body | str | N | Required for a card machine refund. |

| Output | Type | Meaning |
|---|---|---|
| `status` | str | processed |

- Errors: NOT_FOUND, STATE_NOT_ALLOWED, UNAUTHENTICATED, FORBIDDEN

- Reads: refunds

- Writes: refunds, folio_lines, reservations, message_logs, activity_logs

- Add a refund line with a positive amount, because payments are negative on the bill. Set payment_status refunded when no refund is open. Send M05.

#### B28 `POST /admin/refunds/{id}/reject`

Decide that nothing is paid back. Access: Staff: owner, manager. Limit: 30 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | int | Y |  |
| `reason` | body | str | Y | 3 to 500 characters |

| Output | Type | Meaning |
|---|---|---|
| `status` | str | rejected |

- Errors: NOT_FOUND, STATE_NOT_ALLOWED, UNAUTHENTICATED, FORBIDDEN

- Reads: none

- Writes: refunds, reservations, activity_logs

#### B77 `PUT /admin/guests/{id}/status`

Mark a guest as normal, VIP or do not book. Access: Staff: owner, manager. Limit: 30 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | int | Y |  |
| `status` | body | str | Y | none, vip or do_not_book |
| `reason` | body | str | N | Required for do_not_book, 3 to 500 characters |

| Output | Type | Meaning |
|---|---|---|
| `saved` | bool | True |

- Errors: NOT_FOUND, VALIDATION_FAILED, UNAUTHENTICATED, FORBIDDEN

- Reads: none

- Writes: guests, activity_logs

- The guest never sees this mark. An online hold by this email or phone then gives BOOKING_NOT_ALLOWED.

#### H02 `GET /staff/bookings/{id}/whatsapp`

Returns the WhatsApp address with the prepared text of one booking. Access: Staff: owner, manager, front desk. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the row. |

| Output | Type | Meaning |
|---|---|---|
| `url` | string | Address at wa.me. |
| `text` | string | Prepared text. |

- Errors: FORBIDDEN, NOT_FOUND, NO_PHONE

- Reads: reservations, guests, payments

- Writes: activity_logs

- Rules 8.3.12 to 8.3.16.

#### Timed jobs

| Job | Frequency | Work |
|---|---|---|
| Money check | Each day at 04:00 hotel time | Makes an alert when money and room records do not agree. Examples are a payment without a bill line and a confirmed booking without night rows. |

## 8.10 Error messages

| Code | Condition | Message shown to staff | System action |
|---|---|---|---|
| STATE_NOT_ALLOWED | The booking status does not permit the action | This cannot be done for a booking in this status. | No change. |
| REFUND_TOO_LARGE | The refund is above the paid amount | The refund cannot be more than the guest paid. | No change. |
| AMOUNT_TOO_LARGE | A payment is above the balance | The amount is more than the balance. | No change. |
| ROOM_TAKEN | The new room is taken | This room is no longer available. Select a different room. | No change. |
| TOO_MANY_GUESTS | The new room is too small | These rooms are too small for all guests. | No change. |
| NO_PHONE | The booking has no phone number | This guest has no phone number. | Nothing opens. |
| IDEMPOTENCY_CONFLICT | A request key is used with different data | This request was already sent with different data. Load the page again. | No change. |

## 8.12 Tests

The example booking is EXV-2027-00001, with total 3,363,800 and paid 1,009,140.
