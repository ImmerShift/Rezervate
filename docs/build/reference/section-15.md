# Section 15 Guest records and customer data: data, requests and messages

Build only what the requirements of your build file need. Some rows belong to a later release.

This section covers the record that the system keeps for each person who books or stays. The record belongs to the business of the hotel. A different business cannot see it.

## 15.3 Find and view a guest

Screen or flow: Find a guest

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Search box | Name, email, phone or booking number. | 15.3.1 |
| 2 | Results | Name, last stay, stays and mark. | 15.3.1 |
| 3 | Page note | 50 guests on each page. | 15.3.2 |
| 4 | No guest found | Shows when nothing matches. | 15.3.3 |
| 5 | New booking | Starts a booking. | 15.3.3 |

Screen or flow: Guest page on a computer

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Name and mark | VIP or do not book shows beside the name. | 15.3.4 |
| 2 | Contact | Email, phone, country and language. | 15.3.8 |
| 3 | Totals | Stays, nights, money paid and last stay. | 15.3.5 |
| 4 | Bookings | Each booking of the guest at all hotels. | 15.1.1 |
| 5 | Remarks | Category, text, writer and date. | 15.4.1 |
| 6 | Consent | What the guest agreed to and when. | 15.3.4 |
| 7 | Join with another guest | Shows to the owner and manager. | 15.6.10 |

## 15.5 VIP and do not book

Section 8.3 gives the screen where staff set a mark. Section 3.4 stops an online booking of a "do not book" guest.

## 15.6 Possible same person and joining records

Each night the system also looks for persons that have 2 records. It uses the ID number and the birth date from check-in.

| Record A | Record B | Result of the nightly search |
|---|---|---|
| Ana Example, ID X123 | Ana Maria Example, ID X123 | Joined by the system |
| Ana Example, ID X123 | Budi Santoso, ID X123 | Listed: same ID number |
| Ana Example, born 3 May 1990 | Anna Example, born 3 May 1990 | Listed: same birth date and close name |
| Ana Example, born 3 May 1990 | Ana Example, born 7 June 1985 | Not listed |

Screen or flow: List of possible same persons

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Open pairs | The 2 records and the reason. | 15.6.17 |
| 2 | Compare button | Opens the compare screen. | 15.6.2 |
| 3 | Joined by the system | Joins of the last 30 days. | 15.6.21 |
| 4 | Undo button | Returns both records. | 15.6.21 |

Screen or flow: Select the other guest

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Search box | Name, email, phone or booking number. | 15.6.11 |
| 2 | Results | Other records of the business. | 15.6.12 |
| 3 | Select button | Opens the compare screen. | 15.6.13 |
| 4 | Note | Nothing joins before the comparison. | 15.6.13 |

Screen or flow: Screen that joins 2 records

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Two records | Same fields side by side. | 15.6.2 |
| 2 | Choice | The value that stays, for each field that differs. | 15.6.2 |
| 3 | What moves | Counts of bookings, remarks and chats. | 15.6.3 |
| 4 | Join button | Joins the records. | 15.6.3 |
| 5 | Different persons button | Removes the pair from the list. | 15.6.7 |
| 6 | Undo note | Says how long the join can be undone. | 15.6.6 |

## 15.7 Guest lists

Screen or flow: Guest list with filters

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Filters | Stay dates, stays, country, source, consent and contact. | 15.7.1 |
| 2 | Counts | Guests in the list and guests who agreed. | 15.7.2 |
| 3 | Rows | Name, stays, last stay, country and consent. | 15.7.1 |
| 4 | Save as CSV button | Shows for owner and manager only. | 15.7.3 |
| 5 | Database health | Opens the view of 15.10. | 15.10.1 |
| 6 | Groups | Opens the saved groups. | 15.11.1 |
| 7 | Sentence filter | Type a sentence in place of filters. | 15.12.1 |

## 15.9 Contact details and consent for offers

A hotel can send offers only to a guest who agreed. Guests who walk in or book on a booking site do not see the box on the booking page (3.3). The system also asks them at check-in, at the front desk and in the guest guide.

