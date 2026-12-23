# 08 Data dictionary

PostgreSQL 16. Every table with account_id has forced row level security, except access_tokens. Money is BIGINT whole rupiah. Moments are TIMESTAMPTZ in UTC. Stay dates are DATE in hotel time. "new" marks a table or column that this volume adds.

## 08.1 Tables

### accounts

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | no | automatic number | primary key | Row number |
| slug | VARCHAR(63) | no |   | unique | Sub-domain name of the business |
| name | VARCHAR(160) | no |   |   | Business name shown to guests |
| custom_domain | VARCHAR(255) | yes |   | unique | Own web address |
| reference_prefix | VARCHAR(8) | no | 'RZV' |   | Start of booking numbers |
| timezone | VARCHAR(64) | no | 'Asia/Makassar' |   | Default time zone |
| currency | CHAR(3) | no | 'IDR' |   | Always IDR |
| plan_tier | VARCHAR(32) | no | 'growth_ai' | one of: starter_direct, growth_ai, pro_multi | Not used in Volume 1 |
| monthly_ai_turn_cap | INTEGER | no | 3000 |   | Not used in Volume 1 |
| doku_environment | VARCHAR(16) | no | 'sandbox' | one of: sandbox, production | sandbox or production |
| doku_client_id | VARCHAR(128) | yes |   |   | DOKU client ID |
| doku_secret_key_enc | TEXT | yes |   |   | DOKU secret, encrypted with AES-256-GCM |
| tax_percent | NUMERIC(5,2) | no | 10.00 |   | Tax rate |
| service_charge_percent | NUMERIC(5,2) | no | 10.00 |   | Service charge rate |
| tax_mode | VARCHAR(16) | no | 'added' | one of: added, included | added: tax comes on top. included: prices already hold it |
| tax_compounds_on_service | BOOLEAN | no | TRUE |   | True when tax also applies to the service charge |
| rounding_step_idr | INTEGER | no | 1000 |   | Night prices round to this step |
| rounding_mode | VARCHAR(16) | no | 'nearest' | one of: nearest, up, down, none | How they round |
| settings | JSONB | no | '{}'::jsonb |   | JSON with the keys in 08.2 |
| is_active | BOOLEAN | no | TRUE |   | False stops the business |
| created_at | TIMESTAMPTZ | no | NOW() |   | When the row was made |
| updated_at | TIMESTAMPTZ | no | NOW() |   | When it last changed |
| row_version | INTEGER | no | 1 | new in Volume 1 | Goes up by 1 on each change, used to stop two people overwriting each other |

### properties

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | no | automatic number | primary key | Row number |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| code | VARCHAR(32) | no |   |   | Short code |
| name | VARCHAR(160) | no |   |   | Hotel name |
| slug | VARCHAR(120) | no |   |   | Name used in links |
| property_type | VARCHAR(24) | no | 'villa' | one of: villa, hotel, resort, wellness, dining | Kind of property |
| street | VARCHAR(255) | yes |   |   | Street address |
| desa | VARCHAR(120) | yes |   |   | Village |
| kecamatan | VARCHAR(120) | yes |   |   | District |
| kabupaten | VARCHAR(120) | yes |   |   | Regency or city |
| province | VARCHAR(120) | yes | 'Bali' |   | Province |
| postal_code | VARCHAR(16) | yes |   |   | Postcode |
| country_code | CHAR(2) | no | 'ID' |   | Country |
| latitude | NUMERIC(10,7) | yes |   |   | Map position |
| longitude | NUMERIC(10,7) | yes |   |   | Map position |
| whatsapp_e164 | VARCHAR(24) | yes |   |   | WhatsApp number shown to guests |
| email | VARCHAR(190) | yes |   |   | Hotel email |
| check_in_time | TIME | no | '15:00' |   | Earliest arrival time |
| check_out_time | TIME | no | '10:00' |   | Latest departure time |
| turnover_buffer_minutes | SMALLINT | no | 180 |   | Not used in Volume 1 |
| current_business_date | DATE | no | CURRENT_DATE |   | Not used in Volume 1 |
| onboarding_completed_at | TIMESTAMPTZ | yes |   |   | Go live time. Empty means online booking is closed |
| settings | JSONB | no | '{}'::jsonb |   | JSON with description |
| is_active | BOOLEAN | no | TRUE |   | False hides the hotel |
| created_at | TIMESTAMPTZ | no | NOW() |   | When the row was made |
| updated_at | TIMESTAMPTZ | no | NOW() |   | When it last changed |
| row_version | INTEGER | no | 1 | new in Volume 1 | Goes up by 1 on each change, used to stop two people overwriting each other |

Table rules: `UNIQUE (account_id, code)`; `UNIQUE (account_id, slug)`

### users

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | no | automatic number | primary key | Row number |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| name | VARCHAR(160) | no |   |   | Staff name |
| email | VARCHAR(190) | no |   |   | Sign-in email, unique in the business |
| password_hash | TEXT | yes |   | empty allowed from Volume 1 | Argon2id hash. Empty until the invite is used |
| role | VARCHAR(24) | no |   | one of: owner, manager, reservations, housekeeping, accountant, marketing, developer | owner, manager, reservations (front desk), housekeeping, accountant or marketing. developer is not offered in Volume 1 |
| property_scope | BIGINT[] | yes |   |   | Hotel IDs the user can see, empty means all |
| unit_scope | BIGINT[] | yes |   |   | Room IDs the user can see, empty means all |
| totp_secret_enc | TEXT | yes |   |   | Authenticator secret, encrypted |
| totp_enabled_at | TIMESTAMPTZ | yes |   |   | When app second factor was turned on |
| totp_last_counter | BIGINT | yes |   |   | Last accepted app code step, so a code works once |
| email_2fa_enabled_at | TIMESTAMPTZ | yes |   |   | When email second factor was turned on |
| email_verified_at | TIMESTAMPTZ | yes |   |   | When the email was proven |
| pending_email | VARCHAR(190) | yes |   |   | Not used in Volume 1 |
| phone_e164 | VARCHAR(24) | yes |   |   | Not used in Volume 1 |
| phone_verified_at | TIMESTAMPTZ | yes |   |   | Not used in Volume 1 |
| pending_phone_e164 | VARCHAR(24) | yes |   |   | Not used in Volume 1 |
| preferred_locale | VARCHAR(8) | no | 'en' |   | en or id |
| password_changed_at | TIMESTAMPTZ | no | NOW() |   | Last password change |
| last_login_at | TIMESTAMPTZ | yes |   |   | Last sign in |
| is_active | BOOLEAN | no | TRUE |   | False blocks sign in |
| created_at | TIMESTAMPTZ | no | NOW() |   | When the row was made |
| updated_at | TIMESTAMPTZ | no | NOW() |   | When it last changed |

Table rules: `UNIQUE (account_id, email)`

