# Section 17 Reports: tables

Build only what the requirements of your build file need. Some rows belong to a later release.

## 17.7 Data

#### `search_logs`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `unit_id` | BIGINT | yes |  | points to units | Not used by section 17. |
| `check_in` | DATE | no |  |  | Arrival that was searched. |
| `check_out` | DATE | no |  |  | Departure that was searched. |
| `nights` | SMALLINT | no |  |  | Number of nights. |
| `adults` | SMALLINT | no |  |  | Adults. |
| `children` | SMALLINT | no | 0 |  | Children. |
| `result` | VARCHAR(24) | no |  | one of: available, none_available | available or none_available. |
| `locale` | VARCHAR(8) | yes |  |  | Language. |
| `display_currency` | CHAR(3) | yes |  |  | Currency shown. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |

#### `otb_snapshots`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `snapshot_date` | DATE | no |  |  | Night when the figures were saved. |
| `unit_id` | BIGINT | no |  | points to units | Room. |
| `stay_date` | DATE | no |  |  | Night that is booked or free. |
| `nights_booked` | SMALLINT | no |  | one of: 0, 1 | 1 when booked, 0 when free. |
| `revenue_idr` | BIGINT | no | 0 |  | Room revenue of that night. |

#### `nearby_hotels`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `property_id` | BIGINT | no |  | points to properties | Hotel. |
| `name` | VARCHAR(160) | no |  |  | Name of the nearby hotel. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |

#### `nearby_prices`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `nearby_hotel_id` | BIGINT | no |  | points to nearby_hotels | Nearby hotel. |
| `stay_date` | DATE | no |  |  | Night. |
| `price_idr` | BIGINT | no |  | `CHECK (price_idr > 0)` | Price for 2 adults. |
| `source` | VARCHAR(60) | no |  |  | "typed" or the name of the rate data service. |
| `seen_at` | TIMESTAMPTZ | no | NOW() |  | Time of the price. |
| `typed_by` | BIGINT | yes |  | points to users | User who typed the price. |
