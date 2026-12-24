# Section 4 Guest booking page: data, requests and messages

Build only what the requirements of your build file need. Some rows belong to a later release.

This section covers the page of one booking: its details, the payment of the balance, receipts, cancellation, change requests and the optional guest account. The staff work on these requests is in section 8.

## 4.7 Guest account

The account is optional. It lists the bookings of one email address at one hotel business.

Screen or flow: Sign in and booking list on a computer and on a phone

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Email | Address that the guest used for the booking. | 4.7.1 |
| 2 | Send code button | Sends M10 after the bot check. | 4.7.5 |
| 3 | Code boxes | 6 digits. | 4.7.2 |
| 4 | Google button | A second way to sign in. | 4.7.6 |
| 5 | Booking row | Number, arrival date and status. | 4.7.8 |
| 6 | Open button | Opens the booking page. | 4.7.8 |
| 7 | Sign out | Ends the session. | 4.7.7 |

## 4.8 Data

#### `booking_requests`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `reservation_id` | BIGINT | no |  | points to reservations | Booking of the record. |
| `type` | VARCHAR(16) | no |  | one of: cancel, change | cancel or change. |
| `message` | VARCHAR(1000) | no |  |  | Text of the guest. |
| `status` | VARCHAR(16) | no | 'open' | one of: open, done, declined | open, done or declined. |
| `reply` | VARCHAR(1000) | yes |  |  | Answer of the staff. |
| `closed_by` | BIGINT | yes |  | points to users | Staff member who closed the request. |
| `closed_at` | TIMESTAMPTZ | yes |  |  | Time when staff closed it. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |

#### `refunds`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `reservation_id` | BIGINT | no |  | points to reservations | Booking of the record. |
| `payment_id` | BIGINT | yes |  | points to payments | Payment that the refund returns, if one. |
| `policy_tier_applied` | VARCHAR(80) | yes |  |  | Step of the cancel rule that the system used. |
| `calculated_refundable_idr` | BIGINT | no | 0 |  | Amount from the cancel rule. |
| `approved_amount_idr` | BIGINT | yes |  | `CHECK (approved_amount_idr >= 0. empty allowed)` | Amount that staff approved. Empty until then. |
| `method` | VARCHAR(32) | no | 'bank_transfer' |  | bank_transfer. |
| `status` | VARCHAR(24) | no | 'pending' | one of: pending, approved, processed, rejected | pending, approved, processed or rejected. |
| `reason` | TEXT | no |  |  | Why the refund exists, or why staff rejected it. |
| `reference_note` | VARCHAR(190) | yes |  |  | Bank reference of the transfer. |
| `approved_by` | BIGINT | yes |  | points to users | Staff member who approved. |
| `processed_at` | TIMESTAMPTZ | yes |  |  | Time when staff recorded the transfer. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |

#### `guest_users`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `full_name` | VARCHAR(160) | no |  |  | Name of the guest. |
| `email` | VARCHAR(190) | no |  |  | Verified email address. |
| `password_hash` | TEXT | yes |  |  | Not used by section 4. |
| `google_sub` | VARCHAR(128) | yes |  |  | Google account number. |
| `whatsapp_e164` | VARCHAR(24) | yes |  |  | Phone number. |
| `email_verified_at` | TIMESTAMPTZ | yes |  |  | Time when the guest used a code or Google. |
| `whatsapp_verified_at` | TIMESTAMPTZ | yes |  |  | Not used by section 4. |
| `preferred_locale` | VARCHAR(8) | no | 'en' |  | "en" or "id". |
| `password_changed_at` | TIMESTAMPTZ | no | NOW() |  | Not used by section 4. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |
| `updated_at` | TIMESTAMPTZ | no | NOW() |  | Time of the last change. |

#### `guest_sessions`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | VARCHAR(128) | no |  | primary key | SHA-256 value of the session cookie. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `guest_user_id` | BIGINT | no |  | points to guest_users | Guest account. |
| `password_sig` | VARCHAR(64) | no |  |  | Signature of the session. |
| `ip_address` | INET | yes |  |  | Network address at sign in. |
| `user_agent` | TEXT | yes |  |  | Browser of the guest. |
| `expires_at` | TIMESTAMPTZ | no |  |  | 30 days after the last use. |
| `last_active_at` | TIMESTAMPTZ | no | NOW() |  | Time of the last request. |

