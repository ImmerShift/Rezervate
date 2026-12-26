# Section 3 Web booking engine: requests

Build only what the requirements of your build file need. Some rows belong to a later release.

## 3.10 Interfaces

#### A01 `GET /public/hotel`

Returns the data of the hotel for the booking pages. Access: Public. Limit: 120 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `hotel` | query | string | N | Short name of the hotel. Required if the business has 2 or more hotels. |
| `locale` | query | string | N | "en" or "id". |

| Output | Type | Meaning |
|---|---|---|
| `hotel.name, hotel.logo_url, hotel.brand_color` | string | Brand of the hotel. |
| `hotel.address, hotel.whatsapp` | string | Contact data. |
| `hotel.check_in_time, hotel.check_out_time` | string | Times as HH:MM. |
| `hotel.time_zone` | string | For example Asia/Makassar. |
| `currencies` | list | Currencies for estimates, with their rates and the time of each rate. |
| `limits` | object | max_nights, max_rooms and free_child_max_age. |
| `privacy_notice` | string | Text shown before the guest gives personal data. |

- Errors: NOT_FOUND

- Reads: accounts, properties, fx_rates

- Writes: none

- The system finds the hotel from the host name of the request.

#### A02 `GET /public/search`

Returns the available rooms with total prices. Access: Public. Limit: 60 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `check_in` | query or body | date | Y | Arrival date. From today to 540 days ahead. |
| `check_out` | query or body | date | Y | Departure date. After check_in, at most 90 nights. |
| `adults` | query or body | integer | Y | 1 to 30. |
| `child_ages` | query or body | integer list | N | One age from 0 to 17 for each child. |
| `rooms` | query | integer | N | 1 to 9. Default 1. |
| `voucher_code` | query | string | N | At most 40 characters. |
| `hotel, locale` | query | string | N | As A01. |

| Output | Type | Meaning |
|---|---|---|
| `nights` | integer | Number of nights. |
| `offers` | list | One item for each card: offer_id, name, short text, photo, max_guests, rooms_left, total, price for each night and rates. |
| `offers[].rooms_left` | integer | 1 to 4. The value 4 means 4 or more. |
| `offers[].plans` | list | rate_plan_id, name, total_idr, meals, free_cancel_until, pay_now_idr. |
| `unavailable_reason` | string | Code of the first failed sale test, when no offer exists. |
| `alternatives` | list | Up to 4 other date pairs. |
| `voucher.valid` | boolean | Sent only with a voucher code. |

- Errors: DATE_OUT_OF_RANGE, STAY_TOO_LONG, VALIDATION_FAILED

- Reads: units, unit_types, unit_photos, unit_nights, rate_plans, unit_rate_plans, policies, seasons, season_rates, date_overrides, weekday_rules, promo_codes

- Writes: search_logs

- The system can keep the answer for 20 seconds. It must remove the kept answer when a price or room changes.

#### A18 `GET /public/calendar`

Returns the dates that the date selector must close, and the lowest price of each night. Access: Public. Limit: 60 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `from` | query | date | Y | First date. |
| `months` | query | integer | N | 1 to 3. Default 2. |
| `offer_id` | query | string | N | Limits the answer to one room or room type. |

| Output | Type | Meaning |
|---|---|---|
| `days` | list | For each date: can_arrive, can_depart, min_nights, sold_out and lowest_price_idr. |

- Errors: VALIDATION_FAILED

- Reads: units, unit_nights, date_overrides, weekday_rules, rate_plans, seasons, season_rates

- Writes: none

- Rules 3.1.13 to 3.1.15.

#### A03 `GET /public/offers/{offer_id}`

Returns the data of one room or room type. Access: Public. Limit: 60 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `offer_id` | path | string | Y | "type:{id}" or "room:{id}". |
| `check_in, check_out` | query | date | N | With both dates, the answer has prices. |
| `adults, child_ages` | query | integer | N | Default 2 adults. |

