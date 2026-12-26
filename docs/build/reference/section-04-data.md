# Section 4 Guest booking page: tables

Build only what the requirements of your build file need. Some rows belong to a later release.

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
