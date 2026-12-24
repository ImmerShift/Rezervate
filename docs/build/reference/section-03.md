# Section 3 Web booking engine: data, requests and messages

Build only what the requirements of your build file need. Some rows belong to a later release.

## 3.9 Data

Each table with hotel data has an account_id column and forced row level security. One hotel cannot read the data of a different hotel.

| Step | Tables read | Tables written |
|---|---|---|
| Search and room pages | rooms, rates, date rules, night rows, vouchers | search_logs |
| Cart | the same, and extras | booking_step_events |
| Pay | the same, and the cancel rule | idempotency_keys, guests, reservations, reservation_items, reservation_addons, payment_schedules, unit_nights, promo_codes, reference_numbers, consents, payments |
| Payment message | payments, reservations | payments, reservations, unit_nights, payment_schedules, folio_lines, receipt_numbers, message_logs, staff_alerts |
| Release of the room | reservations | reservations, unit_nights, payment_schedules, payments, promo_codes, message_logs |

#### `guests`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `guest_user_id` | BIGINT | yes |  | points to guest_users | Not used by section 3. |
| `full_name` | VARCHAR(160) | no |  |  | Name of the guest. |
| `email` | VARCHAR(190) | yes |  |  | Email address. With the phone number, it identifies a guest who booked before. |
| `whatsapp_e164` | VARCHAR(24) | yes |  |  | Phone number in international format. |
| `country_code` | CHAR(2) | yes |  |  | Country of 2 letters. |
| `preferred_locale` | VARCHAR(8) | no | 'en' |  | "en" or "id". |
| `avatar_r2_key` | TEXT | yes |  |  | Not used by section 3. |
| `marketing_opt_in` | BOOLEAN | no | FALSE |  | True only if the guest selected the offers box. |
| `whatsapp_opt_out_at` | TIMESTAMPTZ | yes |  |  | Not used by section 3. |
| `status` | VARCHAR(24) | no | 'none' | one of: none, vip, do_not_book | none, vip or do_not_book. |
| `special_dates` | JSONB | no | '[]'::jsonb |  | Not used by section 3. |
| `dietary_notes` | TEXT | yes |  |  | Not used by section 3. |
| `preferences_json` | JSONB | no | '{}'::jsonb |  | Not used by section 3. |
| `notes` | TEXT | yes |  |  | Reason for do_not_book. |
| `anonymized_at` | TIMESTAMPTZ | yes |  |  | Time when the system removed the personal data. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |
| `updated_at` | TIMESTAMPTZ | no | NOW() |  | Time of the last change. |
| `merged_into_id` | BIGINT | yes |  | new column, points to guests | Record that this one was joined into. Empty for a record in use. |
| `import_job_id` | BIGINT | yes |  | new column, points to import_jobs | Import that made the record. |
| `review_stop_at` | TIMESTAMPTZ | yes |  | new column | Not used by section 3. |
| `birth_date` | DATE | yes |  | new column | Not used by section 3. |
| `id_number_code` | CHAR(64) | yes |  | new column | Not used by section 3. |
| `email_bad_at` | TIMESTAMPTZ | yes |  | new column | Not used by section 3. |
| `loyalty_level_id` | BIGINT | yes |  | new column, points to loyalty_levels | Level of the guest (15.13). |