| Output | Type | Meaning |
|---|---|---|
| `name, description, before_you_book_notes` | string | Texts of the hotel. |
| `photos` | list | Two sizes, alternative text and caption. |
| `bedrooms, bed_setup, bathrooms, size_sqm, guests_included, max_guests` | mixed | Room facts. |
| `amenities` | list | Features with translated names. |
| `plans` | list | As A02, with deposit percent and cancel rule text. |

- Errors: NOT_FOUND

- Reads: units, unit_types, unit_photos, rate_plans, policies, unit_nights and the price tables

- Writes: none

#### A04 `POST /public/quote`

Calculates the price of a cart. It reserves no room. Access: Public. Limit: 60 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `check_in` | query or body | date | Y | Arrival date. From today to 540 days ahead. |
| `check_out` | query or body | date | Y | Departure date. After check_in, at most 90 nights. |
| `adults` | query or body | integer | Y | 1 to 30. |
| `child_ages` | query or body | integer list | N | One age from 0 to 17 for each child. |
| `rooms` | body | list | Y | 1 to 9 items. |
| `rooms[].offer_id` | body | string | Y | "type:{id}" for a room type or "room:{id}" for one room. |
| `rooms[].rate_plan_id` | body | integer | Y | A rate of that room. |
| `extras` | body | list | N | Each item has addon_id and quantity. |
| `voucher_code` | body | string | N | At most 40 characters. |
| `pay_full` | body | boolean | N | True when the guest selects full payment. Default false. |
| `locale` | body | string | N | "en" or "id". |

| Output | Type | Meaning |
|---|---|---|
| `rooms` | list | Each room with its guests, extra guests, night prices and fees. |
| `extras` | list | Name, quantity and total of each extra. |
| `accommodation_idr, extra_guest_idr, cleaning_idr, discount_idr, extras_idr, service_charge_idr, tax_idr, total_idr` | integer | Price lines and total. |
| `payment_parts` | list | Label, amount and due date. |
| `pay_now_idr` | integer | Amount due today. 0 for pay at hotel. |
| `cancel_rule` | object | Text and last full refund date. |
| `voucher.valid` | boolean | False gives the price without the code. |

- Errors: DATE_OUT_OF_RANGE, STAY_TOO_LONG, NOT_SOLD_ONLINE, PLAN_NOT_AVAILABLE, BOOK_EARLIER, CLOSED_DATES, NO_ARRIVAL, NO_DEPARTURE, MIN_NIGHTS, MAX_NIGHTS, NO_ROOMS, TOO_FEW_ADULTS, TOO_MANY_GUESTS, POLICY_MISMATCH, EXTRA_INVALID

- Reads: the price tables, addons, promo_codes, unit_nights

- Writes: none

- All offers in one request must belong to one hotel.

#### A05 `POST /public/bookings`

Makes a room hold and starts the payment. Access: Public, with the Idempotency-Key header. Limit: 10 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `check_in` | query or body | date | Y | Arrival date. From today to 540 days ahead. |
| `check_out` | query or body | date | Y | Departure date. After check_in, at most 90 nights. |
| `adults` | query or body | integer | Y | 1 to 30. |
| `child_ages` | query or body | integer list | N | One age from 0 to 17 for each child. |
| `rooms` | body | list | Y | 1 to 9 items. |
| `rooms[].offer_id` | body | string | Y | "type:{id}" for a room type or "room:{id}" for one room. |
| `rooms[].rate_plan_id` | body | integer | Y | A rate of that room. |
| `extras` | body | list | N | Each item has addon_id and quantity. |
| `voucher_code` | body | string | N | At most 40 characters. |
| `pay_full` | body | boolean | N | True when the guest selects full payment. Default false. |
| `locale` | body | string | N | "en" or "id". |
| `full_name` | body | string | Y | 2 to 160 characters with at least one letter. |
| `email` | body | string | Y | Email address, at most 190 characters. |
| `phone` | body | string | Y | International format (E.164). |
| `country_code` | body | string | N | ISO code of 2 letters. |
| `arrival_time` | body | string | N | HH:MM. |
| `special_requests` | body | string | N | At most 1,000 characters. |
| `marketing_opt_in` | body | boolean | N | Default false. |
| `whatsapp_opt_in` | body | boolean | N | Default false. Booking messages on WhatsApp. |
| `accept_terms` | body | boolean | Y | Must be true. |
| `expected_total_idr` | body | integer | Y | Total that the guest saw. |
| `source_tags` | body | object | N | utm values and referrer, each at most 120 characters. |
| `visit_id` | body | UUID | N | Visit code of the browser (A-06). |
| `turnstile_token` | body | string | Y | Token of the bot check. |

