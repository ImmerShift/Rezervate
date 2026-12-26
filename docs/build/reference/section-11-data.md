# Section 11 Guest bills and payments at the hotel: tables

Build only what the requirements of your build file need. Some rows belong to a later release.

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