### user_sessions

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | VARCHAR(128) | no |   | primary key | SHA-256 of the cookie value |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| user_id | BIGINT | no |   | points to users | Staff member |
| password_sig | VARCHAR(64) | no |   |   | Changes when the password changes, which ends the session |
| two_factor_verified_at | TIMESTAMPTZ | yes |   |   | When the second factor passed. Empty means step one only |
| active_property_id | BIGINT | yes |   | points to properties | Hotel chosen in the top bar |
| ip_address | INET | yes |   |   | Address at sign in |
| user_agent | TEXT | yes |   |   | Browser |
| expires_at | TIMESTAMPTZ | no |   |   | End time: 7 days at most |
| last_active_at | TIMESTAMPTZ | no | NOW() |   | Ends the session after 12 idle hours |

### guest_users

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | no | automatic number | primary key | Row number |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| full_name | VARCHAR(160) | no |   |   | Guest name |
| email | VARCHAR(190) | no |   |   | Proven email |
| password_hash | TEXT | yes |   |   | Not used in Volume 1 |
| google_sub | VARCHAR(128) | yes |   |   | Google account number |
| whatsapp_e164 | VARCHAR(24) | yes |   |   | Phone |
| email_verified_at | TIMESTAMPTZ | yes |   |   | When the code was used |
| whatsapp_verified_at | TIMESTAMPTZ | yes |   |   | Not used in Volume 1 |
| preferred_locale | VARCHAR(8) | no | 'en' |   | en or id |
| password_changed_at | TIMESTAMPTZ | no | NOW() |   | Not used in Volume 1 |
| created_at | TIMESTAMPTZ | no | NOW() |   | When the row was made |
| updated_at | TIMESTAMPTZ | no | NOW() |   | When it last changed |

Table rules: `UNIQUE (account_id, email)`

### guest_sessions

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | VARCHAR(128) | no |   | primary key | SHA-256 of the cookie value |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| guest_user_id | BIGINT | no |   | points to guest_users | Guest account |
| password_sig | VARCHAR(64) | no |   |   | Session signature |
| ip_address | INET | yes |   |   | Address at sign in |
| user_agent | TEXT | yes |   |   | Browser |
| expires_at | TIMESTAMPTZ | no |   |   | 30 days after last use |
| last_active_at | TIMESTAMPTZ | no | NOW() |   | Last request |

### auth_verification_tokens

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | no | automatic number | primary key | Row number |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| guard_scope | VARCHAR(16) | no |   | one of: staff, guest | staff or guest |
| purpose | VARCHAR(32) | no |   | one of: password_reset, email_2fa, email_verify, phone_verify, magic_portal | password_reset for reset and invite links, email_2fa for staff codes, email_verify for guest codes |
| target_identifier | VARCHAR(190) | no |   |   | Email address |
| token_hash | VARCHAR(128) | no |   |   | SHA-256 of the code or link token |
| attempts | SMALLINT | no | 0 |   | Wrong tries, 5 ends it |
| resend_available_at | TIMESTAMPTZ | yes |   |   | Earliest next send |
| expires_at | TIMESTAMPTZ | no |   |   | End time |
| consumed_at | TIMESTAMPTZ | yes |   |   | When used |
| created_at | TIMESTAMPTZ | no | NOW() |   | When the row was made |

### unit_types

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | no | automatic number | primary key | Row number |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| property_id | BIGINT | no |   | points to properties | Hotel |
| code | VARCHAR(32) | no |   |   | Short code, unique |
| name | VARCHAR(160) | no |   |   | Name shown to guests |
| slug | VARCHAR(120) | no |   |   | Name used in links, made from the name |
| inventory_mode | VARCHAR(16) | no | 'unique' | one of: unique, pooled | pooled or unique |
| short_description | VARCHAR(240) | yes |   |   | Card text |
| description | TEXT | yes |   |   | Full text |
| before_you_book_notes | TEXT | yes |   |   | Warnings shown before booking |
| bedrooms | SMALLINT | no | 1 |   | Count |
| bathrooms | SMALLINT | no | 1 |   | Count |
| size_sqm | INTEGER | yes |   |   | Size in square metres |
| guests_included | SMALLINT | no | 2 |   | Guests covered by the price |
| max_guests | SMALLINT | no | 2 |   | Most guests in one room |
| base_rate_idr | BIGINT | no |   |   | Night price when nothing else applies |
| extra_guest_fee_idr | BIGINT | no | 0 |   | Fee for each guest above the included number, each night |
| cleaning_fee_idr | BIGINT | no | 0 |   | Fee once for each stay and room |
| default_min_nights | SMALLINT | no | 1 |   | Smallest stay |
| amenity_codes | TEXT[] | no | '{}' |   | Amenity list |
| card_icon_codes | TEXT[] | no | '{}' |   | Up to 4 amenities shown on the card: the first 4 |
| translations | JSONB | no | '{}'::jsonb |   | JSON with id texts |
| sort_order | SMALLINT | no | 0 |   | Order in lists |
| is_active | BOOLEAN | no | TRUE |   | False hides it |
| created_at | TIMESTAMPTZ | no | NOW() |   | When the row was made |
| updated_at | TIMESTAMPTZ | no | NOW() |   | When it last changed |
| bed_setup | VARCHAR(120) | yes |   | new in Volume 1 | Bed text |
| row_version | INTEGER | no | 1 | new in Volume 1 | Goes up by 1 on each change, used to stop two people overwriting each other |

Table rules: `UNIQUE (account_id, code)`; `UNIQUE (account_id, property_id, slug)`

