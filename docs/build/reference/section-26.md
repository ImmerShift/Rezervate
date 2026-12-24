# Section 26 Staff accounts, sign in and permissions: data, requests and messages

Build only what the requirements of your build file need. Some rows belong to a later release.

Each staff member has one account with one role. The role sets what the person can see and do.

## 26.7 Alerts on the staff phone

Staff can get alerts on their phones, such as a new booking. The staff pages install as a web app. An iPhone needs iOS 16.4 or later and the web app on the Home Screen for such alerts ([WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)).

## 26.8 Data

The table users is in the base schema. The front desk role has the value reservations in the database. The value developer is not used. The table push_subscriptions is new, and so are users.alert_kinds and users.booking_whatsapp.

#### `users`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `name` | VARCHAR(160) | no |  |  | Staff name. |
| `email` | VARCHAR(190) | no |  |  | Sign-in email, unique in the business. |
| `password_hash` | TEXT | yes |  | empty allowed | Argon2id hash. Empty until the invite is used. |
| `role` | VARCHAR(24) | no |  | one of: owner, manager, reservations, housekeeping, accountant, marketing, developer | owner, manager, reservations (front desk), housekeeping, accountant or marketing. |
| `property_scope` | BIGINT[] | yes |  |  | Hotel IDs the user can see, empty means all. |
| `unit_scope` | BIGINT[] | yes |  |  | Room IDs the user can see, empty means all. |
| `totp_secret_enc` | TEXT | yes |  |  | Authenticator secret, encrypted. |
| `totp_enabled_at` | TIMESTAMPTZ | yes |  |  | When app second factor was turned on. |
| `totp_last_counter` | BIGINT | yes |  |  | Last accepted app code step, so a code works once. |
| `email_2fa_enabled_at` | TIMESTAMPTZ | yes |  |  | When email second factor was turned on. |
| `email_verified_at` | TIMESTAMPTZ | yes |  |  | When the email was proven. |
| `pending_email` | VARCHAR(190) | yes |  |  | Not used in this revision. |
| `phone_e164` | VARCHAR(24) | yes |  |  | Not used in this revision. |
| `phone_verified_at` | TIMESTAMPTZ | yes |  |  | Not used in this revision. |
| `pending_phone_e164` | VARCHAR(24) | yes |  |  | Not used in this revision. |
| `preferred_locale` | VARCHAR(8) | no | 'en' |  | en or id. |
| `password_changed_at` | TIMESTAMPTZ | no | NOW() |  | Last password change. |
| `last_login_at` | TIMESTAMPTZ | yes |  |  | Last sign in. |
| `is_active` | BOOLEAN | no | TRUE |  | False blocks sign in. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |
| `updated_at` | TIMESTAMPTZ | no | NOW() |  | Time of the last change. |
| `alert_kinds` | TEXT[] | no | '{}' | new column | Phone alert types that the user selected (26.7). |
| `booking_whatsapp` | BOOLEAN | no | FALSE | new column | WhatsApp message to the owner for each new booking (26.7). |

#### `user_sessions`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | VARCHAR(128) | no |  | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `user_id` | BIGINT | no |  | points to users | Staff member. |
| `password_sig` | VARCHAR(64) | no |  |  | Changes when the password changes, which ends the session. |
| `two_factor_verified_at` | TIMESTAMPTZ | yes |  |  | When the second factor passed. Empty means step one only. |
| `active_property_id` | BIGINT | yes |  | points to properties | Hotel chosen in the top bar. |
| `ip_address` | INET | yes |  |  | Address at sign in. |
| `user_agent` | TEXT | yes |  |  | Browser. |
| `expires_at` | TIMESTAMPTZ | no |  |  | End time: 7 days at most. |
| `last_active_at` | TIMESTAMPTZ | no | NOW() |  | Ends the session after 12 idle hours. |

#### `push_subscriptions`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `user_id` | BIGINT | no |  | points to users | Staff user. |
| `endpoint` | TEXT | no |  | unique | Address of the push service. |
| `p256dh` | TEXT | no |  |  | Public key of the phone. |
| `auth_key` | TEXT | no |  |  | Secret of the phone. |
| `device_label` | VARCHAR(80) | yes |  |  | Name of the phone. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |
| `last_ok_at` | TIMESTAMPTZ | yes |  |  | Last time an alert arrived. |

## 26.9 Interfaces

#### B01 `POST /admin/auth/login`

First step of staff sign in. Access: Anyone. Limit: 5 each minute for one address and email.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `email` | body | email | Y | At most 190 characters |
| `password` | body | str | Y | 1 to 200 characters |

| Output | Type | Meaning |
|---|---|---|
| `next` | str | second_factor, set_up_second_factor or done |

- Errors: LOGIN_FAILED, TOO_MANY_ATTEMPTS

- Reads: users

- Writes: user_sessions, activity_logs

- Same answer and same work time for a wrong email and a wrong password. Owner, manager and accountant always need a second factor.

#### B02 `POST /admin/auth/second-factor`

