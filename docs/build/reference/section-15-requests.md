# Section 15 Guest records and customer data: requests

Build only what the requirements of your build file need. Some rows belong to a later release.

## 15.15 Interfaces

#### G01 `GET /admin/guests`

Finds and lists guests. Access: Staff: owner, manager, front desk, accountant, marketing (fields by role). Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `search` | query | string | N | Name, email, phone or booking number. |
| `filter` | query | object | N | Stay dates, stays, money, country, language, source, mark, consent, contact, room type, nights, months since the last stay, extras and level. |
| `page` | query | integer | N | 50 rows each page. |

| Output | Type | Meaning |
|---|---|---|
| `guests` | list | Name, stays, last stay, country, mark, consent. |
| `total, agreed` | integer | Guests and guests who agreed to marketing. |

- Errors: FORBIDDEN, VALIDATION_FAILED

- Reads: guests, reservations, consents

- Writes: none

#### G02 `GET /admin/guests/{id}`

Returns one guest with totals, bookings, remarks and consent. Access: Staff: owner, manager, front desk, accountant, marketing (fields by role). Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the row. |

| Output | Type | Meaning |
|---|---|---|
| `guest` | object | Fields that the role can see. |
| `stays, nights, paid_idr` | integer | Completed stays, their nights and money. |
| `bookings, remarks, consents` | list | Newest first. |

- Errors: FORBIDDEN, NOT_FOUND

- Reads: guests, reservations, folio_lines, guest_remarks, consents

- Writes: activity_logs

#### G03 `PATCH /admin/guests/{id}`

Corrects contact data and notes. Access: Staff: owner, manager, front desk. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the row. |
| `fields` | body | object | Y | Name, email, phone, country, language, special dates, food notes, preferences. |

| Output | Type | Meaning |
|---|---|---|
| `guest` | object | New values. |

- Errors: FORBIDDEN, VALIDATION_FAILED, NOT_FOUND

- Reads: guests

- Writes: guests, activity_logs

#### G04 `POST /admin/guests/{id}/remarks`

Adds a remark. Access: Staff: owner, manager, front desk. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the row. |
| `category` | body | string | Y | general, preference, dietary, incident, vip_care or billing. |
| `remark` | body | string | Y | 1 to 1000 characters. |
| `reservation_id` | body | integer | N | Booking of the remark. |

| Output | Type | Meaning |
|---|---|---|
| `id` | integer | New remark. |

- Errors: FORBIDDEN, VALIDATION_FAILED

- Reads: guests, reservations

- Writes: guest_remarks

#### G05 `DELETE /admin/remarks/{id}`

Deletes a remark. Access: Staff: writer of the remark, or manager. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the row. |

| Output | Type | Meaning |
|---|---|---|
| `deleted` | boolean | True. |

- Errors: FORBIDDEN, NOT_FOUND

- Reads: guest_remarks

- Writes: guest_remarks, activity_logs

#### G06 `GET /admin/guest-matches`

Returns open pairs of possible same persons. Access: Staff: owner, manager. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `page` | query | integer | N | 20 pairs each page. |

| Output | Type | Meaning |
|---|---|---|
| `pairs` | list | Both records and the reason: same_email, same_phone, same_id, same_birth_name or staff. |
| `joined_by_system` | list | Joins of the last 30 days, with the merge_id for undo. |

- Errors: FORBIDDEN

- Reads: guest_matches, guest_merges, guests, reservations

- Writes: none

#### G07 `POST /admin/guest-matches/{id}/join`

Joins the two records. Access: Staff: owner, manager. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the row. |
| `keep` | body | integer | Y | Record that stays. |
| `values` | body | object | Y | Chosen value for each field that differs. |
| `seen_at` | body | string | Y | Time when the screen read the records. |

| Output | Type | Meaning |
|---|---|---|
| `merge_id` | integer | Needed for undo. |

- Errors: ALREADY_JOINED, VERSION_CONFLICT, FORBIDDEN, VALIDATION_FAILED

- Reads: guest_matches, guests

- Writes: guests, guest_merges, guest_matches, reservations, guest_remarks, consents, ai_conversations, activity_logs

- All changes happen in one transaction.

#### G08 `POST /admin/guest-matches/{id}/different`

Marks the pair as different persons. Access: Staff: owner, manager. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the row. |

| Output | Type | Meaning |
|---|---|---|
| `status` | string | different. |

