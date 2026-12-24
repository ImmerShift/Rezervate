# Section 6 Rooms, rates and rules setup: data, requests and messages

Build only what the requirements of your build file need. Some rows belong to a later release.

This section covers the staff screens that set what the hotel sells. These are room types, rooms, photos, prices and closed dates. They also cover rate plans, rules, extras and vouchers. Section 3.8 gives the rules that turn these values into a price.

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

The tables house_rules and promo_codes are in 5.9 and 3.9.

## 6.9 Interfaces

#### B38 `GET /admin/room-types`

Room types with room counts. Access: Staff: owner, manager, front desk, accountant, marketing. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `none` |  |  |  | No fields. |

| Output | Type | Meaning |
|---|---|---|
| `items` | list | All fields of B39, plus id, version, rooms_count, photos_count |

- Errors: UNAUTHENTICATED, FORBIDDEN

- Reads: unit_types, units, unit_photos

- Writes: none

#### B39 `POST /admin/room-types`

Add a room type. Access: Staff: owner, manager. Limit: 30 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `code` | body | str | Y | 2 to 16 capital letters or digits, unique |
| `name` | body | str | Y | 2 to 120 characters |
| `inventory_mode` | body | str | Y | pooled (many equal rooms) or unique (one of a kind) |
| `short_description` | body | str | N | At most 240 characters |
| `description` | body | str | N | At most 5000 characters |
| `before_you_book_notes` | body | str | N | At most 1000 characters |
| `bedrooms` | body | int | Y | 0 to 20 |
| `bed_setup` | body | str | N | At most 120 characters, such as 1 king bed |
| `bathrooms` | body | decimal | Y | 0 to 20, half steps |
| `size_sqm` | body | int | N | 1 to 5000 |
| `guests_included` | body | int | Y | 1 to max_guests |
| `max_guests` | body | int | Y | 1 to 30 |
| `base_rate_idr` | body | int | Y | 10000 to 1000000000 |
| `extra_guest_fee_idr` | body | int | N | 0 to 100000000 |
| `cleaning_fee_idr` | body | int | N | 0 to 100000000 |
| `default_min_nights` | body | int | N | 1 to 90, default 1 |
| `amenity_codes` | body | list of str | N | From the amenity list |
| `translations` | body | object | N | Indonesian name and texts |

| Output | Type | Meaning |
|---|---|---|
| `id` | int |  |
| `version` | int |  |

- Errors: CODE_IN_USE, UNAUTHENTICATED, FORBIDDEN

- Reads: none

- Writes: unit_types, activity_logs

#### B40 `PATCH /admin/room-types/{id}`

Change a room type. Access: Staff: owner, manager. Limit: 30 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | int | Y |  |
| `version` | body | int | Y |  |
| `changes` | body | object | Y | Fields of B39 with the same rules, plus is_active and sort_order |

| Output | Type | Meaning |
|---|---|---|
| `version` | int |  |

- Errors: NOT_FOUND, VERSION_CONFLICT, CODE_IN_USE, TYPE_IN_USE, UNAUTHENTICATED, FORBIDDEN

- Reads: unit_types, reservations, reservation_items

- Writes: unit_types, activity_logs

- inventory_mode cannot change while future bookings exist. is_active false needs no future booking. Both give TYPE_IN_USE. The database row is flat: fields go at the top level of the body.

#### B41 `GET /admin/rooms`

Single rooms. Access: Staff: owner, manager, front desk, accountant, marketing. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `room_type_id` | query | int | N |  |

| Output | Type | Meaning |
|---|---|---|
| `items` | list | All fields of B42, plus id, version, photos_count |

- Errors: UNAUTHENTICATED, FORBIDDEN

- Reads: units, unit_photos

- Writes: none

#### B42 `POST /admin/rooms`

Add a room. Access: Staff: owner, manager. Limit: 30 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `room_type_id` | body | int | Y |  |
| `code` | body | str | Y | 1 to 16 characters, unique in the hotel |
| `name` | body | str | Y | 1 to 120 characters |
| `floor_rate_idr` | body | int | N | 0 or more |
| `ceiling_rate_idr` | body | int | N | Not below floor_rate_idr |
| `floor` | body | str | N | At most 16 characters |
| `bookable_online` | body | bool | N | Default true |

