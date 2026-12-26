# Section 7 New hotel setup: tables

Build only what the requirements of your build file need. Some rows belong to a later release.

## 7.7 Data

#### `accounts`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `slug` | VARCHAR(63) | no |  | unique | Sub-domain name of the business. |
| `name` | VARCHAR(160) | no |  |  | Business name shown to guests. |
| `custom_domain` | VARCHAR(255) | yes |  | unique | Own web address. |
| `reference_prefix` | VARCHAR(8) | no | 'RZV' |  | Start of booking numbers. |
| `timezone` | VARCHAR(64) | no | 'Asia/Makassar' |  | Default time zone. |
| `currency` | CHAR(3) | no | 'IDR' |  | Always IDR. |
| `plan_tier` | VARCHAR(32) | no | 'growth_ai' | one of: starter_direct, growth_ai, pro_multi | Not used in this revision. |
| `monthly_ai_turn_cap` | INTEGER | no | 3000 |  | Not used in this revision. |
| `tax_percent` | NUMERIC(5,2) | no | 10.00 |  | Tax rate. |
| `service_charge_percent` | NUMERIC(5,2) | no | 10.00 |  | Service charge rate. |
| `tax_mode` | VARCHAR(16) | no | 'added' | one of: added, included | added: tax comes on top. included: prices already hold it. |
| `tax_compounds_on_service` | BOOLEAN | no | TRUE |  | True when tax also applies to the service charge. |
| `rounding_step_idr` | INTEGER | no | 1000 |  | Night prices round to this step. |
| `rounding_mode` | VARCHAR(16) | no | 'nearest' | one of: nearest, up, down, none | How they round. |
| `settings` | JSONB | no | '{}'::jsonb |  | Other settings of the business. |
| `is_active` | BOOLEAN | no | TRUE |  | False stops the business. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |
| `updated_at` | TIMESTAMPTZ | no | NOW() |  | Time of the last change. |
| `row_version` | INTEGER | no | 1 | new column | Increases by 1 at each change, so that two changes cannot replace each other. |
| `suspended_reason` | VARCHAR(500) | yes |  | new column | Reason of a suspension. |
| `closed_at` | TIMESTAMPTZ | yes |  | new column | Time when the account closed. |
| `domain_state` | VARCHAR(16) | yes |  | new column | State of the own address: waiting, active or failed. |
| `domain_checked_at` | TIMESTAMPTZ | yes |  | new column | Last check of the record. |
| `meta_pixel_id` | VARCHAR(20) | yes |  | new column | Measurement ID of the business. |
| `payment_provider` | VARCHAR(24) | yes |  | points to payment_gateways | Payment gateway that the business chose (7.4). |