#### `reservations`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `property_id` | BIGINT | no |  | points to properties | Hotel. |
| `guest_id` | BIGINT | no |  | points to guests | Guest who booked. |
| `group_block_id` | BIGINT | yes |  | points to group_blocks | Group that holds the room. |
| `promo_code_id` | BIGINT | yes |  | points to promo_codes | Voucher of the booking. |
| `reference` | VARCHAR(32) | no |  |  | Booking number. |
| `source` | VARCHAR(24) | no |  | one of: website, whatsapp, airbnb, vrbo, booking_com, channex_ota, instagram, email, phone, walk_in, agent, repeat_guest, ai_concierge, other | "website" for this section. |
| `external_booking_id` | VARCHAR(128) | yes |  |  | Not used by section 3. |
| `status` | VARCHAR(32) | no |  | one of: quote, hold, confirmed, checked_in, checked_out, expired, paid_needs_rebooking, cancelled, no_show | Booking status. |
| `payment_status` | VARCHAR(24) | no | 'unpaid' | one of: unpaid, deposit_paid, paid_in_full, refund_pending, refunded | Payment status. |
| `hold_kind` | VARCHAR(24) | yes |  | one of: web, whatsapp_link, option | "web" for a room hold from the booking pages. |
| `hold_expires_at` | TIMESTAMPTZ | yes |  |  | End of the room hold. |
| `currency` | CHAR(3) | no | 'IDR' |  | Always IDR. |
| `display_currency` | CHAR(3) | no | 'IDR' |  | Currency that the guest looked at. |
| `fx_rate_snapshot` | NUMERIC(18,8) | yes |  |  | Exchange rate shown at booking. |
| `subtotal_idr` | BIGINT | no | 0 |  | Rooms, extra guests and cleaning. |
| `discount_idr` | BIGINT | no | 0 |  | Voucher discount. |
| `addons_idr` | BIGINT | no | 0 |  | Extras. |
| `service_charge_idr` | BIGINT | no | 0 |  | Service charge. |
| `tax_idr` | BIGINT | no | 0 |  | Tax. |
| `total_idr` | BIGINT | no | 0 |  | Total. |
| `amount_due_now_idr` | BIGINT | no | 0 |  | Amount due at booking. |
| `ota_commission_saved_idr` | BIGINT | no | 0 |  | Not used by section 3. |
| `price_snapshot` | JSONB | no |  |  | Full price as sold. |
| `policy_snapshot` | JSONB | no |  |  | Full cancel rule as sold. |
| `pending_change` | JSONB | yes |  |  | Not used by section 3. |
| `original_refund_deadline_at` | TIMESTAMPTZ | yes |  |  | Earliest refund deadline of the booking. A later arrival date does not move it (9.4). |
| `arrival_time` | VARCHAR(16) | yes |  |  | Arrival time of the guest. |
| `special_requests` | TEXT | yes |  |  | Text of the guest. |
| `stay_portal_token_hash` | VARCHAR(128) | yes |  | unique | SHA-256 value of the private link token. |
| `pre_arrival_sent_at` | TIMESTAMPTZ | yes |  |  | Not used by section 3. |
| `confirmed_at` | TIMESTAMPTZ | yes |  |  | Time of confirmation. |
| `checked_in_at` | TIMESTAMPTZ | yes |  |  | Time of check-in (10.3). |
| `checked_out_at` | TIMESTAMPTZ | yes |  |  | Time of check-out (10.4). |
| `cancelled_at` | TIMESTAMPTZ | yes |  |  | Time of cancellation. |
| `cancel_reason` | TEXT | yes |  |  | Reason of cancellation. |
| `created_by` | BIGINT | yes |  | points to users | Staff member. Empty for a guest booking. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |
| `updated_at` | TIMESTAMPTZ | no | NOW() |  | Time of the last change. |
| `link_version` | SMALLINT | no | 1 | new column | Increases to stop an old private link. |
| `source_tags` | JSONB | no | '{}' | new column | utm values and referrer. |
| `row_version` | INTEGER | no | 1 | new column | Increases by 1 at each change, so that two changes cannot replace each other. |
| `channel_commission_idr` | BIGINT | yes |  | new column | Commission of the booking site. |
| `import_job_id` | BIGINT | yes |  | new column, points to import_jobs | Import that made the record. |
| `visit_id` | UUID | yes |  | new column | Visit code of the browser. |
| `company_id` | BIGINT | yes |  | new column | Company or agent account. |
| `door_code_enc` | TEXT | yes |  | new column | Door code, encrypted. |
| `contact_asked_at` | TIMESTAMPTZ | yes |  | new column | Time when the guest saved or closed the contact card (15.9). |

#### `reservation_items`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `reservation_id` | BIGINT | no |  | points to reservations | Booking of the record. |
| `unit_id` | BIGINT | no |  | points to units | Room that the booking has. |
| `unit_type_id` | BIGINT | yes |  | points to unit_types | Room type that the guest selected. |
| `room_assigned_at` | TIMESTAMPTZ | yes |  |  | Time when staff fixed the room. If empty, the system can move the booking. |
| `rate_plan_id` | BIGINT | yes |  | points to rate_plans | Rate as sold. |
| `status` | VARCHAR(16) | no | 'active' | one of: active, released | active or released. |
| `check_in` | DATE | no |  |  | Arrival date. |
| `check_out` | DATE | no |  |  | Departure date. |
| `nights` | SMALLINT | no |  | `CHECK (nights >= 1)` | Number of nights. |
| `adults` | SMALLINT | no |  | `CHECK (adults >= 1)` | Adults in this room. |
| `children` | SMALLINT | no | 0 | `CHECK (children >= 0)` | Children in this room. |
| `child_ages` | SMALLINT[] | no | '{}' |  | Ages of the children. |
| `accommodation_idr` | BIGINT | no | 0 |  | Sum of the night prices. |
| `extra_guest_idr` | BIGINT | no | 0 |  | Extra guest fees. |
| `cleaning_idr` | BIGINT | no | 0 |  | Cleaning fee. |
| `discount_idr` | BIGINT | no | 0 |  | Part of the voucher discount for this room. |
| `nightly_breakdown` | JSONB | no | '[]'::jsonb |  | Date and price of each night. |

#### `reservation_addons`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `reservation_id` | BIGINT | no |  | points to reservations | Booking of the record. |
| `addon_id` | BIGINT | yes |  | points to addons | Extra. |
| `name_snapshot` | VARCHAR(160) | no |  |  | Name as sold. |
| `pricing_mode` | VARCHAR(16) | no |  |  | Price per stay, night or guest, as sold. |
| `unit_price_idr` | BIGINT | no |  |  | Price as sold. |
| `quantity` | SMALLINT | no |  | `CHECK (quantity >= 1)` | Quantity. |
| `total_idr` | BIGINT | no |  |  | Total of the line. |

#### `unit_nights`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `unit_id` | BIGINT | no |  | points to units | Room. |
| `night_date` | DATE | no |  |  | Date of the night. |
| `kind` | VARCHAR(16) | no |  | one of: hold, confirmed, block | hold, confirmed or block. |
| `hold_kind` | VARCHAR(24) | yes |  | one of: web, whatsapp_link, option | "web" for this section. |
| `reservation_item_id` | BIGINT | yes |  | points to reservation_items | Room line of the booking. Empty for a block. |
| `block_id` | BIGINT | yes |  | points to blocks | Room block. Empty for a booking. |
| `hold_expires_at` | TIMESTAMPTZ | yes |  |  | End of the room hold. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |
| `linked_unit_id` | BIGINT | yes |  | new column, points to units | Linked room that closes this night. Empty for a normal night. |

