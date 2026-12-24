# Section 11 Guest bills and payments at the hotel: data, requests and messages

Build only what the requirements of your build file need. Some rows belong to a later release.

This section covers the bill of a booking and extra charges. It also covers payment links, damage deposits, cash shifts, day closing and month lock. Money received at the desk is in 8.5, and refunds are in 8.7.

## 11.3 Extra charges

Screen or flow: Add a charge to a bill

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Category | One of the list. | 11.3.2 |
| 2 | Amount | Rupiah for one. | 11.3.6 |
| 3 | Quantity | 1 to 999. | 11.3.6 |
| 4 | Preview | Charge, service charge, tax and total. | 11.3.7 |
| 5 | Bill part | B at first. | 11.2.2 |
| 6 | Add button | Adds the line one time. | 11.1.9 |

## 11.4 Bill documents

Official tax documents and company invoices are in section 28.

## 11.5 Payment link for a deposit or a third party

Screen or flow: Staff make a payment link, and the payer pays

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Amount | Rupiah, at most the open balance. | 11.5.9 |
| 2 | Reason | Shown to the payer. | 11.5.1 |
| 3 | Payer name | Person or company. | 11.5.1 |
| 4 | Send link | Sends M21. | 11.5.6 |
| 5 | Open links | With the end date. | 11.5.3 |
| 6 | Cancel link | Stops it. | 11.5.7 |

## 11.6 Damage deposit

Screen or flow: Damage deposit of one stay

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Amount | Money that the hotel holds. | 11.6.1 |
| 2 | Way | Cash, card machine or link. | 11.6.2 |
| 3 | Return | In full or in part. | 11.6.3 |
| 4 | Kept part | Becomes a damage charge. | 11.6.4 |
| 5 | Reason | Necessary for a kept part. | 11.6.4 |
| 6 | Note | Shows the charge before Save. | 11.6.4 |

## 11.7 Cash shifts

Screen or flow: Close a cash shift

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Start amount | Cash at the start of the shift. | 11.7.1 |
| 2 | Cash movements | Payments and refunds of the shift. | 11.7.3 |
| 3 | Expected cash | Start plus payments minus refunds. | 11.7.4 |
| 4 | Counted cash | Amount the user counts. | 11.7.5 |
| 5 | Difference note | Necessary when the difference is not 0. | 11.7.6 |
| 6 | Close button | Locks the shift. | 11.7.7 |

## 11.8 Day closing

Screen or flow: Day closing screen

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Date to close | The current business date. | 11.8.4 |
| 2 | Open items | Missed arrivals, departures, rooms and shifts. | 11.8.1 |
| 3 | No show button | Marks a missed arrival. | 11.8.2 |
| 4 | Day figures | Guests, room income and money received. | 11.8.3 |
| 5 | Close button | Saves the record and moves the date. | 11.8.5 |

## 11.9 Month lock

Screen or flow: Lock and unlock a month

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Month list | State and person. | 11.9.1 |
| 2 | Lock button | Stops new lines in the month. | 11.9.2 |
| 3 | Unlock button | Owner only, with a reason. | 11.9.4 |
| 4 | Warning | Days with no day closing. | 11.9.5 |

## 11.10 Data

#### `cashier_shifts`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `property_id` | BIGINT | no |  | points to properties | Hotel. |
| `opened_by` | BIGINT | no |  | points to users | User who opened the shift. |
| `closed_by` | BIGINT | yes |  | points to users | User who closed it. |
| `status` | VARCHAR(16) | no | 'open' | one of: open, closed | open or closed. |
| `opened_at` | TIMESTAMPTZ | no | NOW() |  | Start time. |
| `closed_at` | TIMESTAMPTZ | yes |  |  | End time. |
| `opening_float_idr` | BIGINT | no | 0 |  | Cash at the start. |
| `expected_cash_idr` | BIGINT | yes |  |  | Start plus cash payments minus cash refunds. |
| `counted_cash_idr` | BIGINT | yes |  |  | Amount that the user counted. |
| `variance_idr` | BIGINT | yes |  |  | Counted minus expected. |
| `bank_total_idr` | BIGINT | yes |  |  | Not used by section 11. |
| `online_total_idr` | BIGINT | yes |  |  | Not used by section 11. |
| `notes` | TEXT | yes |  |  | Reason for a difference. |

