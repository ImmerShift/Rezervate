# Section 23 Messages by email and WhatsApp: tables

Build only what the requirements of your build file need. Some rows belong to a later release.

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
