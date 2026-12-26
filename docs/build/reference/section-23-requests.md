# Section 23 Messages by email and WhatsApp: requests

Build only what the requirements of your build file need. Some rows belong to a later release.

## 23.11 Interfaces

#### F01 `GET /admin/messages`

Returns each message with its texts, ways and state. Access: Staff: owner, manager. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `property_id` | query | integer | Y | Hotel. |

| Output | Type | Meaning |
|---|---|---|
| `messages` | list | Code, texts, on or off, time and approval state. |

- Errors: FORBIDDEN

- Reads: message_templates, whatsapp_templates, automation_workflows

- Writes: none

#### F02 `PUT /admin/messages/{code}`

Saves the text and settings of one message. Access: Staff: owner, manager. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `code` | path | string | Y | Message code. |
| `channel` | body | string | Y | email or whatsapp. |
| `locale` | body | string | Y | en or id. |
| `subject, text` | body | string | N | Only listed fields. |
| `is_on` | body | boolean | N | Automatic message on or off. |
| `send_time` | body | string | N | HH:MM. |

| Output | Type | Meaning |
|---|---|---|
| `saved` | boolean | True. |

- Errors: FIELD_UNKNOWN, FIELD_REQUIRED, FORBIDDEN, VALIDATION_FAILED

- Reads: message_templates, automation_workflows

- Writes: message_templates, automation_workflows, activity_logs

#### F03 `POST /admin/messages/{code}/test`

Sends a test with sample data to the signed in user. Access: Staff: owner, manager. Limit: 5 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `code` | path | string | Y | Message code. |
| `channel, locale` | body | string | Y | Way and language. |

| Output | Type | Meaning |
|---|---|---|
| `sent_to` | string | Address or number of the user. |

- Errors: TEMPLATE_NOT_APPROVED, FORBIDDEN

- Reads: message_templates, users

- Writes: message_logs

#### F04 `DELETE /admin/messages/{code}/text`

Returns one text to the standard text. Access: Staff: owner, manager. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `code` | path | string | Y | Message code. |
| `channel, locale` | query | string | Y | Way and language. |

| Output | Type | Meaning |
|---|---|---|
| `text` | string | Standard text. |

- Errors: FORBIDDEN, NOT_FOUND

- Reads: message_templates

- Writes: message_templates, activity_logs

#### F05 `POST /admin/bookings/{id}/messages/{log_id}/again`

Sends one message of a booking again. Access: Staff: owner, manager, front desk. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the booking. |
| `log_id` | path | integer | Y | Message record. |

| Output | Type | Meaning |
|---|---|---|
| `status` | string | queued. |

- Errors: FORBIDDEN, NOT_FOUND

- Reads: message_logs

- Writes: message_logs, activity_logs

#### F06 `POST /admin/broadcasts/preview`

Returns how many guests a marketing message reaches. Access: Staff: owner, manager. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `property_id` | body | integer | Y | Hotel. |
| `way` | body | string | Y | email, whatsapp or email_first. |
| `template_id` | body | integer | N | Approved template. Necessary for WhatsApp. |
| `email` | body | object | N | Subject, text, picture and link in English and Indonesian. Necessary for email. |
| `segment` | body | object | Y | Rules of section 15. |

| Output | Type | Meaning |
|---|---|---|
| `send_to, left_out` | integer | Counts. |
| `by_email, by_whatsapp` | integer | Counts for each way. |

- Errors: FORBIDDEN, VALIDATION_FAILED

- Reads: guests, reservations, whatsapp_templates

- Writes: none

#### F07 `POST /admin/broadcasts`

Starts a marketing send. Access: Staff: owner, manager. Limit: 5 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `property_id` | body | integer | Y | Hotel. |
| `way` | body | string | Y | As F06. |
| `template_id` | body | integer | N | As F06. |
| `email` | body | object | N | As F06. |
| `segment` | body | object | Y | As F06. |
| `confirmed_count` | body | integer | Y | Number that the screen showed. |