### units

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | no | automatic number | primary key | Row number |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| property_id | BIGINT | no |   | points to properties | Hotel |
| unit_type_id | BIGINT | yes |   | points to unit_types | Room type |
| villa_owner_id | BIGINT | yes |   | points to villa_owners | Not used in Volume 1 |
| management_fee_percent | NUMERIC(5,2) | yes |   |   | Not used in Volume 1 |
| code | VARCHAR(32) | no |   |   | Short code, unique |
| name | VARCHAR(160) | no |   |   | Room name |
| slug | VARCHAR(120) | no |   |   | Name used in links |
| room_number | VARCHAR(24) | yes |   |   | Same as code |
| floor | VARCHAR(24) | yes |   |   | Floor |
| short_description | VARCHAR(240) | yes |   |   | Own card text for a unique room |
| description | TEXT | yes |   |   | Own text for a unique room |
| before_you_book_notes | TEXT | yes |   |   | Own warnings |
| wifi_ssid | VARCHAR(120) | yes |   |   | Not used in Volume 1 |
| wifi_password_enc | TEXT | yes |   |   | Not used in Volume 1 |
| safe_instructions_enc | TEXT | yes |   |   | Not used in Volume 1 |
| bedrooms | SMALLINT | no | 1 |   | Copy from the type (V1-15) |
| bathrooms | SMALLINT | no | 1 |   | Copy from the type |
| size_sqm | INTEGER | yes |   |   | Copy from the type |
| guests_included | SMALLINT | no | 2 |   | Copy from the type |
| max_guests | SMALLINT | no | 2 |   | Copy from the type |
| amenity_codes | TEXT[] | no | '{}' |   | Copy from the type |
| card_icon_codes | TEXT[] | no | '{}' |   | Copy from the type |
| exclude_from_stats | BOOLEAN | no | FALSE |   | Not used in Volume 1 |
| pets_allowed | BOOLEAN | no | FALSE |   | Not used in Volume 1 |
| pets_terms | TEXT | yes |   |   | Not used in Volume 1 |
| housekeeping_status | VARCHAR(24) | no | 'clean' | one of: dirty, clean, inspected, out_of_order | Not used in Volume 1 |
| housekeeping_notes | TEXT | yes |   |   | Not used in Volume 1 |
| housekeeping_updated_at | TIMESTAMPTZ | yes |   |   | Not used in Volume 1 |
| housekeeping_updated_by | BIGINT | yes |   | points to users | Not used in Volume 1 |
| base_rate_idr | BIGINT | no |   |   | Copy from the type. Used by rule C-2 |
| extra_guest_fee_idr | BIGINT | no | 0 |   | Copy from the type |
| cleaning_fee_idr | BIGINT | no | 0 |   | Copy from the type |
| default_min_nights | SMALLINT | no | 1 |   | Copy from the type |
| floor_rate_idr | BIGINT | yes |   |   | Lowest night price allowed |
| ceiling_rate_idr | BIGINT | yes |   |   | Highest night price allowed |
| translations | JSONB | no | '{}'::jsonb |   | JSON with id texts |
| bookable_online | BOOLEAN | no | TRUE |   | False hides it from guests |
| sort_order | SMALLINT | no | 0 |   | Order, also the order rooms are given |
| is_active | BOOLEAN | no | TRUE |   | False removes it from sale |
| created_at | TIMESTAMPTZ | no | NOW() |   | When the row was made |
| updated_at | TIMESTAMPTZ | no | NOW() |   | When it last changed |
| row_version | INTEGER | no | 1 | new in Volume 1 | Goes up by 1 on each change, used to stop two people overwriting each other |

Table rules: `UNIQUE (account_id, code)`; `UNIQUE (account_id, slug)`; `CHECK (max_guests >= guests_included)`; `CHECK (ceiling_rate_idr IS NULL OR floor_rate_idr IS NULL OR ceiling_rate_idr >= floor_rate_idr)`

### unit_photos

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | no | automatic number | primary key | Row number |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| unit_id | BIGINT | yes |   | points to units | Room, or empty |
| unit_type_id | BIGINT | yes |   | points to unit_types | Type, or empty |
| r2_key_orig | TEXT | no |   |   | Private original file |
| r2_key_1600w | TEXT | no |   |   | Large copy |
| r2_key_800w | TEXT | no |   |   | Middle copy |
| r2_key_400w | TEXT | no |   |   | Small copy |
| width_px | INTEGER | no |   |   | Original width |
| height_px | INTEGER | no |   |   | Original height |
| alt_text | VARCHAR(255) | yes |   |   | Text for screen readers |
| caption | VARCHAR(255) | yes |   |   | Text under the photo |
| is_cover | BOOLEAN | no | FALSE |   | Shown first |
| sort_order | SMALLINT | no | 0 |   | Order |
| created_at | TIMESTAMPTZ | no | NOW() |   | When the row was made |

### policies

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | no | automatic number | primary key | Row number |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| code | VARCHAR(32) | no |   |   | Short code |
| name | VARCHAR(120) | no |   |   | Rule name |
| preset | VARCHAR(24) | no | 'moderate' | one of: flexible, moderate, strict, non_refundable, custom | Starting template |
| windows | JSONB | no |   |   | Refund steps |
| refund_basis | VARCHAR(24) | no | 'percent_of_paid' | one of: percent_of_total, percent_of_paid | Percent of what was paid or of the total |
| deposit_percent | SMALLINT | no | 30 | check: deposit_percent BETWEEN 0 AND 100 | Share due at booking, 0 means pay at hotel |
| balance_due_days | SMALLINT | no | 14 | check: balance_due_days >= 0 | Days before arrival when the rest is due |
| description | TEXT | yes |   |   | Guest text |
| translations | JSONB | no | '{}'::jsonb |   | JSON with id text |
| is_default | BOOLEAN | no | FALSE |   | Chosen first for new rate plans |
| version | INTEGER | no | 1 |   | Goes up on each change |
| created_at | TIMESTAMPTZ | no | NOW() |   | When the row was made |
| updated_at | TIMESTAMPTZ | no | NOW() |   | When it last changed |

Table rules: `UNIQUE (account_id, code)`

### house_rules

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | no | automatic number | primary key | Row number |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| property_id | BIGINT | no |   | points to properties | Hotel |
| content_md | TEXT | no |   |   | Rule text |
| quiet_hours_start | TIME | no | '22:00' |   | Not used in Volume 1 |
| quiet_hours_end | TIME | no | '07:00' |   | Not used in Volume 1 |
| noise_penalty_idr | BIGINT | no | 2500000 |   | Not used in Volume 1 (set to 0, rule GEN-09) |
| damage_deposit_idr | BIGINT | no | 0 |   | Not used in Volume 1 |
| damage_deposit_method | VARCHAR(32) | no | 'none' | one of: none, cash_on_arrival, auth_link, online | Not used in Volume 1 |
| translations | JSONB | no | '{}'::jsonb |   | JSON with id text |
| version | INTEGER | no | 1 |   | Version the guest signs |
| updated_at | TIMESTAMPTZ | no | NOW() |   | When it last changed |

### rate_plans

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | no | automatic number | primary key | Row number |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| policy_id | BIGINT | no |   | points to policies | Cancel and deposit rule |
| code | VARCHAR(32) | no |   |   | Short code |
| name | VARCHAR(120) | no |   |   | Guest name of the rate |
| description | TEXT | yes |   |   | Guest text |
| derivation_type | VARCHAR(16) | no | 'none' | one of: none, percent, fixed_idr | none, percent or fixed_idr |
| derivation_value | BIGINT | no | 0 |   | The change |
| min_nights | SMALLINT | no | 1 |   | Plan minimum |
| max_nights | SMALLINT | yes |   |   | Plan maximum |
| advance_purchase_min_days | SMALLINT | yes |   |   | Days ahead needed |
| booking_from | DATE | yes |   |   | Booking window start |
| booking_until | DATE | yes |   |   | Booking window end |
| stay_from | DATE | yes |   |   | Stay window start |
| stay_until | DATE | yes |   |   | Stay window end |
| display_from | DATE | yes |   |   | Not used in Volume 1 (no screen sets it, empty means always) |
| display_until | DATE | yes |   |   | Not used in Volume 1 (as display_from) |
| meals_included | VARCHAR(32) | no | 'none' | one of: none, breakfast, half_board, full_board | Meals in the price |
| translations | JSONB | no | '{}'::jsonb |   | JSON with id texts |
| is_public | BOOLEAN | no | TRUE |   | Shown online |
| is_active | BOOLEAN | no | TRUE |   | False stops it |
| sort_order | SMALLINT | no | 0 |   | Order |
| created_at | TIMESTAMPTZ | no | NOW() |   | When the row was made |
| updated_at | TIMESTAMPTZ | no | NOW() |   | When it last changed |
| row_version | INTEGER | no | 1 | new in Volume 1 | Goes up by 1 on each change, used to stop two people overwriting each other |

