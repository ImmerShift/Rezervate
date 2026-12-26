# Section 8 Staff work on bookings and refunds: tables

Build only what the requirements of your build file need. Some rows belong to a later release.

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
