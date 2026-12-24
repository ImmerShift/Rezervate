# Section 27 Booking box, web address and brand: data, requests and messages

Build only what the requirements of your build file need. Some rows belong to a later release.

A hotel can sell rooms from its own website. This section covers links to the booking pages, the booking box, the web address of the hotel and measurement of booking steps. Logo, color and font are in 7.5. Email senders are in 23.3.

## 27.3 Own web address

Section 7.5 lets a business use its own address and refuses an address that is in use. This part gives the steps.

Screen or flow: Web address of the hotel

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Standard address | Works from the first day. | 27.1.1 |
| 2 | Own address | A name at the domain of the hotel. | 27.3.4 |
| 3 | DNS record | Type, name and value. | 27.3.1 |
| 4 | State | Waiting, active or failed. | 27.3.2 |
| 5 | Look now | Looks at once. | 27.3.2 |
| 6 | Note | Old private links keep working. | 27.3.6 |

## 27.5 Measurement of booking steps

The report of booking steps in 3.7 stays the main record. A business can also send the steps to its own measurement tools.

Screen or flow: Measurement IDs

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Google Analytics ID | Format G- and 8 to 12 characters. | 27.5.1 |
| 2 | Meta pixel ID | Digits. | 27.5.1 |
| 3 | Save | Owner only. | 27.5.1 |
| 4 | Note | Loads after permission only. | 27.5.2 |
| 5 | Note | No own script. | 27.5.6 |

Screen or flow: The guest chooses about measurement

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Message | Says what the choice is. | 27.5.2 |
| 2 | Permit | The tools load. | 27.5.3 |
| 3 | Refuse | The same size as Permit. | 27.5.7 |
| 4 | Data link | The privacy notice and the choice again. | 27.5.8 |

## 27.7 More languages

The guest pages start in English and Indonesian. A hotel can add more languages for its guests.

Screen or flow: Languages of one hotel

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Language list | Added languages and their state. | 27.7.1 |
| 2 | System texts | Shows to guests at 100 percent. | 27.7.2 |
| 3 | Hotel texts | Each room, rule and extra. | 27.7.4 |
| 4 | Draft button | Asks the AI service. | 27.7.4 |
| 5 | Approve button | Shows the text to guests. | 27.7.5 |
| 6 | Add language | From the list. | 27.7.1 |

## 27.8 Data

| Table | New column | Meaning |
|---|---|---|
| accounts | domain_state | State of the own address: waiting, active or failed |
| accounts | domain_checked_at | Last check of the record |
| accounts | meta_pixel_id | Measurement ID of the business |
| properties | extra_languages | Added guest languages |
| hotel_texts | all columns | Hotel texts in added languages, with approval |

The other data is already in accounts and reservations. The source values are in reservations.source_tags.

#### `hotel_texts`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `property_id` | BIGINT | no |  | points to properties | Hotel. |
| `source_table` | VARCHAR(40) | no |  |  | Table of the original text. |
| `source_id` | BIGINT | no |  |  | Row of the original text. |
| `field` | VARCHAR(40) | no |  |  | Column of the original text. |
| `locale` | VARCHAR(8) | no |  |  | Language code. |
| `body` | TEXT | no |  |  | Text in the added language. |
| `ai_draft` | BOOLEAN | no | FALSE |  | True if the AI service wrote the draft. |
| `approved_by` | BIGINT | yes |  | points to users | User who approved the text. |
| `approved_at` | TIMESTAMPTZ | yes |  |  | Time of approval. Guests see only approved texts. |

## 27.9 Interfaces

#### R01 `GET /box/{business}`

Returns the booking box for a hotel website. Access: Anyone. Limit: 120 each minute for one address.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `business` | path | string | Y | Short name of the business. |
| `hotel` | query | string | N | Short name of the hotel. |
| `lang` | query | string | N | Language of the hotel page. |

| Output | Type | Meaning |
|---|---|---|
| `page` | html | The box. |

- Errors: NOT_FOUND

- Reads: accounts, properties

- Writes: none

#### R02 `GET /admin/web-address`

Returns the standard address, the own address, the record to add and the state. Access: Staff: owner. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `none` |  |  |  | No fields. |

| Output | Type | Meaning |
|---|---|---|
| `standard` | string | Address. |
| `own` | string | Address, if set. |
| `record` | string | DNS record. |
| `state` | string | waiting, active or failed. |

- Errors: FORBIDDEN

- Reads: accounts

- Writes: none