## 15.10 Guest database health

The hotel can sell again only to guests that it can reach. This panel shows how good the guest records are.

Screen or flow: Guest database health

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Records | Guest records of the business. | 15.10.2 |
| 2 | Real email | Number and share. A press opens the list. | 15.10.10 |
| 3 | Phone | Number and share. | 15.10.2 |
| 4 | Agreed to offers | Number and share. | 15.10.2 |
| 5 | Possible same persons | Opens the list of 15.6. | 15.10.5 |
| 6 | Share for each source | Shows where contacts are lost. | 15.10.7 |
| 7 | New records | Last 30 days. | 15.10.6 |
| 8 | Consent places | Last 30 days. | 15.10.8 |
| 9 | Time of the count | When the screen opened. | 15.10.9 |

## 15.11 Saved groups of guests

A hotel sends offers to groups such as guests from Australia or guests with 2 stays. A saved group keeps the filters of such a group under a name.

Screen or flow: Saved groups of guests

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Save current filters | Opens a name field. | 15.11.1 |
| 2 | Group name | Different for each group. | 15.11.2 |
| 3 | Guests now | Counted when the screen opens. | 15.11.4 |
| 4 | Agreed to offers | Part of the group. | 15.11.4 |
| 5 | Open button | Shows the guest list with the filters. | 15.11.3 |
| 6 | Delete button | Refused while an offer uses the group. | 15.11.6 |

## 15.12 Filters from a sentence

A user can type a sentence such as "guests from Australia with 2 stays in 2026". The AI service of section 14 changes the sentence into filters, and the user examines them before the list changes.

Screen or flow: A sentence on the guest list

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Sentence field | At most 300 characters. | 15.12.1 |
| 2 | Make filters button | Asks the AI service. | 15.12.2 |
| 3 | Filters from the sentence | The user can change each one. | 15.12.4 |
| 4 | Words with no filter | Names them. | 15.12.5 |
| 5 | Apply button | Changes the list. | 15.12.4 |

## 15.13 Loyalty levels

A level rewards a guest who comes back. Each hotel business sets its own levels.

Screen or flow: Loyalty levels

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Level name | 1 to 40 characters. | 15.13.1 |
| 2 | Rule | Stays or nights in 24 months. | 15.13.2 |
| 3 | Percent | 0 to 30. | 15.13.4 |
| 4 | Benefit text | Shown to staff and guest. | 15.13.8 |
| 5 | Guests in each level | From the last daily run. | 15.13.3 |
| 6 | Save button | Used in the next daily run. | 15.13.11 |

## 15.14 Data

#### `consents`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `guest_id` | BIGINT | no |  | points to guests | Guest. |
| `reservation_id` | BIGINT | yes |  | points to reservations | Booking. |
| `type` | VARCHAR(16) | no |  | one of: terms, marketing, house_rules | terms, marketing, house_rules or whatsapp. |
| `text_version` | VARCHAR(40) | no |  |  | Version of the words that the guest saw or heard. |
| `ip_address` | INET | yes |  |  | Network address of the guest. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |
| `source` | VARCHAR(16) | yes |  | new column | booking_page, checkin, new_booking, arrival, guide or import. |
| `property_id` | BIGINT | yes |  | new column | Hotel. |
| `recorded_by` | BIGINT | yes |  | new column | Staff member. Empty when the guest ticked. |

