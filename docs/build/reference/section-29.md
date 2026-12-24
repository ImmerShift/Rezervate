# Section 29 History of changes: data, requests and messages

Build only what the requirements of your build file need. Some rows belong to a later release.

A hotel must be able to see who changed what, and when. Several sections already record single actions. This section gives the common rules.

## 29.3 The History screen

Screen or flow: History screen

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Filters | Date, person, group and booking. | 29.3.1 |
| 2 | Sentence | Who did what, and when. | 29.3.4 |
| 3 | Values | Old value and new value. | 29.1.2 |
| 4 | Download | CSV file of the list. | 29.3.12 |
| 5 | Newest first | The newest record is at the top. | 29.3.7 |

Screen or flow: One record in detail

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Sentence | The same words as in the list. | 29.3.4 |
| 2 | Who and when | Person, kind of actor, date and time. | 29.1.3 |
| 3 | Changed fields | Field, old value and new value. | 29.3.11 |
| 4 | Secret field | Says that it changed. No value. | 29.1.4 |
| 5 | Record and address | What the change is about, and the internet address. | 29.1.1 |

Screen or flow: History of one booking

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | History tab | On the booking page. | 29.3.3 |
| 2 | Sentences | Newest first. | 29.3.7 |
| 3 | Former names | A person who no longer works there. | 29.3.10 |

## 29.5 Data

#### `activity_logs`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `actor_user_id` | BIGINT | yes |  | points to users | Staff member, if a staff member did it. |
| `actor_type` | VARCHAR(24) | no | 'staff' |  | staff, guest, system, assistant or team. |
| `action` | VARCHAR(80) | no |  |  | What was done. |
| `subject_type` | VARCHAR(64) | no |  |  | Kind of record. |
| `subject_id` | BIGINT | yes |  |  | Number of the record. |
| `metadata_redacted` | JSONB | no | '{}'::jsonb |  | Old and new values without secrets. |
| `ip_address` | INET | yes |  |  | Internet address. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |
| `property_id` | BIGINT | yes |  | new column | Hotel, if the record is about one hotel. |
| `reservation_id` | BIGINT | yes |  | new column | Booking, if the record is about one booking. |

The table activity_logs is in the base schema. The columns property_id and reservation_id are new. The old and new values are in the column metadata_redacted.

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

#### Timed jobs

| Job | Frequency | Work |
|---|---|---|
| Old history | Each day at 04:45 | Deletes history records older than 24 months. |
| Data removal in history | Each day at 04:50 | Replaces the personal data of removed guests in history records. |

## 29.7 Error messages

| Code | Condition | Message shown to staff | System action |
|---|---|---|---|
| HISTORY_TOO_LARGE | A download of more than 12 months | Select at most 12 months. | No file. |
