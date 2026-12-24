# Section 23 Messages by email and WhatsApp: data, requests and messages

Build only what the requirements of your build file need. Some rows belong to a later release.

This section covers every message that the system sends. Earlier sections name each message with a code. This section gives the rules for sending, text, consent and records.

## 23.1 Message list

"Both" means email, and also WhatsApp when the guest agreed to WhatsApp messages.

| Code | Message | Way | Receiver | Section |
|---|---|---|---|---|
| M01 | Booking confirmed | Both | Guest | 3 |
| M02 | Payment link | Both | Guest | 3 |
| M03 | Payment received | Both | Guest | 4 |
| M04 | Booking cancelled | Both | Guest and hotel | 4 |
| M05 | Refund sent | Both | Guest | 4 |
| M06 | Request answer | Both | Guest | 4 |
| M07 | Guest request | Email and screen alert | Owner, manager, front desk | 4 |
| M08 | Room needed | Email and screen alert | Owner, manager | 3 |
| M09 | Amount is different | Email and screen alert | Owner, manager, accountant | 3 |
| M10 | Sign in code | Email | Guest | 4 |
| M11 | Staff code | Email | Staff member | 26 |
| M12 | New password | Email | Staff member | 26 |
| M13 | Keys changed | Email | Each owner | 7 |
| M14 | Invitation | Email | New staff member | 26 |
| M15 | Balance reminder | Both | Guest | 4 |
| M16 | Check-in invitation | Both | Guest | 5 |
| M17 | New booking | Email and screen alert, and phone alert or WhatsApp if on | Owner, manager, front desk | 3 |
| M18 | Room released | Email | Guest | 3 |
| M19 | Your cart | Email | Guest | 3 |
| M20 | Booking changed | Both | Guest | 9 |
| M21 | Payment request | Email | Payer | 11 |
| M22 | Booking site problem | Email and screen alert | Owner, manager | 13 |
| M23 | Chat needs a person | Screen alert and sound | Front desk | 14 |
| M24 | Chat limit near | Email | Owner | 14 |
| M25 | Welcome after check-in | WhatsApp, or email | Guest | 23 |
| M26 | Bill before departure | Both | Guest | 23 |
| M27 | Review request | Both | Guest | 16 |
| M28 | Chat follow-up | Email or the chat channel | Guest | 14 |
| M29 | Daily summary | Email | Owner | 17 |
| M30 | Offer | Both | Client | 18 |
| M31 | Room list | Both | Group organizer | 18 |
| M32 | Statement | Email | Room owner | 19 |
| M33 | Support access request | Email and screen alert | Hotel owner | 22 |
| M34 | Group payment | Both | Group organizer | 18 |
| M35 | Data failure notice | Email and screen alert | Hotel owner | 24 |
| M36 | System alert | Email and WhatsApp | Rezervate team | 25 |
| M37 | Service failure | Email and WhatsApp | Hotel owner | 25 |
| M38 | Web address problem | Email | Hotel owner | 27 |
| M39 | Invoice | Email | Company or agent | 28 |
| M40 | Invoice reminder | Email | Company or agent | 28 |
| M41 | Day list | Email | Manager | 30 |
| M42 | Fault for you | Email | Staff member | 31 |
| M43 | Item found | Email and WhatsApp | Guest | 31 |
| M44 | Weekly summary | Email | Owner and manager | 32 |
| M45 | Bill by email | Email | Guest or company | 11 |
| M46 | Account change | Email | Staff member | 26 |
| M47 | Account deletion notice | Email | Each owner | 22 |
| M48 | Offers consent confirmation | Email | Guest | 15 |
| M49 | Level reward | Email | Guest | 15 |
| M50 | Automatic offer | Both | Guest | 23 |

## 23.6 Automatic stay messages