Finish sign in with a 6 digit code. Access: Signed in, step one. Limit: 5 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `method` | body | str | Y | app or email |
| `code` | body | str | N | 6 digits. Empty with method email sends a new code |

| Output | Type | Meaning |
|---|---|---|
| `next` | str | done or code_sent |

- Errors: CODE_WRONG, CODE_EXPIRED, TOO_MANY_ATTEMPTS

- Reads: users, user_sessions

- Writes: user_sessions, users, auth_verification_tokens, message_logs

- An app code is accepted once. Email code lives 10 minutes. Send M11.

#### B07 `POST /admin/auth/second-factor/setup`

Make the secret for an authenticator app. Access: Signed in, step one. Limit: 5 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `none` |  |  |  | No fields. |

| Output | Type | Meaning |
|---|---|---|
| `otpauth_url` | str | Shown as a QR picture |
| `secret` | str | For typing by hand |

- Errors: STATE_NOT_ALLOWED

- Reads: none

- Writes: users

- The secret is stored encrypted and is not active until B08. The answer is STATE_NOT_ALLOWED when it is already active.

#### B08 `POST /admin/auth/second-factor/enable`

Turn on the second factor with a first code. Access: Signed in, step one. Limit: 5 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `code` | body | str | Y | 6 digits |

| Output | Type | Meaning |
|---|---|---|
| `next` | str | done |

- Errors: CODE_WRONG, TOO_MANY_ATTEMPTS

- Reads: none

- Writes: users, user_sessions, activity_logs

#### B03 `POST /admin/auth/logout`

End this staff session. Access: Staff: owner, manager, front desk, housekeeping, accountant, marketing. Limit: 30 each minute for one address.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `none` |  |  |  | No fields. |

| Output | Type | Meaning |
|---|---|---|
| `signed_in` | bool | False |

- Errors: none

- Reads: none

- Writes: user_sessions

#### B04 `GET /admin/me`

Who is signed in and what they can see. Access: Staff: owner, manager, front desk, housekeeping, accountant, marketing. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `none` |  |  |  | No fields. |

| Output | Type | Meaning |
|---|---|---|
| `user` | object | id, name, email, role, locale |
| `hotels` | list | id, name, time_zone |
| `active_hotel_id` | int |  |
| `permissions` | list | API IDs this role can call |
| `open_alerts` | int |  |
| `service_notice` | string | Level, text and next update of an open failure notice, or empty. |

- Errors: UNAUTHENTICATED

- Reads: users, user_sessions, properties, staff_alerts

- Writes: none

- The answer holds the open failure notice of section 25, if there is one.

#### B05 `POST /admin/auth/password-reset/request`

Email a link to set a new password. Access: Anyone. Limit: 3 each minute for one address.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `email` | body | email | Y | At most 190 characters |

| Output | Type | Meaning |
|---|---|---|
| `sent` | bool | Always true |

- Errors: none

- Reads: users

- Writes: auth_verification_tokens, message_logs

- Link lives 60 minutes and works once. Send M12.

- At most 1 email to an address in 60 seconds. The answer does not change.

#### B06 `POST /admin/auth/password-reset/confirm`

Set a new password with the link token. Also used by invited staff. Access: Anyone. Limit: 5 each minute for one address.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `token` | body | str | Y | From the email link |
| `new_password` | body | str | Y | 12 to 200 characters, not in the list of common passwords |

| Output | Type | Meaning |
|---|---|---|
| `done` | bool | True |

- Errors: LINK_INVALID, PASSWORD_WEAK

- Reads: auth_verification_tokens

- Writes: users, user_sessions, auth_verification_tokens, activity_logs

- End every session of this user.

- A link works one time only.

#### B73 `PATCH /admin/me`

Change own name, language, password or active hotel. Access: Staff: owner, manager, front desk, housekeeping, accountant, marketing. Limit: 30 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `name` | body | str | N | 2 to 120 characters |
| `locale` | body | str | N | en or id |
| `active_hotel_id` | body | int | N | One the user can see |
| `current_password` | body | str | N | Required with new_password |
| `new_password` | body | str | N | 12 to 200 characters |

| Output | Type | Meaning |
|---|---|---|
| `saved` | bool | True |

- Errors: LOGIN_FAILED, PASSWORD_WEAK, FORBIDDEN, UNAUTHENTICATED

- Reads: none

- Writes: users, user_sessions, activity_logs

- A new password ends all other sessions.

#### B70 `GET /admin/users`

Staff accounts. Access: Staff: owner. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `none` |  |  |  | No fields. |

| Output | Type | Meaning |
|---|---|---|
| `items` | list | id, name, email, role, hotels, is_active, second_factor_on, last_login_at |

- Errors: UNAUTHENTICATED, FORBIDDEN

- Reads: users

- Writes: none

#### B71 `POST /admin/users`