| Output | Type | Meaning |
|---|---|---|
| `id` | int |  |
| `version` | int |  |

- Errors: CODE_IN_USE, NOT_FOUND, UNIQUE_TYPE_HAS_ROOM, UNAUTHENTICATED, FORBIDDEN

- Reads: unit_types

- Writes: units, activity_logs

- Guest limits and fees come from the type. A unique type can hold one room only.

#### B43 `PATCH /admin/rooms/{id}`

Change or switch off a room. Access: Staff: owner, manager. Limit: 30 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | int | Y |  |
| `version` | body | int | Y |  |
| `changes` | body | object | Y | Fields of B42 and is_active, sort_order |

| Output | Type | Meaning |
|---|---|---|
| `version` | int |  |

- Errors: NOT_FOUND, VERSION_CONFLICT, CODE_IN_USE, ROOM_IN_USE, UNAUTHENTICATED, FORBIDDEN

- Reads: units, unit_nights

- Writes: units, activity_logs

- is_active false needs no future night in use, else ROOM_IN_USE with the first date in details. Fields go at the top level of the body.

#### B44 `POST /admin/photos`

Upload one photo. Multipart form. Access: Staff: owner, manager. Limit: 30 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `room_type_id` | body | int | N | Exactly one of room_type_id or room_id |
| `room_id` | body | int | N |  |
| `file` | body | file | Y | JPEG, PNG or WebP, at most 10 MB, at least 1600 pixels wide |
| `alt_text` | body | str | Y | 3 to 160 characters |

| Output | Type | Meaning |
|---|---|---|
| `id` | int |  |
| `url_400` | str |  |

- Errors: FILE_TOO_LARGE, FILE_TYPE_NOT_ALLOWED, IMAGE_TOO_SMALL, TOO_MANY_PHOTOS, NOT_FOUND, UNAUTHENTICATED, FORBIDDEN

- Reads: unit_photos

- Writes: unit_photos, activity_logs

- At most 30 photos for one type or room. The first photo becomes the cover. Before the reply: turn the image upright, remove all metadata, make WebP copies 1600, 800 and 400 pixels wide, and keep the original private.

#### B45 `GET /admin/photos`

Photos of one type or room. Access: Staff: owner, manager, front desk, accountant, marketing. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `room_type_id` | query | int | N | Exactly one of room_type_id or room_id |
| `room_id` | query | int | N |  |

| Output | Type | Meaning |
|---|---|---|
| `items` | list | id, url_400, alt_text, caption, is_cover, sort_order |

- Errors: NOT_FOUND, UNAUTHENTICATED, FORBIDDEN

- Reads: unit_photos

- Writes: none

#### B46 `PATCH /admin/photos/{id}`

Change text, cover or order. Access: Staff: owner, manager. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | int | Y |  |
| `alt_text` | body | str | N | 3 to 160 characters |
| `caption` | body | str | N | At most 200 characters |
| `is_cover` | body | bool | N | True removes the cover mark from the others |
| `sort_order` | body | int | N | 0 to 999 |

| Output | Type | Meaning |
|---|---|---|
| `saved` | bool | True |

- Errors: NOT_FOUND, UNAUTHENTICATED, FORBIDDEN

- Reads: none

- Writes: unit_photos

#### B47 `DELETE /admin/photos/{id}`

Remove a photo. Access: Staff: owner, manager. Limit: 30 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | int | Y |  |

| Output | Type | Meaning |
|---|---|---|
| `deleted` | bool | True |

- Errors: NOT_FOUND, UNAUTHENTICATED, FORBIDDEN

- Reads: none

- Writes: unit_photos, activity_logs

- When the cover goes, the next photo becomes cover.

#### B48 `GET /admin/rate-plans`

Rate plans. Access: Staff: owner, manager, front desk, accountant, marketing. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `none` |  |  |  | No fields. |

| Output | Type | Meaning |
|---|---|---|
| `items` | list | All fields of B49, plus id, version |

- Errors: UNAUTHENTICATED, FORBIDDEN

- Reads: rate_plans, unit_rate_plans

- Writes: none

#### B49 `POST /admin/rate-plans`