- Errors: FORBIDDEN, NOT_FOUND

- Reads: guest_matches

- Writes: guest_matches, activity_logs

#### G09 `POST /admin/guest-merges/{id}/undo`

Returns the moved rows and values. Access: Staff: owner, manager. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the row. |

| Output | Type | Meaning |
|---|---|---|
| `status` | string | Undone. |

- Errors: UNDO_TOO_LATE, FORBIDDEN

- Reads: guest_merges

- Writes: guests, guest_merges, guest_matches, reservations, guest_remarks, consents, ai_conversations, activity_logs

- The pair becomes "different".

#### G10 `POST /admin/guests/export`

Saves the filtered list as a CSV file. Access: Staff: owner, manager. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `filter` | body | object | N | Same as G01. |

| Output | Type | Meaning |
|---|---|---|
| `file` | text | CSV with safe cells. |

- Errors: FORBIDDEN, VALIDATION_FAILED

- Reads: guests, reservations, consents

- Writes: activity_logs

#### G11 `POST /bookings/{token}/data-request`

Sends a data request from the booking page. Access: Holder of the booking link. Limit: 5 each hour.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `token` | path | string | Y | Secret part of the link. |
| `kind` | body | string | Y | copy, correct or delete. |
| `detail` | body | string | N | Up to 1000 characters. |

| Output | Type | Meaning |
|---|---|---|
| `due_at` | string | Due time. |

- Errors: NOT_FOUND, VALIDATION_FAILED

- Reads: reservations, guests

- Writes: data_requests, staff_alerts

#### G12 `POST /admin/data-requests`

Records a request that arrived outside the system. Access: Staff: owner, manager. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `guest_id` | body | integer | Y | Guest. |
| `kind` | body | string | Y | copy, correct or delete. |
| `received_at` | body | string | Y | Time of receipt. |

| Output | Type | Meaning |
|---|---|---|
| `id` | integer | New request. |
| `due_at` | string | Due time. |

- Errors: FORBIDDEN, VALIDATION_FAILED

- Reads: guests

- Writes: data_requests

#### G13 `POST /admin/data-requests/{id}/copy`

Makes the copy file. Access: Staff: owner, manager. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the row. |
| `identity_note` | body | string | Y | How the person was checked. |

| Output | Type | Meaning |
|---|---|---|
| `file` | file | Zip file with the data. |

- Errors: IDENTITY_NOT_RECORDED, FORBIDDEN

- Reads: guests, reservations, payments, folio_lines, online_checkins, message_logs, ai_conversations, ai_messages, consents

- Writes: data_requests, activity_logs

#### G14 `POST /admin/data-requests/{id}/delete`

Removes the personal data. Access: Staff: owner, manager. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the row. |
| `identity_note` | body | string | Y | How the person was checked. |
| `confirm_name` | body | string | Y | Name of the guest. |

| Output | Type | Meaning |
|---|---|---|
| `status` | string | done. |

- Errors: GUEST_HAS_BOOKING, IDENTITY_NOT_RECORDED, FORBIDDEN

- Reads: guests, reservations, folio_lines

- Writes: guests, online_checkins, ai_messages, guest_remarks, message_logs, data_requests, activity_logs

#### G15 `POST /admin/data-requests/{id}/close`

Closes a correction request, or refuses a request with a reason. Access: Staff: owner, manager. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the row. |
| `status` | body | string | Y | done or refused. |
| `note` | body | string | Y | 1 to 500 characters. |

| Output | Type | Meaning |
|---|---|---|
| `status` | string | New state. |

- Errors: FORBIDDEN, VALIDATION_FAILED

- Reads: data_requests

- Writes: data_requests, activity_logs

#### G16 `GET /admin/data-requests`

Lists data requests, open requests first. Access: Staff: owner, manager. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `status` | query | string | N | open, done or refused. |

| Output | Type | Meaning |
|---|---|---|
| `requests` | list | Guest, kind, receipt time, due time and state. |

- Errors: FORBIDDEN

- Reads: data_requests, guests

- Writes: none

#### G17 `POST /admin/guest-matches`

Makes a pair from 2 records that the user selected. Access: Staff: owner, manager. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `guest_id` | body | integer | Y | Record of the open page. |
| `other_guest_id` | body | integer | Y | Record that the user selected. |

| Output | Type | Meaning |
|---|---|---|
| `id` | integer | Pair for G07 and G08. |
| `was_different` | boolean | True when staff marked the pair as different before. |