Table rules: `UNIQUE (account_id, code)`

### unit_rate_plans

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| unit_id | BIGINT | no |   | points to units | Room |
| rate_plan_id | BIGINT | no |   | points to rate_plans | Rate plan sold for that room |

Table rules: `PRIMARY KEY (unit_id, rate_plan_id)`

### seasons

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | no | automatic number | primary key | Row number |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| property_id | BIGINT | yes |   | points to properties | Hotel |
| name | VARCHAR(120) | no |   |   | Season name |
| start_date | DATE | no |   |   | First night |
| end_date | DATE | no |   |   | Last night |
| priority | SMALLINT | no | 10 |   | Higher wins when seasons overlap |
| color_hex | CHAR(7) | no | '#D97706' |   | Grid color |
| created_at | TIMESTAMPTZ | no | NOW() |   | When the row was made |

Table rules: `CHECK (end_date >= start_date)`

### season_rates

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | no | automatic number | primary key | Row number |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| season_id | BIGINT | no |   | points to seasons | Season |
| unit_id | BIGINT | no |   | points to units | Room |
| nightly_rate_idr | BIGINT | no |   | check: nightly_rate_idr >= 0 | Price, 0 means base price |
| min_nights | SMALLINT | yes |   | check: min_nights IS NULL OR min_nights >= 1 | Season minimum |

Table rules: `UNIQUE (season_id, unit_id)`

### date_overrides

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | no | automatic number | primary key | Row number |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| unit_id | BIGINT | no |   | points to units | Room |
| night_date | DATE | no |   |   | Night |
| nightly_rate_idr | BIGINT | yes |   | check: nightly_rate_idr IS NULL OR nightly_rate_idr >= 0 | Price for this night, empty means no override |
| min_nights | SMALLINT | yes |   | check: min_nights IS NULL OR min_nights >= 1 | Minimum for arrival on this night |
| closed_to_arrival | BOOLEAN | no | FALSE |   | No arrival this day |
| closed_to_departure | BOOLEAN | no | FALSE |   | No departure this day |
| stop_sell | BOOLEAN | no | FALSE |   | Night not sold |
| note | VARCHAR(200) | yes |   |   | Staff note |
| updated_at | TIMESTAMPTZ | no | NOW() |   | When it last changed |

Table rules: `UNIQUE (unit_id, night_date)`

### weekday_rules

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | no | automatic number | primary key | Row number |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| unit_id | BIGINT | no |   | points to units | Room |
| weekday | SMALLINT | no |   | check: weekday BETWEEN 1 AND 7 | 1 Monday to 7 Sunday |
| adjustment_type | VARCHAR(16) | no | 'none' | one of: none, percent, fixed_idr | none, percent or fixed_idr |
| adjustment_value | BIGINT | no | 0 |   | The change |
| arrival_allowed | BOOLEAN | no | TRUE |   | False blocks arrival on this weekday |

Table rules: `UNIQUE (unit_id, weekday)`

### addons

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | no | automatic number | primary key | Row number |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| property_id | BIGINT | yes |   | points to properties | Hotel |
| code | VARCHAR(32) | no |   |   | Made from the name |
| name | VARCHAR(160) | no |   |   | Extra name |
| description | TEXT | yes |   |   | Guest text |
| pricing_mode | VARCHAR(16) | no |   | one of: per_stay, per_night, per_guest | per_stay, per_night or per_guest |
| price_idr | BIGINT | no |   | check: price_idr >= 0 | Unit price |
| max_quantity | SMALLINT | no | 10 |   | Most for one booking |
| translations | JSONB | no | '{}'::jsonb |   | JSON with id texts |
| is_public | BOOLEAN | no | TRUE |   | Shown online |
| is_active | BOOLEAN | no | TRUE |   | False stops it |
| sort_order | SMALLINT | no | 0 |   | Order |
| row_version | INTEGER | no | 1 | new in Volume 1 | Goes up by 1 on each change, used to stop two people overwriting each other |

Table rules: `UNIQUE (account_id, code)`

### promo_codes

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | no | automatic number | primary key | Row number |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| code | VARCHAR(40) | no |   |   | Voucher code in capitals |
| description | VARCHAR(200) | yes |   |   | Staff note |
| discount_type | VARCHAR(16) | no |   | one of: percent, fixed_idr | percent or fixed_idr |
| discount_value | BIGINT | no |   | check: discount_value > 0 | The discount |
| min_nights | SMALLINT | no | 1 |   | Smallest stay |
| valid_from | DATE | yes |   |   | First booking date |
| valid_until | DATE | yes |   |   | Last booking date |
| stay_from | DATE | yes |   |   | First night allowed |
| stay_until | DATE | yes |   |   | Last night allowed |
| max_uses | INTEGER | yes |   |   | Use limit |
| uses_count | INTEGER | no | 0 | check: uses_count >= 0 | Uses taken by bookings and holds |
| applicable_unit_ids | BIGINT[] | yes |   |   | Rooms, empty means all |
| is_active | BOOLEAN | no | TRUE |   | False stops it |
| created_at | TIMESTAMPTZ | no | NOW() |   | When the row was made |
| row_version | INTEGER | no | 1 | new in Volume 1 | Goes up by 1 on each change, used to stop two people overwriting each other |

Table rules: `UNIQUE (account_id, code)`; `CHECK (discount_type <> 'percent' OR discount_value <= 80)`; `CHECK (max_uses IS NULL OR uses_count <= max_uses)`

### fx_rates

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | no | automatic number | primary key | Row number |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| base_currency | CHAR(3) | no | 'IDR' |   | IDR |
| target_currency | CHAR(3) | no |   |   | Shown currency |
| rate | NUMERIC(18,8) | no |   | check: rate > 0 | Units of target for 1 IDR |
| manual_override_rate | NUMERIC(18,8) | yes |   | check: manual_override_rate IS NULL OR manual_override_rate > 0 | Fixed rate set by staff |
| source | VARCHAR(64) | no | 'fawazahmed0' |   | Where the rate came from |
| fetched_at | TIMESTAMPTZ | no | NOW() |   | When it was read |

Table rules: `UNIQUE (account_id, base_currency, target_currency)`