Add a rate plan. Access: Staff: owner, manager. Limit: 30 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `code` | body | str | Y | 2 to 16 capital letters or digits, unique |
| `name` | body | str | Y | 2 to 120 characters |
| `policy_id` | body | int | Y | Cancel and deposit rule |
| `derivation_type` | body | str | Y | none, percent or fixed_idr |
| `derivation_value` | body | int | N | percent: -90 to 200. fixed_idr: -1000000000 to 1000000000 |
| `min_nights` | body | int | N | 1 to 90 |
| `max_nights` | body | int | N | min_nights to 90 |
| `advance_purchase_min_days` | body | int | N | 0 to 540 |
| `booking_from` | body | date | N | First day the plan can be booked |
| `booking_until` | body | date | N | Not before booking_from |
| `stay_from` | body | date | N | First night |
| `stay_until` | body | date | N | Not before stay_from |
| `meals_included` | body | str | N | none, breakfast, half_board or full_board |
| `is_public` | body | bool | N | Default true |
| `room_ids` | body | list of int | Y | At least one room |

| Output | Type | Meaning |
|---|---|---|
| `id` | int |  |
| `version` | int |  |

- Errors: CODE_IN_USE, NOT_FOUND, UNAUTHENTICATED, FORBIDDEN

- Reads: none

- Writes: rate_plans, unit_rate_plans, activity_logs

#### B50 `PATCH /admin/rate-plans/{id}`

Change or stop a rate plan. Access: Staff: owner, manager. Limit: 30 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | int | Y |  |
| `version` | body | int | Y |  |
| `changes` | body | object | Y | Fields of B49 and is_active, sort_order |

| Output | Type | Meaning |
|---|---|---|
| `version` | int |  |

- Errors: NOT_FOUND, VERSION_CONFLICT, CODE_IN_USE, UNAUTHENTICATED, FORBIDDEN

- Reads: none

- Writes: rate_plans, unit_rate_plans, activity_logs

- Old bookings keep their stored price and rule. Fields go at the top level of the body.

#### B51 `GET /admin/policies`

Cancel and deposit rules. Access: Staff: owner, manager, front desk, accountant, marketing. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `none` |  |  |  | No fields. |

| Output | Type | Meaning |
|---|---|---|
| `items` | list | All fields of B52, plus id, version |

- Errors: UNAUTHENTICATED, FORBIDDEN

- Reads: policies

- Writes: none

#### B52 `POST /admin/policies`

Add a cancel and deposit rule. Access: Staff: owner, manager. Limit: 30 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `code` | body | str | Y | 2 to 24 characters, unique |
| `name` | body | str | Y | 2 to 120 characters |
| `preset` | body | str | Y | flexible, moderate, strict, non_refundable or custom |
| `windows` | body | list | Y | days_before 0 to 365 and refund_percent 0 to 100. Days unique. Percent must not rise as days fall |
| `refund_basis` | body | str | N | percent_of_paid (default) or percent_of_total |
| `deposit_percent` | body | int | Y | 0 to 100. 0 means pay at hotel |
| `balance_due_days` | body | int | Y | 0 to 365 |
| `description` | body | str | Y | Guest text, 10 to 1000 characters |
| `is_default` | body | bool | N |  |

| Output | Type | Meaning |
|---|---|---|
| `id` | int |  |
| `version` | int |  |

- Errors: CODE_IN_USE, UNAUTHENTICATED, FORBIDDEN

- Reads: none

- Writes: policies, activity_logs

#### B53 `PATCH /admin/policies/{id}`

Change a rule. Access: Staff: owner, manager. Limit: 30 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | int | Y |  |
| `version` | body | int | Y |  |
| `changes` | body | object | Y | Fields of B52 |

| Output | Type | Meaning |
|---|---|---|
| `version` | int |  |

- Errors: NOT_FOUND, VERSION_CONFLICT, CODE_IN_USE, UNAUTHENTICATED, FORBIDDEN

- Reads: none

- Writes: policies, activity_logs

- Old bookings keep their stored rule. Fields go at the top level of the body.

#### B54 `GET /admin/house-rules`

Current house rules. Access: Staff: owner, manager, front desk, accountant, marketing. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `none` |  |  |  | No fields. |

| Output | Type | Meaning |
|---|---|---|
| `version` | int |  |
| `content` | str | Plain text |
| `translations` | object | Indonesian text |

- Errors: UNAUTHENTICATED, FORBIDDEN

- Reads: house_rules

- Writes: none

#### B55 `PUT /admin/house-rules`

