# 06 Requests (API)

Every path starts with /api/v1. Common rules are in part 01. "Needed" Y means the request fails without it. Every request can also return VALIDATION_FAILED, RATE_LIMITED and INTERNAL_ERROR. Staff requests can return UNAUTHENTICATED, FORBIDDEN and CSRF_FAILED.

| ID | Call | Who | Purpose |
| --- | --- | --- | --- |
| A01 | GET /public/hotel | Anyone | Hotel name, look, languages, currencies and search limits for the booking pages. |
| A02 | GET /public/search | Anyone | Free rooms with total prices for a stay. |
| A03 | GET /public/offers/{offer_id} | Anyone | Full detail of one room type or single room. |
| A18 | GET /public/calendar | Anyone | Dates the date picker must block. |
| A04 | POST /public/quote | Anyone | Exact price and payment parts for a cart. It holds nothing. |
| A05 | POST /public/bookings | Anyone, Idempotency-Key | Hold the rooms and start payment, or confirm a pay at hotel booking. |
| A06 | GET /public/bookings/{token} | Private link | One booking for the guest. |
| A07 | POST /public/bookings/{token}/pay | Private link, Idempotency-Key | Make a new payment link, for a retry during a hold or for a balance. |
| A08 | GET /public/bookings/{token}/receipts/{receipt_number} | Private link | Receipt as PDF. |
| A09 | GET /public/bookings/{token}/cancel-preview | Private link | What a cancel today would refund. |
| A10 | POST /public/bookings/{token}/requests | Private link | Ask to cancel or change. An unpaid hold is cancelled at once. |
| A11 | POST /public/bookings/{token}/checkin | Private link | Online check-in. Multipart form. |
| A19 | GET /public/bookings/{token}/checkin | Private link | House rules and what is already filled in. |
| A12 | POST /public/auth/code | Anyone | Send a 6 digit sign-in code by email. |
| A13 | POST /public/auth/verify | Anyone | Check the code and start a guest session. |
| A14 | POST /public/auth/google | Anyone | Sign in or fill details with Google. |
| A15 | POST /public/auth/logout | Guest signed in | End the guest session. |
| A16 | GET /public/me/bookings | Guest signed in | Bookings made with the verified email. |
| B01 | POST /admin/auth/login | Anyone | First step of staff sign in. |
| B02 | POST /admin/auth/second-factor | Signed in, step one | Finish sign in with a 6 digit code. |
| B07 | POST /admin/auth/second-factor/setup | Signed in, step one | Make the secret for an authenticator app. |
| B08 | POST /admin/auth/second-factor/enable | Signed in, step one | Turn on the second factor with a first code. |
| B03 | POST /admin/auth/logout | Staff: owner, manager, reservations, housekeeping, accountant, marketing | End this staff session. |
| B04 | GET /admin/me | Staff: owner, manager, reservations, housekeeping, accountant, marketing | Who is signed in and what they can see. |
| B05 | POST /admin/auth/password-reset/request | Anyone | Email a link to set a new password. |
| B06 | POST /admin/auth/password-reset/confirm | Anyone | Set a new password with the link token. Also used by invited staff. |
| B09 | GET /admin/bookings | Staff: owner, manager, reservations, accountant | Booking list of the active hotel. |
| B16 | GET /admin/bookings/export | Staff: owner, manager, accountant | The booking list as a CSV file, with the same filters as B09. |
| B10 | GET /admin/bookings/{id} | Staff: owner, manager, reservations, accountant | Everything about one booking. |
| B11 | PATCH /admin/bookings/{id} | Staff: owner, manager, reservations | Correct guest contact details and arrival notes. |
| B12 | POST /admin/bookings/{id}/cancel | Staff: owner, manager, reservations | Cancel a booking and open a refund when money is due back. |
| B13 | POST /admin/bookings/{id}/payments | Staff: owner, manager, reservations, accountant, with Idempotency-Key | Record money the hotel received itself. |
| B14 | POST /admin/bookings/{id}/rebook | Staff: owner, manager, reservations | Give a paid booking that lost its room another free room. |
| B15 | POST /admin/bookings/{id}/messages | Staff: owner, manager, reservations | Send a booking message again. |
| B17 | POST /admin/bookings/{id}/reset-link | Staff: owner, manager | Stop the old private link and email a new one. |
| B18 | GET /admin/alerts | Staff: owner, manager, reservations, accountant | Things that need a person. |
| B19 | POST /admin/alerts/{id}/done | Staff: owner, manager, reservations, accountant | Close an alert. |
| B20 | POST /admin/requests/{id}/close | Staff: owner, manager, reservations | Answer a guest request. |
| B21 | GET /admin/bookings/{id}/checkin | Staff: owner, manager, reservations | Full online check-in data. |
| B22 | GET /admin/bookings/{id}/files/{file} | Staff: owner, manager, reservations | ID photo, signature or registration card. |
| B25 | GET /admin/refunds | Staff: owner, manager, accountant | Refunds by state. |
| B26 | POST /admin/refunds/{id}/approve | Staff: owner, manager, accountant | Approve the amount to pay back. |
| B27 | POST /admin/refunds/{id}/processed | Staff: owner, manager, accountant | Record that the money left the hotel bank. |
| B28 | POST /admin/refunds/{id}/reject | Staff: owner, manager | Decide that nothing is paid back. |
| B30 | GET /admin/hotel | Staff: owner, manager | Hotel profile. |
| B31 | PATCH /admin/hotel | Staff: owner | Change the hotel profile. |
| B32 | GET /admin/setup | Staff: owner, manager | Go live checklist. |
| B33 | POST /admin/setup/go-live | Staff: owner | Open online booking. |
| B34 | GET /admin/settings | Staff: owner | Business settings. |
| B35 | PATCH /admin/settings | Staff: owner | Change business settings. |
| B36 | PUT /admin/settings/payment | Staff: owner, with a fresh second factor | Save payment keys. |
| B37 | POST /admin/settings/payment/test | Staff: owner | Check the saved keys with the provider. |
| B38 | GET /admin/room-types | Staff: owner, manager, reservations, accountant, marketing | Room types with room counts. |
| B39 | POST /admin/room-types | Staff: owner, manager | Add a room type. |
| B40 | PATCH /admin/room-types/{id} | Staff: owner, manager | Change a room type. |
| B41 | GET /admin/rooms | Staff: owner, manager, reservations, accountant, marketing | Single rooms. |
| B42 | POST /admin/rooms | Staff: owner, manager | Add a room. |
| B43 | PATCH /admin/rooms/{id} | Staff: owner, manager | Change or switch off a room. |
| B44 | POST /admin/photos | Staff: owner, manager | Upload one photo. Multipart form. |
| B45 | GET /admin/photos | Staff: owner, manager, reservations, accountant, marketing | Photos of one type or room. |
| B46 | PATCH /admin/photos/{id} | Staff: owner, manager | Change text, cover or order. |
| B47 | DELETE /admin/photos/{id} | Staff: owner, manager | Remove a photo. |
| B48 | GET /admin/rate-plans | Staff: owner, manager, reservations, accountant, marketing | Rate plans. |
| B49 | POST /admin/rate-plans | Staff: owner, manager | Add a rate plan. |
| B50 | PATCH /admin/rate-plans/{id} | Staff: owner, manager | Change or stop a rate plan. |
| B51 | GET /admin/policies | Staff: owner, manager, reservations, accountant, marketing | Cancel and deposit rules. |
| B52 | POST /admin/policies | Staff: owner, manager | Add a cancel and deposit rule. |
| B53 | PATCH /admin/policies/{id} | Staff: owner, manager | Change a rule. |
| B54 | GET /admin/house-rules | Staff: owner, manager, reservations, accountant, marketing | Current house rules. |
| B55 | PUT /admin/house-rules | Staff: owner, manager | Save new house rules as a new version. |
| B56 | GET /admin/rate-grid | Staff: owner, manager, reservations, accountant, marketing | Price and limits for each room and night. |
| B57 | PUT /admin/rate-grid | Staff: owner, manager | Change many room nights at once. |
| B58 | GET /admin/seasons | Staff: owner, manager, reservations, accountant, marketing | Seasons with their room prices. |
| B59 | POST /admin/seasons | Staff: owner, manager | Add or replace a season. |
| B60 | DELETE /admin/seasons/{id} | Staff: owner, manager | Remove a season. |
| B61 | GET /admin/weekday-rules | Staff: owner, manager, reservations, accountant, marketing | Weekday price and arrival rules. |
| B62 | PUT /admin/weekday-rules | Staff: owner, manager | Set the seven weekday rules of one or more rooms. |
| B63 | POST /admin/blocks | Staff: owner, manager, reservations | Close a room for dates. |
| B64 | DELETE /admin/blocks/{id} | Staff: owner, manager, reservations | Open a closed room again. |
| B65 | GET /admin/extras | Staff: owner, manager, reservations, marketing | Extras a guest can add. |
| B66 | POST /admin/extras | Staff: owner, manager, marketing | Add or change an extra. |
| B67 | GET /public/extras | Anyone | Extras shown in the cart. |
| B68 | GET /admin/vouchers | Staff: owner, manager, reservations, marketing | Voucher codes and their use. |
| B69 | POST /admin/vouchers | Staff: owner, manager, marketing | Add a voucher or change its limits. |
| B70 | GET /admin/users | Staff: owner | Staff accounts. |
| B71 | POST /admin/users | Staff: owner | Invite a staff member. |
| B72 | PATCH /admin/users/{id} | Staff: owner | Change role, hotels or switch a user off. |
| B73 | PATCH /admin/me | Staff: owner, manager, reservations, housekeeping, accountant, marketing | Change own name, language, password or active hotel. |
| B74 | POST /admin/seasons/copy | Staff: owner, manager | Copy the seasons of one year to another year. |
| B75 | GET /admin/exchange-rates | Staff: owner | Display exchange rates. |
| B76 | PUT /admin/exchange-rates/{currency} | Staff: owner | Set or remove a fixed rate. |
| B77 | PUT /admin/guests/{id}/status | Staff: owner, manager | Mark a guest as normal, VIP or do not book. |
| B78 | POST /admin/hotels | Staff: owner | Add a second or later hotel. |

## A01 GET /public/hotel

Hotel name, look, languages, currencies and search limits for the booking pages.

Who: Anyone. Limit: 120 per minute per IP.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| locale | query | str | N | en or id |
| hotel | query | str | N | Hotel slug, needed when the business has 2 or more hotels |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| hotels | list | slug, name and city. Filled only when no hotel was named and there are 2 or more. Then the other fields are empty |
| hotel.name | str | Hotel name |
| hotel.logo_url | str | Logo, may be empty |
| hotel.brand_color | str | Hex color |
| hotel.address | str | One line address |
| hotel.map | object | latitude and longitude, may be empty |
| hotel.check_in_time | str | HH:MM |
| hotel.check_out_time | str | HH:MM |
| hotel.time_zone | str | Such as Asia/Makassar |
| hotel.whatsapp | str | May be empty |
| hotel.live | bool | False until go live |
| currencies | list | Display currencies with rate and fetched_at |
| limits.max_nights | int | 90 |
| limits.max_rooms | int | 9 |
| limits.free_child_max_age | int | Default 5 |
| fonts | str | Font name from the fixed list |
| privacy_notice | str | Text shown before data is collected |
| analytics_id | str | May be empty. Loaded only after consent |