| Output | Type | Meaning |
|---|---|---|
| `campaign_id` | integer | New send. |

- Errors: TEMPLATE_NOT_APPROVED, NO_CONSENT, VERSION_CONFLICT, STATE_NOT_ALLOWED, FORBIDDEN

- Reads: guests, reservations, whatsapp_templates

- Writes: broadcast_campaigns, broadcast_recipients, activity_logs

- A send of the same text and group that runs already makes the answer STATE_NOT_ALLOWED.

#### F10 `POST /admin/broadcasts/{id}/stop`

Stops a marketing send that is in progress. Access: Staff: owner, manager. Limit: 10 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the send. |

| Output | Type | Meaning |
|---|---|---|
| `status` | string | cancelled. |
| `sent` | integer | Number of messages already sent. |

- Errors: NOT_FOUND, STATE_NOT_ALLOWED, FORBIDDEN

- Reads: broadcast_campaigns

- Writes: broadcast_campaigns, broadcast_recipients, activity_logs

- Messages that already went stay sent.

#### F08 `POST /webhooks/message-status/{token}`

Receives sent, delivered, read and failed states. Access: WhatsApp and email providers, checked by signature. Limit: 300 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `token` | path | string | Y | Secret part of the address. |
| `signature` | header | string | Y | Signature of the provider. |
| `states` | body | list | Y | Provider number and state: sent, delivered, read, failed, refused or reported. |

| Output | Type | Meaning |
|---|---|---|
| `received` | boolean | True. |

- Errors: REQUEST_REFUSED, NOT_FOUND

- Reads: message_logs, broadcast_recipients

- Writes: message_logs, broadcast_recipients, broadcast_campaigns, guests

#### F09 `POST /messages/stop/{token}`

Stops marketing messages for this guest. Access: Public link in a marketing message. Limit: 30 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `token` | path | string | Y | Secret part of the address. |

| Output | Type | Meaning |
|---|---|---|
| `stopped` | boolean | True. |

- Errors: NOT_FOUND

- Reads: guests

- Writes: guests, activity_logs

- Mail programs send the one-click stop to this request.

#### F11 `POST /admin/broadcasts/test-email`

Sends a test email offer to the signed-in user. Access: Staff: owner, manager. Limit: 5 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `property_id` | body | integer | Y | Hotel. |
| `email` | body | object | Y | As F06. |

| Output | Type | Meaning |
|---|---|---|
| `sent` | boolean | True. |

- Errors: FORBIDDEN, VALIDATION_FAILED

- Reads: properties, users

- Writes: message_logs

- The message goes only to the email of the signed-in user.

#### F12 `GET /admin/offers/automatic`

Returns the automatic offers, the limit and the numbers of the last 30 days. Access: Staff: owner, manager. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `property_id` | query | integer | Y | Hotel. |

| Output | Type | Meaning |
|---|---|---|
| `offers` | list | Type, state, days or months, texts, group and numbers. |
| `cap_30d` | integer | Limit for each guest. |

- Errors: FORBIDDEN

- Reads: automation_workflows, automation_enrollments, properties

- Writes: none

#### F13 `PUT /admin/offers/automatic`

Saves the automatic offers and the limit. Access: Staff: owner, manager. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `property_id` | body | integer | Y | Hotel. |
| `offers` | body | list | Y | Type, on or off, days 0 to 30 or months 3 to 24, texts and group. |
| `cap_30d` | body | integer | Y | 1 to 4. |

| Output | Type | Meaning |
|---|---|---|
| `saved` | boolean | True. |

- Errors: TEMPLATE_NOT_APPROVED, VALIDATION_FAILED, FORBIDDEN

- Reads: automation_workflows, whatsapp_templates, guest_groups

- Writes: automation_workflows, properties, activity_logs