#### `payment_schedules`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `reservation_id` | BIGINT | no |  | points to reservations | Booking of the record. |
| `sequence` | SMALLINT | no |  | `CHECK (sequence BETWEEN 1 AND 3)` | Part number, 1 to 3. |
| `label` | VARCHAR(80) | no |  |  | Deposit, Balance, Full payment or Pay at hotel. |
| `amount_idr` | BIGINT | no |  | `CHECK (amount_idr >= 0)` | Amount of the part. |
| `due_date` | DATE | no |  |  | Due date. |
| `status` | VARCHAR(24) | no | 'pending' | one of: pending, paid, cancelled, waived | pending, paid, cancelled or waived. |
| `paid_at` | TIMESTAMPTZ | yes |  |  | Time of payment. |
| `reminded_3d_at` | TIMESTAMPTZ | yes |  |  | Time of the reminder 3 days before the due date (4.3). |
| `reminded_due_at` | TIMESTAMPTZ | yes |  |  | Time of the reminder on the due date (4.3). |

#### `payments`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `reservation_id` | BIGINT | no |  | points to reservations | Booking of the record. |
| `payment_schedule_id` | BIGINT | yes |  | points to payment_schedules | Payment part. Empty means all open parts. |
| `invoice_number` | VARCHAR(64) | no |  |  | Number sent to DOKU. |
| `provider` | VARCHAR(24) | no |  | `CHECK (provider IN ('doku','xendit','manual_bank','manual_cash','wise','card_terminal'))` | "doku" for this section. |
| `method` | VARCHAR(32) | no | 'online' |  | "online" for DOKU. |
| `amount_idr` | BIGINT | no |  | `CHECK (amount_idr > 0)` | Requested amount. |
| `status` | VARCHAR(24) | no | 'pending' | one of: pending, paid, expired, failed, superseded | pending, paid, expired, failed or superseded. |
| `checkout_url` | TEXT | yes |  |  | Address of the DOKU page. |
| `expires_at` | TIMESTAMPTZ | yes |  |  | End of the payment link. |
| `provider_txn_id` | VARCHAR(128) | yes |  |  | DOKU transaction number. |
| `raw_webhook_payload` | JSONB | yes |  |  | Last payment message, without card data. |
| `paid_at` | TIMESTAMPTZ | yes |  |  | Time of payment. |
| `recorded_by` | BIGINT | yes |  | points to users | Staff member who recorded a payment made at the hotel. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |
| `group_payment_id` | BIGINT | yes |  | new column, points to group_payments | Group payment that this payment came from. |
| `card_kind` | VARCHAR(20) | yes |  | new column | Kind of card, as on the machine slip. |
| `card_last4` | CHAR(4) | yes |  | new column | Last 4 digits of the card. |
| `approval_code` | VARCHAR(20) | yes |  | new column | Code of the card machine. |

#### `folio_lines`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `reservation_id` | BIGINT | no |  | points to reservations | Booking of the record. |
| `folio_window` | CHAR(1) | no | 'A' | one of: A, B, C | Always A in this section. |
| `business_date` | DATE | no |  |  | Date in the time zone of the hotel. |
| `line_type` | VARCHAR(24) | no |  | one of: charge, service_charge, tax, discount, payment, refund, adjustment | Kind of line: charge, service charge, tax, discount or payment. |
| `category` | VARCHAR(40) | no |  |  | Accommodation, extra guest, cleaning, extra, voucher, service charge, tax or online payment. |
| `description` | VARCHAR(255) | no |  |  | Text on the receipt. |
| `amount_idr` | BIGINT | no |  |  | Positive for a charge. Negative for a discount or a payment. |
| `method` | VARCHAR(32) | yes |  |  | Payment method. |
| `payment_id` | BIGINT | yes |  | points to payments | Payment of a payment line. |
| `refund_id` | BIGINT | yes |  | points to refunds | Refund that the line records. |
| `guest_service_order_id` | BIGINT | yes |  |  | Not used by section 3. |
| `receipt_number` | VARCHAR(32) | yes |  |  | Receipt number of a payment line. |
| `reverses_folio_line_id` | BIGINT | yes |  | points to folio_lines | Charge line that this line reverses. |
| `created_by` | BIGINT | yes |  | points to users | Staff member who added the line. Empty when the system added it. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |
| `cashier_shift_id` | BIGINT | yes |  | points to cashier_shifts | Open cash shift of a cash line (11.7). |
| `company_id` | BIGINT | yes |  | new column | Company or agent account. |
| `company_invoice_id` | BIGINT | yes |  | new column | Invoice that holds this line. |
| `connection_key_id` | BIGINT | yes |  | new column | Connection that sent the charge. |
| `external_reference` | VARCHAR(80) | yes |  | new column | Sale number of the other software. |

#### `receipt_numbers`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `year` | SMALLINT | no |  |  | Calendar year of the sequence. |
| `last_sequence` | INTEGER | no | 0 |  | Last receipt number used. |

#### `reference_numbers`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `year` | SMALLINT | no |  |  | Calendar year of the sequence. |
| `last_sequence` | INTEGER | no | 0 |  | Last booking number used. |

#### `idempotency_keys`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `endpoint` | VARCHAR(32) | no |  |  | Request ID, for example A05. |
| `key` | VARCHAR(80) | no |  |  | Value of the Idempotency-Key header. |
| `request_hash` | CHAR(64) | no |  |  | SHA-256 value of the body. |
| `response_status` | SMALLINT | yes |  |  | Saved answer code. Empty while the request is in progress. |
| `response_body` | JSONB | yes |  |  | Saved answer. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |

#### `consents`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `guest_id` | BIGINT | no |  | points to guests | Guest. |
| `reservation_id` | BIGINT | yes |  | points to reservations | Booking of the record. |
| `type` | VARCHAR(16) | no |  | one of: terms, marketing, house_rules | terms, marketing, house_rules or whatsapp. |
| `text_version` | VARCHAR(40) | no |  |  | Version of the text that the guest saw. |
| `ip_address` | INET | yes |  |  | Network address of the guest. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |
| `source` | VARCHAR(16) | yes |  | new column | Place of the consent: booking_page for this section. |
| `property_id` | BIGINT | yes |  | new column | Hotel. |
| `recorded_by` | BIGINT | yes |  | new column | Staff member. Empty when the guest ticked. |

#### `promo_codes`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `code` | VARCHAR(40) | no |  |  | Voucher code in capital letters. |
| `description` | VARCHAR(200) | yes |  |  | Not used by section 3. |
| `discount_type` | VARCHAR(16) | no |  | one of: percent, fixed_idr | percent or fixed_idr. |
| `discount_value` | BIGINT | no |  | `CHECK (discount_value > 0)` | Percent or amount. |
| `min_nights` | SMALLINT | no | 1 |  | Minimum stay. |
| `valid_from` | DATE | yes |  |  | First booking date. |
| `valid_until` | DATE | yes |  |  | Last booking date. |
| `stay_from` | DATE | yes |  |  | First permitted night. |
| `stay_until` | DATE | yes |  |  | Last permitted night. |
| `max_uses` | INTEGER | yes |  |  | Use limit. |
| `uses_count` | INTEGER | no | 0 | `CHECK (uses_count >= 0)` | Uses by bookings and room holds. |
| `applicable_unit_ids` | BIGINT[] | yes |  |  | Permitted rooms. Empty means all rooms. |
| `is_active` | BOOLEAN | no | TRUE |  | False stops the code. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |
| `row_version` | INTEGER | no | 1 | new column | Increases by 1 at each change, so that two changes cannot replace each other. |
| `guest_id` | BIGINT | yes |  | new column, points to guests | Guest. |

#### `search_logs`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `unit_id` | BIGINT | yes |  | points to units | Not used by section 3. |
| `check_in` | DATE | no |  |  | Searched arrival date. |
| `check_out` | DATE | no |  |  | Searched departure date. |
| `nights` | SMALLINT | no |  |  | Number of nights. |
| `adults` | SMALLINT | no |  |  | Adults. |
| `children` | SMALLINT | no | 0 |  | Children. |
| `result` | VARCHAR(24) | no |  | one of: available, none_available | available or none_available. |
| `locale` | VARCHAR(8) | yes |  |  | Language. |
| `display_currency` | CHAR(3) | yes |  |  | Currency. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |

#### `booking_step_events`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `property_id` | BIGINT | no |  | points to properties | Hotel. |
| `visit_id` | UUID | no |  |  | Visit code of the browser. |
| `step` | VARCHAR(16) | no |  | one of: search, results, cart, details, review, pay_pressed, paid | Step of the booking path. |
| `device` | VARCHAR(8) | no |  | one of: computer, phone | computer or phone. |
| `reason_code` | VARCHAR(40) | yes |  |  | Error code of a failed step. |
| `total_idr` | BIGINT | yes |  |  | Total of the cart. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |

#### `saved_carts`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `property_id` | BIGINT | no |  | points to properties | Hotel. |
| `token_hash` | CHAR(64) | no |  |  | SHA-256 value of the link token. |
| `email` | VARCHAR(190) | no |  |  | Address for the link. |
| `cart` | JSONB | no |  |  | Saved cart. |
| `locale` | CHAR(2) | no | 'en' |  | Language of the email. |
| `expires_at` | TIMESTAMPTZ | no |  |  | End of the link, 7 days after creation. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |

## 3.10 Interfaces

All requests and answers use JSON. Addresses start with /api/v1. An "N" in the column "Required" means the field is optional.

#### A01 `GET /public/hotel`

Returns the data of the hotel for the booking pages. Access: Public. Limit: 120 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `hotel` | query | string | N | Short name of the hotel. Required if the business has 2 or more hotels. |
| `locale` | query | string | N | "en" or "id". |

| Output | Type | Meaning |
|---|---|---|
| `hotel.name, hotel.logo_url, hotel.brand_color` | string | Brand of the hotel. |
| `hotel.address, hotel.whatsapp` | string | Contact data. |
| `hotel.check_in_time, hotel.check_out_time` | string | Times as HH:MM. |
| `hotel.time_zone` | string | For example Asia/Makassar. |
| `currencies` | list | Currencies for estimates, with their rates and the time of each rate. |
| `limits` | object | max_nights, max_rooms and free_child_max_age. |
| `privacy_notice` | string | Text shown before the guest gives personal data. |

- Errors: NOT_FOUND

- Reads: accounts, properties, fx_rates

- Writes: none

- The system finds the hotel from the host name of the request.

#### A02 `GET /public/search`