#### `guests`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `guest_user_id` | BIGINT | yes |  | points to guest_users | Guest account, if any. |
| `full_name` | VARCHAR(160) | no |  |  | Name of the guest. |
| `email` | VARCHAR(190) | yes |  |  | Email address, lower case for matching. |
| `whatsapp_e164` | VARCHAR(24) | yes |  |  | Phone number in international format. |
| `country_code` | CHAR(2) | yes |  |  | Country. |
| `preferred_locale` | VARCHAR(8) | no | 'en' |  | Language. |
| `avatar_r2_key` | TEXT | yes |  |  | Not used by section 15. |
| `marketing_opt_in` | BOOLEAN | no | FALSE |  | True when the guest agreed to marketing. |
| `whatsapp_opt_out_at` | TIMESTAMPTZ | yes |  |  | Time when the guest stopped marketing. |
| `status` | VARCHAR(24) | no | 'none' | one of: none, vip, do_not_book | none, vip or do_not_book. |
| `special_dates` | JSONB | no | '[]'::jsonb |  | Birthdays and anniversaries that staff typed. |
| `dietary_notes` | TEXT | yes |  |  | Food notes and allergies. |
| `preferences_json` | JSONB | no | '{}'::jsonb |  | Preferences, such as bed type. |
| `notes` | TEXT | yes |  |  | Reason for do not book. |
| `anonymized_at` | TIMESTAMPTZ | yes |  |  | Time when personal data was removed. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |
| `updated_at` | TIMESTAMPTZ | no | NOW() |  | Time of the last change. |
| `merged_into_id` | BIGINT | yes |  | new column, points to guests | Record that this one was joined into. Empty for a record in use. |
| `import_job_id` | BIGINT | yes |  | new column, points to import_jobs | Import that made the record. |
| `review_stop_at` | TIMESTAMPTZ | yes |  | new column | Time when the guest stopped review requests (16.1). |
| `birth_date` | DATE | yes |  | new column | Birth date from check-in, to find duplicate records. |
| `id_number_code` | CHAR(64) | yes |  | new column | One-way code of the ID number, to find duplicate records. |
| `email_bad_at` | TIMESTAMPTZ | yes |  | new column | Time when a receiver refused or reported the email. |
| `loyalty_level_id` | BIGINT | yes |  | new column, points to loyalty_levels | Level of the guest (15.13). |

#### `guest_remarks`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `guest_id` | BIGINT | no |  | points to guests | Guest. |
| `reservation_id` | BIGINT | yes |  |  | Booking, if the remark is about one stay. |
| `category` | VARCHAR(32) | no | 'general' | one of: general, preference, dietary, incident, vip_care, billing | general, preference, dietary, incident, vip_care or billing. |
| `stay_date` | DATE | yes |  |  | Date of the event. |
| `remark` | TEXT | no |  |  | Text. |
| `created_by` | BIGINT | yes |  | points to users | Staff member who wrote it. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |

#### `guest_matches`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `guest_a_id` | BIGINT | no |  | points to guests | First record. |
| `guest_b_id` | BIGINT | no |  | points to guests | Second record. |
| `reason` | VARCHAR(16) | no |  | one of: same_email, same_phone, same_id, same_birth_name, staff | same_email, same_phone, same_id, same_birth_name or staff. |
| `status` | VARCHAR(16) | no | 'open' | one of: open, joined, different | open, joined or different. |
| `decided_by` | BIGINT | yes |  | points to users | User. |
| `decided_at` | TIMESTAMPTZ | yes |  |  | Time. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |

#### `guest_merges`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `kept_guest_id` | BIGINT | no |  | points to guests | Record that stays. |
| `removed_guest_id` | BIGINT | no |  | points to guests | Record that was joined into it. |
| `moved_rows` | JSONB | no |  |  | Rows that moved, so that undo can return them. |
| `previous_values` | JSONB | no |  |  | Values before the join. |
| `merged_by` | BIGINT | yes |  | points to users | User. Empty for a join by the system. |
| `merged_at` | TIMESTAMPTZ | no | NOW() |  | Time. |
| `undone_by` | BIGINT | yes |  | points to users | User who undid it. |
| `undone_at` | TIMESTAMPTZ | yes |  |  | Time of the undo. |

