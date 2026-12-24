# Section 7 New hotel setup: data, requests and messages

Build only what the requirements of your build file need. Some rows belong to a later release.

The Rezervate team makes the business account and invites the first owner (section 22). The owner then fills in the hotel and opens online booking.

## 7.6 Second payment company

A business can take online payments with Xendit in place of DOKU. The Xendit payment link takes local and international cards, virtual accounts and e-wallets ([payment link](https://docs.xendit.co/payment-link)). Its payment messages carry a secret token and no signature ([guide](https://hookdeck.com/webhooks/xendit/verify)).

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
| `doku_environment` | VARCHAR(16) | no | 'sandbox' | one of: sandbox, production | sandbox or production. |
| `doku_client_id` | VARCHAR(128) | yes |  |  | DOKU client ID. |
| `doku_secret_key_enc` | TEXT | yes |  |  | DOKU secret, encrypted with AES-256-GCM. |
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
| `payment_provider` | VARCHAR(16) | no | 'doku' | `CHECK (payment_provider IN ('doku','xendit'))` | Payment company of the business, doku or xendit (7.6). |
| `xendit_secret_key_enc` | TEXT | yes |  | new column | Secret key of Xendit, stored encrypted. |
| `xendit_webhook_token_enc` | TEXT | yes |  | new column | Token of the Xendit payment message, stored encrypted. |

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

## 7.8 Interfaces

#### B30 `GET /admin/hotel`

Hotel profile. Access: Staff: owner, manager. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `none` |  |  |  | No fields. |

| Output | Type | Meaning |
|---|---|---|
| `hotel` | object | code, name, property_type, address fields, latitude, longitude, whatsapp, email, check_in_time, check_out_time, description, version |

- Errors: UNAUTHENTICATED, FORBIDDEN

- Reads: properties

- Writes: none

#### B31 `PATCH /admin/hotel`

Change the hotel profile. Access: Staff: owner. Limit: 30 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `version` | body | int | Y |  |
| `name` | body | str | N | 2 to 160 characters |
| `property_type` | body | str | N | villa, hotel or resort |
| `address_line` | body | str | N | At most 255 characters |
| `city` | body | str | N | At most 80 characters |
| `region` | body | str | N | At most 80 characters |
| `country_code` | body | str | N | ISO 2 letters |
| `postal_code` | body | str | N | At most 16 characters |
| `latitude` | body | decimal | N | -90 to 90 |
| `longitude` | body | decimal | N | -180 to 180 |
| `whatsapp` | body | phone | N |  |
| `email` | body | email | N |  |
| `check_in_time` | body | str | N | HH:MM |
| `check_out_time` | body | str | N | HH:MM, not after check_in_time |
| `inspection_on, tips_on, room_bill_orders_on` | body | bool | N | Saved in properties.settings (7.2). |
| `site_email_on, site_messages_on, site_reviews_on, day_list_on` | body | bool | N | Saved in properties.settings (7.2). |
| `lost_item_days` | body | int | N | 30 to 365. Saved in properties.settings (7.2). |

| Output | Type | Meaning |
|---|---|---|
| `version` | int |  |

- Errors: VERSION_CONFLICT, UNAUTHENTICATED, FORBIDDEN

- Reads: none

- Writes: properties, activity_logs

#### B32 `GET /admin/setup`

Go live checklist. Access: Staff: owner, manager. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `none` |  |  |  | No fields. |

| Output | Type | Meaning |
|---|---|---|
| `items` | list | key, label, done, screen |
| `ready` | bool | True when all are done |
| `live` | bool |  |

- Errors: UNAUTHENTICATED, FORBIDDEN

- Reads: accounts, properties, units, unit_types, unit_photos, policies, rate_plans, unit_rate_plans, users, house_rules

- Writes: none

#### B33 `POST /admin/setup/go-live`

Open online booking. Access: Staff: owner. Limit: 5 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `none` |  |  |  | No fields. |
| `bookings_elsewhere_done` | body | bool | Y | True. The owner states that all bookings from elsewhere block their nights here. |

| Output | Type | Meaning |
|---|---|---|
| `live` | bool | True |

- Errors: SETUP_INCOMPLETE, UNAUTHENTICATED, FORBIDDEN, TERMS_NOT_ACCEPTED

- Reads: accounts, properties, units, rate_plans, policies, terms_acceptances

- Writes: properties, activity_logs

- details.fields lists the checklist keys that are not done.

- Rule 34.3.2.

#### B34 `GET /admin/settings`

Business settings. Access: Staff: owner. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `none` |  |  |  | No fields. |

| Output | Type | Meaning |
|---|---|---|
| `tax` | object | tax_percent, service_charge_percent, tax_mode, tax_compounds_on_service |
| `rounding` | object | step_idr, mode |
| `guests` | object | free_child_max_age, adult_from_age, infant_below_age |
| `currencies` | list | Enabled display currencies |
| `brand` | object | name, logo_url, color |
| `web` | object | address, custom_domain, reference_prefix |
| `payment` | object | environment, client_id, secret_key_hint (last 4 characters), webhook_url |
| `privacy` | object | privacy_notice, id_photo_keep_days, guest_data_keep_months |
| `email_reply_to` | str |  |
| `analytics_id` | str |  |
| `font` | str |  |
| `version` | int |  |

- Errors: UNAUTHENTICATED, FORBIDDEN

- Reads: accounts

- Writes: none

#### B35 `PATCH /admin/settings`

Change business settings. Access: Staff: owner. Limit: 30 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `version` | body | int | Y |  |
| `tax_percent` | body | decimal | N | 0 to 30, 2 decimals |
| `service_charge_percent` | body | decimal | N | 0 to 30, 2 decimals |
| `tax_mode` | body | str | N | added or included |
| `tax_compounds_on_service` | body | bool | N |  |
| `rounding_step_idr` | body | int | N | 1, 100, 500, 1000, 5000 or 10000 |
| `rounding_mode` | body | str | N | nearest, up, down or none |
| `free_child_max_age` | body | int | N | 0 to 17, below adult_from_age |
| `adult_from_age` | body | int | N | 1 to 21 |
| `infant_below_age` | body | int | N | 0 to 5, not above free_child_max_age plus 1 |
| `currencies` | body | list of str | N | From AUD, USD, EUR, GBP, SGD, CNY, JPY, at most 7 |
| `brand_color` | body | str | N | #RRGGBB |
| `logo` | body | file | N | PNG, SVG is not accepted, at most 1 MB |
| `custom_domain` | body | str | N | Host name |
| `reference_prefix` | body | str | N | 2 to 6 capital letters |
| `font` | body | str | N | Inter, Lora, Poppins, Source Sans 3 or Playfair Display |
| `email_reply_to` | body | email | N |  |
| `analytics_id` | body | str | N | Google Analytics 4 measurement ID, G- and 8 to 12 capitals or digits |
| `privacy_notice` | body | str | N | At most 20000 characters. Empty uses the standard text |
| `id_photo_keep_days` | body | int | N | 0 to 365 days after check-out, default 30 |
| `guest_data_keep_months` | body | int | N | 12 to 120, default 60 |

| Output | Type | Meaning |
|---|---|---|
| `version` | int |  |

- Errors: VERSION_CONFLICT, FILE_TOO_LARGE, FILE_TYPE_NOT_ALLOWED, DOMAIN_IN_USE, UNAUTHENTICATED, FORBIDDEN

- Reads: none

- Writes: accounts, activity_logs

- New tax and rounding apply to new quotes only. A custom domain works after its DNS record points to the service.

#### B36 `PUT /admin/settings/payment`

Save payment keys. Access: Staff: owner, with a fresh second factor. Limit: 5 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `environment` | body | str | Y | sandbox or production |
| `client_id` | body | str | Y | 5 to 120 characters |
| `secret_key` | body | str | Y | 10 to 200 characters |
| `code` | body | str | Y | Second factor code |
| `payment_provider` | body | str | N | doku or xendit. The default is doku. |
| `xendit_secret_key` | body | str | N | Required for xendit. Stored encrypted. |
| `xendit_webhook_token` | body | str | N | Required for xendit. Stored encrypted. |

| Output | Type | Meaning |
|---|---|---|
| `saved` | bool | True |

- Errors: CODE_WRONG, UNAUTHENTICATED, FORBIDDEN

- Reads: none

- Writes: accounts, activity_logs, message_logs

- Secret is stored encrypted and never returned. Send M13 to every owner.

#### B37 `POST /admin/settings/payment/test`

Tests the saved keys with DOKU. Access: Staff: owner. Limit: 5 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `none` |  |  |  | No fields. |

| Output | Type | Meaning |
|---|---|---|
| `ok` | bool |  |
| `message` | str | Provider answer in plain words |

- Errors: PAYMENT_PROVIDER_DOWN, UNAUTHENTICATED, FORBIDDEN

- Reads: accounts

- Writes: none

#### B75 `GET /admin/exchange-rates`

Shows the exchange rates. Access: Staff: owner. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `none` |  |  |  | No fields. |

| Output | Type | Meaning |
|---|---|---|
| `items` | list | currency, rate, fixed_rate, source, fetched_at |

- Errors: UNAUTHENTICATED, FORBIDDEN

- Reads: fx_rates

- Writes: none

#### B76 `PUT /admin/exchange-rates/{currency}`

Set or remove a fixed rate. Access: Staff: owner. Limit: 30 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `currency` | path | str | Y | One of the enabled currencies |
| `fixed_rate` | body | decimal | N | More than 0. Empty removes the fixed rate |

| Output | Type | Meaning |
|---|---|---|
| `saved` | bool | True |

- Errors: NOT_FOUND, UNAUTHENTICATED, FORBIDDEN

- Reads: none

- Writes: fx_rates, activity_logs

#### B78 `POST /admin/hotels`

Add a second or later hotel. Access: Staff: owner. Limit: 5 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `name` | body | str | Y | 2 to 160 characters |
| `hotel_code` | body | str | Y | 2 to 8 capital letters or digits, unique |
| `property_type` | body | str | N | villa, hotel or resort, default villa |

| Output | Type | Meaning |
|---|---|---|
| `id` | int |  |

- Errors: CODE_IN_USE, UNAUTHENTICATED, FORBIDDEN

- Reads: none

- Writes: properties, activity_logs

- The slug is made from the name. The new hotel is closed to guests until its setup list is done and B33 runs for it.

#### B80 `POST /admin/setup/close`

Closes online booking for one hotel. Access: Staff: owner. Limit: 10 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `property_id` | body | int | Y | Hotel of the user. |

| Output | Type | Meaning |
|---|---|---|
| `live` | bool | False. |

- Errors: STATE_NOT_ALLOWED, UNAUTHENTICATED, FORBIDDEN

- Reads: properties

- Writes: properties, activity_logs

- Sets online_closed in properties.settings. Open online booking (B33) removes it.

- Booking links of earlier bookings still work.

#### Timed jobs

| Job | Frequency | Work |
|---|---|---|
| Exchange rates | Each day at 05:00 in Asia/Makassar | Reads rates for rupiah. A failure keeps the earlier rate. |

#### Messages

| Message | Sent when | Receiver | Content |
|---|---|---|---|
| M13 Keys changed | The payment keys change | Each owner | Who changed the keys, the time and what to do if it was not expected. |

## 7.9 Error messages

| Code | Condition | Message shown to staff | System action |
|---|---|---|---|
| SETUP_INCOMPLETE | A setup step is open | Finish the setup list first. | Keeps the hotel closed. |
| DOMAIN_IN_USE | A different business uses the address | A different business uses this address. | No change. |
| CODE_WRONG | The second factor code is wrong | This code is not correct. | No change. |
| PAYMENT_PROVIDER_DOWN | The payment company does not answer the test | The payment company does not answer. Try again later. | Keys stay saved. |

## 7.11 Tests

The example business is new, with 1 owner.
