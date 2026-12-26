# Section 11 Guest bills and payments at the hotel: requests

Build only what the requirements of your build file need. Some rows belong to a later release.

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

Saves the terms and signature and returns the payment page of the gateway. Access: Private link. Limit: 5 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `token` | path | string | Y | Value of the link. |
| `accept_terms` | body | boolean | Y | Must be true. |
| `signature` | body | file | Y | PNG, at most 1 MB. |

| Output | Type | Meaning |
|---|---|---|
| `payment_url` | string | Payment page of the gateway. |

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