Reads: accounts, properties, fx_rates.

Behavior: Resolve the business from the Host header. Before go live, only signed-in staff get booking functions.

Example

```
GET /api/v1/public/hotel?locale=en
```

```
{"hotel":{"name":"Example Villas","logo_url":"","brand_color":"#0F766E","address":"Jalan Contoh 1, Ubud","map":{},"check_in_time":"15:00","check_out_time":"10:00","time_zone":"Asia/Makassar","whatsapp":"+628123456789","live":true},"currencies":[{"code":"AUD","rate":"0.00009500","fetched_at":"2027-02-01T22:00:00Z"}],"limits":{"max_nights":90,"max_rooms":9,"free_child_max_age":5}}
```

## A02 GET /public/search

Free rooms with total prices for a stay.

Who: Anyone. Limit: 60 per minute per IP.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| hotel | query | str | N | As A01 |
| check_in | query | date | Y | Today to today plus 540 |
| check_out | query | date | Y | After check_in, at most 90 nights |
| adults | query | int | Y | 1 to 30 |
| child_ages | query | list of int | N | Each 0 to 17, comma separated |
| rooms | query | int | N | 1 to 9, default 1 |
| voucher_code | query | str | N | At most 40 characters |
| locale | query | str | N | en or id |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| nights | int | Number of nights |
| offers | list | One per room type (pooled) or room (single) |
| offers[].offer_id | str | "type:12" or "room:7" |
| offers[].name | str | In the asked language |
| offers[].short_description | str |   |
| offers[].cover_photo_url | str | 800 pixel copy |
| offers[].max_guests | int | Per room |
| offers[].rooms_left | int | 1 to 4, 4 means 4 or more |
| offers[].from_total_idr | int | Lowest rate plan total for one room, with service and tax |
| offers[].per_night_idr | int | from_total_idr divided by nights, rounded |
| offers[].plans | list | rate_plan_id, name, total_idr, meals, free_cancel_until, pay_now_idr |
| offers[].longer_stay | list | rate_plan_id, name, missing_nights |
| unavailable_reason | str | Reason code from rule C-3 when offers is empty |
| alternatives | list | Up to 4 pairs of check_in and check_out within 7 days |
| voucher.valid | bool | Only when a code was sent |

Errors: DATE_OUT_OF_RANGE, STAY_TOO_LONG, TOO_FEW_ADULTS

Reads: units, unit_types, unit_photos, unit_nights, rate_plans, unit_rate_plans, policies, seasons, season_rates, date_overrides, weekday_rules, promo_codes, accounts. Writes: search_logs.

Behavior: At most 8 database queries. Prices use rules C-2 to C-7 for one room with the guests split by C-4. Write one search_logs row with no personal data. Cache 20 seconds by all inputs and the data version.

Example

```
GET /api/v1/public/search?check_in=2027-03-12&check_out=2027-03-14&adults=2&child_ages=8&rooms=1&voucher_code=WELCOME10&locale=en
```

```
{"nights":2,"offers":[{"offer_id":"type:12","name":"Deluxe","short_description":"Garden view","cover_photo_url":"https://files.example/a-800.webp","max_guests":3,"rooms_left":2,"from_total_idr":2662000,"per_night_idr":1331000,"plans":[{"rate_plan_id":3,"name":"Flexible","total_idr":2662000,"meals":"none","free_cancel_until":"2027-02-26","pay_now_idr":798600}],"longer_stay":[]}],"unavailable_reason":null,"alternatives":[],"voucher":{"valid":true}}
```

## A03 GET /public/offers/{offer_id}

Full detail of one room type or single room.

Who: Anyone. Limit: 60 per minute per IP.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| offer_id | path | str | Y | "type:{id}" or "room:{id}" |
| check_in | query | date | N | With check_out, adds prices |
| check_out | query | date | N | With check_in |
| adults | query | int | N | Default 2 |
| child_ages | query | list of int | N | Each 0 to 17 |
| locale | query | str | N | en or id |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| name | str |   |
| description | str | Plain text with line breaks |
| before_you_book_notes | str | May be empty |
| photos | list | url_800, url_1600, alt_text, caption |
| bedrooms | int |   |
| bed_setup | str | May be empty |
| bathrooms | int |   |
| size_sqm | int | May be empty |
| guests_included | int |   |
| max_guests | int |   |
| amenities | list | Codes with translated names |
| plans | list | As in A02, with description, deposit_percent and cancel rule text, only when dates were sent |
| unavailable_reason | str | Only when dates were sent |

Reads: units, unit_types, unit_photos, rate_plans, unit_rate_plans, policies, seasons, season_rates, date_overrides, weekday_rules, unit_nights.

Behavior: A room or type that is not sold online returns NOT_FOUND.

Example

```
GET /api/v1/public/offers/type:12?check_in=2027-03-12&check_out=2027-03-14&adults=2
```

```
{"name":"Deluxe","description":"32 square metres.","before_you_book_notes":"Stairs to the second floor.","photos":[{"url_800":"https://files.example/a-800.webp","url_1600":"https://files.example/a-1600.webp","alt_text":"Bed facing the garden","caption":""}],"bedrooms":1,"bathrooms":1,"size_sqm":32,"guests_included":2,"max_guests":3,"amenities":[{"code":"ac","name":"Air conditioning"}],"plans":[],"unavailable_reason":null}
```

## A18 GET /public/calendar

Dates the date picker must block.

Who: Anyone. Limit: 60 per minute per IP.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| hotel | query | str | N | As A01 |
| from | query | date | Y | First date |
| months | query | int | N | 1 to 3, default 2 |
| offer_id | query | str | N | Limit to one room or type |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| days | list | date, can_arrive, can_depart, min_nights, sold_out |

Reads: units, unit_nights, date_overrides, weekday_rules.

Behavior: sold_out is true when no online room is free that night.

Example

```
GET /api/v1/public/calendar?from=2027-03-01&months=2
```

```
{"days":[{"date":"2027-03-12","can_arrive":true,"can_depart":true,"min_nights":1,"sold_out":false}]}
```

## A04 POST /public/quote

Exact price and payment parts for a cart. It holds nothing.

Who: Anyone. Limit: 60 per minute per IP.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| check_in | body | date | Y | As A02 |
| check_out | body | date | Y | As A02 |
| rooms | body | list | Y | 1 to 9 items |
| rooms[].offer_id | body | str | Y | "type:{id}" or "room:{id}" |
| rooms[].rate_plan_id | body | int | Y | Linked to the room |
| adults | body | int | Y | 1 to 30 |
| child_ages | body | list of int | N | Each 0 to 17 |
| extras | body | list | N | addon_id and quantity |
| voucher_code | body | str | N | At most 40 characters |
| pay_full | body | bool | N | Default false |
| locale | body | str | N | en or id |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| rooms | list | offer_id, name, plan name, adults, children, extra_guests, nights with date and price, accommodation_idr, extra_guest_idr, cleaning_idr |
| extras | list | addon_id, name, quantity, total_idr |
| accommodation_idr | int |   |
| extra_guest_idr | int |   |
| cleaning_idr | int |   |
| discount_idr | int |   |
| extras_idr | int |   |
| service_charge_idr | int |   |
| tax_idr | int |   |
| total_idr | int |   |
| prices_include_tax | bool | True in included mode |
| payment_parts | list | label, amount_idr, due_date |
| pay_now_idr | int | 0 for pay at hotel |
| cancel_rule | object | text and free_cancel_until |
| voucher.valid | bool | False gives the price without the code |

Errors: DATE_OUT_OF_RANGE, STAY_TOO_LONG, NOT_SOLD_ONLINE, PLAN_NOT_AVAILABLE, BOOK_EARLIER, CLOSED_DATES, NO_ARRIVAL, NO_DEPARTURE, MIN_NIGHTS, MAX_NIGHTS, NO_ROOMS, TOO_FEW_ADULTS, TOO_MANY_GUESTS, POLICY_MISMATCH, EXTRA_INVALID

Reads: units, unit_types, unit_nights, rate_plans, unit_rate_plans, policies, seasons, season_rates, date_overrides, weekday_rules, addons, promo_codes, accounts.

Behavior: All offers must belong to one hotel, else VALIDATION_FAILED. Rules C-2 to C-9 and C-11 point 5. Errors name the room by its position in details.room_index.

Example

```
{"check_in":"2027-03-12","check_out":"2027-03-14","rooms":[{"offer_id":"type:12","rate_plan_id":3}],"adults":2,"child_ages":[],"extras":[],"voucher_code":"","pay_full":false,"locale":"en"}
```

```
{"rooms":[],"extras":[],"accommodation_idr":2200000,"extra_guest_idr":0,"cleaning_idr":0,"discount_idr":0,"extras_idr":0,"service_charge_idr":220000,"tax_idr":242000,"total_idr":2662000,"prices_include_tax":false,"payment_parts":[{"label":"Deposit","amount_idr":798600,"due_date":"2027-02-01"},{"label":"Balance","amount_idr":1863400,"due_date":"2027-02-26"}],"pay_now_idr":798600,"cancel_rule":{"text":"Full refund until 14 days before arrival.","free_cancel_until":"2027-02-26"}}
```

## A05 POST /public/bookings

Hold the rooms and start payment, or confirm a pay at hotel booking.

Who: Anyone, Idempotency-Key. Limit: 10 per minute per IP.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| check_in | body | date | Y | As A04 |
| check_out | body | date | Y | As A04 |
| rooms | body | list | Y | As A04 |
| adults | body | int | Y | As A04 |
| child_ages | body | list of int | N | As A04 |
| extras | body | list | N | As A04 |
| voucher_code | body | str | N | As A04 |
| pay_full | body | bool | N | As A04 |
| locale | body | str | N | en or id |
| display_currency | body | str | N | 3 letters, default IDR |
| full_name | body | str | Y | 2 to 160 characters, at least one letter |
| email | body | email | Y | At most 190 characters |
| phone | body | phone | Y | E.164 |
| country_code | body | str | N | ISO 2 letters |
| arrival_time | body | str | N | HH:MM |
| special_requests | body | str | N | At most 1000 characters |
| marketing_opt_in | body | bool | N | Default false |
| accept_terms | body | bool | Y | Must be true |
| expected_total_idr | body | int | Y | total_idr from the quote the guest saw |
| source_tags | body | object | N | utm_source, utm_medium, utm_campaign and referrer, each at most 120 characters |
| turnstile_token | body | str | Y | From the bot check |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| booking_token | str | Private link token |
| reference | str | Booking number |
| status | str | hold or confirmed |
| hold_expires_at | moment | Empty when confirmed |
| payment_url | str | DOKU page. Empty for pay at hotel |

