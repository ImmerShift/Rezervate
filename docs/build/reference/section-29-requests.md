# Section 29 History of changes: requests

Build only what the requirements of your build file need. Some rows belong to a later release.

## 29.6 Interfaces

#### X01 `GET /admin/history`

Lists history records. Access: Staff: owner, manager, accountant. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `property_id` | query | integer | Y | Hotel of the user. |
| `from` | query | date | N | Default 7 days ago. |
| `to` | query | date | N | Default today. |
| `person` | query | integer | N | User. |
| `group` | query | string | N | bookings, money, setup, people, data or team. |
| `booking_code` | query | string | N | One booking. |
| `page` | query | integer | N | 50 records each. |

| Output | Type | Meaning |
|---|---|---|
| `records` | list | Time, person, sentence, old and new values. |

- Errors: FORBIDDEN

- Reads: activity_logs, users

- Writes: none

#### X02 `GET /admin/bookings/{id}/history`

Lists the records of one booking. Access: Staff: owner, manager, front desk. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the row. |

| Output | Type | Meaning |
|---|---|---|
| `records` | list | Time, person, sentence. |

- Errors: FORBIDDEN, NOT_FOUND

- Reads: activity_logs, users

- Writes: none

#### X03 `GET /admin/history.csv`

Gives the filtered list as a file. Access: Staff: owner. Limit: 10 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `property_id` | query | integer | Y | Hotel of the user. |
| `from` | query | date | Y | First date. |
| `to` | query | date | Y | At most 12 months later. |
| `person` | query | integer | N | User. |
| `group` | query | string | N | As X01. |
| `booking_code` | query | string | N | One booking. |

| Output | Type | Meaning |
|---|---|---|
| `file` | csv | Records. |

- Errors: HISTORY_TOO_LARGE, FORBIDDEN

- Reads: activity_logs, users

- Writes: activity_logs
