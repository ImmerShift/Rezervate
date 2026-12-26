# Section 13 Booking sites: requests

Build only what the requirements of your build file need. Some rows belong to a later release.

## 13.10 Interfaces

#### D01 `GET /admin/booking-sites`

Returns connections, calendar links, open conflicts and reminders. Access: Staff: owner, manager, front desk. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `property_id` | query | integer | Y | Hotel of the user. |

| Output | Type | Meaning |
|---|---|---|
| `connections, calendar_links` | list | Name, way, state and last success. |
| `conflicts, reminders` | list | Room, dates, sources and action. |

- Errors: FORBIDDEN

- Reads: channel_connections, channel_listings, conflicts, block_now_reminders, units

- Writes: none

#### D02 `POST /admin/booking-sites/connections`

Tests the key and saves a connection. Access: Staff: owner, manager. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `property_id` | body | integer | Y | Hotel. |
| `external_property_id` | body | string | Y | Number on the channel service. |
| `api_key` | body | string | Y | Stored encrypted. |

| Output | Type | Meaning |
|---|---|---|
| `id` | integer | New connection. |

- Errors: KEY_REFUSED, LINK_NOT_ALLOWED, FORBIDDEN, VALIDATION_FAILED

- Reads: channel_connections

- Writes: channel_connections, activity_logs

#### D03 `GET /admin/booking-sites/connections/{id}/service-rooms`

Returns the room types and rate plans of the channel service. Access: Staff: owner, manager. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the row. |

| Output | Type | Meaning |
|---|---|---|
| `rooms, rate_plans` | list | Number and name. |

- Errors: KEY_REFUSED, FORBIDDEN

- Reads: channel_connections

- Writes: none

#### D04 `PUT /admin/booking-sites/connections/{id}/links`

Saves the links and queues a full send. Access: Staff: owner, manager. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the row. |
| `links` | body | list | Y | unit_type_id or unit_id, rate_plan_id, service numbers and markup_percent. |

| Output | Type | Meaning |
|---|---|---|
| `saved` | integer | Number of links. |

- Errors: FORBIDDEN, VALIDATION_FAILED

- Reads: channel_mappings, unit_types, units, rate_plans

- Writes: channel_mappings, channel_push_jobs, activity_logs

#### D05 `POST /admin/booking-sites/connections/{id}/full-send`

Queues a send of 500 days. Access: Staff: owner, manager. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the row. |

| Output | Type | Meaning |
|---|---|---|
| `job_id` | integer | Queued send. |

- Errors: SEND_TOO_SOON, FORBIDDEN

- Reads: channel_connections, channel_push_jobs

- Writes: channel_push_jobs, activity_logs

#### D06 `POST /webhooks/channex/{token}`

Receives a new, changed or cancelled booking. Access: Channel service, checked by signature. Limit: 300 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `token` | path | string | Y | Secret part of the address. |
| `signature` | header | string | Y | HMAC of the raw message. |
| `message` | body | object | Y | Booking version. |

| Output | Type | Meaning |
|---|---|---|
| `received` | boolean | True after the message is saved. |

- Errors: REQUEST_REFUSED, NOT_FOUND

- Reads: channel_connections, channel_mappings, units, unit_nights, rate_plans

- Writes: channel_webhook_events, reservations, reservation_items, guests, unit_nights, folio_lines, conflicts, channel_push_jobs, message_logs, staff_alerts

- The same booking version has effect one time only.

#### D07 `POST /admin/booking-sites/calendar-links`

Adds a calendar link to one room. Access: Staff: owner, manager. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `unit_id` | body | integer | Y | Room. |
| `channel` | body | string | Y | airbnb, vrbo, booking_com or other. |
| `url` | body | string | Y | https address of the calendar. |

| Output | Type | Meaning |
|---|---|---|
| `id` | integer | New link. |

- Errors: LINK_NOT_ALLOWED, LINK_ROOM_COUNT, CALENDAR_NOT_VALID, FORBIDDEN

- Reads: units, channel_listings

- Writes: channel_listings, external_events, activity_logs

#### D08 `POST /admin/booking-sites/calendar-links/{id}/sync`

Reads one link now. Access: Staff: owner, manager, front desk. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the row. |

| Output | Type | Meaning |
|---|---|---|
| `status` | string | success, drop_held or error. |
| `events` | integer | Events that were read. |

- Errors: CALENDAR_NOT_VALID, FORBIDDEN

- Reads: channel_listings, external_events, unit_nights

- Writes: channel_listings, external_events, sync_logs, conflicts

#### D09 `GET /ical/{token}.ics`

Gives the taken dates of one room. Access: Anyone with the secret address. Limit: 60 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `token` | path | string | Y | Secret part of the address. |

| Output | Type | Meaning |
|---|---|---|
| `calendar` | text | iCal file with dates and "Reserved". |

- Errors: NOT_FOUND

- Reads: channel_listings, unit_nights

- Writes: none

#### D10 `POST /admin/booking-sites/units/{id}/calendar-address`

Makes a new calendar address. Access: Staff: owner, manager. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the row. |

| Output | Type | Meaning |
|---|---|---|
| `url` | string | New address. |

- Errors: FORBIDDEN, NOT_FOUND

- Reads: channel_listings

- Writes: channel_listings, activity_logs

#### D11 `POST /admin/conflicts/{id}/resolve`

Resolves or ignores a conflict. Access: Staff: owner, manager, front desk. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the row. |
| `status` | body | string | Y | resolved or ignored. |
| `note` | body | string | Y | 1 to 500 characters. |

| Output | Type | Meaning |
|---|---|---|
| `status` | string | New state. |

- Errors: STATE_NOT_ALLOWED, FORBIDDEN, VALIDATION_FAILED

- Reads: conflicts

- Writes: conflicts, activity_logs

#### D12 `POST /admin/reminders/{id}/done`

Confirms a "block now" reminder. Access: Staff: owner, manager, front desk. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the row. |

| Output | Type | Meaning |
|---|---|---|
| `acknowledged_at` | string | Time. |

- Errors: STATE_NOT_ALLOWED, FORBIDDEN

- Reads: block_now_reminders

- Writes: block_now_reminders

#### D13 `DELETE /admin/booking-sites/connections/{id}`

Stops a connection. The history stays. Access: Staff: owner, manager. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the row. |

| Output | Type | Meaning |
|---|---|---|
| `is_active` | boolean | False. |

- Errors: FORBIDDEN, NOT_FOUND

- Reads: channel_connections

- Writes: channel_connections, channel_mappings, activity_logs

#### D14 `GET /admin/google-search`

Returns the state of Google hotel search for one hotel. Access: Staff: owner, manager. Limit: 60 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `property_id` | query | integer | Y | Hotel. |

| Output | Type | Meaning |
|---|---|---|
| `on` | boolean | Switch. |
| `state` | string | off, data_needed, waiting, live or error. |
| `missing` | list | Empty items with screen links. |
| `bookings_30d` | integer | Bookings with the tag google. |

- Errors: FORBIDDEN

- Reads: properties, reservations

- Writes: none

#### D15 `PUT /admin/google-search`

Turns Google hotel search on or off. Access: Staff: owner, manager. Limit: 10 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `property_id` | body | integer | Y | Hotel. |
| `on` | body | boolean | Y | New value. |

| Output | Type | Meaning |
|---|---|---|
| `state` | string | New state. |

- Errors: GOOGLE_DATA_MISSING, FORBIDDEN

- Reads: properties, units, unit_photos, policies

- Writes: properties, channel_push_jobs, activity_logs
