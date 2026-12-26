# Section 24 Data safety: tables

Build only what the requirements of your build file need. Some rows belong to a later release.

## 24.12 Data

#### `terms_acceptances`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `version` | VARCHAR(24) | no |  |  | Version of the data terms. |
| `accepted_by` | BIGINT | no |  | points to users | Hotel owner. |
| `accepted_at` | TIMESTAMPTZ | no | NOW() |  | Time. |

#### `security_incidents`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `found_at` | TIMESTAMPTZ | no |  |  | Time the team learned of it. |
| `description` | TEXT | no |  |  | What happened. |
| `data_kinds` | TEXT[] | no | '{}' |  | Kinds of data. |
| `account_ids` | BIGINT[] | no | '{}' |  | Hotels that are affected. |
| `actions` | TEXT | yes |  |  | What the team did. |
| `hotels_told_at` | TIMESTAMPTZ | yes |  |  | Time of M35. |
| `closed_at` | TIMESTAMPTZ | yes |  |  | End of the case. |
| `created_by` | BIGINT | no |  | points to platform_users | Team member. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |
