# Section 6 Rooms, rates and rules setup: tables

Build only what the requirements of your build file need. Some rows belong to a later release.

## 6.8 Data

#### `unit_types`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `property_id` | BIGINT | no |  | points to properties | Hotel. |
| `code` | VARCHAR(32) | no |  |  | Short code, unique. |
| `name` | VARCHAR(160) | no |  |  | Name shown to guests. |
| `slug` | VARCHAR(120) | no |  |  | Name used in links, made from the name. |
| `inventory_mode` | VARCHAR(16) | no | 'unique' | one of: unique, pooled | pooled or unique. |
| `short_description` | VARCHAR(240) | yes |  |  | Card text. |
| `description` | TEXT | yes |  |  | Full text. |
| `before_you_book_notes` | TEXT | yes |  |  | Warnings shown before booking. |
| `bedrooms` | SMALLINT | no | 1 |  | Count. |
| `bathrooms` | SMALLINT | no | 1 |  | Count. |
| `size_sqm` | INTEGER | yes |  |  | Size in square metres. |
| `guests_included` | SMALLINT | no | 2 |  | Guests covered by the price. |
| `max_guests` | SMALLINT | no | 2 |  | Most guests in one room. |
| `base_rate_idr` | BIGINT | no |  |  | Night price when nothing else applies. |
| `extra_guest_fee_idr` | BIGINT | no | 0 |  | Fee for each guest above the included number, each night. |
| `cleaning_fee_idr` | BIGINT | no | 0 |  | Fee once for each stay and room. |
| `default_min_nights` | SMALLINT | no | 1 |  | Smallest stay. |
| `amenity_codes` | TEXT[] | no | '{}' |  | Amenity list. |
| `card_icon_codes` | TEXT[] | no | '{}' |  | Up to 4 amenities shown on the card: the first 4. |
| `translations` | JSONB | no | '{}'::jsonb |  | JSON with id texts. |
| `sort_order` | SMALLINT | no | 0 |  | Order in lists. |
| `is_active` | BOOLEAN | no | TRUE |  | False hides it. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |
| `updated_at` | TIMESTAMPTZ | no | NOW() |  | Time of the last change. |
| `bed_setup` | VARCHAR(120) | yes |  | new column | Bed text. |
| `row_version` | INTEGER | no | 1 | new column | Increases by 1 at each change, so that two changes cannot replace each other. |

#### `units`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `property_id` | BIGINT | no |  | points to properties | Hotel. |
| `unit_type_id` | BIGINT | yes |  | points to unit_types | Room type. |
| `villa_owner_id` | BIGINT | yes |  | points to villa_owners | Not used in this revision. |
| `management_fee_percent` | NUMERIC(5,2) | yes |  |  | Not used in this revision. |
| `code` | VARCHAR(32) | no |  |  | Short code, unique. |
| `name` | VARCHAR(160) | no |  |  | Room name. |
| `slug` | VARCHAR(120) | no |  |  | Name used in links. |
| `room_number` | VARCHAR(24) | yes |  |  | Same as code. |
| `floor` | VARCHAR(24) | yes |  |  | Floor. |
| `short_description` | VARCHAR(240) | yes |  |  | Own card text for a unique room. |
| `description` | TEXT | yes |  |  | Own text for a unique room. |
| `before_you_book_notes` | TEXT | yes |  |  | Own warnings. |
| `wifi_ssid` | VARCHAR(120) | yes |  |  | Not used in this revision. |
| `wifi_password_enc` | TEXT | yes |  |  | Not used in this revision. |
| `safe_instructions_enc` | TEXT | yes |  |  | Not used in this revision. |
| `bedrooms` | SMALLINT | no | 1 |  | Copy from the type. |
| `bathrooms` | SMALLINT | no | 1 |  | Copy from the type. |
| `size_sqm` | INTEGER | yes |  |  | Copy from the type. |
| `guests_included` | SMALLINT | no | 2 |  | Copy from the type. |
| `max_guests` | SMALLINT | no | 2 |  | Copy from the type. |
| `amenity_codes` | TEXT[] | no | '{}' |  | Copy from the type. |
| `card_icon_codes` | TEXT[] | no | '{}' |  | Copy from the type. |
| `exclude_from_stats` | BOOLEAN | no | FALSE |  | Not used in this revision. |
| `pets_allowed` | BOOLEAN | no | FALSE |  | Not used in this revision. |
| `pets_terms` | TEXT | yes |  |  | Not used in this revision. |
| `housekeeping_status` | VARCHAR(24) | no | 'clean' | one of: dirty, clean, inspected, out_of_order | State of the room: dirty, clean, inspected or out of order (12.1). |
| `housekeeping_notes` | TEXT | yes |  |  | Note for the cleaner. |
| `housekeeping_updated_at` | TIMESTAMPTZ | yes |  |  | Time of the last state change. |
| `housekeeping_updated_by` | BIGINT | yes |  | points to users | Staff member who made the last change. |
| `base_rate_idr` | BIGINT | no |  |  | Copy from the type. Used for the night price. |
| `extra_guest_fee_idr` | BIGINT | no | 0 |  | Copy from the type. |
| `cleaning_fee_idr` | BIGINT | no | 0 |  | Copy from the type. |
| `default_min_nights` | SMALLINT | no | 1 |  | Copy from the type. |
| `floor_rate_idr` | BIGINT | yes |  |  | Lowest night price allowed. |
| `ceiling_rate_idr` | BIGINT | yes |  |  | Highest night price allowed. |
| `translations` | JSONB | no | '{}'::jsonb |  | JSON with id texts. |
| `bookable_online` | BOOLEAN | no | TRUE |  | False hides it from guests. |
| `sort_order` | SMALLINT | no | 0 |  | Order, also the order rooms are given. |
| `is_active` | BOOLEAN | no | TRUE |  | False removes it from sale. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |
| `updated_at` | TIMESTAMPTZ | no | NOW() |  | Time of the last change. |
| `row_version` | INTEGER | no | 1 | new column | Increases by 1 at each change, so that two changes cannot replace each other. |
| `guide_qr_token` | VARCHAR(64) | yes |  | new column, unique | Secret part of the room QR code. |
| `door_code_enc` | TEXT | yes |  | new column | Door code, encrypted. |

