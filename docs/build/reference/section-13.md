# Section 13 Booking sites: data, requests and messages

Build only what the requirements of your build file need. Some rows belong to a later release.

This section covers the connection to booking sites such as Booking.com, Agoda and Airbnb. A hotel can use 2 ways. The first way is a direct connection through a channel service. The second way is a calendar link in the iCal format.

A channel service is a company that connects one system to many booking sites. The proposed service is Channex (A-25). Rezervate does not have its own channel manager in this release.

## 13.2 Direct connection setup

Screen or flow: Add a connection

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Property number | From the channel service. | 13.2.2 |
| 2 | Access key | Hidden. | 13.2.1 |
| 3 | Test the key | Result next to the button. | 13.2.2 |
| 4 | Save | Keeps the key encrypted. | 13.2.1 |
| 5 | Note | No screen shows the key again. | 13.2.1 |
| 6 | Note | Test installations use the test server. | 13.2.10 |

Screen or flow: Links of room types and rate plans

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Connection state | Connected or stopped, with the time of the last send. | 13.1.3 |
| 2 | Room type of the hotel | One row for each room type and rate plan. | 13.2.3 |
| 3 | Room type on the service | Chosen from the list of the channel service. | 13.2.3 |
| 4 | Rate plan on the service | Chosen from the list of the channel service. | 13.2.4 |
| 5 | Price added | Percent added to the price of this link. | 13.2.7 |
| 6 | Not linked row | No data is sent for it. | 13.2.6 |
| 7 | Save button | Saves the links and sends a full set. | 13.2.8 |

## 13.5 Staff work on bookings from booking sites

Screen or flow: A booking that came from a booking site

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Site and number | Name of the site and its number. | 13.4.8 |
| 2 | Stay and price | The price of the site. | 13.4.15 |
| 3 | Money | Who collects it. | 13.4.17 |
| 4 | Card of the site | Virtual card and start date. | 13.4.20 |
| 5 | Move room | Allowed. | 13.5.1 |
| 6 | Change dates and Cancel | Not available here. | 13.5.2 |
| 7 | Note | No email, unless turned on. | 13.4.21 |

## 13.8 Google hotel search

