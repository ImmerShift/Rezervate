# Section 27 Booking box, web address and brand: requests

Build only what the requirements of your build file need. Some rows belong to a later release.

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

#### H19 `GET /sitemap.xml`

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

#### H20 `GET /robots.txt`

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