Returns the available rooms with total prices. Access: Public. Limit: 60 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `check_in` | query or body | date | Y | Arrival date. From today to 540 days ahead. |
| `check_out` | query or body | date | Y | Departure date. After check_in, at most 90 nights. |
| `adults` | query or body | integer | Y | 1 to 30. |
| `child_ages` | query or body | integer list | N | One age from 0 to 17 for each child. |
| `rooms` | query | integer | N | 1 to 9. Default 1. |
| `voucher_code` | query | string | N | At most 40 characters. |
| `hotel, locale` | query | string | N | As A01. |

| Output | Type | Meaning |
|---|---|---|
| `nights` | integer | Number of nights. |
| `offers` | list | One item for each card: offer_id, name, short text, photo, max_guests, rooms_left, total, price for each night and rates. |
| `offers[].rooms_left` | integer | 1 to 4. The value 4 means 4 or more. |
| `offers[].plans` | list | rate_plan_id, name, total_idr, meals, free_cancel_until, pay_now_idr. |
| `unavailable_reason` | string | Code of the first failed sale test, when no offer exists. |
| `alternatives` | list | Up to 4 other date pairs. |
| `voucher.valid` | boolean | Sent only with a voucher code. |

- Errors: DATE_OUT_OF_RANGE, STAY_TOO_LONG, VALIDATION_FAILED

- Reads: units, unit_types, unit_photos, unit_nights, rate_plans, unit_rate_plans, policies, seasons, season_rates, date_overrides, weekday_rules, promo_codes

- Writes: search_logs

- The system can keep the answer for 20 seconds. It must remove the kept answer when a price or room changes.

#### A18 `GET /public/calendar`

Returns the dates that the date selector must close, and the lowest price of each night. Access: Public. Limit: 60 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `from` | query | date | Y | First date. |
| `months` | query | integer | N | 1 to 3. Default 2. |
| `offer_id` | query | string | N | Limits the answer to one room or room type. |

| Output | Type | Meaning |
|---|---|---|
| `days` | list | For each date: can_arrive, can_depart, min_nights, sold_out and lowest_price_idr. |

- Errors: VALIDATION_FAILED

- Reads: units, unit_nights, date_overrides, weekday_rules, rate_plans, seasons, season_rates

- Writes: none

- Rules 3.1.13 to 3.1.15.

#### A03 `GET /public/offers/{offer_id}`

Returns the data of one room or room type. Access: Public. Limit: 60 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `offer_id` | path | string | Y | "type:{id}" or "room:{id}". |
| `check_in, check_out` | query | date | N | With both dates, the answer has prices. |
| `adults, child_ages` | query | integer | N | Default 2 adults. |

| Output | Type | Meaning |
|---|---|---|
| `name, description, before_you_book_notes` | string | Texts of the hotel. |
| `photos` | list | Two sizes, alternative text and caption. |
| `bedrooms, bed_setup, bathrooms, size_sqm, guests_included, max_guests` | mixed | Room facts. |
| `amenities` | list | Features with translated names. |
| `plans` | list | As A02, with deposit percent and cancel rule text. |

- Errors: NOT_FOUND

- Reads: units, unit_types, unit_photos, rate_plans, policies, unit_nights and the price tables

- Writes: none

#### A04 `POST /public/quote`

Calculates the price of a cart. It reserves no room. Access: Public. Limit: 60 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `check_in` | query or body | date | Y | Arrival date. From today to 540 days ahead. |
| `check_out` | query or body | date | Y | Departure date. After check_in, at most 90 nights. |
| `adults` | query or body | integer | Y | 1 to 30. |
| `child_ages` | query or body | integer list | N | One age from 0 to 17 for each child. |
| `rooms` | body | list | Y | 1 to 9 items. |
| `rooms[].offer_id` | body | string | Y | "type:{id}" for a room type or "room:{id}" for one room. |
| `rooms[].rate_plan_id` | body | integer | Y | A rate of that room. |
| `extras` | body | list | N | Each item has addon_id and quantity. |
| `voucher_code` | body | string | N | At most 40 characters. |
| `pay_full` | body | boolean | N | True when the guest selects full payment. Default false. |
| `locale` | body | string | N | "en" or "id". |

| Output | Type | Meaning |
|---|---|---|
| `rooms` | list | Each room with its guests, extra guests, night prices and fees. |
| `extras` | list | Name, quantity and total of each extra. |
| `accommodation_idr, extra_guest_idr, cleaning_idr, discount_idr, extras_idr, service_charge_idr, tax_idr, total_idr` | integer | Price lines and total. |
| `payment_parts` | list | Label, amount and due date. |
| `pay_now_idr` | integer | Amount due today. 0 for pay at hotel. |
| `cancel_rule` | object | Text and last full refund date. |
| `voucher.valid` | boolean | False gives the price without the code. |

- Errors: DATE_OUT_OF_RANGE, STAY_TOO_LONG, NOT_SOLD_ONLINE, PLAN_NOT_AVAILABLE, BOOK_EARLIER, CLOSED_DATES, NO_ARRIVAL, NO_DEPARTURE, MIN_NIGHTS, MAX_NIGHTS, NO_ROOMS, TOO_FEW_ADULTS, TOO_MANY_GUESTS, POLICY_MISMATCH, EXTRA_INVALID

- Reads: the price tables, addons, promo_codes, unit_nights

- Writes: none

- All offers in one request must belong to one hotel.

#### A05 `POST /public/bookings`