### guests

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | no | automatic number | primary key | Row number |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| guest_user_id | BIGINT | yes |   | points to guest_users | Guest account, if any |
| full_name | VARCHAR(160) | no |   |   | Name |
| email | VARCHAR(190) | yes |   |   | Email, the match key with phone |
| whatsapp_e164 | VARCHAR(24) | yes |   |   | Phone |
| country_code | CHAR(2) | yes |   |   | Country |
| preferred_locale | VARCHAR(8) | no | 'en' |   | en or id |
| avatar_r2_key | TEXT | yes |   |   | Not used in Volume 1 |
| marketing_opt_in | BOOLEAN | no | FALSE |   | True only when the guest ticked the box |
| whatsapp_opt_out_at | TIMESTAMPTZ | yes |   |   | Not used in Volume 1 |
| status | VARCHAR(24) | no | 'none' | one of: none, vip, do_not_book | none, vip or do_not_book |
| special_dates | JSONB | no | '[]'::jsonb |   | Not used in Volume 1 |
| dietary_notes | TEXT | yes |   |   | Not used in Volume 1 |
| preferences_json | JSONB | no | '{}'::jsonb |   | Not used in Volume 1 |
| notes | TEXT | yes |   |   | Reason for do not book |
| anonymized_at | TIMESTAMPTZ | yes |   |   | When personal fields were removed |
| created_at | TIMESTAMPTZ | no | NOW() |   | When the row was made |
| updated_at | TIMESTAMPTZ | no | NOW() |   | When it last changed |

### reservations

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | no | automatic number | primary key | Row number |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| property_id | BIGINT | no |   | points to properties | Hotel |
| guest_id | BIGINT | no |   | points to guests | Booker |
| group_block_id | BIGINT | yes |   | points to group_blocks | Not used in Volume 1 |
| promo_code_id | BIGINT | yes |   | points to promo_codes | Voucher used |
| reference | VARCHAR(32) | no |   |   | Booking number |
| source | VARCHAR(24) | no |   | one of: website, whatsapp, airbnb, vrbo, booking_com, channex_ota, instagram, email, phone, walk_in, agent, repeat_guest, ai_concierge, other | website for online bookings |
| external_booking_id | VARCHAR(128) | yes |   |   | Not used in Volume 1 |
| status | VARCHAR(32) | no |   | one of: quote, hold, confirmed, checked_in, checked_out, expired, paid_needs_rebooking, cancelled, no_show | Booking state |
| payment_status | VARCHAR(24) | no | 'unpaid' | one of: unpaid, deposit_paid, paid_in_full, refund_pending, refunded | Payment state |
| hold_kind | VARCHAR(24) | yes |   | one of: web, whatsapp_link, option | web for online holds |
| hold_expires_at | TIMESTAMPTZ | yes |   |   | Hold end |
| currency | CHAR(3) | no | 'IDR' |   | IDR |
| display_currency | CHAR(3) | no | 'IDR' |   | Currency the guest looked at |
| fx_rate_snapshot | NUMERIC(18,8) | yes |   |   | Rate shown at booking |
| subtotal_idr | BIGINT | no | 0 |   | Rooms, extra guests and cleaning |
| discount_idr | BIGINT | no | 0 |   | Voucher discount |
| addons_idr | BIGINT | no | 0 |   | Extras |
| service_charge_idr | BIGINT | no | 0 |   | Service charge |
| tax_idr | BIGINT | no | 0 |   | Tax |
| total_idr | BIGINT | no | 0 |   | Full price |
| amount_due_now_idr | BIGINT | no | 0 |   | Amount of the first part |
| ota_commission_saved_idr | BIGINT | no | 0 |   | Not used in Volume 1 |
| price_snapshot | JSONB | no |   |   | The full quote as sold |
| policy_snapshot | JSONB | no |   |   | The full cancel rule as sold |
| pending_change | JSONB | yes |   |   | Not used in Volume 1 |
| original_refund_deadline_at | TIMESTAMPTZ | yes |   |   | Not used in Volume 1 |
| arrival_time | VARCHAR(16) | yes |   |   | Guest arrival time |
| special_requests | TEXT | yes |   |   | Guest text |
| stay_portal_token_hash | VARCHAR(128) | yes |   | unique | SHA-256 of the private link token |
| pre_arrival_sent_at | TIMESTAMPTZ | yes |   |   | When M16 was sent |
| confirmed_at | TIMESTAMPTZ | yes |   |   | Confirm time |
| checked_in_at | TIMESTAMPTZ | yes |   |   | Not used in Volume 1 |
| checked_out_at | TIMESTAMPTZ | yes |   |   | Not used in Volume 1 |
| cancelled_at | TIMESTAMPTZ | yes |   |   | Cancel time |
| cancel_reason | TEXT | yes |   |   | Reason |
| created_by | BIGINT | yes |   | points to users | Staff member, empty for online |
| created_at | TIMESTAMPTZ | no | NOW() |   | When the row was made |
| updated_at | TIMESTAMPTZ | no | NOW() |   | When it last changed |
| link_version | SMALLINT | no | 1 | new in Volume 1 | Raised to stop an old private link |
| source_tags | JSONB | no | '{}' | new in Volume 1 | utm tags and referrer |
| row_version | INTEGER | no | 1 | new in Volume 1 | Goes up by 1 on each change, used to stop two people overwriting each other |

Table rules: `UNIQUE (account_id, reference)`

### reservation_items

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | no | automatic number | primary key | Row number |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| reservation_id | BIGINT | no |   | points to reservations | Booking |
| unit_id | BIGINT | no |   | points to units | Room given |
| unit_type_id | BIGINT | yes |   | points to unit_types | Type sold |
| room_assigned_at | TIMESTAMPTZ | yes |   |   | When staff fixed the room. Empty means the system can move it (C-9) |
| rate_plan_id | BIGINT | yes |   | points to rate_plans | Rate sold |
| status | VARCHAR(16) | no | 'active' | one of: active, released | active or released |
| check_in | DATE | no |   |   | First night |
| check_out | DATE | no |   |   | Departure day |
| nights | SMALLINT | no |   | check: nights >= 1 | Count |
| adults | SMALLINT | no |   | check: adults >= 1 | Adults in this room |
| children | SMALLINT | no | 0 | check: children >= 0 | Children |
| child_ages | SMALLINT[] | no | '{}' |   | Ages |
| accommodation_idr | BIGINT | no | 0 |   | Night prices added up |
| extra_guest_idr | BIGINT | no | 0 |   | Extra guest fees |
| cleaning_idr | BIGINT | no | 0 |   | Cleaning fee |
| discount_idr | BIGINT | no | 0 |   | Share of the discount |
| nightly_breakdown | JSONB | no | '[]'::jsonb |   | Date and price of each night |

Table rules: `CHECK (check_out > check_in)`

### reservation_addons

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | no | automatic number | primary key | Row number |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| reservation_id | BIGINT | no |   | points to reservations | Booking |
| addon_id | BIGINT | yes |   | points to addons | Extra |
| name_snapshot | VARCHAR(160) | no |   |   | Name as sold |
| pricing_mode | VARCHAR(16) | no |   |   | Mode as sold |
| unit_price_idr | BIGINT | no |   |   | Price as sold |
| quantity | SMALLINT | no |   | check: quantity >= 1 | Count chosen |
| total_idr | BIGINT | no |   |   | Line total |

