# Section 3 Web booking engine: tables

Build only what the requirements of your build file need. Some rows belong to a later release.

## 3.9 Data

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
| `guest_text_versions` | JSONB | no | '{}' | new column | Versions of the guest texts that the guest saw (7.5). |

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
| `invoice_number` | VARCHAR(64) | no |  |  | Number sent to the payment gateway. |
| `provider` | VARCHAR(24) | no |  | a gateway code, or manual_bank, manual_cash, wise or card_terminal | Code of the gateway, or the way of a payment at the hotel. |
| `method` | VARCHAR(32) | no | 'online' |  | "online" for a gateway payment. |
| `amount_idr` | BIGINT | no |  | `CHECK (amount_idr > 0)` | Requested amount. |
| `status` | VARCHAR(24) | no | 'pending' | one of: pending, paid, expired, failed, superseded | pending, paid, expired, failed or superseded. |
| `checkout_url` | TEXT | yes |  |  | Address of the payment gateway page. |
| `expires_at` | TIMESTAMPTZ | yes |  |  | End of the payment link. |
| `provider_txn_id` | VARCHAR(128) | yes |  |  | Transaction number of the gateway. |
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