| Output | Type | Meaning |
|---|---|---|
| `booking_token` | string | Value of the private booking link. |
| `reference` | string | Booking number. |
| `status` | string | "hold" or "confirmed". |
| `hold_expires_at` | time | Empty when the status is "confirmed". |
| `payment_url` | string | Payment page of the gateway. Empty for pay at hotel. |

- Errors: PRICE_CHANGED, ROOM_TAKEN, VOUCHER_INVALID, BOOKING_NOT_ALLOWED, TOO_MANY_HOLDS, HOLD_EXISTS, BOT_CHECK_FAILED, PAYMENT_PROVIDER_DOWN, IDEMPOTENCY_CONFLICT and each A04 error

- Reads: the price tables, house_rules

- Writes: idempotency_keys, guests, reservations, reservation_items, reservation_addons, payment_schedules, unit_nights, promo_codes, reference_numbers, folio_lines, payments, consents, activity_logs, message_logs

- The order of work is in Figure 14.

- With PAYMENT_PROVIDER_DOWN, the answer contains booking_token, so that the guest can use A07.

#### A06 `GET /public/bookings/{token}`

Returns one booking to the guest. Access: Private link. Limit: 60 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `token` | path | string | Y | Value of the private link. |

| Output | Type | Meaning |
|---|---|---|
| `reference, status, payment_status` | string | Booking number and statuses. |
| `check_in, check_out, rooms, extras` | mixed | Content of the stay. |
| `total_idr, paid_idr, due_idr` | integer | Money of the booking. |
| `payment_parts, receipts` | list | Parts with due dates, and receipt numbers. |
| `hold_expires_at` | time | Sent only for status "hold". |
| `guest_name, guest_email_masked` | string | Name and part of the email address. |
| `charges, refunds` | list | Charges that staff added, and refunds that staff sent. |
| `open_request` | object | Type, time and text of the open request, or nothing. |

- Errors: LINK_INVALID, TOO_MANY_ATTEMPTS

- Reads: reservations, reservation_items, reservation_addons, payment_schedules, payments, folio_lines, guests, refunds, booking_requests

- Writes: none

#### A07 `POST /public/bookings/{token}/pay`

Makes a new payment link. Access: Private link, with the Idempotency-Key header. Limit: 10 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `token` | path | string | Y | Value of the private link. |
| `pay_all` | body | boolean | N | True puts all open parts in one link. |

| Output | Type | Meaning |
|---|---|---|
| `payment_url` | string | Payment page of the gateway. |
| `expires_at` | time | End of the link. |

- Errors: LINK_INVALID, HOLD_ENDED, PAYMENT_NOT_DUE, PAYMENT_PROVIDER_DOWN, TOO_MANY_ATTEMPTS, IDEMPOTENCY_CONFLICT

- Reads: reservations, payment_schedules

- Writes: payments, idempotency_keys

- The invoice number is the booking number with "-P" and the part number. Later links add "-R2" to "-R5".

- The system returns the open link for the same parts and amount if more than 5 minutes are left.

#### A10 `POST /public/bookings/{token}/requests`

Cancels an unpaid room hold, or records a request from the guest. Access: Private link. Limit: 5 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `token` | path | string | Y | Value of the private link. |
| `type` | body | string | Y | "cancel" or "change". |
| `message` | body | string | Y | 3 to 1,000 characters. |

