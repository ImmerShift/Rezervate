# Section 4 Guest booking page: requests

Build only what the requirements of your build file need. Some rows belong to a later release.

## 4.9 Interfaces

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