Makes a room hold and starts the payment. Access: Public, with the Idempotency-Key header. Limit: 10 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `check_in` | query or body | date | Y | Arrival date. From today to 540 days ahead. |
| `check_out` | query or body | date | Y | Departure date. After check_in, at most 90 nights. |
| `adults` | query or body | integer | Y | 1 to 30. |
| `child_ages` | query or body | integer list | N | One age from 0 to 17 for each child. |
| `rooms` | body | list | Y | 1 to 9 items. |
| `rooms[].offer_id` | body | string | Y | "type:{id}" for a room type or "room:{id}" for one room. |
| `rooms[].rate_plan_id` | body | integer | Y | A rate of that room. |
| `extras` | body | list | N | Each item has addon_id and quantity. |
| `voucher_code` | body | string | N | At most 40 characters. |
| `pay_full` | body | boolean | N | True when the guest selects full payment. Default false. |
| `locale` | body | string | N | "en" or "id". |
| `full_name` | body | string | Y | 2 to 160 characters with at least one letter. |
| `email` | body | string | Y | Email address, at most 190 characters. |
| `phone` | body | string | Y | International format (E.164). |
| `country_code` | body | string | N | ISO code of 2 letters. |
| `arrival_time` | body | string | N | HH:MM. |
| `special_requests` | body | string | N | At most 1,000 characters. |
| `marketing_opt_in` | body | boolean | N | Default false. |
| `whatsapp_opt_in` | body | boolean | N | Default false. Booking messages on WhatsApp. |
| `accept_terms` | body | boolean | Y | Must be true. |
| `expected_total_idr` | body | integer | Y | Total that the guest saw. |
| `source_tags` | body | object | N | utm values and referrer, each at most 120 characters. |
| `visit_id` | body | UUID | N | Visit code of the browser (A-06). |
| `turnstile_token` | body | string | Y | Token of the bot check. |

| Output | Type | Meaning |
|---|---|---|
| `booking_token` | string | Value of the private booking link. |
| `reference` | string | Booking number. |
| `status` | string | "hold" or "confirmed". |
| `hold_expires_at` | time | Empty when the status is "confirmed". |
| `payment_url` | string | DOKU page. Empty for pay at hotel. |

- Errors: PRICE_CHANGED, ROOM_TAKEN, VOUCHER_INVALID, BOOKING_NOT_ALLOWED, TOO_MANY_HOLDS, HOLD_EXISTS, BOT_CHECK_FAILED, PAYMENT_PROVIDER_DOWN, IDEMPOTENCY_CONFLICT and each A04 error

- Reads: the price tables, house_rules

- Writes: idempotency_keys, guests, reservations, reservation_items, reservation_addons, payment_schedules, unit_nights, promo_codes, reference_numbers, folio_lines, payments, consents, activity_logs, message_logs

- The order of work is in Figure 14.

- With PAYMENT_PROVIDER_DOWN, the answer contains booking_token, so that the guest can use A07.

#### A06 `GET /public/bookings/{token}`

Returns one booking to the guest. Access: Private link. Limit: 60 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `token` | path | string | Y | Value of the private link. |

| Output | Type | Meaning |
|---|---|---|
| `reference, status, payment_status` | string | Booking number and statuses. |
| `check_in, check_out, rooms, extras` | mixed | Content of the stay. |
| `total_idr, paid_idr, due_idr` | integer | Money of the booking. |
| `payment_parts, receipts` | list | Parts with due dates, and receipt numbers. |
| `hold_expires_at` | time | Sent only for status "hold". |
| `guest_name, guest_email_masked` | string | Name and part of the email address. |
| `charges, refunds` | list | Charges that staff added, and refunds that staff sent. |
| `open_request` | object | Type, time and text of the open request, or nothing. |

- Errors: LINK_INVALID, TOO_MANY_ATTEMPTS

- Reads: reservations, reservation_items, reservation_addons, payment_schedules, payments, folio_lines, guests, refunds, booking_requests

- Writes: none

#### A07 `POST /public/bookings/{token}/pay`

Makes a new payment link. Access: Private link, with the Idempotency-Key header. Limit: 10 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `token` | path | string | Y | Value of the private link. |
| `pay_all` | body | boolean | N | True puts all open parts in one link. |

| Output | Type | Meaning |
|---|---|---|
| `payment_url` | string | DOKU page. |
| `expires_at` | time | End of the link. |

- Errors: LINK_INVALID, HOLD_ENDED, PAYMENT_NOT_DUE, PAYMENT_PROVIDER_DOWN, TOO_MANY_ATTEMPTS, IDEMPOTENCY_CONFLICT

- Reads: reservations, payment_schedules

- Writes: payments, idempotency_keys

- The invoice number is the booking number with "-P" and the part number. Later links add "-R2" to "-R5".

- The system returns the open link for the same parts and amount if more than 5 minutes are left.

#### A10 `POST /public/bookings/{token}/requests`

Cancels an unpaid room hold, or records a request from the guest. Access: Private link. Limit: 5 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `token` | path | string | Y | Value of the private link. |
| `type` | body | string | Y | "cancel" or "change". |
| `message` | body | string | Y | 3 to 1,000 characters. |

| Output | Type | Meaning |
|---|---|---|
| `status` | string | "cancelled" for an unpaid room hold, or "open" for a request. |

- Errors: LINK_INVALID, STATE_NOT_ALLOWED

- Reads: reservations

- Writes: reservations, unit_nights, promo_codes, booking_requests

- Requests after payment are specified in section 4.

#### H01 `POST /webhooks/doku/{business_token}`