Save new house rules as a new version. Access: Staff: owner, manager. Limit: 10 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `version` | body | int | Y | Current version, 0 when none |
| `content` | body | str | Y | 10 to 20000 characters |
| `content_id` | body | str | N | Indonesian text |

| Output | Type | Meaning |
|---|---|---|
| `version` | int |  |

- Errors: VERSION_CONFLICT, UNAUTHENTICATED, FORBIDDEN

- Reads: none

- Writes: house_rules, activity_logs

- Inserts a new row. Signed bookings keep the version number they accepted and its text.

#### B56 `GET /admin/rate-grid`

Price and limits for each room and night. Access: Staff: owner, manager, front desk, accountant, marketing. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `from` | query | date | Y |  |
| `days` | query | int | N | 7 to 62, default 14 |
| `room_type_id` | query | int | N |  |

| Output | Type | Meaning |
|---|---|---|
| `rooms` | list | id, name, type, nights |
| `rooms[].nights` | list | date, price_idr, source (date, season, base), season_name, min_nights, closed_to_arrival, closed_to_departure, stop_sell, used_by (empty, hold, booking or block), note |

- Errors: UNAUTHENTICATED, FORBIDDEN

- Reads: units, unit_types, date_overrides, seasons, season_rates, weekday_rules, unit_nights, reservations, blocks

- Writes: none

- price_idr is the night price before the rate plan change (section 3.8).

#### B57 `PUT /admin/rate-grid`

Change many room nights at once. Access: Staff: owner, manager. Limit: 30 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `room_ids` | body | list of int | Y | 1 to 200 |
| `from` | body | date | Y | Not in the past |
| `to` | body | date | Y | Last night, not before from, at most 366 nights |
| `weekdays` | body | list of int | N | 1 Monday to 7 Sunday. Empty means all |
| `price_idr` | body | int | N | 10000 to 1000000000 |
| `min_nights` | body | int | N | 1 to 90 |
| `closed_to_arrival` | body | bool | N |  |
| `closed_to_departure` | body | bool | N |  |
| `stop_sell` | body | bool | N |  |
| `note` | body | str | N | At most 200 characters |
| `clear` | body | list of str | N | Field names to remove from these nights |
| `loaded_at` | body | time | N | Time at which the grid loaded. A night that changed later makes the answer VERSION_CONFLICT. |

| Output | Type | Meaning |
|---|---|---|
| `nights_changed` | int |  |

- Errors: VALIDATION_FAILED, NOT_FOUND, UNAUTHENTICATED, FORBIDDEN, VERSION_CONFLICT

- Reads: none

- Writes: date_overrides, activity_logs

- One transaction. A field that is not sent stays as it is. Existing bookings do not change.

#### B58 `GET /admin/seasons`

Seasons with their room prices. Access: Staff: owner, manager, front desk, accountant, marketing. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `none` |  |  |  | No fields. |

| Output | Type | Meaning |
|---|---|---|
| `items` | list | id, name, start_date, end_date, priority, color, rates (room_id, price_idr, min_nights) |

- Errors: UNAUTHENTICATED, FORBIDDEN

- Reads: seasons, season_rates

- Writes: none

#### B59 `POST /admin/seasons`

Add or replace a season. Access: Staff: owner, manager. Limit: 30 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | body | int | N | Given to replace |
| `name` | body | str | Y | 2 to 80 characters |
| `start_date` | body | date | Y |  |
| `end_date` | body | date | Y | Last night, not before start_date |
| `priority` | body | int | N | 0 to 1000, default 10. The higher number wins |
| `color` | body | str | N | #RRGGBB |
| `rates` | body | list | Y | room_id, price_idr 0 to 1000000000, min_nights 1 to 90 |

| Output | Type | Meaning |
|---|---|---|
| `id` | int |  |

- Errors: NOT_FOUND, UNAUTHENTICATED, FORBIDDEN

- Reads: none

- Writes: seasons, season_rates, activity_logs

- price_idr 0 means the room uses its base price in this season.

#### B60 `DELETE /admin/seasons/{id}`

Remove a season. Access: Staff: owner, manager. Limit: 30 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | int | Y |  |

| Output | Type | Meaning |
|---|---|---|
| `deleted` | bool | True |

- Errors: NOT_FOUND, UNAUTHENTICATED, FORBIDDEN

