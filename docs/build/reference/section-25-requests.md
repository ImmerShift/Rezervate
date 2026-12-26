# Section 25 Servers and operation: requests

Build only what the requirements of your build file need. Some rows belong to a later release.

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

#### H16 `POST /client-faults`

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

#### H17 `GET /team/faults`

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

#### H18 `PUT /team/budgets`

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