#### `auth_verification_tokens`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `guard_scope` | VARCHAR(16) | no |  | one of: staff, guest | "guest" for this section. |
| `purpose` | VARCHAR(32) | no |  | one of: password_reset, email_2fa, email_verify, phone_verify, magic_portal | "email_verify" for guest codes. |
| `target_identifier` | VARCHAR(190) | no |  |  | Email address. |
| `token_hash` | VARCHAR(128) | no |  |  | SHA-256 value of the code. |
| `attempts` | SMALLINT | no | 0 |  | Wrong tries. 5 ends the code. |
| `resend_available_at` | TIMESTAMPTZ | yes |  |  | Earliest time of the next code. |
| `expires_at` | TIMESTAMPTZ | no |  |  | End of the code, 10 minutes after it was made. |
| `consumed_at` | TIMESTAMPTZ | yes |  |  | Time when the guest used the code. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |

#### `message_logs`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `reservation_id` | BIGINT | yes |  | points to reservations | Booking of the record. |
| `channel` | VARCHAR(24) | no |  |  | "email". |
| `recipient` | VARCHAR(190) | no |  |  | Email address. |
| `template_key` | VARCHAR(64) | yes |  |  | Message number, for example M15. |
| `status` | VARCHAR(24) | no |  |  | queued, sent or failed. |
| `provider_message_id` | VARCHAR(160) | yes |  |  | Number of the mail service. |
| `error_message` | TEXT | yes |  |  | Last error. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |
| `payload` | JSONB | yes |  | new column | Values that fill the message. The system deletes them after 30 days. |
| `attempts` | SMALLINT | no | 0 | new column | Number of send tries. |
| `next_attempt_at` | TIMESTAMPTZ | yes |  | new column | Time of the next try. |
| `sent_at` | TIMESTAMPTZ | yes |  | new column | Time when the mail service accepted it. |
| `send_key` | VARCHAR(160) | yes |  | new column, unique in a business | Stops a second send of one message. |

## 4.9 Interfaces

Requests A06, A07 and A10 are in 3.5.6 and section 3.10. The requests below are new.

#### A08 `GET /public/bookings/{token}/receipts/{receipt_number}`

Returns one receipt as a PDF file. Access: Private link or signed in guest. Limit: 30 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `token` | path | string | Y | Value of the private link. |
| `receipt_number` | path | string | Y | A receipt of this booking. |

| Output | Type | Meaning |
|---|---|---|
| `file` | file | The receipt as application/pdf. |

- Errors: LINK_INVALID, NOT_FOUND

- Reads: reservations, folio_lines, accounts, properties, guests

- Writes: none

#### A09 `GET /public/bookings/{token}/cancel-preview`

Returns the refund for a cancellation made today. Access: Private link. Limit: 30 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `token` | path | string | Y | Value of the private link. |

| Output | Type | Meaning |
|---|---|---|
| `allowed` | boolean | True for the status hold or confirmed with arrival after today. |
| `refund_idr` | integer | Refund amount. |
| `percent` | integer | Percent from the saved rule. |
| `paid_idr` | integer | Net paid amount. |

- Errors: LINK_INVALID

- Reads: reservations, folio_lines

- Writes: none

#### A12 `POST /public/auth/code`

Sends a sign in code by email. Access: Anyone, with a bot check. Limit: 5 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `email` | body | string | Y | Email address, at most 190 characters. |
| `turnstile_token` | body | string | Y | Token of the bot check. |

| Output | Type | Meaning |
|---|---|---|
| `sent` | boolean | Always true. |

- Errors: BOT_CHECK_FAILED, VALIDATION_FAILED, TOO_MANY_ATTEMPTS

- Reads: auth_verification_tokens

- Writes: auth_verification_tokens, message_logs

#### A13 `POST /public/auth/verify`

Examines the code and starts a session. Access: Anyone. Limit: 10 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `email` | body | string | Y | As A12. |
| `code` | body | string | Y | 6 digits. |