| Message | Time of sending | Condition |
|---|---|---|
| M16 Check-in invitation | 3 days before arrival, at 09:00 | Confirmed, no check-in yet |
| M25 Welcome after check-in | 20 minutes after check-in | Guest in house |
| M26 Bill before departure | The evening before departure, at 19:00 | Guest in house |
| M27 Review request | The day after departure, at 11:00 | Stay completed (16.1) |

## 23.7 Marketing messages to many guests

A marketing message can go by email, by WhatsApp or by both. Gmail asks senders of many messages for a one-click stop and a spam rate below 0.3% ([sender rules](https://support.google.com/mail/answer/81126)).

Screen or flow: An offer email on a phone

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Sender | The hotel name. Replies go to the hotel. | 23.7.14 |
| 2 | Subject | Typed by the user. | 23.7.12 |
| 3 | Picture and text | In the language of the guest. | 23.7.13 |
| 4 | Link | Counts the press and the booking. | 23.7.19 |
| 5 | Hotel address | Full address of the hotel. | 23.7.14 |
| 6 | Stop link | No sign in. | 23.7.15 |

Screen or flow: Send a marketing message

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Way | Email, WhatsApp or email first. | 23.7.10 |
| 2 | Group of guests | A saved group or filters of section 15. | 23.7.1 |
| 3 | WhatsApp text | Only texts that Meta approved. | 23.4.5 |
| 4 | Email subject and text | In English and Indonesian. | 23.7.12 |
| 5 | Preview | The text with sample data. | 23.4.3 |
| 6 | Counts | Guests by each way, and guests left out. | 23.7.2 |
| 7 | Send test email | Goes to the user only. | 23.7.17 |
| 8 | Send button | Shows the number and needs a press to start. | 23.7.3 |
| 9 | Stop the send | Stops the rest of the send. | 23.7.9 |

## 23.8 Automatic offers

An automatic offer goes to a guest at a set time, with no manual send.

Screen or flow: Automatic offers

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Birthday offer | On or off, and days before. | 23.8.6 |
| 2 | Come back offer | On or off, and months after the stay. | 23.8.7 |
| 3 | Book direct offer | On or off. | 23.8.8 |
| 4 | Text of each offer | Same rules as a marketing send. | 23.8.12 |
| 5 | Limit for each guest | Offers in 30 days. | 23.8.10 |
| 6 | Numbers | Last 30 days. | 23.8.14 |
| 7 | Saved group | Optional. Limits an offer to a group. | 15.11.5 |

## 23.10 Data

#### `message_templates`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `scope_key` | VARCHAR(32) | no | 'account' |  | Business, or one hotel. |
| `event_key` | VARCHAR(48) | no |  |  | Message code. |
| `channel` | VARCHAR(16) | no |  | one of: email, whatsapp | email or whatsapp. |
| `locale` | VARCHAR(8) | no | 'en' |  | en or id. |
| `subject` | VARCHAR(200) | yes |  |  | Email subject. |
| `body_template` | TEXT | no |  |  | Text with listed fields. |
| `is_active` | BOOLEAN | no | TRUE |  | False when the message is off. |

#### `message_logs`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `reservation_id` | BIGINT | yes |  | points to reservations | Booking of the record. |
| `channel` | VARCHAR(24) | no |  |  | email or whatsapp. |
| `recipient` | VARCHAR(190) | no |  |  | Email address or phone number. |
| `template_key` | VARCHAR(64) | yes |  |  | Message code. |
| `status` | VARCHAR(24) | no |  |  | queued, sent, delivered, read or failed. |
| `provider_message_id` | VARCHAR(160) | yes |  |  | Number of the provider. |
| `error_message` | TEXT | yes |  |  | Last error. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |
| `payload` | JSONB | yes |  | new column | Values that fill the message, removed after 30 days. |
| `attempts` | SMALLINT | no | 0 | new column | Send tries. |
| `next_attempt_at` | TIMESTAMPTZ | yes |  | new column | Next try. |
| `sent_at` | TIMESTAMPTZ | yes |  | new column | Time of sending. |
| `send_key` | VARCHAR(160) | yes |  | new column, unique in a business | Event, message and way. It stops a second send. |

#### `whatsapp_templates`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `meta_template_id` | VARCHAR(128) | yes |  |  | Number at Meta. |
| `name` | VARCHAR(128) | no |  |  | Template name. |
| `category` | VARCHAR(24) | no |  | one of: utility, marketing, authentication | utility, marketing or authentication. |
| `language` | VARCHAR(16) | no | 'en' |  | Language. |
| `status` | VARCHAR(24) | no | 'pending' | one of: approved, pending, rejected, paused | approved, pending, rejected or paused. |
| `header_media_type` | VARCHAR(16) | no | 'none' | one of: none, image, video, document | none, image, video or document. |
| `components_json` | JSONB | no |  |  | Text, fields and buttons. |
| `last_synced_at` | TIMESTAMPTZ | yes |  |  | Last check with Meta. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |

#### `automation_workflows`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `property_id` | BIGINT | yes |  | points to properties | Hotel. |
| `name` | VARCHAR(160) | no |  |  | Name of the automatic message. |
| `trigger_event` | VARCHAR(40) | no |  | `CHECK (trigger_event IN ('hold_abandoned','booking_confirmed','pre_arrival_t7','pre_arrival_t3','pre_arrival_t2','checked_in_welcome','daily_breakfast_cutoff','pre_checkout_folio','post_checkout_review','birthday','winback','book_direct'))` | Event that starts it. |
| `delay_minutes` | INTEGER | no | 0 |  | Delay after the event. |
| `conditions_json` | JSONB | no | '{}'::jsonb |  | Conditions and the time of day. |
| `channel_priority` | TEXT[] | no | ARRAY |  | Order of the ways. |
| `whatsapp_template_id` | BIGINT | yes |  | points to whatsapp_templates | WhatsApp template. |
| `email_template_id` | BIGINT | yes |  | points to message_templates | Email text. |
| `respect_quiet_hours` | BOOLEAN | no | TRUE |  | True holds it at night. |
| `is_active` | BOOLEAN | no | TRUE |  | False when off. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |
| `guest_group_id` | BIGINT | yes |  | new column, points to guest_groups | Saved group that limits the offer (15.11). |

#### `automation_enrollments`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `workflow_id` | BIGINT | no |  | points to automation_workflows | Automatic message. |
| `reservation_id` | BIGINT | yes |  | points to reservations | Booking of the record. |
| `trigger_date` | DATE | no |  |  | Date, so that one day gives one message. |
| `scheduled_send_at` | TIMESTAMPTZ | no |  |  | Planned time. |
| `status` | VARCHAR(24) | no | 'scheduled' | one of: scheduled, sent, skipped_condition, failed, cancelled | scheduled, sent, skipped_condition, failed or cancelled. |
| `channel_used` | VARCHAR(24) | yes |  |  | Way that was used. |
| `completed_at` | TIMESTAMPTZ | yes |  |  | Time of the end. |
| `guest_id` | BIGINT | yes |  | new column, points to guests | Guest. |
| `clicked_at` | TIMESTAMPTZ | yes |  | new column | Time when the guest pressed the link. |
| `attributed_reservation_id` | BIGINT | yes |  | new column, points to reservations | Booking that came from the message. |
| `skip_reason` | VARCHAR(32) | yes |  | new column | Why no message went, for example "limit". |

#### `broadcast_campaigns`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `property_id` | BIGINT | yes |  | points to properties | Hotel. |
| `name` | VARCHAR(160) | no |  |  | Name of the send. |
| `whatsapp_template_id` | BIGINT | yes |  | points to whatsapp_templates | Approved template. |
| `segment_filter_json` | JSONB | no | '{}'::jsonb |  | Rules that choose guests. |
| `prefilled_promo_code` | VARCHAR(40) | yes |  |  | Voucher in the link. |
| `utm_campaign` | VARCHAR(80) | no |  |  | Name in the link, to count bookings. |
| `status` | VARCHAR(24) | no | 'draft' | one of: draft, scheduled, sending, completed, cancelled | draft, scheduled, sending, completed or cancelled. |
| `scheduled_at` | TIMESTAMPTZ | yes |  |  | Planned time. |
| `recipients_total` | INTEGER | no | 0 |  | Guests chosen. |
| `sent_count` | INTEGER | no | 0 |  | Sent. |
| `delivered_count` | INTEGER | no | 0 |  | Delivered. |
| `read_count` | INTEGER | no | 0 |  | Read. |
| `attributed_bookings_count` | INTEGER | no | 0 |  | Bookings from the link. |
| `attributed_revenue_idr` | BIGINT | no | 0 |  | Income of those bookings. |
| `created_by` | BIGINT | yes |  | points to users | User. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |
| `channel` | VARCHAR(16) | no | 'whatsapp' | new column | Way of the send: whatsapp, email or email_first. |
| `email_content` | JSONB | yes |  | new column | Subject, text, picture and link in two languages. |

#### `broadcast_recipients`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `campaign_id` | BIGINT | no |  | points to broadcast_campaigns | Send. |
| `guest_id` | BIGINT | no |  | points to guests | Guest. |
| `whatsapp_e164` | VARCHAR(24) | yes |  |  | Phone number. |
| `status` | VARCHAR(24) | no | 'queued' | `CHECK (status IN ('queued','sent','delivered','read','failed','opted_out_skipped','refused','reported'))` | queued, sent, delivered, read, failed, opted_out_skipped, refused or reported. |
| `provider_message_id` | VARCHAR(160) | yes |  |  | Number of the provider. |
| `clicked_at` | TIMESTAMPTZ | yes |  |  | Time of the first press on the link. |
| `attributed_reservation_id` | BIGINT | yes |  | points to reservations | Booking from the link. |
| `email` | VARCHAR(190) | yes |  | new column | Address of an email offer. |
| `channel` | VARCHAR(8) | no | 'whatsapp' | new column | whatsapp or email. |

The tables are in the base schema. The column message_logs.send_key is new, and consents takes the type "whatsapp". The columns automation_enrollments.guest_id, clicked_at, attributed_reservation_id and skip_reason, automation_workflows.guest_group_id and properties.offer_cap_30d are new. The system uses send_key to send each message one time only.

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

The service that sends email is not chosen (A-39). WhatsApp uses the Meta Cloud API.

#### Timed jobs

| Job | Frequency | Work |
|---|---|---|
| Send queue | Each 10 seconds | Sends queued messages and retries. |
| Stay messages | Each 5 minutes | Queues M25, M26 and M27 when due. |
| Automatic offers | Each day at 10:00 hotel time | Queues the offers that are due that day. |
| Old records | Each day at 03:00 hotel time | Deletes message records older than 24 months. |

#### Messages

| Message | Sent when | Receiver | Content |
|---|---|---|---|
| M25 Welcome after check-in | 20 minutes after check-in | Guest | Hotel name, a welcome and the guide link. It has no Wi-Fi or door data. |
| M26 Bill before departure | 19:00 on the evening before departure | Guest | Departure date and time, balance and the link to the bill. |
| M50 Automatic offer | An automatic offer is due | Guest | Hotel name, the offer text, a link and a link that stops offers. |

## 23.12 Error messages

| Code | Condition | Message shown to staff | System action |
|---|---|---|---|
| FIELD_UNKNOWN | A text uses a field that is not listed | This field does not exist. | Not saved. |
| FIELD_REQUIRED | A required field is removed | Keep the field in the text. | Not saved. |
| TEMPLATE_NOT_APPROVED | A WhatsApp send with an unapproved template | Wait for the approval of Meta. | Sent by email. |
| NO_CONSENT | A marketing send with no receiver who agreed | No guest in this group agreed to marketing. | Not sent. |

## 23.14 Tests

The example guest booked 12 to 14 March, gave a WhatsApp number and agreed to booking messages.
