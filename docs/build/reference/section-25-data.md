# Section 25 Servers and operation: tables

Build only what the requirements of your build file need. Some rows belong to a later release.

## 25.11 Data

#### `job_runs`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `job` | VARCHAR(64) | no |  |  | Name of the job. |
| `due_at` | TIMESTAMPTZ | no |  |  | Time when the job was due. |
| `started_at` | TIMESTAMPTZ | no | NOW() |  | Start. |
| `finished_at` | TIMESTAMPTZ | yes |  |  | End. |
| `status` | VARCHAR(16) | no | 'running' | one of: running, done, failed | running, done or failed. |
| `error` | VARCHAR(500) | yes |  |  | Reason of a failure. |

#### `service_notices`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `level` | SMALLINT | no |  | one of: 1, 2, 3 | Level of 25.8. |
| `text` | VARCHAR(1000) | no |  |  | Text of the notice. |
| `account_ids` | BIGINT[] | no | '{}' |  | Hotels. Empty means all. |
| `started_at` | TIMESTAMPTZ | no | NOW() |  | Start. |
| `next_update_at` | TIMESTAMPTZ | yes |  |  | Time of the next update. |
| `ended_at` | TIMESTAMPTZ | yes |  |  | End. Empty while open. |
| `created_by` | BIGINT | no |  | points to platform_users | Team member. |

#### `error_events`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `source` | VARCHAR(8) | no |  | one of: server, browser | server or browser. |
| `group_key` | CHAR(64) | no |  |  | Same value for equal faults. |
| `message` | VARCHAR(500) | no |  |  | Text of the fault without personal data. |
| `page` | VARCHAR(200) | no |  |  | Address without its secret part. |
| `app_version` | VARCHAR(40) | no |  |  | Release. |
| `request_number` | VARCHAR(40) | yes |  |  | Number that the screen shows. |
| `happened_at` | TIMESTAMPTZ | no | NOW() |  | Time. |

#### `service_budgets`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `service` | VARCHAR(16) | no |  | one of: server, storage, ai, whatsapp, email. unique | Paid service. |
| `monthly_idr` | BIGINT | no |  | `CHECK (monthly_idr >= 0)` | Budget for 1 month. |
| `updated_at` | TIMESTAMPTZ | no | NOW() |  | Last change. |