#### `data_requests`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `guest_id` | BIGINT | no |  | points to guests | Guest. |
| `kind` | VARCHAR(16) | no |  | one of: copy, correct, delete | copy, correct or delete. |
| `detail` | VARCHAR(1000) | yes |  |  | What the guest asks for. |
| `received_at` | TIMESTAMPTZ | no | NOW() |  | Time of receipt. |
| `due_at` | TIMESTAMPTZ | no |  |  | 72 hours after receipt. |
| `identity_note` | VARCHAR(500) | yes |  |  | How staff checked the person. |
| `status` | VARCHAR(16) | no | 'open' | one of: open, done, refused | open, done or refused. |
| `answer_note` | VARCHAR(500) | yes |  |  | Answer or reason. |
| `done_by` | BIGINT | yes |  | points to users | User. |
| `done_at` | TIMESTAMPTZ | yes |  |  | Time. |

#### `guest_groups`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `name` | VARCHAR(60) | no |  |  | Name of the group. |
| `filter_json` | JSONB | no |  |  | Filters of the guest list. |
| `created_by` | BIGINT | yes |  | points to users | User who saved the group. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |

#### `loyalty_levels`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `position` | SMALLINT | no |  | `CHECK (position BETWEEN 1 AND 3)` | 1 is the lowest level. |
| `name` | VARCHAR(40) | no |  |  | Name of the level. |
| `rule_kind` | VARCHAR(8) | no |  | one of: stays, nights | stays or nights. |
| `rule_amount` | SMALLINT | no |  | `CHECK (rule_amount >= 1)` | Number in the last 24 months. |
| `percent` | SMALLINT | no | 0 | `CHECK (percent BETWEEN 0 AND 30)` | Discount of the personal voucher. |
| `benefit_text` | VARCHAR(200) | yes |  |  | Benefit that staff and guest see. |

The tables guests and guest_remarks are in the base schema. The tables guest_matches, guest_merges and data_requests are new. The columns guests.merged_into_id, guests.birth_date, guests.id_number_code and guests.email_bad_at are new. So are consents.source, consents.property_id, consents.recorded_by and reservations.contact_asked_at. The tables guest_groups and loyalty_levels are new, and so are guests.loyalty_level_id and promo_codes.guest_id.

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

#### Timed jobs

| Job | Frequency | Work |
|---|---|---|
| Loyalty levels | Each day at 04:00 hotel time | Sets the level of each guest, and makes and stops personal vouchers. |
| Duplicate search | Each day at 03:45 hotel time | Lists pairs, and joins the records with the same ID number and names that agree. |
| Data request alert | Each hour | Alerts the manager 24 hours before the due time of an open request. |
| Old guest records | Each day at 03:30 hotel time | Removes personal data after the number of months that the hotel set. |

#### Messages

| Message | Sent when | Receiver | Content |
|---|---|---|---|
| M48 Offers consent confirmation | Staff record a consent for a guest with a real email | Guest | Hotel name, the words of the consent, the date and a link that stops offers. |
| M49 Level reward | A guest who agreed to offers reaches a level | Guest | Hotel name, level name, benefit, voucher code, end date and a link that stops offers. |

## 15.16 Error messages

| Code | Condition | Message shown to staff | System action |
|---|---|---|---|
| GUEST_HAS_BOOKING | Deletion while a booking or a balance exists | This guest has an active booking or a balance. | Nothing deleted. |
| IDENTITY_NOT_RECORDED | Copy or deletion without a check note | Record how you checked the person. | Nothing done. |
| ALREADY_JOINED | The pair was joined before | These records are already joined. | No change. |
| UNDO_TOO_LATE | Undo after 30 days | This join is older than 30 days. | No change. |
| GROUP_IN_USE | Delete of a group that an offer uses | An automatic offer uses this group. Turn off the offer first. | No change. |
| AI_NO_ANSWER | The AI service does not answer a sentence | The sentence service did not answer. Use the filters. | Filters stay. |
| CONSENT_STOPPED | Staff try to agree for a guest who stopped | This guest stopped offers. Only the guest can agree again. | No change. |
| VERSION_CONFLICT | A record changed after the screen opened | One record changed. Examine the new values. | No join. |

## 15.17 Tests

The example business has 2 hotels. Ana Example has 2 completed stays and ana@example.com.
