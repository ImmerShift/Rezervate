# Section 24 Data safety: data, requests and messages

Build only what the requirements of your build file need. Some rows belong to a later release.

This section gives the rules that keep the data of hotels and guests safe. This document treats the hotel as the controller of guest data and Rezervate as its processor, as [UU 27/2022](https://www.abnrlaw.com/lib/files/IND-ENG-UU%2027-2022%20Pelindungan%20Data%20Pribadi%20%28ABNR%29.pdf) uses these words. [Government Regulation 33 of 2026](https://ddslaw.id/pp-33-tahun-2026-pelindungan-data-pribadi/) gives detail rules and applies from 16 January 2027. Legal advice is necessary for both.

Sign in and permissions are in section 26. Requests of a guest about own data are in 15.8.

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

The tables terms_acceptances and security_incidents are new. The table security_incidents belongs to the Rezervate team and has no hotel column.

## 24.13 Interfaces

#### V01 `GET /admin/data-terms`

Returns the current data terms, the company list and past acceptances. Access: Staff: owner. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `none` |  |  |  | No fields. |

| Output | Type | Meaning |
|---|---|---|
| `version` | string | Current version. |
| `text` | string | Terms. |
| `companies` | list | Company, data, reason. |
| `accepted` | list | Version, person, time. |

- Errors: FORBIDDEN

- Reads: terms_acceptances

- Writes: none

#### V02 `POST /admin/data-terms/accept`

Records the acceptance. Access: Staff: owner. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `version` | body | string | Y | Current version. |

| Output | Type | Meaning |
|---|---|---|
| `status` | string | New state. |

- Errors: FORBIDDEN, VALIDATION_FAILED

- Reads: terms_acceptances

- Writes: terms_acceptances, activity_logs

#### V03 `GET /team/incidents`

Lists data failures. Access: Rezervate team, signed in with a second factor. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `none` |  |  |  | No fields. |

| Output | Type | Meaning |
|---|---|---|
| `incidents` | list | Time found, data, hotels, state. |

- Errors: FORBIDDEN

- Reads: security_incidents

- Writes: none

#### V04 `POST /team/incidents`

Records or changes a failure and sends M35 when asked. Access: Rezervate team, signed in with a second factor. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `found_at` | body | string | Y | Time. |
| `description` | body | string | Y | Facts. |
| `data_kinds` | body | list | Y | Kinds of data. |
| `account_ids` | body | list | Y | Hotels. |
| `actions` | body | string | N | Actions. |
| `tell_hotels` | body | boolean | Y | True sends M35. |

| Output | Type | Meaning |
|---|---|---|
| `id` | integer | Case. |

- Errors: FORBIDDEN, VALIDATION_FAILED

- Reads: security_incidents, accounts, users

- Writes: security_incidents, staff_alerts, message_logs

#### V05 `POST /team/accounts/{id}/lockdown`

Ends all sessions and starts a change of all keys of one account. Access: Rezervate team, signed in with a second factor. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the row. |
| `reason` | body | string | Y | 1 to 500 characters. |

| Output | Type | Meaning |
|---|---|---|
| `status` | string | New state. |

- Errors: FORBIDDEN, VALIDATION_FAILED

- Reads: accounts

- Writes: user_sessions, accounts, activity_logs

#### Timed jobs

| Job | Frequency | Work |
|---|---|---|
| Old server logs | Each day at 03:45 | Deletes server logs older than 30 days. |
| Retention test | Each day at 05:15 | Counts data that is older than its limit and alerts the team. |

#### Messages

| Message | Sent when | Receiver | Content |
|---|---|---|---|
| M35 Data failure notice | The team records a failure that affects a hotel | Hotel owner | Data, time, way it happened, actions and contact. |

## 24.14 Error messages

| Code | Condition | Message shown | System action |
|---|---|---|---|
| TERMS_NOT_ACCEPTED | Open online booking before the terms are accepted | Accept the data terms first. | Booking stays closed. |
| LINK_ENDED | A private file link after 5 minutes | This link ended. Open the file again. | Nothing sent. |
| REQUEST_REFUSED | A change request from a different origin or a wrong signature | Refused. | Nothing changed, team log entry. |
| FILE_DELETED | A file that a deletion job removed | The system deleted this file on {date}. | Nothing sent. |
| VALUE_UNREADABLE | No key opens an encrypted value | The system cannot read this value. | Team alert. |

## 24.15 Tests

The example has 2 hotel accounts, A and B.