Errors: PRICE_CHANGED, ROOM_TAKEN, VOUCHER_INVALID, BOOKING_NOT_ALLOWED, TOO_MANY_HOLDS, BOT_CHECK_FAILED, PAYMENT_PROVIDER_DOWN, IDEMPOTENCY_CONFLICT, DATE_OUT_OF_RANGE, STAY_TOO_LONG, NOT_SOLD_ONLINE, PLAN_NOT_AVAILABLE, BOOK_EARLIER, CLOSED_DATES, NO_ARRIVAL, NO_DEPARTURE, MIN_NIGHTS, MAX_NIGHTS, NO_ROOMS, TOO_FEW_ADULTS, TOO_MANY_GUESTS, POLICY_MISMATCH, EXTRA_INVALID

Reads: units, unit_types, rate_plans, unit_rate_plans, policies, seasons, season_rates, date_overrides, weekday_rules, addons, accounts, house_rules. Writes: idempotency_keys, guests, reservations, reservation_items, reservation_addons, payment_schedules, unit_nights, promo_codes, reference_numbers, folio_lines, payments, consents, activity_logs, message_logs.

Behavior: The 15 steps in part 03. On PAYMENT_PROVIDER_DOWN, details.booking_token holds the private link token. Store price_snapshot (the whole quote) and policy_snapshot (the whole rule). Store one consents row for the terms and one for marketing when true.

Example

```
{"check_in":"2027-03-12","check_out":"2027-03-14","rooms":[{"offer_id":"type:12","rate_plan_id":3}],"adults":2,"full_name":"Ana Example","email":"ana@example.com","phone":"+61400000000","accept_terms":true,"expected_total_idr":2662000,"turnstile_token":"0.abc"}
```

```
{"booking_token":"q8Zr0m","reference":"EXV-2027-00001","status":"hold","hold_expires_at":"2027-02-01T03:45:00Z","payment_url":"https://pay.example/abc"}
```

## A06 GET /public/bookings/{token}

One booking for the guest.

Who: Private link. Limit: 60 per minute per IP.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| token | path | str | Y | Private link token |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| reference | str |   |
| status | str | Booking state |
| payment_status | str |   |
| check_in | date |   |
| check_out | date |   |
| rooms | list | name, adults, children |
| extras | list | name, quantity, total_idr |
| total_idr | int |   |
| paid_idr | int |   |
| due_idr | int | total_idr minus paid_idr |
| payment_parts | list | label, amount_idr, due_date, status |
| receipts | list | receipt_number, date, amount_idr |
| hold_expires_at | moment | Only for hold |
| cancel_rule | object | text and free_cancel_until |
| checkin | object | open (bool), done (bool), opens_on (date) |
| open_request | object | type and date, or empty |
| guest_name | str |   |
| guest_email_masked | str | Such as a***@example.com |

Errors: LINK_INVALID

Reads: reservations, reservation_items, reservation_addons, units, unit_types, payment_schedules, payments, folio_lines, online_checkins, booking_requests, guests.

Example

```
GET /api/v1/public/bookings/q8Zr0m
```

```
{"reference":"EXV-2027-00001","status":"confirmed","payment_status":"deposit_paid","check_in":"2027-03-12","check_out":"2027-03-14","rooms":[],"extras":[],"total_idr":2662000,"paid_idr":798600,"due_idr":1863400,"payment_parts":[],"receipts":[{"receipt_number":"INV-2027-00001","date":"2027-02-01","amount_idr":798600}],"hold_expires_at":null,"cancel_rule":{},"checkin":{"open":false,"done":false,"opens_on":"2027-02-10"},"open_request":null,"guest_name":"Ana Example","guest_email_masked":"a***@example.com"}
```

## A07 POST /public/bookings/{token}/pay

Make a new payment link, for a retry during a hold or for a balance.

Who: Private link, Idempotency-Key. Limit: 10 per minute per IP.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| token | path | str | Y | Private link token |
| pay_all | body | bool | N | True pays every open part in one link |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| payment_url | str | DOKU page |
| expires_at | moment | Link end time |

Errors: LINK_INVALID, HOLD_ENDED, PAYMENT_NOT_DUE, PAYMENT_PROVIDER_DOWN, IDEMPOTENCY_CONFLICT, TOO_MANY_ATTEMPTS

Reads: reservations, payment_schedules, accounts. Writes: payments, idempotency_keys.

Behavior: Mark older open links for the same part as superseded. Link life follows C-10. Invoice number is {reference}-P{part} then -R2 to -R5.

Example

```
{"pay_all":false}
```

```
{"payment_url":"https://pay.example/def","expires_at":"2027-02-01T03:40:00Z"}
```

## A08 GET /public/bookings/{token}/receipts/{receipt_number}

Receipt as PDF.

Who: Private link. Limit: 30 per minute per IP.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| token | path | str | Y | Private link token |
| receipt_number | path | str | Y | Belongs to this booking |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| file | file | application/pdf |

Errors: LINK_INVALID, NOT_FOUND

Reads: reservations, folio_lines, accounts, properties, guests.

Behavior: PDF shows business and hotel name, address, receipt number, date, guest name, booking number, stay, amount, method and balance left.

Example

```
GET /api/v1/public/bookings/q8Zr0m/receipts/INV-2027-00001
```

```
{"file":"(PDF bytes)"}
```

## A09 GET /public/bookings/{token}/cancel-preview

What a cancel today would refund.

Who: Private link. Limit: 30 per minute per IP.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| token | path | str | Y | Private link token |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| allowed | bool | True for hold and confirmed with check_in after today |
| refund_idr | int | Rule C-11 |
| percent | int |   |
| paid_idr | int |   |

Errors: LINK_INVALID

Reads: reservations, folio_lines.

Example

```
GET /api/v1/public/bookings/q8Zr0m/cancel-preview
```

```
{"allowed":true,"refund_idr":798600,"percent":100,"paid_idr":798600}
```

## A10 POST /public/bookings/{token}/requests

Ask to cancel or change. An unpaid hold is cancelled at once.

Who: Private link. Limit: 5 per minute per IP.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| token | path | str | Y | Private link token |
| type | body | str | Y | cancel or change |
| message | body | str | Y | 3 to 1000 characters |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| status | str | open, or cancelled for an unpaid hold |

Errors: LINK_INVALID, STATE_NOT_ALLOWED

Reads: reservations. Writes: booking_requests, reservations, unit_nights, promo_codes, staff_alerts, message_logs, activity_logs.

Behavior: One open request for each booking. A second one replaces the message. Send M07.

Example

```
{"type":"cancel","message":"Our flight was cancelled."}
```

```
{"status":"open"}
```

## A11 POST /public/bookings/{token}/checkin

Online check-in. Multipart form.

Who: Private link. Limit: 5 per minute per IP.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| token | path | str | Y | Private link token |
| guests | body | list | Y | One per adult, at most the adults booked |
| guests[].full_name | body | str | Y | As on the ID |
| guests[].nationality | body | str | Y | ISO 2 letters |
| guests[].birth_date | body | date | Y | In the past, age 18 or more for the first guest |
| guests[].id_type | body | str | Y | passport, ktp or kitas |
| guests[].id_number | body | str | Y | 5 to 32 letters or digits. ktp needs 16 digits |
| guests[].id_photo | body | file | N | JPEG, PNG or WebP, at most 8 MB |
| arrival_time | body | str | N | HH:MM |
| flight_number | body | str | N | At most 32 characters |
| accept_house_rules | body | bool | Y | Must be true |
| house_rules_version | body | int | Y | The version shown |
| signature | body | file | Y | PNG from the signature box, at most 1 MB |
| signer_name | body | str | Y | 2 to 160 characters |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| done | bool | True |

Errors: LINK_INVALID, CHECKIN_NOT_OPEN, SIGNATURE_EMPTY, FILE_TOO_LARGE, FILE_TYPE_NOT_ALLOWED, STATE_NOT_ALLOWED

Reads: reservations, reservation_items, house_rules. Writes: online_checkins, stay_guests, consents, activity_logs.

Behavior: Open for confirmed bookings from 30 days before check_in until check_out. A second send before arrival replaces the first. Images are re-encoded and lose all metadata. Queue job J06.

Example

```
{"guests":[{"full_name":"Ana Example","nationality":"AU","birth_date":"1990-05-01","id_type":"passport","id_number":"PA1234567"}],"accept_house_rules":true,"house_rules_version":1,"signer_name":"Ana Example"}
```

```
{"done":true}
```

## A19 GET /public/bookings/{token}/checkin

House rules and what is already filled in.

Who: Private link. Limit: 30 per minute per IP.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| token | path | str | Y | Private link token |
| locale | query | str | N | en or id |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| open | bool |   |
| done | bool |   |
| adults | int | How many guest forms to show |
| house_rules | object | version and text |
| guests | list | full_name and id_type only, never ID numbers |

Errors: LINK_INVALID

Reads: reservations, reservation_items, house_rules, online_checkins, stay_guests.

Example

```
GET /api/v1/public/bookings/q8Zr0m/checkin?locale=en
```

```
{"open":true,"done":false,"adults":2,"house_rules":{"version":1,"text":"No smoking indoors."},"guests":[]}
```

## A12 POST /public/auth/code

Send a 6 digit sign-in code by email.

Who: Anyone. Limit: 5 per minute per IP.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| email | body | email | Y | At most 190 characters |
| turnstile_token | body | str | Y | From the bot check |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| sent | bool | Always true, so nobody can test which emails exist |

Errors: BOT_CHECK_FAILED

Writes: auth_verification_tokens, message_logs.

Behavior: Code lives 10 minutes. A new code is allowed after 60 seconds. Send M10.

Example

```
{"email":"ana@example.com","turnstile_token":"0.abc"}
```

```
{"sent":true}
```

## A13 POST /public/auth/verify

Check the code and start a guest session.

Who: Anyone. Limit: 10 per minute per IP.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| email | body | email | Y | Same as A12 |
| code | body | str | Y | 6 digits |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| signed_in | bool | True |

Errors: CODE_WRONG, CODE_EXPIRED, TOO_MANY_ATTEMPTS

Reads: auth_verification_tokens. Writes: auth_verification_tokens, guest_users, guest_sessions, guests.

Behavior: 5 wrong tries end the code. Create the guest account when none exists and mark the email verified. Its name comes from the guest record with that email, else the part before @. The session column password_sig holds a session signature, because guests have no password.

Example

```
{"email":"ana@example.com","code":"123456"}
```

```
{"signed_in":true}
```

## A14 POST /public/auth/google

Sign in or fill details with Google.

Who: Anyone. Limit: 10 per minute per IP.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| id_token | body | str | Y | From Google sign in |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| full_name | str |   |
| email | str |   |
| signed_in | bool | True |

Errors: LOGIN_FAILED

Writes: guest_users, guest_sessions.

Behavior: Check signature, audience and expiry. Accept only a verified email.

Example

```
{"id_token":"eyJ..."}
```

```
{"full_name":"Ana Example","email":"ana@example.com","signed_in":true}
```

## A15 POST /public/auth/logout

End the guest session.

Who: Guest signed in. Limit: 30 per minute per IP.

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| signed_in | bool | False |

Writes: guest_sessions.

Example

```
{}
```

```
{"signed_in":false}
```

## A16 GET /public/me/bookings

Bookings made with the verified email.

Who: Guest signed in. Limit: 30 per minute per IP.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| page | query | int | N | Default 1 |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| items | list | reference, hotel, check_in, check_out, status, total_idr, booking_token |
| page | int |   |
| per_page | int |   |
| total | int |   |