#### `night_audit_runs`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `property_id` | BIGINT | no |  | points to properties | Hotel. |
| `business_date` | DATE | no |  |  | Date that the closing covers. |
| `run_by` | BIGINT | no |  | points to users | User who closed the day. |
| `in_house_count` | INTEGER | no | 0 |  | Guests in house. |
| `arrivals_pending_count` | INTEGER | no | 0 |  | Arrivals not checked in. |
| `departures_pending_count` | INTEGER | no | 0 |  | Departures not checked out. |
| `unassigned_pooled_count` | INTEGER | no | 0 |  | Bookings without a room number. |
| `no_shows_marked_count` | INTEGER | no | 0 |  | Bookings marked "no show" at closing. |
| `room_revenue_idr` | BIGINT | no | 0 |  | Room income of the date. |
| `net_cash_collected_idr` | BIGINT | no | 0 |  | Money received minus refunds. |
| `checklist_snapshot` | JSONB | no |  |  | Open items as the user saw them. |
| `completed_at` | TIMESTAMPTZ | no | NOW() |  | Time of the closing. |

#### `payment_authorizations`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `reservation_id` | BIGINT | no |  | points to reservations | Booking of the record. |
| `token_hash` | VARCHAR(128) | no |  | unique | SHA-256 value of the link. |
| `purpose` | VARCHAR(32) | no |  | one of: deposit, balance, incidental_auth, damage_deposit, third_party_payer | What the payment is for. |
| `payer_name` | VARCHAR(160) | no |  |  | Name of the payer. |
| `payer_email` | VARCHAR(190) | yes |  |  | Email of the payer. |
| `amount_idr` | BIGINT | no |  | `CHECK (amount_idr > 0)` | Amount to pay. |
| `terms_accepted_at` | TIMESTAMPTZ | yes |  |  | Time when the payer accepted the terms. |
| `signature_r2_key` | TEXT | yes |  |  | Private signature image. |
| `signer_ip` | INET | yes |  |  | Network address. |
| `payment_id` | BIGINT | yes |  | points to payments | Payment that the link made. |
| `status` | VARCHAR(24) | no | 'pending' | one of: pending, authorized_and_paid, expired, cancelled | pending, authorized_and_paid, expired or cancelled. |
| `expires_at` | TIMESTAMPTZ | no |  |  | 7 days after the link was made. |
| `created_by` | BIGINT | yes |  | points to users | Staff member who made it. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |

#### `damage_deposits`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `reservation_id` | BIGINT | no |  | points to reservations | Booking of the record. |
| `cashier_shift_id` | BIGINT | yes |  | points to cashier_shifts | Shift that took the cash. |
| `authorization_id` | BIGINT | yes |  | points to payment_authorizations | Payment link, when the payer paid online. |
| `amount_idr` | BIGINT | no |  | `CHECK (amount_idr > 0)` | Deposit amount. |
| `method` | VARCHAR(16) | no |  | one of: cash, card_terminal, payment_link | cash, card_terminal or payment_link. |
| `received_by` | BIGINT | yes |  | points to users | Staff member who took it. |
| `received_at` | TIMESTAMPTZ | no | NOW() |  | Time of receipt. |
| `returned_amount_idr` | BIGINT | no | 0 |  | Amount returned. |
| `returned_at` | TIMESTAMPTZ | yes |  |  | Time of the return. |
| `kept_amount_idr` | BIGINT | no | 0 |  | Amount that the hotel kept. |
| `kept_reason` | VARCHAR(500) | yes |  |  | Why the hotel kept it. |

The tables cashier_shifts, night_audit_runs and payment_authorizations are in the base schema. The table damage_deposits and the column folio_lines.cashier_shift_id are new. Locked months are a setting of the business in accounts.

## 11.11 Interfaces

#### C12 `GET /admin/bookings/{id}/bill`

Returns the bill of a booking. Access: Staff: owner, manager, front desk, accountant. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the booking. |
| `part` | query | string | N | A, B or C. Default is all. |

| Output | Type | Meaning |
|---|---|---|
| `lines` | list | Date, text, part, amount and reversed line. |
| `totals` | object | Charges, payments and balance for each part. |
| `links` | list | Payment links with number, amount, end date and state. |