### blocks

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | no | automatic number | primary key | Row number |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| property_id | BIGINT | no |   | points to properties | Hotel |
| unit_id | BIGINT | no |   | points to units | Room |
| block_type | VARCHAR(24) | no |   | one of: owner_stay, maintenance, option_hold, closed, staff_use | Reason group |
| start_date | DATE | no |   |   | First closed night |
| end_date | DATE | no |   |   | Day the room opens again |
| reason | VARCHAR(255) | yes |   |   | Staff note |
| maintenance_order_id | BIGINT | yes |   |   | Not used in Volume 1 |
| created_by | BIGINT | yes |   | points to users | Staff member |
| released_at | TIMESTAMPTZ | yes |   |   | When removed |
| created_at | TIMESTAMPTZ | no | NOW() |   | When the row was made |

Table rules: `CHECK (end_date > start_date)`

### unit_nights

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | no | automatic number | primary key | Row number |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| unit_id | BIGINT | no |   | points to units | Room |
| night_date | DATE | no |   |   | Night |
| kind | VARCHAR(16) | no |   | one of: hold, confirmed, block | hold, confirmed or block |
| hold_kind | VARCHAR(24) | yes |   | one of: web, whatsapp_link, option | web for online holds |
| reservation_item_id | BIGINT | yes |   | points to reservation_items | Booking room, or empty |
| block_id | BIGINT | yes |   | points to blocks | Block, or empty |
| hold_expires_at | TIMESTAMPTZ | yes |   |   | Hold end for hold rows |
| created_at | TIMESTAMPTZ | no | NOW() |   | When the row was made |

Table rules: `CONSTRAINT uq_unit_night UNIQUE (unit_id, night_date)`; `CONSTRAINT chk_unit_night_owner CHECK ( ((reservation_item_id IS NOT NULL)::int + (block_id IS NOT NULL)::int) = 1 )`

### online_checkins

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | no | automatic number | primary key | Row number |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| reservation_id | BIGINT | no |   | points to reservations | Booking |
| id_document_type | VARCHAR(24) | no |   | one of: passport, ktp, kitas | First guest ID type |
| id_number_enc | TEXT | yes |   | empty allowed from Volume 1 | Not used in Volume 1 (kept in stay_guests) |
| id_photo_r2_key | TEXT | yes |   |   | Not used in Volume 1 (kept in stay_guests) |
| nationality | CHAR(2) | no |   |   | First guest |
| date_of_birth | DATE | no |   |   | First guest |
| arrival_time | VARCHAR(16) | yes |   |   | Arrival |
| flight_number | VARCHAR(32) | yes |   |   | Flight |
| breakfast_time | VARCHAR(32) | yes |   |   | Not used in Volume 1 |
| companion_names | JSONB | no | '[]'::jsonb |   | Names of other guests |
| house_rules_accepted_at | TIMESTAMPTZ | no |   |   | Accept time |
| house_rules_version | INTEGER | no |   |   | Version accepted |
| signature_r2_key | TEXT | no |   |   | Signature image |
| reg_card_pdf_r2_key | TEXT | yes |   |   | Registration card |
| signer_name | VARCHAR(160) | no |   |   | Typed name |
| signer_ip | INET | yes |   |   | Address |
| completed_at | TIMESTAMPTZ | no | NOW() |   | When sent |

Table rules: `UNIQUE (account_id, reservation_id)`

### payment_schedules

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | no | automatic number | primary key | Row number |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| reservation_id | BIGINT | no |   | points to reservations | Booking |
| sequence | SMALLINT | no |   | check: sequence BETWEEN 1 AND 3 | Part number 1 to 3 |
| label | VARCHAR(80) | no |   |   | Deposit, Balance or Full payment |
| amount_idr | BIGINT | no |   | check: amount_idr >= 0 | Part amount |
| due_date | DATE | no |   |   | Due day |
| status | VARCHAR(24) | no | 'pending' | one of: pending, paid, cancelled, waived | pending, paid, cancelled or waived |
| paid_at | TIMESTAMPTZ | yes |   |   | Paid time |
| reminded_3d_at | TIMESTAMPTZ | yes |   |   | First reminder |
| reminded_due_at | TIMESTAMPTZ | yes |   |   | Due day reminder |

Table rules: `UNIQUE (reservation_id, sequence)`

### payments

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | no | automatic number | primary key | Row number |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| reservation_id | BIGINT | no |   | points to reservations | Booking |
| payment_schedule_id | BIGINT | yes |   | points to payment_schedules | Part paid. Empty means all open parts |
| invoice_number | VARCHAR(64) | no |   |   | Number sent to the provider |
| provider | VARCHAR(24) | no |   | one of: doku, manual_bank, manual_cash, wise, card_terminal | doku or a manual way |
| method | VARCHAR(32) | no | 'online' |   | online for DOKU, else the provider name |
| amount_idr | BIGINT | no |   | check: amount_idr > 0 | Amount |
| status | VARCHAR(24) | no | 'pending' | one of: pending, paid, expired, failed, superseded | pending, paid, expired, failed or superseded |
| checkout_url | TEXT | yes |   |   | DOKU page |
| expires_at | TIMESTAMPTZ | yes |   |   | Link end |
| provider_txn_id | VARCHAR(128) | yes |   |   | DOKU number |
| raw_webhook_payload | JSONB | yes |   |   | Last message, without card data |
| paid_at | TIMESTAMPTZ | yes |   |   | Paid time |
| recorded_by | BIGINT | yes |   | points to users | Staff member for manual money |
| created_at | TIMESTAMPTZ | no | NOW() |   | When the row was made |

Table rules: `UNIQUE (account_id, invoice_number)`

### refunds

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | no | automatic number | primary key | Row number |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| reservation_id | BIGINT | no |   | points to reservations | Booking |
| payment_id | BIGINT | yes |   | points to payments | Payment returned, if one |
| policy_tier_applied | VARCHAR(80) | yes |   |   | Refund step used |
| calculated_refundable_idr | BIGINT | no | 0 |   | Rule result |
| approved_amount_idr | BIGINT | yes |   | check: approved_amount_idr >= 0. empty allowed from Volume 1 | Approved amount, empty until approved |
| method | VARCHAR(32) | no | 'bank_transfer' |   | bank_transfer |
| status | VARCHAR(24) | no | 'pending' | one of: pending, approved, processed, rejected | pending, approved, processed or rejected |
| reason | TEXT | no |   |   | Why |
| reference_note | VARCHAR(190) | yes |   |   | Bank reference |
| approved_by | BIGINT | yes |   | points to users | Staff member |
| processed_at | TIMESTAMPTZ | yes |   |   | Paid back time |
| created_at | TIMESTAMPTZ | no | NOW() |   | When the row was made |