| Output | Type | Meaning |
|---|---|---|
| `signed_in` | boolean | True. |

- Errors: CODE_WRONG, CODE_EXPIRED, TOO_MANY_ATTEMPTS

- Reads: auth_verification_tokens

- Writes: auth_verification_tokens, guest_users, guest_sessions

- The system makes the guest account when none exists. The name comes from the guest record with that email, or from the part before "@".

#### A14 `POST /public/auth/google`

Signs a guest in with Google, or fills the details form. Access: Anyone. Limit: 10 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id_token` | body | string | Y | Token from Google. |

| Output | Type | Meaning |
|---|---|---|
| `full_name` | string | Name from Google. |
| `email` | string | Verified email address. |
| `signed_in` | boolean | True. |

- Errors: LOGIN_FAILED

- Reads: guest_users

- Writes: guest_users, guest_sessions

- The system examines the signature, the audience and the end time of the token.

#### A15 `POST /public/auth/logout`

Ends the guest session. Access: Signed in guest. Limit: 30 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `none` | body | none | N | No fields. |

| Output | Type | Meaning |
|---|---|---|
| `signed_in` | boolean | False. |

- Errors: UNAUTHENTICATED

- Reads: guest_sessions

- Writes: guest_sessions

#### A16 `GET /public/me/bookings`

Returns the bookings of the verified email address. Access: Signed in guest. Limit: 30 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `page` | query | integer | N | Default 1. 25 items on a page. |

| Output | Type | Meaning |
|---|---|---|
| `items` | list | reference, hotel, check_in, check_out, status, total_idr and booking_token. |
| `page, per_page, total` | integer | Position in the list. |

- Errors: UNAUTHENTICATED

- Reads: reservations, guests, properties, guest_users, guest_sessions

- Writes: none

- booking_token is calculated again from the booking, so the link in the email stays valid.

#### Timed jobs

| Job | Frequency | Work |
|---|---|---|
| Balance reminder | Each hour | Sends M15 for parts due today or in 3 days, when the hotel time is 09:00. It records the time, so that one part gets each reminder one time. |
| Overdue balance | Each day at 10:00 hotel time | Makes 1 staff alert for each open part with a due date before today. |

#### Messages

| Message | Sent when | Receiver | Content |
|---|---|---|---|
| M03 Payment received | A balance payment is paid | Guest | Amount, receipt number, balance left and booking link. |
| M04 Booking cancelled | Staff cancel a booking, or a guest cancels an unpaid room hold | Guest and hotel | Booking number, dates and refund amount. |
| M05 Refund sent | Staff record a refund as paid | Guest | Amount, date and bank reference. |
| M06 Request answer | Staff close a request | Guest | Answer of the staff and booking link. |
| M07 Guest request | A guest sends a request | Owner, manager and front desk | Guest name, message, stay, refund for today and link for staff. |
| M10 Sign in code | A guest asks for a code | Guest | Code and its time limit. |
| M15 Balance reminder | 3 days before the due date and on the due date | Guest | Amount, due date and booking link. |

## 4.10 Error messages

These codes are new. Section 3.11 gives the other codes.

| Code | Condition | Message shown to the guest | System action |
|---|---|---|---|
| CODE_WRONG | The code is not correct | This code is not correct. | Counts 1 wrong try. |
| CODE_EXPIRED | The code is older than 10 minutes | This code is too old. Ask for a new code. | No session. |
| TOO_MANY_ATTEMPTS | 5 wrong tries, or too many requests | Too many tries. Ask for a new code. | Ends the code. |
| LOGIN_FAILED | The Google token is not valid | Google sign in did not work. Try again. | No session. |
| UNAUTHENTICATED | No session, or the session ended | Sign in to continue. | Shows the sign in form. |
| STATE_NOT_ALLOWED | The booking status does not permit the action | This action is not possible for this booking. | No change. |

## 4.12 Tests

The example booking is EXV-2027-00001 for 12 to 14 March 2027. The total is 3,363,800, and the guest paid 1,009,140 on 1 February. The balance is due on 26 February. The full refund ends on 26 February, and the 50 percent refund ends on 5 March.
