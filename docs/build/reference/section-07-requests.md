# Section 7 New hotel setup: requests

Build only what the requirements of your build file need. Some rows belong to a later release.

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

- Errors: SETUP_INCOMPLETE, UNAUTHENTICATED, FORBIDDEN, TERMS_NOT_ACCEPTED, SUPPORT_CONTACT_MISSING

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

Saves the keys of the chosen payment gateway. Access: Staff: owner, with a fresh second factor. Limit: 5 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `environment` | body | str | Y | sandbox or production |
| `gateway` | body | str | Y | Code of a gateway of the list. |
| `keys` | body | object | Y | The key fields of the gateway, 5 to 200 characters each. Stored encrypted. |
| `code` | body | str | Y | Second factor code |

| Output | Type | Meaning |
|---|---|---|
| `saved` | bool | True |

- Errors: CODE_WRONG, UNAUTHENTICATED, FORBIDDEN, GATEWAY_UNKNOWN, VALIDATION_FAILED

- Reads: none

- Writes: accounts, payment_gateway_keys, activity_logs, message_logs

- Secret is stored encrypted and never returned. Send M13 to every owner.

#### B37 `POST /admin/settings/payment/test`

Tests the saved keys of the chosen payment gateway. Access: Staff: owner. Limit: 5 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `none` |  |  |  | No fields. |

| Output | Type | Meaning |
|---|---|---|
| `ok` | bool |  |
| `message` | str | Provider answer in plain words |

- Errors: PAYMENT_PROVIDER_DOWN, UNAUTHENTICATED, FORBIDDEN

- Reads: accounts, payment_gateway_keys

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

#### B135 `GET /admin/settings/payment/gateways`

Lists the gateways that a hotel can choose. Access: Staff: owner. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `none` |  |  |  | No fields. |

| Output | Type | Meaning |
|---|---|---|
| `gateways` | list | Code, name and key fields of each gateway. |

- Errors: FORBIDDEN

- Reads: payment_gateways

- Writes: none

- Rules 7.4.9 and 7.4.11.

#### B136 `PUT /admin/settings/guest-texts/{kind}`

Saves the booking terms, refund policy or privacy notice of a hotel. Access: Staff: owner. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `kind` | path | string | Y | terms, refund or privacy. |
| `property_id` | body | integer | Y | Hotel of the user. |
| `body` | body | string | Y | At most 20,000 characters. Empty uses the standard text. |

| Output | Type | Meaning |
|---|---|---|
| `version` | integer | New version. |

- Errors: FORBIDDEN, VALIDATION_FAILED, NOT_FOUND

- Reads: properties, guest_texts

- Writes: guest_texts, activity_logs

- Rules 7.5.13 and 7.5.16.

#### A27 `GET /public/texts/{kind}`

Returns 1 guest text of the hotel. Access: Anyone. Limit: 60 for each address each minute.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `kind` | path | string | Y | terms, refund or privacy. |
| `hotel` | query | string | N | Short name of the hotel. |
| `locale` | query | string | N | Language code. |

| Output | Type | Meaning |
|---|---|---|
| `body` | string | Text. |
| `version` | integer | Version. |

- Errors: NOT_FOUND, VALIDATION_FAILED

- Reads: properties, guest_texts

- Writes: none

- Rule 7.5.15.