Errors: UNAUTHENTICATED

Reads: reservations, guests, properties, guest_users, guest_sessions.

Behavior: booking_token is computed again from the booking (decision V1-10). The emailed link keeps working.

Example

```
GET /api/v1/public/me/bookings?page=1
```

```
{"items":[],"page":1,"per_page":25,"total":0}
```

## B01 POST /admin/auth/login

First step of staff sign in.

Who: Anyone. Limit: 5 per minute per IP and email.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| email | body | email | Y | At most 190 characters |
| password | body | str | Y | 1 to 200 characters |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| next | str | second_factor, set_up_second_factor or done |

Errors: LOGIN_FAILED, TOO_MANY_ATTEMPTS

Reads: users. Writes: user_sessions, activity_logs.

Behavior: Same answer and same work time for a wrong email and a wrong password. Owner, manager and accountant always need a second factor.

Example

```
{"email":"owner@example.com","password":"correct horse battery"}
```

```
{"next":"second_factor"}
```

## B02 POST /admin/auth/second-factor

Finish sign in with a 6 digit code.

Who: Signed in, step one. Limit: 5 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| method | body | str | Y | app or email |
| code | body | str | N | 6 digits. Empty with method email sends a new code |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| next | str | done or code_sent |

Errors: CODE_WRONG, CODE_EXPIRED, TOO_MANY_ATTEMPTS

Reads: users, user_sessions. Writes: user_sessions, users, auth_verification_tokens, message_logs.

Behavior: An app code is accepted once. Email code lives 10 minutes. Send M11.

Example

```
{"method":"app","code":"123456"}
```

```
{"next":"done"}
```

## B07 POST /admin/auth/second-factor/setup

Make the secret for an authenticator app.

Who: Signed in, step one. Limit: 5 per minute per session.

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| otpauth_url | str | Shown as a QR picture |
| secret | str | For typing by hand |

Errors: STATE_NOT_ALLOWED

Writes: users.

Behavior: The secret is stored encrypted and is not active until B08. STATE_NOT_ALLOWED when already active.

Example

```
{}
```

```
{"otpauth_url":"otpauth://totp/...","secret":"JBSWY3DPEHPK3PXP"}
```

## B08 POST /admin/auth/second-factor/enable

Turn on the second factor with a first code.

Who: Signed in, step one. Limit: 5 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| code | body | str | Y | 6 digits |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| next | str | done |

Errors: CODE_WRONG, TOO_MANY_ATTEMPTS

Writes: users, user_sessions, activity_logs.

Example

```
{"code":"123456"}
```

```
{"next":"done"}
```

## B03 POST /admin/auth/logout

End this staff session.

Who: Staff: owner, manager, reservations, housekeeping, accountant, marketing. Limit: 30 per minute per IP.

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| signed_in | bool | False |

Writes: user_sessions.

Example

```
{}
```

```
{"signed_in":false}
```

## B04 GET /admin/me

Who is signed in and what they can see.

Who: Staff: owner, manager, reservations, housekeeping, accountant, marketing. Limit: 120 per minute per session.

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| user | object | id, name, email, role, locale |
| hotels | list | id, name, time_zone |
| active_hotel_id | int |   |
| permissions | list | API IDs this role can call |
| open_alerts | int |   |

Errors: UNAUTHENTICATED

Reads: users, user_sessions, properties, staff_alerts.

Example

```
GET /api/v1/admin/me
```

```
{"user":{"id":1,"name":"Made Owner","email":"owner@example.com","role":"owner","locale":"en"},"hotels":[{"id":1,"name":"Example Villas","time_zone":"Asia/Makassar"}],"active_hotel_id":1,"permissions":["B09"],"open_alerts":0}
```

## B05 POST /admin/auth/password-reset/request

Email a link to set a new password.

Who: Anyone. Limit: 3 per minute per IP.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| email | body | email | Y | At most 190 characters |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| sent | bool | Always true |

Reads: users. Writes: auth_verification_tokens, message_logs.

Behavior: Link lives 60 minutes and works once. Send M12.

Example

```
{"email":"owner@example.com"}
```

```
{"sent":true}
```

## B06 POST /admin/auth/password-reset/confirm

Set a new password with the link token. Also used by invited staff.

Who: Anyone. Limit: 5 per minute per IP.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| token | body | str | Y | From the email link |
| new_password | body | str | Y | 12 to 200 characters, not in the list of common passwords |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| done | bool | True |

Errors: LINK_INVALID, PASSWORD_WEAK

Reads: auth_verification_tokens. Writes: users, user_sessions, auth_verification_tokens, activity_logs.

Behavior: End every session of this user.

Example

```
{"token":"m3k9","new_password":"a long sentence is good"}
```

```
{"done":true}
```

## B09 GET /admin/bookings

Booking list of the active hotel.

Who: Staff: owner, manager, reservations, accountant. Limit: 120 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| q | query | str | N | Booking number, guest name, email or phone, 2 to 80 characters |
| status | query | list of str | N | Booking states |
| date_field | query | str | N | check_in (default), check_out or created |
| from | query | date | N |   |
| to | query | date | N | Not before from, at most 366 days |
| payment_status | query | str | N | Payment state |
| sort | query | str | N | check_in (default), created, total |
| page | query | int | N | Default 1 |
| per_page | query | int | N | Default 25, maximum 100 |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| items | list | id, reference, guest_name, room names, check_in, check_out, nights, status, payment_status, total_idr, due_idr, source, created_at |
| page | int |   |
| per_page | int |   |
| total | int |   |

Errors: UNAUTHENTICATED, FORBIDDEN

Reads: reservations, reservation_items, units, unit_types, guests, payment_schedules, folio_lines.

Example

```
GET /api/v1/admin/bookings?status=confirmed&from=2027-03-01&to=2027-03-31
```

```
{"items":[{"id":10,"reference":"EXV-2027-00001","guest_name":"Ana Example","rooms":["Deluxe"],"check_in":"2027-03-12","check_out":"2027-03-14","nights":2,"status":"confirmed","payment_status":"deposit_paid","total_idr":2662000,"due_idr":1863400,"source":"website","created_at":"2027-02-01T03:00:00Z"}],"page":1,"per_page":25,"total":1}
```

## B16 GET /admin/bookings/export

The booking list as a CSV file, with the same filters as B09.

Who: Staff: owner, manager, accountant. Limit: 5 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| status | query | list of str | N | As B09 |
| date_field | query | str | N | As B09 |
| from | query | date | Y |   |
| to | query | date | Y | At most 366 days after from |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| file | file | CSV, UTF-8, one row for each booking |

Errors: UNAUTHENTICATED, FORBIDDEN

Reads: reservations, reservation_items, guests, folio_lines. Writes: activity_logs.

Behavior: Cells that start with = + - or @ get a leading apostrophe.

Example

```
GET /api/v1/admin/bookings/export?from=2027-03-01&to=2027-03-31
```

```
{"file":"(CSV text)"}
```

## B10 GET /admin/bookings/{id}

Everything about one booking.

Who: Staff: owner, manager, reservations, accountant. Limit: 120 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| id | path | int | Y |   |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| booking | object | reference, status, payment_status, source, dates, total_idr, paid_idr, due_idr, created_at, hold_expires_at, version |
| guest | object | name, email, phone, country, locale, status, marketing_opt_in |
| rooms | list | item id, room name, type, rate plan, adults, children, child_ages, nightly prices |
| extras | list | name, quantity, total_idr |
| price | object | The stored price lines |
| policy | object | The stored cancel rule |
| payment_parts | list | label, amount_idr, due_date, status |
| payments | list | invoice_number, provider, amount_idr, status, created_at, paid_at, recorded_by |
| folio | list | date, type, description, amount_idr, receipt_number |
| refunds | list | id, status, calculated_idr, approved_idr |
| request | object | Open guest request |
| messages | list | channel, key, recipient, status, time |
| history | list | time, who, action |
| checkin | object | done, guest names, house rules version, signed time |

Errors: NOT_FOUND, UNAUTHENTICATED, FORBIDDEN

Reads: reservations, reservation_items, reservation_addons, units, unit_types, rate_plans, guests, payment_schedules, payments, folio_lines, refunds, booking_requests, message_logs, activity_logs, online_checkins, stay_guests.

Example

```
GET /api/v1/admin/bookings/10
```

```
{"booking":{"reference":"EXV-2027-00001","status":"confirmed","version":3},"guest":{},"rooms":[],"extras":[],"price":{},"policy":{},"payment_parts":[],"payments":[],"folio":[],"refunds":[],"request":null,"messages":[],"history":[],"checkin":{"done":false}}
```

## B11 PATCH /admin/bookings/{id}

Correct guest contact details and arrival notes.

Who: Staff: owner, manager, reservations. Limit: 60 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| id | path | int | Y |   |
| version | body | int | Y | The version from B10 |
| full_name | body | str | N | 2 to 160 characters |
| email | body | email | N |   |
| phone | body | phone | N |   |
| arrival_time | body | str | N | HH:MM |
| special_requests | body | str | N | At most 1000 characters |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| version | int | New version |

Errors: NOT_FOUND, VERSION_CONFLICT, UNAUTHENTICATED, FORBIDDEN

Reads: reservations. Writes: reservations, guests, activity_logs.

Behavior: Dates, rooms and prices cannot change here. That is Volume 2.

Example

```
{"version":3,"arrival_time":"18:00"}
```

```
{"version":4}
```

## B12 POST /admin/bookings/{id}/cancel

Cancel a booking and open a refund when money is due back.

Who: Staff: owner, manager, reservations. Limit: 30 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| id | path | int | Y |   |
| version | body | int | Y |   |
| reason | body | str | Y | 3 to 500 characters |
| request_date | body | date | N | Date the guest asked. Default today. Not in the future |
| refund_override_idr | body | int | N | 0 to paid amount. Owner or manager only |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| status | str | cancelled |
| refund_id | int | Empty when nothing is due |
| refund_idr | int |   |

Errors: NOT_FOUND, STATE_NOT_ALLOWED, VERSION_CONFLICT, REFUND_TOO_LARGE, UNAUTHENTICATED, FORBIDDEN

Reads: reservations, folio_lines. Writes: folio_lines, reservations, reservation_items, unit_nights, promo_codes, payment_schedules, payments, refunds, booking_requests, activity_logs, message_logs.

Behavior: Rule C-11 with request_date. Add bill lines that reverse the charges not paid. Free the nights, give back the voucher use, cancel open payment parts and links, close the guest request. Send M04.

Example

```
{"version":4,"reason":"Guest flight cancelled","request_date":"2027-02-20"}
```

```
{"status":"cancelled","refund_id":5,"refund_idr":798600}
```

## B13 POST /admin/bookings/{id}/payments

Record money the hotel received itself.

Who: Staff: owner, manager, reservations, accountant, with Idempotency-Key. Limit: 30 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| id | path | int | Y |   |
| provider | body | str | Y | manual_bank, manual_cash, wise or card_terminal |
| amount_idr | body | int | Y | 1 to the balance due |
| received_on | body | date | Y | Not in the future |
| note | body | str | N | At most 200 characters, such as a bank reference |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| receipt_number | str |   |
| due_idr | int |   |
| status | str | Booking state after the payment |