#### `unit_photos`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `unit_id` | BIGINT | yes |  | points to units | Room, or empty. |
| `unit_type_id` | BIGINT | yes |  | points to unit_types | Type, or empty. |
| `r2_key_orig` | TEXT | no |  |  | Private original file. |
| `r2_key_1600w` | TEXT | no |  |  | Large copy. |
| `r2_key_800w` | TEXT | no |  |  | Middle copy. |
| `r2_key_400w` | TEXT | no |  |  | Small copy. |
| `width_px` | INTEGER | no |  |  | Original width. |
| `height_px` | INTEGER | no |  |  | Original height. |
| `alt_text` | VARCHAR(255) | yes |  |  | Text for screen readers. |
| `caption` | VARCHAR(255) | yes |  |  | Text under the photo. |
| `is_cover` | BOOLEAN | no | FALSE |  | Shown first. |
| `sort_order` | SMALLINT | no | 0 |  | Order. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |

#### `rate_plans`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `policy_id` | BIGINT | no |  | points to policies | Cancel and deposit rule. |
| `code` | VARCHAR(32) | no |  |  | Short code. |
| `name` | VARCHAR(120) | no |  |  | Guest name of the rate. |
| `description` | TEXT | yes |  |  | Guest text. |
| `derivation_type` | VARCHAR(16) | no | 'none' | one of: none, percent, fixed_idr | none, percent or fixed_idr. |
| `derivation_value` | BIGINT | no | 0 |  | The change. |
| `min_nights` | SMALLINT | no | 1 |  | Plan minimum. |
| `max_nights` | SMALLINT | yes |  |  | Plan maximum. |
| `advance_purchase_min_days` | SMALLINT | yes |  |  | Days ahead needed. |
| `booking_from` | DATE | yes |  |  | Booking window start. |
| `booking_until` | DATE | yes |  |  | Booking window end. |
| `stay_from` | DATE | yes |  |  | Stay window start. |
| `stay_until` | DATE | yes |  |  | Stay window end. |
| `display_from` | DATE | yes |  |  | Not used in this revision. Empty means always. |
| `display_until` | DATE | yes |  |  | Not used in this revision. |
| `meals_included` | VARCHAR(32) | no | 'none' | one of: none, breakfast, half_board, full_board | Meals in the price. |
| `translations` | JSONB | no | '{}'::jsonb |  | JSON with id texts. |
| `is_public` | BOOLEAN | no | TRUE |  | Shown online. |
| `is_active` | BOOLEAN | no | TRUE |  | False stops it. |
| `sort_order` | SMALLINT | no | 0 |  | Order. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |
| `updated_at` | TIMESTAMPTZ | no | NOW() |  | Time of the last change. |
| `row_version` | INTEGER | no | 1 | new column | Increases by 1 at each change, so that two changes cannot replace each other. |

#### `unit_rate_plans`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `unit_id` | BIGINT | no |  | points to units | Room. |
| `rate_plan_id` | BIGINT | no |  | points to rate_plans | Rate plan sold for that room. |

#### `policies`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `code` | VARCHAR(32) | no |  |  | Short code. |
| `name` | VARCHAR(120) | no |  |  | Rule name. |
| `preset` | VARCHAR(24) | no | 'moderate' | one of: flexible, moderate, strict, non_refundable, custom | Starting template. |
| `windows` | JSONB | no |  |  | Refund steps. |
| `refund_basis` | VARCHAR(24) | no | 'percent_of_paid' | one of: percent_of_total, percent_of_paid | Percent of what was paid or of the total. |
| `deposit_percent` | SMALLINT | no | 30 | `CHECK (deposit_percent BETWEEN 0 AND 100)` | Share due at booking, 0 means pay at hotel. |
| `balance_due_days` | SMALLINT | no | 14 | `CHECK (balance_due_days >= 0)` | Days before arrival when the rest is due. |
| `description` | TEXT | yes |  |  | Guest text. |
| `translations` | JSONB | no | '{}'::jsonb |  | JSON with id text. |
| `is_default` | BOOLEAN | no | FALSE |  | Chosen first for new rate plans. |
| `version` | INTEGER | no | 1 |  | Goes up on each change. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |
| `updated_at` | TIMESTAMPTZ | no | NOW() |  | Time of the last change. |