#### `properties`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `code` | VARCHAR(32) | no |  |  | Short code. |
| `name` | VARCHAR(160) | no |  |  | Hotel name. |
| `slug` | VARCHAR(120) | no |  |  | Name used in links. |
| `property_type` | VARCHAR(24) | no | 'villa' | one of: villa, hotel, resort, wellness, dining | Kind of property. |
| `street` | VARCHAR(255) | yes |  |  | Street address. |
| `desa` | VARCHAR(120) | yes |  |  | Village. |
| `kecamatan` | VARCHAR(120) | yes |  |  | District. |
| `kabupaten` | VARCHAR(120) | yes |  |  | Regency or city. |
| `province` | VARCHAR(120) | yes | 'Bali' |  | Province. |
| `postal_code` | VARCHAR(16) | yes |  |  | Postcode. |
| `country_code` | CHAR(2) | no | 'ID' |  | Country. |
| `latitude` | NUMERIC(10,7) | yes |  |  | Map position. |
| `longitude` | NUMERIC(10,7) | yes |  |  | Map position. |
| `whatsapp_e164` | VARCHAR(24) | yes |  |  | WhatsApp number shown to guests. |
| `email` | VARCHAR(190) | yes |  |  | Hotel email. |
| `check_in_time` | TIME | no | '15:00' |  | Earliest arrival time. |
| `check_out_time` | TIME | no | '10:00' |  | Latest departure time. |
| `turnover_buffer_minutes` | SMALLINT | no | 180 |  | Not used in this revision. |
| `current_business_date` | DATE | no | CURRENT_DATE |  | Working date of the hotel. Day closing moves it (11.8). |
| `onboarding_completed_at` | TIMESTAMPTZ | yes |  |  | Go live time. Empty means online booking is closed. |
| `settings` | JSONB | no | '{}'::jsonb |  | JSON with description. |
| `is_active` | BOOLEAN | no | TRUE |  | False hides the hotel. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |
| `updated_at` | TIMESTAMPTZ | no | NOW() |  | Time of the last change. |
| `row_version` | INTEGER | no | 1 | new column | Increases by 1 at each change, so that two changes cannot replace each other. |
| `ota_commission_percent` | NUMERIC(5,2) | yes |  | new column | Booking site commission that the owner set, for the estimate in 17.4. |
| `tax_number` | VARCHAR(40) | yes |  | new column | National tax number. |
| `regional_tax_number` | VARCHAR(40) | yes |  | new column | Regional tax number. |
| `weekly_summary_on` | BOOLEAN | no | false | new column | Weekly summary is on. |
| `front_desk_discount_limit_percent` | SMALLINT | no | 10 | `CHECK (front_desk_discount_limit_percent BETWEEN 0 AND 80)` | Largest discount that a front desk user can give alone. |
| `offer_cap_30d` | SMALLINT | no | 2 | `CHECK (offer_cap_30d BETWEEN 1 AND 4)` | Offers that one guest can get in 30 days (23.8). |
| `google_search_on` | BOOLEAN | no | FALSE | new column | Google hotel search switch (13.8). |
| `google_search_state` | VARCHAR(16) | no | 'off' | `CHECK (google_search_state IN ('off','data_needed','waiting','live','error'))` | off, data_needed, waiting, live or error. |
| `extra_languages` | TEXT[] | no | '{}' | new column | Added guest languages (27.7). |

#### `fx_rates`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `base_currency` | CHAR(3) | no | 'IDR' |  | IDR. |
| `target_currency` | CHAR(3) | no |  |  | Shown currency. |
| `rate` | NUMERIC(18,8) | no |  | `CHECK (rate > 0)` | Units of target for 1 IDR. |
| `manual_override_rate` | NUMERIC(18,8) | yes |  | `CHECK (manual_override_rate IS NULL OR manual_override_rate > 0)` | Fixed rate set by staff. |
| `source` | VARCHAR(64) | no | 'fawazahmed0' |  | Where the rate came from. |
| `fetched_at` | TIMESTAMPTZ | no | NOW() |  | When it was read. |

#### `payment_gateways`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `code` | VARCHAR(24) | no |  | primary key | Short code of the gateway. |
| `name` | VARCHAR(60) | no |  |  | Name that owners see. |
| `key_fields` | TEXT[] | no |  |  | Names of the keys that the owner must enter. |
| `is_active` | BOOLEAN | no | TRUE |  | True if owners can choose it. |

#### `payment_gateway_keys`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `account_id` | BIGINT | no |  | points to accounts | Business. |
| `gateway_code` | VARCHAR(24) | no |  | points to payment_gateways | Gateway. |
| `environment` | VARCHAR(16) | no | 'sandbox' | one of: sandbox, production | sandbox or production. |
| `keys_enc` | TEXT | no |  |  | Keys of the hotel, stored encrypted. |
| `updated_at` | TIMESTAMPTZ | no | NOW() |  | Last change. |

#### `guest_texts`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Number of the row. |
| `account_id` | BIGINT | no |  | points to accounts | Business. |
| `property_id` | BIGINT | no |  | points to properties | Hotel. |
| `kind` | VARCHAR(8) | no |  | one of: terms, refund, privacy | terms, refund or privacy. |
| `version` | INTEGER | no |  | `CHECK (version >= 1)` | Number of the text, from 1. |
| `body` | TEXT | no |  |  | Full text. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time of the change. |