Errors: NOT_FOUND, STATE_NOT_ALLOWED, AMOUNT_TOO_LARGE, ROOM_TAKEN, IDEMPOTENCY_CONFLICT, UNAUTHENTICATED, FORBIDDEN

Reads: reservations, payment_schedules. Writes: payments, payment_schedules, folio_lines, receipt_numbers, reservations, unit_nights, idempotency_keys, activity_logs, message_logs.

Behavior: Same core as an online payment (part 03). Superseded open links. Send M03, or M01 when the booking becomes confirmed.

Example

```
{"provider":"manual_bank","amount_idr":1863400,"received_on":"2027-02-25","note":"BCA 7781"}
```

```
{"receipt_number":"INV-2027-00002","due_idr":0,"status":"confirmed"}
```

## B14 POST /admin/bookings/{id}/rebook

Give a paid booking that lost its room another free room.

Who: Staff: owner, manager, reservations. Limit: 30 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| id | path | int | Y |   |
| version | body | int | Y |   |
| rooms | body | list | Y | item_id and offer_id for each room |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| status | str | confirmed |

Errors: NOT_FOUND, STATE_NOT_ALLOWED, ROOM_TAKEN, TOO_MANY_GUESTS, VERSION_CONFLICT, UNAUTHENTICATED, FORBIDDEN

Reads: reservations, units. Writes: reservations, reservation_items, unit_nights, staff_alerts, activity_logs, message_logs.

Behavior: Only for paid_needs_rebooking. Price stays as the guest paid it. Send M01.

Example

```
{"version":5,"rooms":[{"item_id":21,"offer_id":"type:13"}]}
```

```
{"status":"confirmed"}
```

## B15 POST /admin/bookings/{id}/messages

Send a booking message again.

Who: Staff: owner, manager, reservations. Limit: 5 per minute per booking.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| id | path | int | Y |   |
| message | body | str | Y | confirmation, payment_link or checkin_invite |
| email | body | email | N | Default is the guest email |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| queued | bool | True |

Errors: NOT_FOUND, STATE_NOT_ALLOWED, UNAUTHENTICATED, FORBIDDEN

Reads: reservations, guests. Writes: message_logs, activity_logs.

Example

```
{"message":"confirmation"}
```

```
{"queued":true}
```

## B17 POST /admin/bookings/{id}/reset-link

Stop the old private link and email a new one.

Who: Staff: owner, manager. Limit: 10 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| id | path | int | Y |   |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| done | bool | True |

Errors: NOT_FOUND, UNAUTHENTICATED, FORBIDDEN

Reads: reservations. Writes: reservations, message_logs, activity_logs.

Behavior: Increase link_version and store the new token hash. Send M01.

Example

```
{}
```

```
{"done":true}
```

## B18 GET /admin/alerts

Things that need a person.

Who: Staff: owner, manager, reservations, accountant. Limit: 120 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| status | query | str | N | open (default) or done |
| page | query | int | N |   |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| items | list | id, kind, message, booking_id, reference, created_at, request_id, request_type, request_message |
| page | int |   |
| per_page | int |   |
| total | int |   |

Errors: UNAUTHENTICATED, FORBIDDEN

Reads: staff_alerts, booking_requests, reservations.

Example

```
GET /api/v1/admin/alerts
```

```
{"items":[{"id":1,"kind":"guest_request","message":"Ana Example asks to cancel","booking_id":10,"reference":"EXV-2027-00001","created_at":"2027-02-20T02:00:00Z","request_id":4,"request_type":"cancel","request_message":"Our flight was cancelled."}],"page":1,"per_page":25,"total":1}
```

## B19 POST /admin/alerts/{id}/done

Close an alert.

Who: Staff: owner, manager, reservations, accountant. Limit: 60 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| id | path | int | Y |   |
| note | body | str | N | At most 500 characters |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| status | str | done |

Errors: NOT_FOUND, UNAUTHENTICATED, FORBIDDEN

Writes: staff_alerts, activity_logs.

Example

```
{"note":"Called the guest"}
```

```
{"status":"done"}
```

## B20 POST /admin/requests/{id}/close

Answer a guest request.

Who: Staff: owner, manager, reservations. Limit: 30 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| id | path | int | Y |   |
| outcome | body | str | Y | done or declined |
| reply | body | str | Y | 3 to 1000 characters, sent to the guest |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| status | str | Same as outcome |

Errors: NOT_FOUND, STATE_NOT_ALLOWED, UNAUTHENTICATED, FORBIDDEN

Reads: booking_requests. Writes: booking_requests, staff_alerts, message_logs, activity_logs.

Behavior: Send M06.

Example

```
{"outcome":"declined","reply":"Those dates are full."}
```

```
{"status":"declined"}
```

## B21 GET /admin/bookings/{id}/checkin

Full online check-in data.

Who: Staff: owner, manager, reservations. Limit: 30 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| id | path | int | Y |   |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| guests | list | id, full_name, nationality, birth_date, id_type, id_number, has_photo |
| arrival_time | str |   |
| flight_number | str |   |
| signed_at | moment |   |
| registration_card_ready | bool |   |

Errors: NOT_FOUND, UNAUTHENTICATED, FORBIDDEN

Reads: online_checkins, stay_guests. Writes: activity_logs.

Behavior: Every call is logged.

Example

```
GET /api/v1/admin/bookings/10/checkin
```

```
{"guests":[],"arrival_time":"18:00","flight_number":"","signed_at":null,"registration_card_ready":false}
```

## B22 GET /admin/bookings/{id}/files/{file}

ID photo, signature or registration card.

Who: Staff: owner, manager, reservations. Limit: 30 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| id | path | int | Y |   |
| file | path | str | Y | id-photo-{guest_id}, signature or registration-card |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| url | str | Link that works for 5 minutes |

Errors: NOT_FOUND, UNAUTHENTICATED, FORBIDDEN

Reads: online_checkins, stay_guests. Writes: activity_logs.

Example

```
GET /api/v1/admin/bookings/10/files/registration-card
```

```
{"url":"https://files.example/signed"}
```

## B25 GET /admin/refunds

Refunds by state.

Who: Staff: owner, manager, accountant. Limit: 60 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| status | query | str | N | pending (default), approved, processed or rejected |
| page | query | int | N |   |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| items | list | id, booking_id, reference, guest_name, paid_idr, calculated_idr, approved_idr, percent, status, reason, created_at |
| page | int |   |
| per_page | int |   |
| total | int |   |

Errors: UNAUTHENTICATED, FORBIDDEN

Reads: refunds, reservations, guests.

Example

```
GET /api/v1/admin/refunds?status=pending
```

```
{"items":[],"page":1,"per_page":25,"total":0}
```

## B26 POST /admin/refunds/{id}/approve

Approve the amount to pay back.

Who: Staff: owner, manager, accountant. Limit: 30 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| id | path | int | Y |   |
| amount_idr | body | int | Y | 1 to the paid amount |
| note | body | str | N | Required when the amount differs from the calculated one, 3 to 500 characters |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| status | str | approved |

Errors: NOT_FOUND, STATE_NOT_ALLOWED, REFUND_TOO_LARGE, VALIDATION_FAILED, UNAUTHENTICATED, FORBIDDEN

Reads: refunds, folio_lines. Writes: refunds, activity_logs.

Example

```
{"amount_idr":798600}
```

```
{"status":"approved"}
```

## B27 POST /admin/refunds/{id}/processed

Record that the money left the hotel bank.

Who: Staff: owner, manager, accountant. Limit: 30 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| id | path | int | Y |   |
| reference_note | body | str | Y | 3 to 200 characters |
| paid_on | body | date | Y | Not in the future |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| status | str | processed |

Errors: NOT_FOUND, STATE_NOT_ALLOWED, UNAUTHENTICATED, FORBIDDEN

Reads: refunds. Writes: refunds, folio_lines, reservations, message_logs, activity_logs.

Behavior: Add a refund line with a positive amount, because payments are negative on the bill. Set payment_status refunded when no refund is open. Send M05.

Example

```
{"reference_note":"BCA 9912","paid_on":"2027-02-22"}
```

```
{"status":"processed"}
```

## B28 POST /admin/refunds/{id}/reject

Decide that nothing is paid back.

Who: Staff: owner, manager. Limit: 30 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| id | path | int | Y |   |
| reason | body | str | Y | 3 to 500 characters |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| status | str | rejected |

Errors: NOT_FOUND, STATE_NOT_ALLOWED, UNAUTHENTICATED, FORBIDDEN

Writes: refunds, reservations, activity_logs.

Example

```
{"reason":"Outside the free cancel period"}
```

```
{"status":"rejected"}
```

## B30 GET /admin/hotel

Hotel profile.

Who: Staff: owner, manager. Limit: 60 per minute per session.

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| hotel | object | code, name, property_type, address fields, latitude, longitude, whatsapp, email, check_in_time, check_out_time, description, version |

Errors: UNAUTHENTICATED, FORBIDDEN

Reads: properties.

Example

```
GET /api/v1/admin/hotel
```

```
{"hotel":{"code":"EXV","name":"Example Villas","check_in_time":"15:00","check_out_time":"10:00","version":1}}
```

## B31 PATCH /admin/hotel

Change the hotel profile.

Who: Staff: owner. Limit: 30 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| version | body | int | Y |   |
| name | body | str | N | 2 to 160 characters |
| property_type | body | str | N | villa, hotel or resort |
| address_line | body | str | N | At most 255 characters |
| city | body | str | N | At most 80 characters |
| region | body | str | N | At most 80 characters |
| country_code | body | str | N | ISO 2 letters |
| postal_code | body | str | N | At most 16 characters |
| latitude | body | decimal | N | -90 to 90 |
| longitude | body | decimal | N | -180 to 180 |
| whatsapp | body | phone | N |   |
| email | body | email | N |   |
| check_in_time | body | str | N | HH:MM |
| check_out_time | body | str | N | HH:MM, not after check_in_time |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| version | int |   |

Errors: VERSION_CONFLICT, UNAUTHENTICATED, FORBIDDEN

Writes: properties, activity_logs.

Example

```
{"version":1,"check_in_time":"14:00"}
```

```
{"version":2}
```

## B32 GET /admin/setup

Go live checklist.

Who: Staff: owner, manager. Limit: 60 per minute per session.

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| items | list | key, label, done, screen |
| ready | bool | True when all are done |
| live | bool |   |

Errors: UNAUTHENTICATED, FORBIDDEN

Reads: accounts, properties, units, unit_types, unit_photos, policies, rate_plans, unit_rate_plans, users, house_rules.

Example

```
GET /api/v1/admin/setup
```

```
{"items":[{"key":"rooms","label":"At least one room with a price and a photo","done":true,"screen":"S13"}],"ready":false,"live":false}
```

## B33 POST /admin/setup/go-live

Open online booking.

Who: Staff: owner. Limit: 5 per minute per session.

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| live | bool | True |

Errors: SETUP_INCOMPLETE, UNAUTHENTICATED, FORBIDDEN

Reads: accounts, properties, units, rate_plans, policies. Writes: properties, activity_logs.