- Errors: NOT_FOUND, FORBIDDEN

- Reads: reservations, folio_lines, payment_authorizations

- Writes: none

#### C13 `POST /admin/bookings/{id}/bill/charges`

Adds a charge to a bill. Access: Staff: owner, manager, front desk, accountant. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the booking. |
| `idempotency_key` | header | string | Y | Value made for one press of the button. |
| `category` | body | string | Y | food, drink, spa, laundry, transport, damage, late_departure or other. |
| `amount_idr` | body | integer | Y | Price of one item. |
| `quantity` | body | integer | Y | 1 to 999. |
| `note` | body | string | Y | 1 to 255 characters. |
| `part` | body | string | N | Default B. |
| `no_tax` | body | boolean | N | Owner, manager and accountant only. |
| `reason` | body | string | N | Required with no_tax or on a closed booking. |

| Output | Type | Meaning |
|---|---|---|
| `line_ids` | list | The new lines. |
| `balance_idr` | integer | New balance. |

- Errors: MONTH_LOCKED, STATE_NOT_ALLOWED, IDEMPOTENCY_CONFLICT, FORBIDDEN, VALIDATION_FAILED

- Reads: reservations, folio_lines, accounts

- Writes: folio_lines, activity_logs

#### C14 `POST /admin/bill-lines/{id}/reverse`

Adds a line that reverses a line. Access: Staff: owner, manager, accountant. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the line. |
| `reason` | body | string | Y | 3 to 500 characters. |

| Output | Type | Meaning |
|---|---|---|
| `line_id` | integer | The new line. |

- Errors: STATE_NOT_ALLOWED, MONTH_LOCKED, FORBIDDEN, NOT_FOUND

- Reads: folio_lines, accounts

- Writes: folio_lines, activity_logs

- A line can be reversed one time only.

#### C15 `POST /admin/bill-lines/{id}/move`

Moves a charge to a different bill part. Access: Staff: owner, manager, front desk, accountant. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the line. |
| `part` | body | string | Y | A, B or C. |

| Output | Type | Meaning |
|---|---|---|
| `line_ids` | list | The minus and plus lines. |

- Errors: STATE_NOT_ALLOWED, MONTH_LOCKED, FORBIDDEN, NOT_FOUND

- Reads: folio_lines

- Writes: folio_lines, activity_logs

#### C16 `GET /admin/bookings/{id}/bill.pdf`

Returns the bill as a PDF file. Access: Staff: owner, manager, front desk, accountant. Limit: 30 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the booking. |
| `part` | query | string | N | A, B or C. Default is all. |
| `company_name, company_address, company_tax_id` | query | string | N | Text for the PDF. |

| Output | Type | Meaning |
|---|---|---|
| `file` | file | application/pdf. |

- Errors: NOT_FOUND, FORBIDDEN

- Reads: reservations, folio_lines, accounts, properties, guests

- Writes: none

#### C17 `POST /admin/bookings/{id}/payment-links`

Makes a payment link for a deposit or a third party. Access: Staff: owner, manager, front desk, accountant. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the booking. |
| `purpose` | body | string | Y | deposit, balance, incidental_auth, damage_deposit or third_party_payer. |
| `amount_idr` | body | integer | Y | Above 0. |
| `payer_name, payer_email` | body | string | Y | Who pays. |

| Output | Type | Meaning |
|---|---|---|
| `expires_at` | datetime | 7 days after now. |

- Errors: STATE_NOT_ALLOWED, VALIDATION_FAILED, FORBIDDEN

- Reads: reservations

- Writes: payment_authorizations, message_logs, activity_logs

#### A20 `GET /public/pay-requests/{token}`

Returns the amount and reason of a payment request. Access: Private link. Limit: 30 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `token` | path | string | Y | Value of the link. |

| Output | Type | Meaning |
|---|---|---|
| `hotel, amount_idr, purpose, payer_name, expires_at` | string | Data that the payer sees. |

- Errors: LINK_INVALID, LINK_EXPIRED

- Reads: payment_authorizations, accounts, properties

- Writes: none

#### A21 `POST /public/pay-requests/{token}/accept`

