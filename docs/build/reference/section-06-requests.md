# Section 6 Rooms, rates and rules setup: requests

Build only what the requirements of your build file need. Some rows belong to a later release.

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

#### H11 `PUT /staff/units/{id}/links`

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