Behavior: details.fields lists the checklist keys that are not done.

Example

```
{}
```

```
{"live":true}
```

## B34 GET /admin/settings

Business settings.

Who: Staff: owner. Limit: 60 per minute per session.

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| tax | object | tax_percent, service_charge_percent, tax_mode, tax_compounds_on_service |
| rounding | object | step_idr, mode |
| guests | object | free_child_max_age, adult_from_age, infant_below_age |
| currencies | list | Enabled display currencies |
| brand | object | name, logo_url, color |
| web | object | address, custom_domain, reference_prefix |
| payment | object | environment, client_id, secret_key_hint (last 4 characters), webhook_url |
| privacy | object | privacy_notice, id_photo_keep_days, guest_data_keep_months |
| email_reply_to | str |   |
| analytics_id | str |   |
| font | str |   |
| version | int |   |

Errors: UNAUTHENTICATED, FORBIDDEN

Reads: accounts.

Example

```
GET /api/v1/admin/settings
```

```
{"tax":{"tax_percent":10,"service_charge_percent":10,"tax_mode":"added","tax_compounds_on_service":true},"rounding":{"step_idr":1000,"mode":"nearest"},"guests":{"free_child_max_age":5,"adult_from_age":12,"infant_below_age":2},"currencies":["AUD"],"brand":{},"web":{},"payment":{},"version":1}
```

## B35 PATCH /admin/settings

Change business settings.

Who: Staff: owner. Limit: 30 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| version | body | int | Y |   |
| tax_percent | body | decimal | N | 0 to 30, 2 decimals |
| service_charge_percent | body | decimal | N | 0 to 30, 2 decimals |
| tax_mode | body | str | N | added or included |
| tax_compounds_on_service | body | bool | N |   |
| rounding_step_idr | body | int | N | 1, 100, 500, 1000, 5000 or 10000 |
| rounding_mode | body | str | N | nearest, up, down or none |
| free_child_max_age | body | int | N | 0 to 17, below adult_from_age |
| adult_from_age | body | int | N | 1 to 21 |
| infant_below_age | body | int | N | 0 to 5, not above free_child_max_age plus 1 |
| currencies | body | list of str | N | From AUD, USD, EUR, GBP, SGD, CNY, JPY, at most 7 |
| brand_color | body | str | N | #RRGGBB |
| logo | body | file | N | PNG, SVG is not accepted, at most 1 MB |
| custom_domain | body | str | N | Host name |
| reference_prefix | body | str | N | 2 to 6 capital letters |
| font | body | str | N | Inter, Lora, Poppins, Source Sans 3 or Playfair Display |
| email_reply_to | body | email | N |   |
| analytics_id | body | str | N | Google Analytics 4 measurement ID, G- and 8 to 12 capitals or digits |
| privacy_notice | body | str | N | At most 20000 characters. Empty uses the standard text |
| id_photo_keep_days | body | int | N | 0 to 365 days after check-out, default 30 |
| guest_data_keep_months | body | int | N | 12 to 120, default 60 |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| version | int |   |

Errors: VERSION_CONFLICT, FILE_TOO_LARGE, FILE_TYPE_NOT_ALLOWED, DOMAIN_IN_USE, UNAUTHENTICATED, FORBIDDEN

Writes: accounts, activity_logs.

Behavior: New tax and rounding apply to new quotes only. A custom domain works after its DNS record points to the service.

Example

```
{"version":1,"tax_percent":11}
```

```
{"version":2}
```

## B36 PUT /admin/settings/payment

Save payment keys.

Who: Staff: owner, with a fresh second factor. Limit: 5 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| environment | body | str | Y | sandbox or production |
| client_id | body | str | Y | 5 to 120 characters |
| secret_key | body | str | Y | 10 to 200 characters |
| code | body | str | Y | Second factor code |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| saved | bool | True |

Errors: CODE_WRONG, UNAUTHENTICATED, FORBIDDEN

Writes: accounts, activity_logs, message_logs.

Behavior: Secret is stored encrypted and never returned. Send M13 to every owner.

Example

```
{"environment":"sandbox","client_id":"BRN-0001","secret_key":"SK-xxxxxxxxxxxx","code":"123456"}
```

```
{"saved":true}
```

## B37 POST /admin/settings/payment/test

Check the saved keys with the provider.

Who: Staff: owner. Limit: 5 per minute per session.

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| ok | bool |   |
| message | str | Provider answer in plain words |

Errors: PAYMENT_PROVIDER_DOWN, UNAUTHENTICATED, FORBIDDEN

Reads: accounts.

Example

```
{}
```

```
{"ok":true,"message":"Keys accepted."}
```

## B38 GET /admin/room-types

Room types with room counts.

Who: Staff: owner, manager, reservations, accountant, marketing. Limit: 120 per minute per session.

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| items | list | All fields of B39, plus id, version, rooms_count, photos_count |

Errors: UNAUTHENTICATED, FORBIDDEN

Reads: unit_types, units, unit_photos.

Example

```
GET /api/v1/admin/room-types
```

```
{"items":[]}
```

## B39 POST /admin/room-types

Add a room type.

Who: Staff: owner, manager. Limit: 30 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| code | body | str | Y | 2 to 16 capital letters or digits, unique |
| name | body | str | Y | 2 to 120 characters |
| inventory_mode | body | str | Y | pooled (many equal rooms) or unique (one of a kind) |
| short_description | body | str | N | At most 240 characters |
| description | body | str | N | At most 5000 characters |
| before_you_book_notes | body | str | N | At most 1000 characters |
| bedrooms | body | int | Y | 0 to 20 |
| bed_setup | body | str | N | At most 120 characters, such as 1 king bed |
| bathrooms | body | decimal | Y | 0 to 20, half steps |
| size_sqm | body | int | N | 1 to 5000 |
| guests_included | body | int | Y | 1 to max_guests |
| max_guests | body | int | Y | 1 to 30 |
| base_rate_idr | body | int | Y | 10000 to 1000000000 |
| extra_guest_fee_idr | body | int | N | 0 to 100000000 |
| cleaning_fee_idr | body | int | N | 0 to 100000000 |
| default_min_nights | body | int | N | 1 to 90, default 1 |
| amenity_codes | body | list of str | N | From the amenity list |
| translations | body | object | N | Indonesian name and texts |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| id | int |   |
| version | int |   |

Errors: CODE_IN_USE, UNAUTHENTICATED, FORBIDDEN

Writes: unit_types, activity_logs.

Example

```
{"code":"DLX","name":"Deluxe","inventory_mode":"pooled","bedrooms":1,"bathrooms":1,"guests_included":2,"max_guests":3,"base_rate_idr":1100000}
```

```
{"id":12,"version":1}
```

## B40 PATCH /admin/room-types/{id}

Change a room type.

Who: Staff: owner, manager. Limit: 30 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| id | path | int | Y |   |
| version | body | int | Y |   |
| changes | body | object | Y | Any fields of B39 with the same rules, plus is_active and sort_order |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| version | int |   |

Errors: NOT_FOUND, VERSION_CONFLICT, CODE_IN_USE, TYPE_IN_USE, UNAUTHENTICATED, FORBIDDEN

Reads: unit_types, reservations, reservation_items. Writes: unit_types, activity_logs.

Behavior: inventory_mode cannot change while future bookings exist. is_active false needs no future booking. Both give TYPE_IN_USE. The database row is flat: fields go at the top level of the body.

Example

```
{"version":1,"max_guests":4}
```

```
{"version":2}
```

## B41 GET /admin/rooms

Single rooms.

Who: Staff: owner, manager, reservations, accountant, marketing. Limit: 120 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| room_type_id | query | int | N |   |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| items | list | All fields of B42, plus id, version, photos_count |

Errors: UNAUTHENTICATED, FORBIDDEN

Reads: units, unit_photos.

Example

```
GET /api/v1/admin/rooms
```

```
{"items":[]}
```

## B42 POST /admin/rooms

Add a room.

Who: Staff: owner, manager. Limit: 30 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| room_type_id | body | int | Y |   |
| code | body | str | Y | 1 to 16 characters, unique in the hotel |
| name | body | str | Y | 1 to 120 characters |
| floor_rate_idr | body | int | N | 0 or more |
| ceiling_rate_idr | body | int | N | Not below floor_rate_idr |
| floor | body | str | N | At most 16 characters |
| bookable_online | body | bool | N | Default true |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| id | int |   |
| version | int |   |

Errors: CODE_IN_USE, NOT_FOUND, UNIQUE_TYPE_HAS_ROOM, UNAUTHENTICATED, FORBIDDEN

Reads: unit_types. Writes: units, activity_logs.

Behavior: Guest limits and fees come from the type. A unique type can hold one room only.

Example

```
{"room_type_id":12,"code":"101","name":"Room 101"}
```

```
{"id":7,"version":1}
```

## B43 PATCH /admin/rooms/{id}

Change or switch off a room.

Who: Staff: owner, manager. Limit: 30 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| id | path | int | Y |   |
| version | body | int | Y |   |
| changes | body | object | Y | Fields of B42 and is_active, sort_order |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| version | int |   |

Errors: NOT_FOUND, VERSION_CONFLICT, CODE_IN_USE, ROOM_IN_USE, UNAUTHENTICATED, FORBIDDEN

Reads: units, unit_nights. Writes: units, activity_logs.

Behavior: is_active false needs no future night in use, else ROOM_IN_USE with the first date in details. Fields go at the top level of the body.

Example

```
{"version":1,"bookable_online":false}
```

```
{"version":2}
```

## B44 POST /admin/photos

Upload one photo. Multipart form.

Who: Staff: owner, manager. Limit: 30 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| room_type_id | body | int | N | Exactly one of room_type_id or room_id |
| room_id | body | int | N |   |
| file | body | file | Y | JPEG, PNG or WebP, at most 10 MB, at least 1600 pixels wide |
| alt_text | body | str | Y | 3 to 160 characters |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| id | int |   |
| url_400 | str |   |

Errors: FILE_TOO_LARGE, FILE_TYPE_NOT_ALLOWED, IMAGE_TOO_SMALL, TOO_MANY_PHOTOS, NOT_FOUND, UNAUTHENTICATED, FORBIDDEN

Reads: unit_photos. Writes: unit_photos, activity_logs.

Behavior: At most 30 photos for one type or room. The first photo becomes the cover. Before the reply: turn the image upright, remove all metadata, make WebP copies 1600, 800 and 400 pixels wide, and keep the original private.

Example

```
{"room_type_id":12,"alt_text":"Bed facing the garden"}
```

```
{"id":31,"url_400":"https://files.example/a-400.webp"}
```

## B45 GET /admin/photos

Photos of one type or room.

Who: Staff: owner, manager, reservations, accountant, marketing. Limit: 120 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| room_type_id | query | int | N | Exactly one of room_type_id or room_id |
| room_id | query | int | N |   |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| items | list | id, url_400, alt_text, caption, is_cover, sort_order |

Errors: NOT_FOUND, UNAUTHENTICATED, FORBIDDEN

Reads: unit_photos.

Example

```
GET /api/v1/admin/photos?room_type_id=12
```

```
{"items":[]}
```

## B46 PATCH /admin/photos/{id}