### receipt_numbers

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | no | automatic number | primary key | Row number |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| year | SMALLINT | no |   |   | Year |
| last_sequence | INTEGER | no | 0 |   | Last receipt number used |

Table rules: `UNIQUE (account_id, year)`

### folio_lines

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | no | automatic number | primary key | Row number |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| reservation_id | BIGINT | no |   | points to reservations | Booking |
| folio_window | CHAR(1) | no | 'A' | one of: A, B, C | A in Volume 1 |
| business_date | DATE | no |   |   | Day in hotel time |
| line_type | VARCHAR(24) | no |   | one of: charge, service_charge, tax, discount, payment, refund, adjustment | charge, service_charge, tax, discount, payment, refund or adjustment |
| category | VARCHAR(40) | no |   |   | accommodation, extra_guest, cleaning, addon, voucher, service_charge, tax, online_payment or manual_payment |
| description | VARCHAR(255) | no |   |   | Text on the receipt |
| amount_idr | BIGINT | no |   |   | Charges positive, payments negative |
| method | VARCHAR(32) | yes |   |   | Payment way |
| payment_id | BIGINT | yes |   | points to payments | Payment |
| refund_id | BIGINT | yes |   | points to refunds | Refund |
| guest_service_order_id | BIGINT | yes |   |   | Not used in Volume 1 |
| receipt_number | VARCHAR(32) | yes |   |   | Receipt number on payment lines |
| reverses_folio_line_id | BIGINT | yes |   | points to folio_lines | Charge line that this line reverses, set on cancel |
| created_by | BIGINT | yes |   | points to users | Staff member or empty |
| created_at | TIMESTAMPTZ | no | NOW() |   | When the row was made |

### message_logs

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | no | automatic number | primary key | Row number |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| reservation_id | BIGINT | yes |   | points to reservations | Booking, if any |
| channel | VARCHAR(24) | no |   |   | email |
| recipient | VARCHAR(190) | no |   |   | Address |
| template_key | VARCHAR(64) | yes |   |   | Message key |
| status | VARCHAR(24) | no |   |   | queued, sent or failed |
| provider_message_id | VARCHAR(160) | yes |   |   | Mail service number |
| error_message | TEXT | yes |   |   | Last error |
| created_at | TIMESTAMPTZ | no | NOW() |   | When the row was made |
| payload | JSONB | yes |   | new in Volume 1 | Values to fill the message, removed after 30 days |
| attempts | SMALLINT | no | 0 | new in Volume 1 | Send tries |
| next_attempt_at | TIMESTAMPTZ | yes |   | new in Volume 1 | Next try |
| sent_at | TIMESTAMPTZ | yes |   | new in Volume 1 | Sent time |

### activity_logs

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | no | automatic number | primary key | Row number |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| actor_user_id | BIGINT | yes |   | points to users | Staff member, if any |
| actor_type | VARCHAR(24) | no | 'staff' |   | staff, guest or system |
| action | VARCHAR(80) | no |   |   | Such as booking.cancel |
| subject_type | VARCHAR(64) | no |   |   | Table name |
| subject_id | BIGINT | yes |   |   | Row |
| metadata_redacted | JSONB | no | '{}'::jsonb |   | Old and new values without secrets or ID numbers |
| ip_address | INET | yes |   |   | Address |
| created_at | TIMESTAMPTZ | no | NOW() |   | When the row was made |

### search_logs

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | no | automatic number | primary key | Row number |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| unit_id | BIGINT | yes |   | points to units | Not used in Volume 1 |
| check_in | DATE | no |   |   | Searched arrival |
| check_out | DATE | no |   |   | Searched departure |
| nights | SMALLINT | no |   |   | Count |
| adults | SMALLINT | no |   |   | Adults |
| children | SMALLINT | no | 0 |   | Children |
| result | VARCHAR(24) | no |   | one of: available, none_available | available or none_available |
| locale | VARCHAR(8) | yes |   |   | Language |
| display_currency | CHAR(3) | yes |   |   | Currency |
| created_at | TIMESTAMPTZ | no | NOW() |   | When the row was made |

### reference_numbers (new)

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| year | SMALLINT | no |   |   | Year |
| last_sequence | INTEGER | no | 0 |   | Last booking number used |

Table rules: `PRIMARY KEY (account_id, year)`

### booking_requests (new)

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | no | automatic number | primary key | Row number |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| reservation_id | BIGINT | no |   | points to reservations | Booking |
| type | VARCHAR(16) | no |   | one of: cancel, change | cancel or change |
| message | VARCHAR(1000) | no |   |   | Guest text |
| status | VARCHAR(16) | no | 'open' | one of: open, done, declined | open, done or declined |
| reply | VARCHAR(1000) | yes |   |   | Staff answer |
| closed_by | BIGINT | yes |   | points to users | Staff member |
| closed_at | TIMESTAMPTZ | yes |   |   | Close time |
| created_at | TIMESTAMPTZ | no | NOW() |   | When the row was made |

### staff_alerts (new)

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | no | automatic number | primary key | Row number |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| property_id | BIGINT | no |   | points to properties | Hotel |
| kind | VARCHAR(32) | no |   | one of: guest_request, paid_needs_rebooking, amount_mismatch, late_payment, unknown_payment, balance_overdue, data_check | Why it needs a person |
| reservation_id | BIGINT | yes |   | points to reservations | Booking |
| payment_id | BIGINT | yes |   | points to payments | Payment |
| message | VARCHAR(500) | no |   |   | Text shown |
| status | VARCHAR(8) | no | 'open' | one of: open, done | open or done |
| note | VARCHAR(500) | yes |   |   | Staff note |
| done_by | BIGINT | yes |   | points to users | Staff member |
| done_at | TIMESTAMPTZ | yes |   |   | Close time |
| created_at | TIMESTAMPTZ | no | NOW() |   | When the row was made |

### idempotency_keys (new)

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| endpoint | VARCHAR(32) | no |   |   | API ID |
| key | VARCHAR(80) | no |   |   | Value of the Idempotency-Key header |
| request_hash | CHAR(64) | no |   |   | SHA-256 of the body |
| response_status | SMALLINT | yes |   |   | Stored reply code, empty while running |
| response_body | JSONB | yes |   |   | Stored reply |
| created_at | TIMESTAMPTZ | no | NOW() |   | When the row was made |

Table rules: `PRIMARY KEY (account_id, endpoint, key)`

### access_tokens (new)

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| token_hash | CHAR(64) | no |   | primary key | SHA-256 of the webhook address token |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| purpose | VARCHAR(16) | no |   | one of: doku_webhook | doku_webhook |
| created_at | TIMESTAMPTZ | no | NOW() |   | When the row was made |

