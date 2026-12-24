# Section 25 Servers and operation: data, requests and messages

Build only what the requirements of your build file need. Some rows belong to a later release.

This section covers the server parts, releases, backups, monitoring, speed, timed jobs and failures of the service. The plan for the start is 1 server in Singapore.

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

The tables job_runs and service_notices are new and belong to the Rezervate team.

## 25.12 Interfaces

#### W01 `GET /health`

Says whether the service works. Access: Anyone. Limit: 60 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `none` |  |  |  | No fields. |

| Output | Type | Meaning |
|---|---|---|
| `status` | string | ok or down. |
| `version` | string | Running version. |

- Errors: SERVICE_BUSY

- Reads: none

- Writes: none

#### W02 `GET /team/jobs`

Lists job runs of the last 7 days. Access: Rezervate team, signed in with a second factor. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `status` | query | string | N | running, done or failed. |

| Output | Type | Meaning |
|---|---|---|
| `runs` | list | Job, due time, start, end, result. |

- Errors: FORBIDDEN

- Reads: job_runs

- Writes: none

#### W03 `POST /team/notices`

Starts or ends a failure notice and sends M37 to the owners of the hotels. Access: Rezervate team, signed in with a second factor. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `level` | body | integer | Y | 1, 2 or 3. |
| `text` | body | string | Y | 1 to 1000 characters. |
| `account_ids` | body | list | N | Empty means all. |
| `ended` | body | boolean | N | True ends the open notice. |
| `next_update_at` | body | string | N | Time of the next update. |

| Output | Type | Meaning |
|---|---|---|
| `sent` | integer | Messages. |

- Errors: FORBIDDEN, VALIDATION_FAILED

- Reads: accounts, users, service_notices

- Writes: service_notices, message_logs, activity_logs

#### W04 `POST /team/jobs/{id}/run`

Starts one more run of a failed job. Access: Rezervate team, signed in with a second factor. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the row. |

| Output | Type | Meaning |
|---|---|---|
| `run_id` | integer | New run. |

- Errors: FORBIDDEN, STATE_NOT_ALLOWED, NOT_FOUND

- Reads: job_runs

- Writes: job_runs, activity_logs

#### H06 `POST /client-faults`

Records a fault of a browser page. Access: Anyone. Limit: 30 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `page` | body | string | Y | Address without its secret part. |
| `message` | body | string | Y | At most 500 characters. |
| `version` | body | string | Y | Release. |

| Output | Type | Meaning |
|---|---|---|
| `recorded` | boolean | True. |

- Errors: VALIDATION_FAILED, SERVICE_BUSY

- Reads: none

- Writes: error_events

- Rule 25.5.12.

#### H07 `GET /team/faults`

Lists faults in groups. Access: Rezervate team, signed in with a second factor. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `days` | query | integer | N | 1 to 90. Default 7. |

| Output | Type | Meaning |
|---|---|---|
| `groups` | list | Message, page, version, count, first and last time. |

- Errors: FORBIDDEN

- Reads: error_events

- Writes: none

#### H08 `PUT /team/budgets`

Sets the monthly budget of one paid service. Access: Rezervate team, signed in with a second factor. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `service` | body | string | Y | server, storage, ai, whatsapp or email. |
| `monthly_idr` | body | integer | Y | 0 or more. |

| Output | Type | Meaning |
|---|---|---|
| `saved` | boolean | True. |

- Errors: FORBIDDEN, VALIDATION_FAILED

- Reads: service_budgets

- Writes: service_budgets, activity_logs

- Rules 25.5.7 and 25.5.8.

#### Timed jobs

| Job | Frequency | Work |
|---|---|---|
| Database backup | Each day at 03:15 Asia/Makassar | Makes the encrypted backup and removes old copies. |
| Change copy | Each 15 minutes at the latest | Copies database changes to file storage. |
| Restore test | Each Sunday at 04:00 Asia/Makassar | Restores the latest backup and compares it. |
| Outside test | Each minute | Tests the booking page and the API from outside. |

#### Messages

| Message | Sent when | Receiver | Content |
|---|---|---|---|
| M36 System alert | A condition of 25.5 is true | Rezervate team | Condition, value, time and part. |
| M37 Service failure | A level 1 failure starts or ends | Hotel owner | What fails, since when, what staff can do and the next update time. |

## 25.13 Error messages

| Code | Condition | Message shown | System action |
|---|---|---|---|
| SERVICE_BUSY | A part is down or full | The service is busy. Try again in a minute. | No change, team log entry. |