Change text, cover or order.

Who: Staff: owner, manager. Limit: 60 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| id | path | int | Y |   |
| alt_text | body | str | N | 3 to 160 characters |
| caption | body | str | N | At most 200 characters |
| is_cover | body | bool | N | True removes the cover mark from the others |
| sort_order | body | int | N | 0 to 999 |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| saved | bool | True |

Errors: NOT_FOUND, UNAUTHENTICATED, FORBIDDEN

Writes: unit_photos.

Example

```
{"is_cover":true}
```

```
{"saved":true}
```

## B47 DELETE /admin/photos/{id}

Remove a photo.

Who: Staff: owner, manager. Limit: 30 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| id | path | int | Y |   |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| deleted | bool | True |

Errors: NOT_FOUND, UNAUTHENTICATED, FORBIDDEN

Writes: unit_photos, activity_logs.

Behavior: When the cover goes, the next photo becomes cover.

Example

```
DELETE /api/v1/admin/photos/31
```

```
{"deleted":true}
```

## B48 GET /admin/rate-plans

Rate plans.

Who: Staff: owner, manager, reservations, accountant, marketing. Limit: 120 per minute per session.

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| items | list | All fields of B49, plus id, version |

Errors: UNAUTHENTICATED, FORBIDDEN

Reads: rate_plans, unit_rate_plans.

Example

```
GET /api/v1/admin/rate-plans
```

```
{"items":[]}
```

## B49 POST /admin/rate-plans

Add a rate plan.

Who: Staff: owner, manager. Limit: 30 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| code | body | str | Y | 2 to 16 capital letters or digits, unique |
| name | body | str | Y | 2 to 120 characters |
| policy_id | body | int | Y | Cancel and deposit rule |
| derivation_type | body | str | Y | none, percent or fixed_idr |
| derivation_value | body | int | N | percent: -90 to 200. fixed_idr: -1000000000 to 1000000000 |
| min_nights | body | int | N | 1 to 90 |
| max_nights | body | int | N | min_nights to 90 |
| advance_purchase_min_days | body | int | N | 0 to 540 |
| booking_from | body | date | N | First day the plan can be booked |
| booking_until | body | date | N | Not before booking_from |
| stay_from | body | date | N | First night |
| stay_until | body | date | N | Not before stay_from |
| meals_included | body | str | N | none, breakfast, half_board or full_board |
| is_public | body | bool | N | Default true |
| room_ids | body | list of int | Y | At least one room |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| id | int |   |
| version | int |   |

Errors: CODE_IN_USE, NOT_FOUND, UNAUTHENTICATED, FORBIDDEN

Writes: rate_plans, unit_rate_plans, activity_logs.

Example

```
{"code":"FLEX","name":"Flexible","policy_id":1,"derivation_type":"none","room_ids":[7]}
```

```
{"id":3,"version":1}
```

## B50 PATCH /admin/rate-plans/{id}

Change or stop a rate plan.

Who: Staff: owner, manager. Limit: 30 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| id | path | int | Y |   |
| version | body | int | Y |   |
| changes | body | object | Y | Fields of B49 and is_active, sort_order |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| version | int |   |

Errors: NOT_FOUND, VERSION_CONFLICT, CODE_IN_USE, UNAUTHENTICATED, FORBIDDEN

Writes: rate_plans, unit_rate_plans, activity_logs.

Behavior: Old bookings keep their stored price and rule. Fields go at the top level of the body.

Example

```
{"version":1,"is_active":false}
```

```
{"version":2}
```

## B51 GET /admin/policies

Cancel and deposit rules.

Who: Staff: owner, manager, reservations, accountant, marketing. Limit: 120 per minute per session.

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| items | list | All fields of B52, plus id, version |

Errors: UNAUTHENTICATED, FORBIDDEN

Reads: policies.

Example

```
GET /api/v1/admin/policies
```

```
{"items":[]}
```

## B52 POST /admin/policies

Add a cancel and deposit rule.

Who: Staff: owner, manager. Limit: 30 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| code | body | str | Y | 2 to 24 characters, unique |
| name | body | str | Y | 2 to 120 characters |
| preset | body | str | Y | flexible, moderate, strict, non_refundable or custom |
| windows | body | list | Y | days_before 0 to 365 and refund_percent 0 to 100. Days unique. Percent must not rise as days fall |
| refund_basis | body | str | N | percent_of_paid (default) or percent_of_total |
| deposit_percent | body | int | Y | 0 to 100. 0 means pay at hotel |
| balance_due_days | body | int | Y | 0 to 365 |
| description | body | str | Y | Guest text, 10 to 1000 characters |
| is_default | body | bool | N |   |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| id | int |   |
| version | int |   |

Errors: CODE_IN_USE, UNAUTHENTICATED, FORBIDDEN

Writes: policies, activity_logs.

Example

```
{"code":"FLEX","name":"Flexible","preset":"flexible","windows":[{"days_before":14,"refund_percent":100}],"deposit_percent":30,"balance_due_days":14,"description":"Full refund until 14 days before arrival."}
```

```
{"id":1,"version":1}
```

## B53 PATCH /admin/policies/{id}

Change a rule.

Who: Staff: owner, manager. Limit: 30 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| id | path | int | Y |   |
| version | body | int | Y |   |
| changes | body | object | Y | Fields of B52 |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| version | int |   |

Errors: NOT_FOUND, VERSION_CONFLICT, CODE_IN_USE, UNAUTHENTICATED, FORBIDDEN

Writes: policies, activity_logs.

Behavior: Old bookings keep their stored rule. Fields go at the top level of the body.

Example

```
{"version":1,"deposit_percent":50}
```

```
{"version":2}
```

## B54 GET /admin/house-rules

Current house rules.

Who: Staff: owner, manager, reservations, accountant, marketing. Limit: 60 per minute per session.

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| version | int |   |
| content | str | Plain text |
| translations | object | Indonesian text |

Errors: UNAUTHENTICATED, FORBIDDEN

Reads: house_rules.

Example

```
GET /api/v1/admin/house-rules
```

```
{"version":1,"content":"No smoking indoors.","translations":{}}
```

## B55 PUT /admin/house-rules

Save new house rules as a new version.

Who: Staff: owner, manager. Limit: 10 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| version | body | int | Y | Current version, 0 when none |
| content | body | str | Y | 10 to 20000 characters |
| content_id | body | str | N | Indonesian text |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| version | int |   |

Errors: VERSION_CONFLICT, UNAUTHENTICATED, FORBIDDEN

Writes: house_rules, activity_logs.

Behavior: Inserts a new row. Signed bookings keep the version number they accepted and its text.

Example

```
{"version":1,"content":"No smoking indoors. Quiet after 22:00."}
```

```
{"version":2}
```

## B56 GET /admin/rate-grid

Price and limits for each room and night.

Who: Staff: owner, manager, reservations, accountant, marketing. Limit: 60 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| from | query | date | Y |   |
| days | query | int | N | 7 to 62, default 14 |
| room_type_id | query | int | N |   |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| rooms | list | id, name, type, nights |
| rooms[].nights | list | date, price_idr, source (date, season, base), season_name, min_nights, closed_to_arrival, closed_to_departure, stop_sell, used_by (empty, hold, booking or block), note |

Errors: UNAUTHENTICATED, FORBIDDEN

Reads: units, unit_types, date_overrides, seasons, season_rates, weekday_rules, unit_nights, reservations, blocks.

Behavior: price_idr is the price before any rate plan, from rule C-2.

Example

```
GET /api/v1/admin/rate-grid?from=2027-03-01&days=14
```

```
{"rooms":[]}
```

## B57 PUT /admin/rate-grid

Change many room nights at once.

Who: Staff: owner, manager. Limit: 30 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| room_ids | body | list of int | Y | 1 to 200 |
| from | body | date | Y | Not in the past |
| to | body | date | Y | Last night, not before from, at most 366 nights |
| weekdays | body | list of int | N | 1 Monday to 7 Sunday. Empty means all |
| price_idr | body | int | N | 10000 to 1000000000 |
| min_nights | body | int | N | 1 to 90 |
| closed_to_arrival | body | bool | N |   |
| closed_to_departure | body | bool | N |   |
| stop_sell | body | bool | N |   |
| note | body | str | N | At most 200 characters |
| clear | body | list of str | N | Field names to remove from these nights |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| nights_changed | int |   |

Errors: VALIDATION_FAILED, NOT_FOUND, UNAUTHENTICATED, FORBIDDEN

Writes: date_overrides, activity_logs.

Behavior: One transaction. A field that is not sent stays as it is. Existing bookings do not change.

Example

```
{"room_ids":[7],"from":"2027-12-24","to":"2027-12-31","price_idr":2000000,"min_nights":3}
```

```
{"nights_changed":8}
```

## B58 GET /admin/seasons

Seasons with their room prices.

Who: Staff: owner, manager, reservations, accountant, marketing. Limit: 60 per minute per session.

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| items | list | id, name, start_date, end_date, priority, color, rates (room_id, price_idr, min_nights) |

Errors: UNAUTHENTICATED, FORBIDDEN

Reads: seasons, season_rates.

Example

```
GET /api/v1/admin/seasons
```

```
{"items":[]}
```

## B59 POST /admin/seasons

Add or replace a season.

Who: Staff: owner, manager. Limit: 30 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| id | body | int | N | Given to replace |
| name | body | str | Y | 2 to 80 characters |
| start_date | body | date | Y |   |
| end_date | body | date | Y | Last night, not before start_date |
| priority | body | int | N | 0 to 1000, default 10. The higher number wins |
| color | body | str | N | #RRGGBB |
| rates | body | list | Y | room_id, price_idr 0 to 1000000000, min_nights 1 to 90 |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| id | int |   |

Errors: NOT_FOUND, UNAUTHENTICATED, FORBIDDEN

Writes: seasons, season_rates, activity_logs.

Behavior: price_idr 0 means the room uses its base price in this season.

Example

```
{"name":"Peak","start_date":"2027-07-01","end_date":"2027-08-31","rates":[{"room_id":7,"price_idr":1500000,"min_nights":2}]}
```

```
{"id":2}
```

## B60 DELETE /admin/seasons/{id}

Remove a season.

Who: Staff: owner, manager. Limit: 30 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| id | path | int | Y |   |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| deleted | bool | True |

Errors: NOT_FOUND, UNAUTHENTICATED, FORBIDDEN

Writes: seasons, season_rates, activity_logs.

Example

```
DELETE /api/v1/admin/seasons/2
```

```
{"deleted":true}
```

## B61 GET /admin/weekday-rules

Weekday price and arrival rules.

Who: Staff: owner, manager, reservations, accountant, marketing. Limit: 60 per minute per session.

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| items | list | room_id, weekday, adjustment_type, adjustment_value, arrival_allowed |

Errors: UNAUTHENTICATED, FORBIDDEN

Reads: weekday_rules.

Example

```
GET /api/v1/admin/weekday-rules
```

```
{"items":[]}
```

## B62 PUT /admin/weekday-rules

Set the seven weekday rules of one or more rooms.