Google can show a free link with the room price when a person searches for a hotel ([Google help](https://support.google.com/hotelprices/answer/10472393)). Rezervate sends prices to Google through the channel service ([channel guide](https://docs.channex.io/google/google-hotel-ads)). In that guide, the default link opens the booking page of the channel service, so a link to Rezervate needs a Google Hotel Center account.

Screen or flow: Google hotel search of one hotel

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Switch | On or off for this hotel. | 13.8.1 |
| 2 | Empty items | Each one with a link. | 13.8.3 |
| 3 | State | Off, data needed, waiting, live or error. | 13.8.8 |
| 4 | Note on time | The first prices can take more than 7 days. | 13.8.7 |
| 5 | Bookings from Google | Last 30 days. | 13.8.9 |

## 13.9 Data

#### `channel_connections`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `property_id` | BIGINT | no |  | points to properties | Hotel. |
| `provider` | VARCHAR(24) | no | 'channex' | one of: channex, generic_ari | Channel service. channex in this release. |
| `external_property_id` | VARCHAR(128) | no |  |  | Number of the hotel on the channel service. |
| `base_url` | VARCHAR(255) | no |  |  | Address of the channel service, test or live. |
| `api_key_enc` | TEXT | no |  |  | Access key, encrypted. |
| `webhook_secret_enc` | TEXT | no |  |  | Secret that signs incoming messages, encrypted. |
| `webhook_token` | VARCHAR(64) | no |  | unique | Secret part of the address that receives messages. |
| `is_active` | BOOLEAN | no | TRUE |  | False when the connection is stopped. |
| `last_push_at` | TIMESTAMPTZ | yes |  |  | Last successful send. |
| `last_webhook_at` | TIMESTAMPTZ | yes |  |  | Last message from the service. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |

#### `channel_mappings`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `channel_connection_id` | BIGINT | no |  | points to channel_connections | Connection. |
| `unit_id` | BIGINT | yes |  | points to units | Room, for a room that is sold alone. |
| `unit_type_id` | BIGINT | yes |  | points to unit_types | Room type, for equal rooms. |
| `rate_plan_id` | BIGINT | yes |  | points to rate_plans | Rate plan of the hotel. |
| `external_room_type_id` | VARCHAR(128) | no |  |  | Room type on the channel service. |
| `external_rate_plan_id` | VARCHAR(128) | no |  |  | Rate plan on the channel service. |
| `markup_percent` | NUMERIC(5,2) | no | 0 |  | Percent added to the price. |
| `is_active` | BOOLEAN | no | TRUE |  | False when the link is off. |

#### `channel_listings`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `unit_id` | BIGINT | no |  | points to units | Room. |
| `channel` | VARCHAR(24) | no |  | one of: airbnb, vrbo, booking_com, other | Booking site of the calendar link. |
| `external_listing_name` | VARCHAR(160) | yes |  |  | Name on the booking site. |
| `import_url_enc` | TEXT | yes |  |  | Calendar link of the site, encrypted. |
| `export_token` | VARCHAR(64) | no |  | unique | Secret part of the calendar address of the room. |
| `last_fetched_at` | TIMESTAMPTZ | yes |  |  | Last read. |
| `last_success_at` | TIMESTAMPTZ | yes |  |  | Last good read. |
| `last_event_count` | INTEGER | no | 0 |  | Future events in the last good read. |
| `consecutive_failures` | SMALLINT | no | 0 |  | Failed reads in a row. |
| `failure_alerted_at` | TIMESTAMPTZ | yes |  |  | Time of the alert. |
| `drop_hold_active` | BOOLEAN | no | FALSE |  | True while a large loss waits for staff. |
| `is_active` | BOOLEAN | no | TRUE |  | False when the link is off. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |

#### `external_events`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `channel_listing_id` | BIGINT | no |  | points to channel_listings | Calendar link. |
| `unit_id` | BIGINT | no |  | points to units | Room. |
| `uid` | VARCHAR(255) | no |  |  | Event number of the booking site. |
| `summary` | VARCHAR(255) | yes |  |  | Event title of the site. |
| `start_date` | DATE | no |  |  | First taken night. |
| `end_date` | DATE | no |  |  | Day after the last taken night. |
| `is_echo` | BOOLEAN | no | FALSE |  | True when the event is our own dates. |
| `our_state_at_first_seen` | VARCHAR(32) | no | 'free' |  | State of the dates when first read. |
| `payout_idr_override` | BIGINT | yes |  |  | Income that the owner typed, for reports. |
| `missing_since` | TIMESTAMPTZ | yes |  |  | First read without the event. |
| `removed_at` | TIMESTAMPTZ | yes |  |  | Time when the dates became free. |
| `first_seen_at` | TIMESTAMPTZ | no | NOW() |  | First read. |
| `last_seen_at` | TIMESTAMPTZ | no | NOW() |  | Last read with the event. |

#### `conflicts`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `unit_id` | BIGINT | no |  | points to units | Room. Empty for a send or connection problem. |
| `conflict_type` | VARCHAR(24) | no |  | one of: hard, soft, feed, check_listing | hard: double booking. soft: room hold. feed: link or send. check_listing: look on the site. |
| `overlap_start` | DATE | yes |  |  | First night with the problem. |
| `overlap_end` | DATE | yes |  |  | Day after the last night. |
| `reservation_id` | BIGINT | yes |  | points to reservations | Booking of the record. |
| `external_event_id` | BIGINT | yes |  | points to external_events | Calendar event, if any. |
| `details` | TEXT | no |  |  | Text for staff. |
| `status` | VARCHAR(24) | no | 'open' | one of: open, resolved, ignored | open, resolved or ignored. |
| `resolution_note` | TEXT | yes |  |  | Note of the user. |
| `resolved_by` | BIGINT | yes |  | points to users | User. |
| `resolved_at` | TIMESTAMPTZ | yes |  |  | Time. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |
| `channel_connection_id` | BIGINT | yes |  | points to channel_connections | Connection, if any. |

#### `block_now_reminders`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `unit_id` | BIGINT | no |  | points to units | Room. |
| `channel_listing_id` | BIGINT | yes |  | points to channel_listings | Calendar link. |
| `action` | VARCHAR(16) | no |  | one of: block_now, unblock_now | block_now or unblock_now. |
| `start_date` | DATE | no |  |  | First night. |
| `end_date` | DATE | no |  |  | Day after the last night. |
| `reservation_id` | BIGINT | yes |  | points to reservations | Booking of the record. |
| `acknowledged_by` | BIGINT | yes |  | points to users | User who confirmed. |
| `acknowledged_at` | TIMESTAMPTZ | yes |  |  | Time of the confirmation. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |

#### `sync_logs`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `channel_listing_id` | BIGINT | no |  | points to channel_listings | Calendar link. |
| `status` | VARCHAR(24) | no |  | one of: success, drop_held, error | success, drop_held or error. |
| `http_status` | SMALLINT | yes |  |  | Answer code of the site. |
| `events_parsed` | INTEGER | no | 0 |  | Events that were read. |
| `duration_ms` | INTEGER | no | 0 |  | Time of the read. |
| `error_message` | TEXT | yes |  |  | Error text. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |

#### `channel_push_jobs`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `channel_connection_id` | BIGINT | no |  | points to channel_connections | Connection. |
| `job_kind` | VARCHAR(24) | no |  | one of: availability, restrictions_and_rates, full_sync | availability, restrictions_and_rates or full_sync. |
| `range_start` | DATE | no |  |  | First date. |
| `range_end` | DATE | no |  |  | Day after the last date. |
| `payload` | JSONB | yes |  |  | Values that are sent. |
| `status` | VARCHAR(16) | no | 'pending' | one of: pending, processing, sent, failed | pending, processing, sent or failed. |
| `attempts` | SMALLINT | no | 0 |  | Send tries. |
| `next_attempt_at` | TIMESTAMPTZ | no | NOW() |  | Next try. |
| `last_error` | TEXT | yes |  |  | Last error. |
| `sent_at` | TIMESTAMPTZ | yes |  |  | Time of success. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |

#### `channel_webhook_events`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `channel_connection_id` | BIGINT | no |  | points to channel_connections | Connection. |
| `external_event_id` | VARCHAR(128) | no |  |  | Version number of the booking on the service. |
| `event_type` | VARCHAR(32) | no |  |  | booking_new, booking_modified or booking_cancelled. |
| `payload` | JSONB | no |  |  | Message as received, without card numbers. |
| `processing_status` | VARCHAR(24) | no | 'processed' | one of: processed, conflict_raised, ignored, failed | processed, conflict_raised, ignored or failed. |
| `reservation_id` | BIGINT | yes |  | points to reservations | Booking of the record. |
| `error_message` | TEXT | yes |  |  | Error text. |
| `received_at` | TIMESTAMPTZ | no | NOW() |  | Time of arrival. |
| `acknowledged_at` | TIMESTAMPTZ | yes |  | new column | Time when receipt was confirmed. |

The tables are in the base schema. The columns reservations.channel_name, reservations.channel_payment_collect and channel_webhook_events.acknowledged_at are new. So are properties.google_search_on and properties.google_search_state.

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

#### Calls to the channel service

| Call | Time of call | Data sent | Data kept |
|---|---|---|---|
| Availability | After a change | Room type, date range and free rooms | Task number of the answer. |
| Prices and rules | After a change | Rate plan, date range, price and rules | Task number of the answer. |
| Unconfirmed bookings | Each 5 minutes | Hotel number | Booking versions. |
| Confirm receipt | After a save | Version number | Time of the answer. |

The builder must read the current Channex documents before the work starts. The service also asks for a certification test before live use.

#### Timed jobs

| Job | Frequency | Work |
|---|---|---|
| Send changes | Each minute, and at once after a change | Sends queued dates within the limits. |
| Ask for bookings | Each 5 minutes | Asks for unconfirmed bookings. |
| Google state | Each day at 06:00 hotel time | Reads the state of each hotel with Google hotel search from the channel service. |
| Read calendar links | Each 15 minutes | Reads each link and compares the dates. |
| Full send | Each night at 02:00 hotel time | Sends a full set for each hotel that had a failed send that day. |

#### Messages

| Message | Sent when | Receiver | Content |
|---|---|---|---|
| M22 Booking site problem | A double booking, or 5 failed sends | Owner and manager | Hotel, rooms, dates, booking site, what failed and a link to the screen. |

## 13.11 Error messages

| Code | Condition | Message shown to staff | System action |
|---|---|---|---|
| KEY_REFUSED | The channel service refuses the key | The service does not accept this key. | Not saved. |
| LINK_NOT_ALLOWED | The calendar link is not https or not an approved site | Use a link from an approved booking site. | Not saved. |
| CALENDAR_NOT_VALID | The address gives no calendar | This address does not give a calendar. | Not saved. |
| LINK_ROOM_COUNT | A Booking.com link for a room type with 2 or more rooms | Booking.com allows this link only for a type with 1 room. | Not saved. \| |
| CHANGE_ON_SITE | Staff try to change dates or cancel a booking of a site | Make this change on the booking site. | Refused. |
| GOOGLE_DATA_MISSING | Turn on with empty hotel data | Fill the listed items first. | Stays off. |
| SEND_TOO_SOON | A second full send within 24 hours | Wait until the time shown. | Not started. |

## 13.12 Tests

The example hotel has rooms GV1, GV2 and GV3 of one type, linked to one booking site connection.