#### `seasons`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `property_id` | BIGINT | yes |  | points to properties | Hotel. |
| `name` | VARCHAR(120) | no |  |  | Season name. |
| `start_date` | DATE | no |  |  | First night. |
| `end_date` | DATE | no |  |  | Last night. |
| `priority` | SMALLINT | no | 10 |  | Higher wins when seasons overlap. |
| `color_hex` | CHAR(7) | no | '#D97706' |  | Grid color. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |

#### `season_rates`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `season_id` | BIGINT | no |  | points to seasons | Season. |
| `unit_id` | BIGINT | no |  | points to units | Room. |
| `nightly_rate_idr` | BIGINT | no |  | `CHECK (nightly_rate_idr >= 0)` | Price, 0 means base price. |
| `min_nights` | SMALLINT | yes |  | `CHECK (min_nights IS NULL OR min_nights >= 1)` | Season minimum. |

#### `date_overrides`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `unit_id` | BIGINT | no |  | points to units | Room. |
| `night_date` | DATE | no |  |  | Night. |
| `nightly_rate_idr` | BIGINT | yes |  | `CHECK (nightly_rate_idr IS NULL OR nightly_rate_idr >= 0)` | Price for this night, empty means no override. |
| `min_nights` | SMALLINT | yes |  | `CHECK (min_nights IS NULL OR min_nights >= 1)` | Minimum for arrival on this night. |
| `closed_to_arrival` | BOOLEAN | no | FALSE |  | No arrival this day. |
| `closed_to_departure` | BOOLEAN | no | FALSE |  | No departure this day. |
| `stop_sell` | BOOLEAN | no | FALSE |  | Night not sold. |
| `note` | VARCHAR(200) | yes |  |  | Staff note. |
| `updated_at` | TIMESTAMPTZ | no | NOW() |  | Time of the last change. |

#### `weekday_rules`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `unit_id` | BIGINT | no |  | points to units | Room. |
| `weekday` | SMALLINT | no |  | `CHECK (weekday BETWEEN 1 AND 7)` | 1 Monday to 7 Sunday. |
| `adjustment_type` | VARCHAR(16) | no | 'none' | one of: none, percent, fixed_idr | none, percent or fixed_idr. |
| `adjustment_value` | BIGINT | no | 0 |  | The change. |
| `arrival_allowed` | BOOLEAN | no | TRUE |  | False blocks arrival on this weekday. |

#### `blocks`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `property_id` | BIGINT | no |  | points to properties | Hotel. |
| `unit_id` | BIGINT | no |  | points to units | Room. |
| `block_type` | VARCHAR(24) | no |  | one of: owner_stay, maintenance, option_hold, closed, staff_use | Reason group. |
| `start_date` | DATE | no |  |  | First closed night. |
| `end_date` | DATE | no |  |  | Day the room opens again. |
| `reason` | VARCHAR(255) | yes |  |  | Staff note. |
| `maintenance_order_id` | BIGINT | yes |  |  | Fault report that closed the dates (12.5). |
| `created_by` | BIGINT | yes |  | points to users | Staff member. |
| `released_at` | TIMESTAMPTZ | yes |  |  | When removed. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |
| `group_block_id` | BIGINT | yes |  | new column, points to group_blocks | Group that holds the room. |

#### `addons`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `property_id` | BIGINT | yes |  | points to properties | Hotel. |
| `code` | VARCHAR(32) | no |  |  | Made from the name. |
| `name` | VARCHAR(160) | no |  |  | Extra name. |
| `description` | TEXT | yes |  |  | Guest text. |
| `pricing_mode` | VARCHAR(16) | no |  | one of: per_stay, per_night, per_guest | per_stay, per_night or per_guest. |
| `price_idr` | BIGINT | no |  | `CHECK (price_idr >= 0)` | Unit price. |
| `max_quantity` | SMALLINT | no | 10 |  | Most for one booking. |
| `translations` | JSONB | no | '{}'::jsonb |  | JSON with id texts. |
| `is_public` | BOOLEAN | no | TRUE |  | Shown online. |
| `is_active` | BOOLEAN | no | TRUE |  | False stops it. |
| `sort_order` | SMALLINT | no | 0 |  | Order. |
| `row_version` | INTEGER | no | 1 | new column | Increases by 1 at each change, so that two changes cannot replace each other. |

#### `unit_links`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `property_id` | BIGINT | no |  | points to properties | Hotel. |
| `whole_unit_id` | BIGINT | no |  | points to units | Whole unit. |
| `part_unit_id` | BIGINT | no |  | points to units. unique | Room inside it. |
