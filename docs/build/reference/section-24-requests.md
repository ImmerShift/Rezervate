# Section 24 Data safety: requests

Build only what the requirements of your build file need. Some rows belong to a later release.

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
