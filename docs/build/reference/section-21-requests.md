# Section 21 Data import from other systems: requests

Build only what the requirements of your build file need. Some rows belong to a later release.

## 21.6 Interfaces

#### S01 `POST /admin/imports`

Uploads a file. Access: Staff: owner. Limit: 5 each hour.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `property_id` | body | integer | Y | Hotel. |
| `file` | body | file | Y | CSV or Excel, up to 20 MB. |
| `source_system` | body | string | Y | Name of the other system. |
| `kind` | body | string | Y | rooms, guests, bookings or past_stays. |

| Output | Type | Meaning |
|---|---|---|
| `id` | integer | Import. |
| `columns` | list | File columns and suggested fields. |

- Errors: FILE_NOT_VALID, CARD_DATA_FOUND, FORBIDDEN

- Reads: import_jobs

- Writes: import_jobs

#### S02 `PUT /admin/imports/{id}/map`

Saves the column matching. Access: Staff: owner. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the row. |
| `map` | body | object | Y | System field to file column. |
| `date_format` | body | string | Y | dmy, mdy or ymd. |

| Output | Type | Meaning |
|---|---|---|
| `status` | string | New state. |

- Errors: FORBIDDEN, VALIDATION_FAILED

- Reads: import_jobs

- Writes: import_jobs

#### S03 `POST /admin/imports/{id}/check`

Examines each row. Changes no hotel data. Access: Staff: owner. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the row. |

| Output | Type | Meaning |
|---|---|---|
| `counts` | object | New, joined, skipped, failed. |
| `errors` | list | Row, column, reason. |

- Errors: FORBIDDEN, VALIDATION_FAILED

- Reads: import_jobs, guests, reservations, units, unit_nights

- Writes: import_jobs, import_rows

#### S04 `GET /admin/imports/{id}`

Returns state and progress. Access: Staff: owner. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the row. |

| Output | Type | Meaning |
|---|---|---|
| `import` | object | State, counts and progress. |

- Errors: FORBIDDEN, NOT_FOUND

- Reads: import_jobs

- Writes: none

#### S05 `POST /admin/imports/{id}/run`

Starts the import job. Access: Staff: owner. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the row. |

| Output | Type | Meaning |
|---|---|---|
| `status` | string | New state. |

- Errors: FORBIDDEN, VALIDATION_FAILED

- Reads: import_jobs, import_rows

- Writes: units, unit_types, guests, reservations, reservation_items, unit_nights, folio_lines, payments, import_jobs, import_rows, activity_logs

- The job sends no message to guests.

#### S06 `GET /admin/imports/{id}/failed.csv`

Returns the failed rows. Access: Staff: owner. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the row. |

| Output | Type | Meaning |
|---|---|---|
| `file` | text | CSV with safe cells. |

- Errors: FORBIDDEN, NOT_FOUND

- Reads: import_rows

- Writes: none

#### S07 `POST /admin/imports/{id}/undo`

Removes the records that nobody changed. Access: Staff: owner. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the row. |

| Output | Type | Meaning |
|---|---|---|
| `removed` | integer | Records removed. |
| `kept` | list | Records that stayed. |

- Errors: UNDO_TOO_LATE_IMPORT, FORBIDDEN

- Reads: import_jobs, import_rows

- Writes: units, guests, reservations, unit_nights, folio_lines, payments, import_rows, activity_logs

#### S08 `GET /admin/imports`

Lists imports. Access: Staff: owner. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `none` |  |  |  | No fields. |

| Output | Type | Meaning |
|---|---|---|
| `imports` | list | File, kind, date, counts, state. |

- Errors: FORBIDDEN

- Reads: import_jobs

- Writes: none