- Reads: none

- Writes: seasons, season_rates, activity_logs

#### B74 `POST /admin/seasons/copy`

Copy the seasons of one year to another year. Access: Staff: owner, manager. Limit: 5 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `from_year` | body | int | Y | 2020 to 2100 |
| `to_year` | body | int | Y | After from_year |
| `price_change_percent` | body | int | N | -50 to 200, default 0 |

| Output | Type | Meaning |
|---|---|---|
| `seasons_created` | int |  |

- Errors: SEASON_EXISTS, UNAUTHENTICATED, FORBIDDEN

- Reads: seasons, season_rates

- Writes: seasons, season_rates, activity_logs

- Dates keep day and month. 29 February becomes 28 February. SEASON_EXISTS when the target year already has a season with the same name. Prices round as section 3.8 says.

#### B61 `GET /admin/weekday-rules`

Weekday price and arrival rules. Access: Staff: owner, manager, front desk, accountant, marketing. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `none` |  |  |  | No fields. |

| Output | Type | Meaning |
|---|---|---|
| `items` | list | room_id, weekday, adjustment_type, adjustment_value, arrival_allowed |

- Errors: UNAUTHENTICATED, FORBIDDEN

- Reads: weekday_rules

- Writes: none

#### B62 `PUT /admin/weekday-rules`

Set the seven weekday rules of one or more rooms. Access: Staff: owner, manager. Limit: 30 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `room_ids` | body | list of int | Y | 1 to 200 |
| `days` | body | list | Y | 7 items: weekday, adjustment_type (none, percent, fixed_idr), adjustment_value, arrival_allowed |

| Output | Type | Meaning |
|---|---|---|
| `saved` | bool | True |

- Errors: VALIDATION_FAILED, NOT_FOUND, UNAUTHENTICATED, FORBIDDEN

- Reads: none

- Writes: weekday_rules, activity_logs

#### B63 `POST /admin/blocks`

Close a room for dates. Access: Staff: owner, manager, front desk. Limit: 30 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `room_id` | body | int | Y |  |
| `from` | body | date | Y | Not in the past |
| `to` | body | date | Y | Day the room opens again, after from, at most 366 nights |
| `block_type` | body | str | Y | owner_stay, maintenance, closed or staff_use |
| `note` | body | str | N | At most 200 characters |

| Output | Type | Meaning |
|---|---|---|
| `id` | int |  |

- Errors: ROOM_TAKEN, NOT_FOUND, UNAUTHENTICATED, FORBIDDEN

- Reads: none

- Writes: blocks, unit_nights, activity_logs

- ROOM_TAKEN gives the first taken date in details. The front desk can use this request.

#### B64 `DELETE /admin/blocks/{id}`

Open a closed room again. Access: Staff: owner, manager, front desk. Limit: 30 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | int | Y |  |

| Output | Type | Meaning |
|---|---|---|
| `deleted` | bool | True |

- Errors: NOT_FOUND, UNAUTHENTICATED, FORBIDDEN

- Reads: none

- Writes: blocks, unit_nights, activity_logs

#### B65 `GET /admin/extras`

Extras a guest can add. Access: Staff: owner, manager, front desk, marketing. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `none` |  |  |  | No fields. |

| Output | Type | Meaning |
|---|---|---|
| `items` | list | All fields of B66, plus id, version |

- Errors: UNAUTHENTICATED, FORBIDDEN

- Reads: addons

- Writes: none

#### B66 `POST /admin/extras`

Add or change an extra. Access: Staff: owner, manager, marketing. Limit: 30 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | body | int | N | Given to change |
| `version` | body | int | N | Required with id |
| `name` | body | str | Y | 2 to 120 characters |
| `description` | body | str | N | At most 500 characters |
| `pricing_mode` | body | str | Y | per_stay, per_night or per_guest |
| `price_idr` | body | int | Y | 0 to 100000000 |
| `max_quantity` | body | int | N | 1 to 99, default 10 |
| `is_public` | body | bool | N | Default true |
| `is_active` | body | bool | N | Default true |

| Output | Type | Meaning |
|---|---|---|
| `id` | int |  |
| `version` | int |  |

- Errors: NOT_FOUND, VERSION_CONFLICT, UNAUTHENTICATED, FORBIDDEN

- Reads: none