#### R03 `POST /admin/web-address/check`

Checks the record at once. Access: Staff: owner. Limit: 6 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `none` |  |  |  | No fields. |

| Output | Type | Meaning |
|---|---|---|
| `status` | string | New state. |

- Errors: DNS_NOT_FOUND, CERTIFICATE_FAILED, FORBIDDEN

- Reads: accounts

- Writes: accounts

#### R04 `PUT /admin/measurement`

Saves the Meta pixel ID. The Google ID is in the settings request B35. Access: Staff: owner. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `meta_pixel_id` | body | string | N | 10 to 20 digits. Empty removes it. |

| Output | Type | Meaning |
|---|---|---|
| `status` | string | New state. |

- Errors: PIXEL_ID_INVALID, FORBIDDEN

- Reads: accounts

- Writes: accounts, activity_logs

#### R05 `GET /admin/languages`

Returns the languages of one hotel and their progress. Access: Staff: owner, manager. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `property_id` | query | integer | Y | Hotel of the user. |

| Output | Type | Meaning |
|---|---|---|
| `languages` | list | Code, system text part, hotel text part and if guests see it. |
| `texts` | list | Hotel texts with draft and approval state. |

- Errors: FORBIDDEN

- Reads: properties, hotel_texts

- Writes: none

#### R06 `PUT /admin/languages`

Adds or removes a language. Access: Staff: owner, manager. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `property_id` | query | integer | Y | Hotel of the user. |
| `languages` | body | list | Y | Codes from the language list. |

| Output | Type | Meaning |
|---|---|---|
| `status` | string | New state. |

- Errors: VALIDATION_FAILED, FORBIDDEN

- Reads: properties

- Writes: properties, activity_logs

#### R07 `PUT /admin/languages/texts`

Saves or approves hotel texts. Access: Staff: owner, manager. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `property_id` | query | integer | Y | Hotel of the user. |
| `texts` | body | list | Y | Table, row, field, language, text and approve. |

| Output | Type | Meaning |
|---|---|---|
| `status` | string | New state. |

- Errors: VALIDATION_FAILED, FORBIDDEN

- Reads: hotel_texts

- Writes: hotel_texts, activity_logs

#### R08 `POST /admin/languages/draft`

Asks the AI service for drafts of hotel texts. Access: Staff: owner, manager. Limit: 10 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `property_id` | query | integer | Y | Hotel of the user. |
| `language` | body | string | Y | Code. |
| `texts` | body | list | Y | Rows to draft. |

| Output | Type | Meaning |
|---|---|---|
| `drafts` | list | Text for each row. |

- Errors: AI_NO_ANSWER, VALIDATION_FAILED, FORBIDDEN

- Reads: units, house_rules, addons

- Writes: hotel_texts, ai_token_usage_ledger

- A draft does not show to guests before approval.

#### H09 `GET /sitemap.xml`

Returns the sitemap of one hotel web address. Access: Anyone. Limit: 60 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `none` |  |  |  | No fields. |

| Output | Type | Meaning |
|---|---|---|
| `urls` | xml | Hotel and room pages in each language. |

- Errors: NOT_FOUND

- Reads: accounts, properties, unit_types, units

- Writes: none

- Rules 27.1.11 and 27.1.18.

#### H10 `GET /robots.txt`

Tells search engines which pages they can read. Access: Anyone. Limit: 60 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `none` |  |  |  | No fields. |

| Output | Type | Meaning |
|---|---|---|
| `text` | text | Permit and refuse lines, and the sitemap address. |

- Errors: NOT_FOUND

- Reads: accounts

- Writes: none

- Rule 27.1.12.

#### Timed jobs

| Job | Frequency | Work |
|---|---|---|
| Web address check | Each 10 minutes | Checks records and certificates of own addresses. |

#### Messages

| Message | Sent when | Receiver | Content |
|---|---|---|---|
| M38 Web address problem | An own address or its certificate fails | Each owner | The address, what failed, the record to add and the standard address. |

## 27.10 Error messages

| Code | Condition | Message shown to staff | System action |
|---|---|---|---|
| DNS_NOT_FOUND | The record is not there | We cannot find the record yet. A DNS change can take some hours. | State waiting. |
| CERTIFICATE_FAILED | No certificate for a correct record | The certificate failed. We try again. | State failed, owner alert. |
| PIXEL_ID_INVALID | A wrong measurement ID | This ID is not correct. | No change. |

## 27.11 Tests

The example business has the hotel website examplevillas.com.