Invite a staff member. Access: Staff: owner. Limit: 20 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `name` | body | str | Y | 2 to 120 characters |
| `email` | body | email | Y |  |
| `role` | body | str | Y | owner, manager, reservations, housekeeping, accountant or marketing |
| `hotel_ids` | body | list of int | N | Empty means all hotels |
| `room_ids` | body | list of int | N | Limit to these rooms. Empty means all rooms |

| Output | Type | Meaning |
|---|---|---|
| `id` | int |  |

- Errors: EMAIL_IN_USE, UNAUTHENTICATED, FORBIDDEN

- Reads: none

- Writes: users, auth_verification_tokens, message_logs, activity_logs

- Send M14 with a link to set a password, valid 72 hours. The link uses B06.

#### B72 `PATCH /admin/users/{id}`

Change role, hotels or switch a user off. Access: Staff: owner. Limit: 30 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | int | Y |  |
| `name` | body | str | N | 2 to 120 characters |
| `role` | body | str | N | As B71 |
| `hotel_ids` | body | list of int | N |  |
| `room_ids` | body | list of int | N | As B71 |
| `is_active` | body | bool | N |  |
| `reset_second_factor` | body | bool | N | True removes it |

| Output | Type | Meaning |
|---|---|---|
| `saved` | bool | True |

- Errors: NOT_FOUND, LAST_OWNER, UNAUTHENTICATED, FORBIDDEN

- Reads: none

- Writes: users, user_sessions, activity_logs

- A change of role or is_active false ends all sessions of that user at once. One active owner must stay.

- is_active false also ends every open link of the user.

#### B132 `POST /admin/push-subscriptions`

Saves a phone for alerts. Access: Staff: owner, manager, front desk, housekeeping, accountant, marketing. Limit: 10 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `endpoint` | body | str | Y | Address of the push service. |
| `p256dh` | body | str | Y | Key of the phone. |
| `auth` | body | str | Y | Secret of the phone. |
| `device_label` | body | str | N | At most 80 characters. |

| Output | Type | Meaning |
|---|---|---|
| `id` | int | Phone. |

- Errors: UNAUTHENTICATED, VALIDATION_FAILED

- Reads: users

- Writes: push_subscriptions

#### B133 `DELETE /admin/push-subscriptions/{id}`

Removes a phone of the user. Access: Staff: owner, manager, front desk, housekeeping, accountant, marketing. Limit: 10 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | int | Y | Phone. |

| Output | Type | Meaning |
|---|---|---|
| `deleted` | bool | True. |

- Errors: UNAUTHENTICATED, NOT_FOUND

- Reads: push_subscriptions

- Writes: push_subscriptions

#### B134 `PUT /admin/me/alerts`

Saves the alert types of the user. Access: Staff: owner, manager, front desk, housekeeping, accountant, marketing. Limit: 30 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `kinds` | body | list | Y | new_booking, guest_request, chat_handover, booking_site_problem, guest_report. |
| `booking_whatsapp` | body | bool | N | Owner only. |

| Output | Type | Meaning |
|---|---|---|
| `saved` | bool | True. |

- Errors: UNAUTHENTICATED, FORBIDDEN, VALIDATION_FAILED

- Reads: users

- Writes: users, activity_logs

#### B81 `POST /admin/users/{id}/invite`

Sends an invitation again. Access: Staff: owner. Limit: 10 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | int | Y | Invited user. |

| Output | Type | Meaning |
|---|---|---|
| `sent` | bool | True. |

- Errors: NOT_FOUND, STATE_NOT_ALLOWED, UNAUTHENTICATED, FORBIDDEN

- Reads: users

- Writes: auth_verification_tokens, message_logs, activity_logs

- Only for a user with no password yet. Send M14 with a new link. The earlier link ends.

#### Messages

| Message | Sent when | Receiver | Content |
|---|---|---|---|
| M11 Staff code | A user asks for an email code | Staff member | Code and its time limit. |
| M12 New password | A user asks to reset the password | Staff member | Link that works for 60 minutes. |
| M14 Invitation | An owner invites a person | New staff member | Name of the person who invited, role and a link that works for 72 hours. |
| M46 Account change | The password or the second code changes | Staff member | What changed, the time and what to do if the person did not make the change. |

## 26.10 Error messages

| Code | Condition | Message shown to staff | System action |
|---|---|---|---|
| LOGIN_FAILED | Wrong email or password | The email or password is not right. | Counts 1 wrong try. |
| TOO_MANY_ATTEMPTS | 5 wrong tries | Too many tries. Wait 15 minutes. | Refuses more tries. |
| CODE_WRONG | Wrong second code | This code is not correct. | Counts 1 wrong try. |
| PASSWORD_WEAK | The password is too short or common | Use at least 12 characters that are not a common password. | No change. |
| EMAIL_IN_USE | The email has a staff account | A staff member has this email. | No invitation. |
| LAST_OWNER | The change removes the last active owner | The business needs one active owner. | No change. |
| UNAUTHENTICATED | No session, or it ended | Please sign in. | Shows the sign in page. |

## 26.11 Tests

The example business has the users Made (owner), Wayan (front desk) and Putu (accountant).