Who: Staff: owner, manager. Limit: 30 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| room_ids | body | list of int | Y | 1 to 200 |
| days | body | list | Y | 7 items: weekday, adjustment_type (none, percent, fixed_idr), adjustment_value, arrival_allowed |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| saved | bool | True |

Errors: VALIDATION_FAILED, NOT_FOUND, UNAUTHENTICATED, FORBIDDEN

Writes: weekday_rules, activity_logs.

Example

```
{"room_ids":[7],"days":[{"weekday":6,"adjustment_type":"percent","adjustment_value":20,"arrival_allowed":true}]}
```

```
{"saved":true}
```

## B63 POST /admin/blocks

Close a room for dates.

Who: Staff: owner, manager, reservations. Limit: 30 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| room_id | body | int | Y |   |
| from | body | date | Y | Not in the past |
| to | body | date | Y | Day the room opens again, after from, at most 366 nights |
| block_type | body | str | Y | owner_stay, maintenance, closed or staff_use |
| note | body | str | N | At most 200 characters |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| id | int |   |

Errors: ROOM_TAKEN, NOT_FOUND, UNAUTHENTICATED, FORBIDDEN

Writes: blocks, unit_nights, activity_logs.

Behavior: ROOM_TAKEN gives the first taken date in details. Staff reservations role follows the rooms matrix: decision V1-11 allows it.

Example

```
{"room_id":7,"from":"2027-04-01","to":"2027-04-03","block_type":"maintenance"}
```

```
{"id":4}
```

## B64 DELETE /admin/blocks/{id}

Open a closed room again.

Who: Staff: owner, manager, reservations. Limit: 30 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| id | path | int | Y |   |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| deleted | bool | True |

Errors: NOT_FOUND, UNAUTHENTICATED, FORBIDDEN

Writes: blocks, unit_nights, activity_logs.

Example

```
DELETE /api/v1/admin/blocks/4
```

```
{"deleted":true}
```

## B65 GET /admin/extras

Extras a guest can add.

Who: Staff: owner, manager, reservations, marketing. Limit: 60 per minute per session.

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| items | list | All fields of B66, plus id, version |

Errors: UNAUTHENTICATED, FORBIDDEN

Reads: addons.

Example

```
GET /api/v1/admin/extras
```

```
{"items":[]}
```

## B66 POST /admin/extras

Add or change an extra.

Who: Staff: owner, manager, marketing. Limit: 30 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| id | body | int | N | Given to change |
| version | body | int | N | Required with id |
| name | body | str | Y | 2 to 120 characters |
| description | body | str | N | At most 500 characters |
| pricing_mode | body | str | Y | per_stay, per_night or per_guest |
| price_idr | body | int | Y | 0 to 100000000 |
| max_quantity | body | int | N | 1 to 99, default 10 |
| is_public | body | bool | N | Default true |
| is_active | body | bool | N | Default true |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| id | int |   |
| version | int |   |

Errors: NOT_FOUND, VERSION_CONFLICT, UNAUTHENTICATED, FORBIDDEN

Writes: addons, activity_logs.

Example

```
{"name":"Airport pickup","pricing_mode":"per_stay","price_idr":300000}
```

```
{"id":2,"version":1}
```

## B67 GET /public/extras

Extras shown in the cart.

Who: Anyone. Limit: 60 per minute per IP.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| hotel | query | str | N | As A01 |
| locale | query | str | N | en or id |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| items | list | addon_id, name, description, pricing_mode, price_idr, max_quantity |

Reads: addons.

Example

```
GET /api/v1/public/extras
```

```
{"items":[{"addon_id":2,"name":"Airport pickup","description":"","pricing_mode":"per_stay","price_idr":300000,"max_quantity":1}]}
```

## B68 GET /admin/vouchers

Voucher codes and their use.

Who: Staff: owner, manager, reservations, marketing. Limit: 60 per minute per session.

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| items | list | All fields of B69, plus id, version, uses_count |

Errors: UNAUTHENTICATED, FORBIDDEN

Reads: promo_codes.

Example

```
GET /api/v1/admin/vouchers
```

```
{"items":[]}
```

## B69 POST /admin/vouchers

Add a voucher or change its limits.

Who: Staff: owner, manager, marketing. Limit: 30 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| id | body | int | N | Given to change. code and discount cannot change after a first use |
| version | body | int | N | Required with id |
| code | body | str | Y | 3 to 40 letters, digits or hyphens, saved in capitals |
| discount_type | body | str | Y | percent or fixed_idr |
| discount_value | body | int | Y | percent 1 to 80. fixed_idr 1000 to 1000000000 |
| min_nights | body | int | N | 1 to 90 |
| valid_from | body | date | N | Booking date |
| valid_until | body | date | N | Not before valid_from |
| stay_from | body | date | N | First night |
| stay_until | body | date | N | Not before stay_from |
| max_uses | body | int | N | 1 to 100000, empty means no limit |
| room_ids | body | list of int | N | Empty means all rooms |
| is_active | body | bool | N | Default true |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| id | int |   |
| version | int |   |

Errors: CODE_IN_USE, NOT_FOUND, VERSION_CONFLICT, VOUCHER_USED, UNAUTHENTICATED, FORBIDDEN

Writes: promo_codes, activity_logs.

Example

```
{"code":"WELCOME10","discount_type":"percent","discount_value":10,"max_uses":100}
```

```
{"id":5,"version":1}
```

## B70 GET /admin/users

Staff accounts.

Who: Staff: owner. Limit: 60 per minute per session.

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| items | list | id, name, email, role, hotels, is_active, second_factor_on, last_login_at |

Errors: UNAUTHENTICATED, FORBIDDEN

Reads: users.

Example

```
GET /api/v1/admin/users
```

```
{"items":[]}
```

## B71 POST /admin/users

Invite a staff member.

Who: Staff: owner. Limit: 20 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| name | body | str | Y | 2 to 120 characters |
| email | body | email | Y |   |
| role | body | str | Y | owner, manager, reservations, housekeeping, accountant or marketing |
| hotel_ids | body | list of int | N | Empty means all hotels |
| room_ids | body | list of int | N | Limit to these rooms. Empty means all rooms |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| id | int |   |

Errors: EMAIL_IN_USE, UNAUTHENTICATED, FORBIDDEN

Writes: users, auth_verification_tokens, message_logs, activity_logs.

Behavior: Send M14 with a link to set a password, valid 72 hours. The link uses B06.

Example

```
{"name":"Putu","email":"putu@example.com","role":"reservations"}
```

```
{"id":4}
```

## B72 PATCH /admin/users/{id}

Change role, hotels or switch a user off.

Who: Staff: owner. Limit: 30 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| id | path | int | Y |   |
| name | body | str | N | 2 to 120 characters |
| role | body | str | N | As B71 |
| hotel_ids | body | list of int | N |   |
| room_ids | body | list of int | N | As B71 |
| is_active | body | bool | N |   |
| reset_second_factor | body | bool | N | True removes it |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| saved | bool | True |

Errors: NOT_FOUND, LAST_OWNER, UNAUTHENTICATED, FORBIDDEN

Writes: users, user_sessions, activity_logs.

Behavior: A change of role or is_active false ends all sessions of that user at once. One active owner must stay.

Example

```
{"is_active":false}
```

```
{"saved":true}
```

## B73 PATCH /admin/me

Change own name, language, password or active hotel.

Who: Staff: owner, manager, reservations, housekeeping, accountant, marketing. Limit: 30 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| name | body | str | N | 2 to 120 characters |
| locale | body | str | N | en or id |
| active_hotel_id | body | int | N | One the user can see |
| current_password | body | str | N | Required with new_password |
| new_password | body | str | N | 12 to 200 characters |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| saved | bool | True |

Errors: LOGIN_FAILED, PASSWORD_WEAK, FORBIDDEN, UNAUTHENTICATED

Writes: users, user_sessions, activity_logs.

Behavior: A new password ends all other sessions.

Example

```
{"locale":"id"}
```

```
{"saved":true}
```

## B74 POST /admin/seasons/copy

Copy the seasons of one year to another year.

Who: Staff: owner, manager. Limit: 5 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| from_year | body | int | Y | 2020 to 2100 |
| to_year | body | int | Y | After from_year |
| price_change_percent | body | int | N | -50 to 200, default 0 |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| seasons_created | int |   |

Errors: SEASON_EXISTS, UNAUTHENTICATED, FORBIDDEN

Reads: seasons, season_rates. Writes: seasons, season_rates, activity_logs.

Behavior: Dates keep day and month. 29 February becomes 28 February. SEASON_EXISTS when the target year already has a season with the same name. Prices use rule C-1 rounding.

Example

```
{"from_year":2027,"to_year":2028,"price_change_percent":5}
```

```
{"seasons_created":3}
```

## B75 GET /admin/exchange-rates

Display exchange rates.

Who: Staff: owner. Limit: 60 per minute per session.

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| items | list | currency, rate, fixed_rate, source, fetched_at |

Errors: UNAUTHENTICATED, FORBIDDEN

Reads: fx_rates.

Example

```
GET /api/v1/admin/exchange-rates
```

```
{"items":[{"currency":"AUD","rate":"0.00009500","fixed_rate":null,"source":"open.er-api.com","fetched_at":"2027-02-01T22:00:00Z"}]}
```

## B76 PUT /admin/exchange-rates/{currency}

Set or remove a fixed rate.

Who: Staff: owner. Limit: 30 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| currency | path | str | Y | One of the enabled currencies |
| fixed_rate | body | decimal | N | More than 0. Empty removes the fixed rate |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| saved | bool | True |

Errors: NOT_FOUND, UNAUTHENTICATED, FORBIDDEN

Writes: fx_rates, activity_logs.

Example

```
{"fixed_rate":"0.00009400"}
```

```
{"saved":true}
```

## B77 PUT /admin/guests/{id}/status

Mark a guest as normal, VIP or do not book.

Who: Staff: owner, manager. Limit: 30 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| id | path | int | Y |   |
| status | body | str | Y | none, vip or do_not_book |
| reason | body | str | N | Required for do_not_book, 3 to 500 characters |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| saved | bool | True |

Errors: NOT_FOUND, VALIDATION_FAILED, UNAUTHENTICATED, FORBIDDEN

Writes: guests, activity_logs.

Behavior: The guest never sees this mark. An online hold by this email or phone then gives BOOKING_NOT_ALLOWED.

Example

```
{"status":"do_not_book","reason":"Damage in June"}
```

```
{"saved":true}
```

## B78 POST /admin/hotels

Add a second or later hotel.

Who: Staff: owner. Limit: 5 per minute per session.

Input

| Field | In | Type | Needed | Rule |
| --- | --- | --- | --- | --- |
| name | body | str | Y | 2 to 160 characters |
| hotel_code | body | str | Y | 2 to 8 capital letters or digits, unique |
| property_type | body | str | N | villa, hotel or resort, default villa |

Reply 200

| Field | Type | Meaning |
| --- | --- | --- |
| id | int |   |

Errors: CODE_IN_USE, UNAUTHENTICATED, FORBIDDEN

Writes: properties, activity_logs.

Behavior: The slug is made from the name. The new hotel is closed to guests until its setup list is done and B33 runs for it.

Example

```
{"name":"Example Beach House","hotel_code":"EXB"}
```

```
{"id":2}
```
