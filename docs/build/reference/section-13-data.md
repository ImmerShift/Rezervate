# Section 13 Booking sites: tables

Build only what the requirements of your build file need. Some rows belong to a later release.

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