### stay_guests (new)

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | no | automatic number | primary key | Row number |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| reservation_id | BIGINT | no |   | points to reservations | Booking |
| position | SMALLINT | no |   |   | 1 is the booker or lead guest |
| full_name | VARCHAR(160) | no |   |   | Name as on the ID |
| nationality | CHAR(2) | no |   |   | Country |
| date_of_birth | DATE | no |   |   | Birth date |
| id_document_type | VARCHAR(16) | no |   | one of: passport, ktp, kitas | ID type |
| id_number_enc | TEXT | yes |   |   | ID number, encrypted |
| id_photo_r2_key | TEXT | yes |   |   | Private photo file |
| purged_at | TIMESTAMPTZ | yes |   |   | When ID data was deleted |

Table rules: `UNIQUE (account_id, reservation_id, position)`

### consents (new)

| Column | Type | Empty allowed | Default | Database rule | Meaning |
| --- | --- | --- | --- | --- | --- |
| id | BIGINT | no | automatic number | primary key | Row number |
| account_id | BIGINT | no |   | points to accounts | Business that owns the row |
| guest_id | BIGINT | no |   | points to guests | Guest |
| reservation_id | BIGINT | yes |   | points to reservations | Booking |
| type | VARCHAR(16) | no |   | one of: terms, marketing, house_rules | What was agreed |
| text_version | VARCHAR(40) | no |   |   | Version of the text shown |
| ip_address | INET | yes |   |   | Address |
| created_at | TIMESTAMPTZ | no | NOW() |   | When the row was made |

## 08.2 Keys inside accounts.settings

| Key | Type | Default |
| --- | --- | --- |
| free_child_max_age | number | 5 |
| adult_from_age | number | 12 |
| infant_below_age | number | 2 |
| enabled_display_currencies | list of codes | empty |
| brand_logo_r2_key | text | empty |
| brand_color | #RRGGBB | #0F766E |
| font | text | Inter |
| email_reply_to | email | hotel email |
| analytics_id | text | empty |
| privacy_notice | text | standard text |
| id_photo_keep_days | number | 30 |
| guest_data_keep_months | number | 60 |

## 08.3 New tables and columns, SQL

```sql
CREATE TABLE reference_numbers (
    account_id BIGINT NOT NULL REFERENCES accounts(id),
    year SMALLINT NOT NULL,
    last_sequence INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (account_id, year)
);
CREATE TABLE booking_requests (
    id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    account_id BIGINT NOT NULL REFERENCES accounts(id),
    reservation_id BIGINT NOT NULL REFERENCES reservations(id),
    type VARCHAR(16) NOT NULL CHECK (type IN ('cancel','change')),
    message VARCHAR(1000) NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'open' CHECK (status IN ('open','done','declined')),
    reply VARCHAR(1000),
    closed_by BIGINT REFERENCES users(id),
    closed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE staff_alerts (
    id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    account_id BIGINT NOT NULL REFERENCES accounts(id),
    property_id BIGINT NOT NULL REFERENCES properties(id),
    kind VARCHAR(32) NOT NULL CHECK (kind IN ('guest_request','paid_needs_rebooking','amount_mismatch','late_payment','unknown_payment','balance_overdue','data_check')),
    reservation_id BIGINT REFERENCES reservations(id),
    payment_id BIGINT REFERENCES payments(id),
    message VARCHAR(500) NOT NULL,
    status VARCHAR(8) NOT NULL DEFAULT 'open' CHECK (status IN ('open','done')),
    note VARCHAR(500),
    done_by BIGINT REFERENCES users(id),
    done_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE idempotency_keys (
    account_id BIGINT NOT NULL REFERENCES accounts(id),
    endpoint VARCHAR(32) NOT NULL,
    key VARCHAR(80) NOT NULL,
    request_hash CHAR(64) NOT NULL,
    response_status SMALLINT,
    response_body JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (account_id, endpoint, key)
);
CREATE TABLE access_tokens (
    token_hash CHAR(64) PRIMARY KEY,
    account_id BIGINT NOT NULL REFERENCES accounts(id),
    purpose VARCHAR(16) NOT NULL CHECK (purpose IN ('doku_webhook')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE stay_guests (
    id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    account_id BIGINT NOT NULL REFERENCES accounts(id),
    reservation_id BIGINT NOT NULL REFERENCES reservations(id),
    position SMALLINT NOT NULL,
    full_name VARCHAR(160) NOT NULL,
    nationality CHAR(2) NOT NULL,
    date_of_birth DATE NOT NULL,
    id_document_type VARCHAR(16) NOT NULL CHECK (id_document_type IN ('passport','ktp','kitas')),
    id_number_enc TEXT,
    id_photo_r2_key TEXT,
    purged_at TIMESTAMPTZ,
    UNIQUE (account_id, reservation_id, position)
);
CREATE TABLE consents (
    id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    account_id BIGINT NOT NULL REFERENCES accounts(id),
    guest_id BIGINT NOT NULL REFERENCES guests(id),
    reservation_id BIGINT REFERENCES reservations(id),
    type VARCHAR(16) NOT NULL CHECK (type IN ('terms','marketing','house_rules')),
    text_version VARCHAR(40) NOT NULL,
    ip_address INET,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE reservations ADD COLUMN link_version SMALLINT NOT NULL DEFAULT 1;
ALTER TABLE reservations ADD COLUMN source_tags JSONB NOT NULL DEFAULT '{}';
ALTER TABLE reservations ADD COLUMN row_version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE message_logs ADD COLUMN payload JSONB;
ALTER TABLE message_logs ADD COLUMN attempts SMALLINT NOT NULL DEFAULT 0;
ALTER TABLE message_logs ADD COLUMN next_attempt_at TIMESTAMPTZ;
ALTER TABLE message_logs ADD COLUMN sent_at TIMESTAMPTZ;
ALTER TABLE unit_types ADD COLUMN bed_setup VARCHAR(120);
ALTER TABLE unit_types ADD COLUMN row_version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE accounts ADD COLUMN row_version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE properties ADD COLUMN row_version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE units ADD COLUMN row_version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE rate_plans ADD COLUMN row_version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE addons ADD COLUMN row_version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE promo_codes ADD COLUMN row_version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE online_checkins ALTER COLUMN id_number_enc DROP NOT NULL;
ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;
ALTER TABLE refunds ALTER COLUMN approved_amount_idr DROP NOT NULL;
```

The accounts table has no account_id column. The app reads it by host name before a business is chosen, so it has its own policies:

```sql
ALTER TABLE accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE accounts FORCE ROW LEVEL SECURITY;
CREATE POLICY accounts_read ON accounts FOR SELECT USING (TRUE);
CREATE POLICY accounts_update ON accounts FOR UPDATE
    USING (id = NULLIF(current_setting('app.current_account_id', true), '')::BIGINT)
    WITH CHECK (id = NULLIF(current_setting('app.current_account_id', true), '')::BIGINT);
CREATE POLICY accounts_insert ON accounts FOR INSERT
    WITH CHECK (id = NULLIF(current_setting('app.current_account_id', true), '')::BIGINT);
```

Each new table with account_id, except access_tokens, gets the same forced row level security policy as the other tables.