Saves the terms and signature and returns the DOKU payment page. Access: Private link. Limit: 5 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `token` | path | string | Y | Value of the link. |
| `accept_terms` | body | boolean | Y | Must be true. |
| `signature` | body | file | Y | PNG, at most 1 MB. |

| Output | Type | Meaning |
|---|---|---|
| `payment_url` | string | DOKU page. |

- Errors: LINK_INVALID, LINK_EXPIRED, SIGNATURE_EMPTY

- Reads: payment_authorizations

- Writes: payment_authorizations, payments

#### C37 `POST /admin/payment-links/{id}/cancel`

Stops a payment link that has no payment. Access: Staff: owner, manager, front desk, accountant. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the link. |

| Output | Type | Meaning |
|---|---|---|
| `status` | string | cancelled. |

- Errors: STATE_NOT_ALLOWED, NOT_FOUND, FORBIDDEN

- Reads: payment_authorizations

- Writes: payment_authorizations, activity_logs

#### C18 `POST /admin/bookings/{id}/deposits`

Records a damage deposit. Access: Staff: owner, manager, front desk, accountant. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the booking. |
| `idempotency_key` | header | string | Y | Value made for one press of the button. |
| `amount_idr` | body | integer | Y | Above 0. |
| `method` | body | string | Y | cash, card_terminal or payment_link. |

| Output | Type | Meaning |
|---|---|---|
| `deposit_id` | integer | New record. |

- Errors: SHIFT_REQUIRED, IDEMPOTENCY_CONFLICT, FORBIDDEN, VALIDATION_FAILED

- Reads: reservations, cashier_shifts

- Writes: damage_deposits, activity_logs

#### C19 `POST /admin/deposits/{id}/return`

Records how much of a deposit goes back and how much the hotel keeps. Access: Staff: owner, manager, front desk, accountant. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the deposit. |
| `returned_idr` | body | integer | Y | 0 to the amount. |
| `kept_reason` | body | string | N | Required if the hotel keeps money. |

| Output | Type | Meaning |
|---|---|---|
| `returned_idr, kept_idr` | integer | Recorded amounts. |

- Errors: AMOUNT_TOO_LARGE, STATE_NOT_ALLOWED, SHIFT_REQUIRED, FORBIDDEN

- Reads: damage_deposits, cashier_shifts

- Writes: damage_deposits, folio_lines, activity_logs

#### C20 `POST /admin/shifts`

Opens a cash shift. Access: Staff: owner, manager, front desk, accountant. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `property_id` | body | integer | Y | Hotel. |
| `opening_idr` | body | integer | Y | 0 or more. |

| Output | Type | Meaning |
|---|---|---|
| `shift_id` | integer | New shift. |

- Errors: SHIFT_OPEN, VALIDATION_FAILED, FORBIDDEN

- Reads: cashier_shifts

- Writes: cashier_shifts

#### C21 `POST /admin/shifts/{id}/close`

Closes a cash shift. Owner and manager can also close the shift of a different user. Access: Staff: owner, manager, front desk, accountant. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the shift. |
| `counted_idr` | body | integer | Y | 0 or more. |
| `note` | body | string | N | Required if the difference is not 0, or for the shift of a different user. |

| Output | Type | Meaning |
|---|---|---|
| `expected_idr, counted_idr, difference_idr` | integer | Amounts. |
| `card_total_idr` | integer | Card machine payments of the shift. |

- Errors: STATE_NOT_ALLOWED, VALIDATION_FAILED, FORBIDDEN

- Reads: cashier_shifts, folio_lines

- Writes: cashier_shifts, activity_logs

#### C22 `GET /admin/shifts`

Returns shifts. A front desk user sees only own shifts. Access: Staff: owner, manager, front desk, accountant. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `from, to` | query | date | N | Default is the business date. |

| Output | Type | Meaning |
|---|---|---|
| `items` | list | Opener, times, amounts, difference and card machine total. |

- Errors: FORBIDDEN

- Reads: cashier_shifts, users

- Writes: none

#### C23 `GET /admin/day-closing`

Returns the open items of the business date. Access: Staff: owner, manager, front desk. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `property_id` | query | integer | Y | Hotel. |

| Output | Type | Meaning |
|---|---|---|
| `business_date` | date | Date to close. |
| `arrivals_open, departures_open, no_room, shifts_open` | list | Open items. |