Receives the payment message. Access: DOKU, with a signature. No limit.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `business_token` | path | string | Y | 32 random bytes of the hotel business. |
| `signature` | header | string | Y | Signature of the raw body. |
| `invoice number, amount, status, transaction number` | body | mixed | Y | Field names come from the DOKU documents (A-07). |

| Output | Type | Meaning |
|---|---|---|
| `ok` | boolean | True. |

- Errors: 401 wrong signature or old time, 404 unknown token, 413 body larger than 64 KB, 400 wrong body

- Reads: payments, reservations

- Writes: payments, reservations, payment_schedules, unit_nights, folio_lines, receipt_numbers, promo_codes, staff_alerts, message_logs, activity_logs, refunds

- The system must lock the payment record and the booking record before it changes them.

- An unknown invoice number gets 200 and an alert.

- A second payment for a paid part, or a payment for a cancelled booking, makes a refund for staff approval.

#### H02 `POST /webhooks/xendit/{business_token}`

Receives the payment message of Xendit. Access: Xendit, with a token. No limit.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `business_token` | path | string | Y | 32 random bytes of the hotel business. |
| `x-callback-token` | header | string | Y | Equals the saved message token. |
| `invoice number, amount, status` | body | mixed | Y | Field names come from the Xendit documents. |

| Output | Type | Meaning |
|---|---|---|
| `ok` | boolean | True. |

- Errors: 401 wrong token, 404 unknown token, 413 body larger than 64 KB, 400 wrong body

- Reads: payments, reservations, accounts

- Writes: payments, reservations, payment_schedules, unit_nights, folio_lines, receipt_numbers, promo_codes, staff_alerts, message_logs, activity_logs, refunds

- The work after the message is the same as for H01.

- Xendit can send a message again, so the system records each payment one time.

#### A24 `POST /public/steps (A-06)`

Records one step of a visit. Access: Public. Limit: 60 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `visit_id` | body | UUID | Y | Visit code of the browser. |
| `step` | body | string | Y | search, results, cart, details, review or pay_pressed. |
| `device` | body | string | Y | "computer" or "phone", from the screen width. |
| `reason_code` | body | string | N | Error code, when the step failed. |
| `total_idr` | body | integer | N | Total of the cart. |

| Output | Type | Meaning |
|---|---|---|
| `ok` | boolean | True. |

- Errors: VALIDATION_FAILED, RATE_LIMITED

- Reads: accounts, properties

- Writes: booking_step_events

- The system keeps the first record for each visit and step.

#### A25 `POST /public/saved-carts (A-04)`

Sends a link to the cart by email. Access: Public. Limit: 5 each hour.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `email` | body | string | Y | At most 190 characters. |
| `cart` | body | object | Y | The same fields as A04. |
| `locale` | body | string | N | "en" or "id". |
| `turnstile_token` | body | string | Y | Token of the bot check. |

| Output | Type | Meaning |
|---|---|---|
| `sent_to` | string | Part of the address. |

- Errors: VALIDATION_FAILED, BOT_CHECK_FAILED, RATE_LIMITED

- Reads: accounts, properties

- Writes: saved_carts, message_logs

- The system saves a SHA-256 value of the link token, and it does not save the token.

- The system sends M19.

#### A26 `GET /public/saved-carts/{token} (A-04)`

Returns a saved cart with its current price. Access: Private link. Limit: 30 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `token` | path | string | Y | Value of the link in M19. |

| Output | Type | Meaning |
|---|---|---|
| `cart` | object | Saved cart. |
| `quote` | object | Answer of A04 with the current price. |

- Errors: LINK_INVALID, NO_ROOMS

- Reads: saved_carts and the price tables

- Writes: none

#### B131 `GET /staff/reports/steps (A-06)`

Returns the report of the steps where guests leave. Access: Owner or manager. Limit: 60 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `from, to` | query | date | Y | Range of visits, at most 92 days. |
| `device` | query | string | N | "computer", "phone" or "all". |
| `source` | query | string | N | utm_source value. |

| Output | Type | Meaning |
|---|---|---|
| `steps` | list | For each step: reached, stopped and most frequent reason code. |

- Errors: FORBIDDEN, VALIDATION_FAILED

- Reads: booking_step_events

- Writes: none

#### Payment provider

The system calls DOKU outside database transactions and waits at most 10 seconds.

| Call | Time of call | Data sent | Data kept |
|---|---|---|---|
| Create a payment page | After a room hold, and when the guest asks to pay again | Invoice number, amount, link life in minutes, guest name, email and phone, return address, message address of the hotel | Page address and end time |
| Ask payment status | Timed job, or a staff member | Invoice number | Status, amount and DOKU transaction number |

The builder must read the current DOKU documents for field names and signature method, and record the document version in the source code (open item A-07).

#### Timed jobs

| Job | Frequency | Work |
|---|---|---|
| Release rooms | Every 60 seconds | Sets each expired room hold to expired, deletes its night rows, returns the voucher use and closes its payment links. It does not release a booking whose payment is already paid. |
| Payment status | 5 minutes, 30 minutes and 6 hours after a link ends | Asks DOKU for the status. A paid result runs the same work as a payment message. |
| Payment reminder | Every 60 seconds | Sends M02 one time for a room hold that is more than 3 minutes old and not paid. |
| Old data | Each day at 03:00 hotel time | Deletes request keys after 24 hours, search records after 24 months and saved cart links after 7 days. |

#### Messages