| Output | Type | Meaning |
|---|---|---|
| `status` | string | "cancelled" for an unpaid room hold, or "open" for a request. |

- Errors: LINK_INVALID, STATE_NOT_ALLOWED

- Reads: reservations

- Writes: reservations, unit_nights, promo_codes, booking_requests

- Requests after payment are specified in section 4.

#### H01 `POST /webhooks/payments/{gateway}/{business_token}`

Receives the payment message of a gateway. Access: A payment gateway, with a signature or token. No limit.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `gateway` | path | string | Y | Code of a gateway of the list. |
| `business_token` | path | string | Y | 32 random bytes of the hotel business. |
| `signature or token` | header | string | Y | As the documents of the gateway say. |
| `invoice number, amount, status, transaction number` | body | mixed | Y | Field names come from the documents of the gateway (A-07). |

| Output | Type | Meaning |
|---|---|---|
| `ok` | boolean | True. |

- Errors: 401 wrong signature, token or old time, 404 unknown gateway or token, 413 body larger than 64 KB, 400 wrong body

- Reads: payments, reservations, accounts, payment_gateway_keys

- Writes: payments, reservations, payment_schedules, unit_nights, folio_lines, receipt_numbers, promo_codes, staff_alerts, message_logs, activity_logs, refunds

- The system must lock the payment record and the booking record before it changes them.

- An unknown invoice number gets 200 and an alert.

- A second payment for a paid part, or a payment for a cancelled booking, makes a refund for staff approval.

- A gateway can send a message again, so the system records each payment 1 time.

#### A24 `POST /public/steps (A-06)`

Records one step of a visit. Access: Public. Limit: 60 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `visit_id` | body | UUID | Y | Visit code of the browser. |
| `step` | body | string | Y | search, results, cart, details, review or pay_pressed. |
| `device` | body | string | Y | "computer" or "phone", from the screen width. |
| `reason_code` | body | string | N | Error code, when the step failed. |
| `total_idr` | body | integer | N | Total of the cart. |

| Output | Type | Meaning |
|---|---|---|
| `ok` | boolean | True. |

- Errors: VALIDATION_FAILED, RATE_LIMITED

- Reads: accounts, properties

- Writes: booking_step_events

- The system keeps the first record for each visit and step.

#### A25 `POST /public/saved-carts (A-04)`

Sends a link to the cart by email. Access: Public. Limit: 5 each hour.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `email` | body | string | Y | At most 190 characters. |
| `cart` | body | object | Y | The same fields as A04. |
| `locale` | body | string | N | "en" or "id". |
| `turnstile_token` | body | string | Y | Token of the bot check. |

| Output | Type | Meaning |
|---|---|---|
| `sent_to` | string | Part of the address. |

- Errors: VALIDATION_FAILED, BOT_CHECK_FAILED, RATE_LIMITED

- Reads: accounts, properties

- Writes: saved_carts, message_logs

- The system saves a SHA-256 value of the link token, and it does not save the token.

- The system sends M19.

#### A26 `GET /public/saved-carts/{token} (A-04)`

Returns a saved cart with its current price. Access: Private link. Limit: 30 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `token` | path | string | Y | Value of the link in M19. |

| Output | Type | Meaning |
|---|---|---|
| `cart` | object | Saved cart. |
| `quote` | object | Answer of A04 with the current price. |

- Errors: LINK_INVALID, NO_ROOMS

- Reads: saved_carts and the price tables

- Writes: none

#### B131 `GET /staff/reports/steps (A-06)`

Returns the report of the steps where guests leave. Access: Owner or manager. Limit: 60 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `from, to` | query | date | Y | Range of visits, at most 92 days. |
| `device` | query | string | N | "computer", "phone" or "all". |
| `source` | query | string | N | utm_source value. |

| Output | Type | Meaning |
|---|---|---|
| `steps` | list | For each step: reached, stopped and most frequent reason code. |

- Errors: FORBIDDEN, VALIDATION_FAILED

- Reads: booking_step_events

- Writes: none