- Errors: FORBIDDEN

- Reads: reservations, cashier_shifts, properties

- Writes: none

#### C24 `POST /admin/day-closing`

Closes the business date. Access: Staff: owner, manager, front desk. Limit: 10 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `property_id` | body | integer | Y | Hotel. |
| `business_date` | body | date | Y | Date that the screen showed. |
| `no_show_ids` | body | list | N | Arrivals to mark. |

| Output | Type | Meaning |
|---|---|---|
| `next_date` | date | New business date. |

- Errors: ALREADY_CLOSED, STATE_NOT_ALLOWED, FORBIDDEN

- Reads: reservations, folio_lines, cashier_shifts

- Writes: night_audit_runs, properties, reservations, activity_logs

- The record and the date change are one transaction.

#### C25 `POST /admin/months/{month}/lock`

Locks or unlocks a month. Access: Staff: owner, accountant. Limit: 10 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `month` | path | string | Y | YYYY-MM. |
| `locked` | body | boolean | Y | False needs the owner. |
| `reason` | body | string | N | Required to unlock. |

| Output | Type | Meaning |
|---|---|---|
| `locked_months` | list | All locked months. |

- Errors: STATE_NOT_ALLOWED, FORBIDDEN, VALIDATION_FAILED

- Reads: accounts

- Writes: accounts, activity_logs

#### C38 `GET /admin/months`

Lists the months with their lock state. Access: Staff: owner, accountant, manager. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `property_id` | query | integer | Y | Hotel of the user. |

| Output | Type | Meaning |
|---|---|---|
| `months` | list | Month, state, person who locked it, date and days with no day closing. |

- Errors: FORBIDDEN

- Reads: accounts, night_audit_runs

- Writes: none

#### C34 `POST /admin/bookings/{id}/bill/send`

Emails the bill or one part of it as a PDF. Access: Staff: owner, manager, front desk, accountant. Limit: 5 each minute for one booking.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the booking. |
| `email` | body | string | Y | Address of the guest or the company. |
| `part` | body | string | N | A, B or C. Default is all. |
| `company_name, company_address, company_tax_id` | body | string | N | Text for the PDF. |

| Output | Type | Meaning |
|---|---|---|
| `queued` | boolean | True. |

- Errors: NOT_FOUND, FORBIDDEN, VALIDATION_FAILED

- Reads: reservations, folio_lines, accounts, properties, guests

- Writes: message_logs, activity_logs

- The system sends M45.

#### C35 `GET /admin/day-closing/records.csv`

Returns the saved day records of a date range as a CSV file. Access: Staff: owner, accountant. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `property_id` | query | integer | Y | Hotel. |
| `from, to` | query | date | Y | First and last business date. |

| Output | Type | Meaning |
|---|---|---|
| `file` | file | text/csv. |

- Errors: FORBIDDEN, VALIDATION_FAILED

- Reads: night_audit_runs

- Writes: none

#### Messages

| Message | Sent when | Receiver | Content |
|---|---|---|---|
| M21 Payment request | Staff make a payment link | Payer | Amount, reason, hotel and a link that works for 7 days. |
| M45 Bill by email | Staff send a bill | Guest or company | Hotel, booking number, total, balance and the PDF. |

#### Timed jobs

| Job | Frequency | Work |
|---|---|---|
| Day closing check | Each day at 12:00 hotel time | Alerts the manager if the previous business date is not closed. |

## 11.12 Error messages

| Code | Condition | Message shown to staff | System action |
|---|---|---|---|
| MONTH_LOCKED | The business date is in a locked month | This month is locked. Use today. | No line. |
| SHIFT_REQUIRED | A cash action without an open shift | Open a cash shift first. | No change. |
| SHIFT_OPEN | The user has a shift open | You have an open shift. Close it first. | No new shift. |
| ALREADY_CLOSED | The date has a closing | This date is closed. | No change. |
| AMOUNT_TOO_LARGE | A return is above the deposit | The amount is more than the deposit. | No change. |
| LINK_EXPIRED | The payment link ended | This link ended. Ask the hotel for a new one. | No payment. |

## 11.13 Tests

The business date is 12 March 2027. The example booking has a balance of 2,354,660.
