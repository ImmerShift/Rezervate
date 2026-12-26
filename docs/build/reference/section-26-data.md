# Section 26 Staff accounts, sign in and permissions: tables

Build only what the requirements of your build file need. Some rows belong to a later release.

## 26.8 Data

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