- Writes: addons, activity_logs

#### B67 `GET /public/extras`

Extras shown in the cart. Access: Anyone. Limit: 60 each minute for one address.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `hotel` | query | str | N | As A01 |
| `locale` | query | str | N | en or id |

| Output | Type | Meaning |
|---|---|---|
| `items` | list | addon_id, name, description, pricing_mode, price_idr, max_quantity |

- Errors: none

- Reads: addons

- Writes: none

#### B68 `GET /admin/vouchers`

Voucher codes and their use. Access: Staff: owner, manager, front desk, marketing. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `none` |  |  |  | No fields. |

| Output | Type | Meaning |
|---|---|---|
| `items` | list | All fields of B69, plus id, version, uses_count |

- Errors: UNAUTHENTICATED, FORBIDDEN

- Reads: promo_codes

- Writes: none

#### B69 `POST /admin/vouchers`

Add a voucher or change its limits. Access: Staff: owner, manager, marketing. Limit: 30 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | body | int | N | Given to change. code and discount cannot change after a first use |
| `version` | body | int | N | Required with id |
| `code` | body | str | Y | 3 to 40 letters, digits or hyphens, saved in capitals |
| `discount_type` | body | str | Y | percent or fixed_idr |
| `discount_value` | body | int | Y | percent 1 to 80. fixed_idr 1000 to 1000000000 |
| `min_nights` | body | int | N | 1 to 90 |
| `valid_from` | body | date | N | Booking date |
| `valid_until` | body | date | N | Not before valid_from |
| `stay_from` | body | date | N | First night |
| `stay_until` | body | date | N | Not before stay_from |
| `max_uses` | body | int | N | 1 to 100000, empty means no limit |
| `room_ids` | body | list of int | N | Empty means all rooms |
| `is_active` | body | bool | N | Default true |

| Output | Type | Meaning |
|---|---|---|
| `id` | int |  |
| `version` | int |  |

- Errors: CODE_IN_USE, NOT_FOUND, VERSION_CONFLICT, VOUCHER_USED, UNAUTHENTICATED, FORBIDDEN

- Reads: none

- Writes: promo_codes, activity_logs

#### H01 `PUT /staff/units/{id}/links`

Sets the rooms inside a whole unit. Access: Staff: owner, manager. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the row. |
| `part_unit_ids` | body | list | Y | Rooms of the same hotel. Empty removes the links. |

| Output | Type | Meaning |
|---|---|---|
| `parts` | list | Rooms inside. |

- Errors: FORBIDDEN, VALIDATION_FAILED, NOT_FOUND, LINK_CLASH

- Reads: units, unit_links, unit_nights

- Writes: unit_links, unit_nights, activity_logs

- Rules 6.2.16 and 6.2.18.

## 6.10 Error messages

| Code | Condition | Message shown to staff | System action |
|---|---|---|---|
| VERSION_CONFLICT | A second user saved first | Someone else changed this. Load it again and try again. | No change. |
| FORBIDDEN | The role cannot do the action | Your role cannot do this. | No change. |
| NOT_FOUND | The record does not exist, or the user cannot see it | This record was not found. | No change. |
| CODE_IN_USE | A code is used two times | This code is already used. | No change. |
| TYPE_IN_USE | A room type has future bookings | This room type has future bookings. | No change. |
| ROOM_IN_USE | A room has a future booking or block | This room is booked or closed from {date}. | No change. |
| UNIQUE_TYPE_HAS_ROOM | A second room for a type of one | A one of a kind room type can hold 1 room. | No change. |
| IMAGE_TOO_SMALL | A photo is narrower than 1600 pixels | The photo must be at least 1600 pixels wide. | Refuses the file. |
| TOO_MANY_PHOTOS | More than 30 photos | 30 photos is the limit. Remove one first. | Refuses the file. |
| SEASON_EXISTS | The target year has a season with the same name | That year already has these seasons. | Copies nothing. |
| VOUCHER_USED | Change of a used code or discount | A used voucher keeps its code and discount. | No change. |
| LINK_CLASH | 2 linked rooms have a booking on the same night | These rooms have bookings on {date}. Change one booking first. | No link. |

## 6.12 Tests

The example hotel has the room type Garden Villa with rooms GV1, GV2 and GV3, and the room type Pool Suite with 1 room.