- Errors: FORBIDDEN, NOT_FOUND, VALIDATION_FAILED, ALREADY_JOINED

- Reads: guests, guest_matches

- Writes: guest_matches, activity_logs

#### G18 `POST /admin/guests/{id}/consent`

Records a consent for offers, or a stop, after the guest says so. Access: Staff: owner, manager, front desk. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the row. |
| `agreed` | body | boolean | Y | True records a consent. False records a stop. |
| `place` | body | string | Y | new_booking or arrival. |
| `text_version` | body | string | Y | Version of the words on the screen. |
| `reservation_id` | body | integer | N | Booking. |

| Output | Type | Meaning |
|---|---|---|
| `status` | string | agreed or stopped. |

- Errors: CONSENT_STOPPED, FORBIDDEN, NOT_FOUND, VALIDATION_FAILED

- Reads: guests, consents

- Writes: guests, consents, message_logs, activity_logs

- A consent with a real email queues M48.

#### G19 `GET /admin/guests/health`

Returns the database health counts. Access: Staff: owner, manager, marketing. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `property_id` | query | integer | N | One hotel. Empty means all hotels of the user. |

| Output | Type | Meaning |
|---|---|---|
| `counted_at` | string | Time of the count. |
| `guests, real_email, phone, agreed` | integer | Counts. |
| `open_pairs` | integer | Possible same persons. |
| `sources` | list | Source, records and records with a real email. |
| `last_30_days` | object | New records, new records with a real email, and consents for each place. |

- Errors: FORBIDDEN

- Reads: guests, reservations, consents, guest_matches

- Writes: none

#### G20 `GET /admin/guest-groups`

Lists the saved groups with their counts. Access: Staff: owner, manager, marketing. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `none` |  |  |  | No fields. |

| Output | Type | Meaning |
|---|---|---|
| `groups` | list | Name, filters, guests now and guests who agreed. |

- Errors: FORBIDDEN

- Reads: guest_groups, guests

- Writes: none

#### G21 `POST /admin/guest-groups`

Saves filters as a group. Access: Staff: owner, manager, marketing. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `name` | body | string | Y | 1 to 60 characters. |
| `filter` | body | object | Y | As G01. |

| Output | Type | Meaning |
|---|---|---|
| `id` | integer | New group. |

- Errors: VALIDATION_FAILED, FORBIDDEN

- Reads: guest_groups

- Writes: guest_groups, activity_logs

#### G22 `DELETE /admin/guest-groups/{id}`

Deletes a saved group. Access: Staff: owner, manager, marketing. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the row. |

| Output | Type | Meaning |
|---|---|---|
| `deleted` | boolean | True. |

- Errors: GROUP_IN_USE, NOT_FOUND, FORBIDDEN

- Reads: guest_groups, automation_workflows

- Writes: guest_groups, activity_logs

#### G23 `POST /admin/guests/filter-sentence`

Changes a sentence into filters. Access: Staff: owner, manager, marketing. Limit: 10 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `sentence` | body | string | Y | At most 300 characters. |

| Output | Type | Meaning |
|---|---|---|
| `filter` | object | Known filters only. |
| `not_found` | list | Words with no filter. |

- Errors: AI_NO_ANSWER, VALIDATION_FAILED, FORBIDDEN

- Reads: ai_agent_configs, ai_token_usage_ledger

- Writes: ai_token_usage_ledger

- No guest data goes to the AI service.

#### G24 `GET /admin/loyalty-levels`

Returns the levels and the guests in each. Access: Staff: owner, manager. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `none` |  |  |  | No fields. |

| Output | Type | Meaning |
|---|---|---|
| `levels` | list | Name, rule, percent, benefit text and guests. |
| `counted_at` | string | Time of the last daily run. |

- Errors: FORBIDDEN

- Reads: loyalty_levels, guests

- Writes: none

#### G25 `PUT /admin/loyalty-levels`

Saves the levels. Access: Staff: owner, manager. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `levels` | body | list | Y | At most 3, each with name, kind, amount, percent from 0 to 30 and benefit text. |

| Output | Type | Meaning |
|---|---|---|
| `saved` | boolean | True. |

- Errors: VALIDATION_FAILED, FORBIDDEN

- Reads: loyalty_levels

- Writes: loyalty_levels, activity_logs

- The next daily run uses the new rules.