| Message | Sent when | Receiver | Content |
|---|---|---|---|
| M01 Booking confirmed | A booking becomes Confirmed | Guest | Booking number, dates, times, rooms, total, paid amount, balance and its due date, cancel rule, booking link and hotel contact. |
| M02 Payment link | The payment reminder job, or a second Pay on the same room | Guest | The time at which the room hold ends, the amount due and the link. |
| M08 Room needed | A late payment has no available room | Owner and manager | Guest name, amount and the link to the booking. |
| M09 Amount is different | A paid amount is different from the requested amount | Owner, manager and accountant | Requested amount, received amount and the link to the booking. |
| M17 New booking | A booking becomes Confirmed | Owner, manager and front desk | Guest name, rooms, dates, total, paid amount and the link to the booking. |
| M18 Room released (A-05) | A room hold expires | Guest | The time at which the room hold ended, a statement that the guest paid nothing and a link to book again. |
| M19 Your cart (A-04) | The guest asks for a cart link | Guest | Rooms, dates, current total, a note that the price can change and a link that works for 7 days. |

## 3.11 Error messages

| Code | Condition | Message shown to the guest | System action |
|---|---|---|---|
| VALIDATION_FAILED | A field breaks its rule | Correct the marked fields. | Returns each field error. |
| DATE_OUT_OF_RANGE | Date in the past or more than 540 days ahead | Select dates from today to 18 months ahead. | No search. |
| STAY_TOO_LONG | More than 90 nights | Online booking is for 90 nights or less. Contact the hotel. | No search. |
| CLOSED_DATES | A night is closed for sale | Some of these nights are not available. Select different dates. | No offer for that room. |
| MIN_NIGHTS | Stay is shorter than the minimum | The minimum stay for these dates is {nights} nights. Select a longer stay. | No offer for that rate. |
| NO_ROOMS | No room for all nights | No room is available for these dates. Select different dates. | Shows other dates. |
| NOT_SOLD_ONLINE | The room or room type is not active or not sold online | You cannot book this room online. | No offer for that room. |
| PLAN_NOT_AVAILABLE | The rate is off, private, not for this room or outside its dates | This rate is not available for these dates. | No offer for that rate. |
| BOOK_EARLIER | The rate needs an earlier booking | You must book this rate at least {days} days before arrival. | No offer for that rate. |
| NO_ARRIVAL | Arrival is not permitted on the date | Arrival is not possible on {date}. Select a different date. | No offer. |
| NO_DEPARTURE | Departure is not permitted on the date | Departure is not possible on {date}. Select a different date. | No offer. |
| MAX_NIGHTS | Stay is longer than the maximum | This rate permits {nights} nights or less. | No offer for that rate. |
| TOO_FEW_ADULTS | Fewer adults than rooms | Each room needs at least one adult. | No search. |
| TOO_MANY_GUESTS | The rooms cannot take all guests | These rooms are too small for all guests. Add a room. | No offer. |
| EXTRA_INVALID | Extra is off, private or above its largest quantity | One of the extras is not available. Remove it. | No price. |
| VOUCHER_INVALID | Voucher tests fail | This voucher code is not valid for this stay. Use a different code or continue without it. | Price without the code. |
| POLICY_MISMATCH | Rates with different cancel rules | These rates have different cancel rules. Book them separately. | Keeps the cart. |
| PRICE_CHANGED | Total is different | The price changed. Read the new total and accept it. | No room hold. |
| ROOM_TAKEN | Another booking has the room | This room is no longer available. Select a different room. | No room hold. |
| TOO_MANY_HOLDS | 2 unpaid holds for the email | You have 2 unpaid bookings. Pay or cancel one of them first. | No room hold. |
| HOLD_EXISTS (A-01) | Unpaid hold for the same rooms and dates | You have an unpaid booking for this room. We sent the payment link to your email. | No second room hold. |
| BOOKING_NOT_ALLOWED | Guest status is do_not_book | We cannot accept this booking online. Contact the hotel. | No room hold. |
| BOT_CHECK_FAILED | Bot check fails | The security check failed. Try again. | No room hold. |
| PAYMENT_PROVIDER_DOWN | DOKU does not answer | The payment page is not available. We reserve your room until {time}. Try again. | Room hold stays. |
| HOLD_ENDED | Payment asked after the hold expired | The time to pay is over. Search again. | No payment link. |
| PAYMENT_NOT_DUE | No payment part is open | No payment is due. | No payment link. |
| STATE_NOT_ALLOWED | The booking status does not permit the action | You cannot do this for this booking. | No change. |
| NOT_FOUND | No record for this hotel | This page does not exist. | No data shown. |
| FORBIDDEN | The staff role has no access | Your role cannot open this page. | Refuses the request. |
| TOO_MANY_ATTEMPTS | More than 5 payment links for one part | You cannot make more payment links. Contact the hotel. | No payment link. |
| IDEMPOTENCY_CONFLICT | Same request key with different data | This page sent different data before. Reload the page. | No change. |
| LINK_INVALID | Wrong or ended private link | This link is not valid. | No data shown. |
| RATE_LIMITED | Too many requests from one address | Too many requests. Wait one minute. | Refuses the request. |
| INTERNAL_ERROR | System fault | A system error occurred. Try again. | Records the request number and alerts the Rezervate team. |

## 3.13 Tests

Each requirement in section 3 has at least one test. The example hotel is "Example Villas" with 3 Garden Villas. The example search is 12 to 14 March 2027, 2 adults and children of 8 and 3, made on 1 February 2027.
