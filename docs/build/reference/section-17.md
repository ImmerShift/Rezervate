# Section 17 Reports: data, requests and messages

Build only what the requirements of your build file need. Some rows belong to a later release.

This section covers the numbers that owners and managers read. Each number has one formula. Past days use the figures that day closing saved (11.8).

## 17.1 Words and formulas

| Word | Meaning or formula |
|---|---|
| Room night | One room for one night. |
| Rooms available | Room nights for sale, less rooms closed for a fault or owner use. |
| Rooms sold | Room nights of bookings that are confirmed, checked in or checked out. |
| Room revenue | Night prices after discounts, without service charge, tax and extras. |
| Occupancy | Rooms sold divided by rooms available. |
| Average room rate | Room revenue divided by rooms sold that have a price. |
| Revenue per available room | Room revenue divided by rooms available. |

The table below gives one day of an example hotel with 10 rooms. 1 room is closed. 6 rooms are sold, and 1 of them came from a calendar link without a price. The 5 priced rooms bring Rp 6,000,000.

| Figure | Calculation | Result |
|---|---|---|
| Rooms available | 10 less 1 | 9 |
| Occupancy | 6 divided by 9 | 66.7 % |
| Average room rate | Rp 6,000,000 divided by 5 | Rp 1,200,000 |
| Revenue per available room | Rp 6,000,000 divided by 9 | Rp 666,667 |

## 17.3 Home screen

Screen or flow: Home screen for an owner

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Arrivals and departures | Counts of today. | 17.3.1 |
| 2 | Rooms tonight | Free rooms and occupancy. | 17.3.1 |
| 3 | Money today | Owner and manager only. | 17.3.2 |
| 4 | Open alerts | Number that needs a person. | 17.3.2 |
| 5 | Number link | Opens the list behind the number. | 17.3.4 |

## 17.4 Reports

| Report | One row for | Columns |
|---|---|---|
| Rooms | Day, week, month or room type | Available, sold, occupancy, room revenue, average rate, revenue per available room |
| Sources | Source of bookings | Bookings, nights, room revenue, share |
| Future bookings | Month, 6 months ahead | Nights booked, room revenue, change in 7 days |
| Payments and refunds | Payment or refund line | Date, booking, way paid, amount, user |
| Tax and service charge | Month | Service charge, tax |
| Unpaid balances | Booking with a balance | Guest, arrival, balance, due date |
| Cancellations and no-shows | Booking | Cancel date, reason, money kept, money returned |
| Vouchers | Voucher | Uses, discount amount, room revenue |
| Searches with no room | Arrival date searched | Searches, nights asked, guests asked |

Screen or flow: Rooms report on a computer

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Report menu | The reports of the table above. | 17.4.1 |
| 2 | Date range and grouping | Day, week, month or room type. | 17.4.3 |
| 3 | Totals | Occupancy, average rate and revenue per available room. | 17.1.1 |
| 4 | Rows | One row for each day, with closed rooms. | 17.1.4 |
| 5 | Same dates last year | Value or "no data for last year". | 17.4.5 |
| 6 | Save as CSV | Saves the rows on the screen. | 17.5.1 |

Screen or flow: Sources report on a computer

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Table | Source, bookings, nights, revenue and share. | 17.4.1 |
| 2 | Made at | Date and time of the report. | 17.4.13 |
| 3 | Commission estimate | Only when the owner set a percent. | 17.4.7 |
| 4 | Save as CSV | Saves the same rows. | 17.5.1 |
| 5 | Note | Nights with no price. | 17.1.8 |

Screen or flow: Future bookings on a computer

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Table | Month, nights, revenue. | 17.4.1 |
| 2 | Change | Against the figures of 7 days before. | 17.4.6 |
| 3 | Saved figures note | Made at 02:00. | 17.2.5 |
| 4 | Save as CSV | Saves the rows. | 17.5.1 |

## 17.5 Files, access and daily email

| Report | Owner | Manager | Front desk | Accountant | Marketing |
|---|---|---|---|---|---|
| Home screen without money | Yes | Yes | Yes | Yes | No |
| Rooms, sources and future bookings | Yes | Yes | No | Yes | No |
| Payments, tax, balances and cancellations | Yes | Yes | No | Yes | No |
| Vouchers and searches with no room | Yes | Yes | No | Yes | Yes |

## 17.6 Prices of nearby hotels

A hotel compares its room price with the prices of hotels nearby. The system does not change a price by itself.

Screen or flow: Prices of nearby hotels

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Add hotel | Up to 5. | 17.6.1 |
| 2 | Own price | Lowest price of the night. | 17.6.5 |
| 3 | Nearby price | With source and date. | 17.6.6 |
| 4 | Old price | Marked after 7 days. | 17.6.7 |
| 5 | No price | No price for that night. | 17.6.8 |
| 6 | Type a price | Adds a price for one night. | 17.6.2 |

## 17.7 Data

#### `search_logs`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `unit_id` | BIGINT | yes |  | points to units | Not used by section 17. |
| `check_in` | DATE | no |  |  | Arrival that was searched. |
| `check_out` | DATE | no |  |  | Departure that was searched. |
| `nights` | SMALLINT | no |  |  | Number of nights. |
| `adults` | SMALLINT | no |  |  | Adults. |
| `children` | SMALLINT | no | 0 |  | Children. |
| `result` | VARCHAR(24) | no |  | one of: available, none_available | available or none_available. |
| `locale` | VARCHAR(8) | yes |  |  | Language. |
| `display_currency` | CHAR(3) | yes |  |  | Currency shown. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |

#### `otb_snapshots`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `snapshot_date` | DATE | no |  |  | Night when the figures were saved. |
| `unit_id` | BIGINT | no |  | points to units | Room. |
| `stay_date` | DATE | no |  |  | Night that is booked or free. |
| `nights_booked` | SMALLINT | no |  | one of: 0, 1 | 1 when booked, 0 when free. |
| `revenue_idr` | BIGINT | no | 0 |  | Room revenue of that night. |

#### `nearby_hotels`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `property_id` | BIGINT | no |  | points to properties | Hotel. |
| `name` | VARCHAR(160) | no |  |  | Name of the nearby hotel. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time when the system made the record. |

#### `nearby_prices`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Record number. |
| `account_id` | BIGINT | no |  | points to accounts | Hotel business that owns the record. |
| `nearby_hotel_id` | BIGINT | no |  | points to nearby_hotels | Nearby hotel. |
| `stay_date` | DATE | no |  |  | Night. |
| `price_idr` | BIGINT | no |  | `CHECK (price_idr > 0)` | Price for 2 adults. |
| `source` | VARCHAR(60) | no |  |  | "typed" or the name of the rate data service. |
| `seen_at` | TIMESTAMPTZ | no | NOW() |  | Time of the price. |
| `typed_by` | BIGINT | yes |  | points to users | User who typed the price. |

The tables search_logs and otb_snapshots are in the base schema. The column properties.ota_commission_percent is new. The tables nearby_hotels and nearby_prices are new.

## 17.8 Interfaces

#### J01 `GET /admin/reports/home`

Returns the numbers of the home screen. Access: Staff: owner, manager, front desk, accountant. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `property_id` | query | integer | N | One hotel. Empty means all hotels of the user. |

| Output | Type | Meaning |
|---|---|---|
| `arrivals, departures, in_house, free_rooms, occupancy` | number | Today. |
| `money_today_idr, open_alerts` | number | Owner and manager only. |

- Errors: FORBIDDEN

- Reads: reservations, unit_nights, folio_lines, staff_alerts

- Writes: none

#### J02 `GET /admin/reports/{name}`

Returns one report of 17.4. Access: Staff: by the table in 17.5. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `name` | path | string | Y | rooms, sources, future, payments, tax, unpaid, cancellations, vouchers or searches. |
| `property_id` | query | integer | N | One hotel. Empty means all hotels of the user. |
| `from` | query | date | Y | First date. |
| `to` | query | date | Y | Last date. |
| `group` | query | string | N | day, week, month or room_type. |

| Output | Type | Meaning |
|---|---|---|
| `columns, rows, totals` | list | Columns of the table in 17.4. |
| `notes` | list | Closed rooms, nights without price, days not closed. |

- Errors: RANGE_TOO_LONG, FORBIDDEN, VALIDATION_FAILED

- Reads: reservations, unit_nights, folio_lines, payments, refunds, night_audit_runs, otb_snapshots, search_logs, promo_codes

- Writes: none

#### J03 `GET /admin/reports/{name}/csv`

Returns the same rows as a CSV file. Access: Staff: by the table in 17.5. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `name` | path | string | Y | As J02. |
| `property_id` | query | integer | N | One hotel. Empty means all hotels of the user. |
| `from` | query | date | Y | First date. |
| `to` | query | date | Y | Last date. |
| `group` | query | string | N | As J02. |

| Output | Type | Meaning |
|---|---|---|
| `file` | text | CSV with safe cells. |

- Errors: RANGE_TOO_LONG, FORBIDDEN, VALIDATION_FAILED

- Reads: as J02

- Writes: activity_logs

#### J04 `PUT /admin/properties/{id}/report-settings`

Saves the commission percent and the daily email choice. Access: Staff: owner. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the row. |
| `ota_commission_percent` | body | number | N | 0 to 50. Empty hides the estimate. |
| `daily_email` | body | boolean | Y | Summary email on or off. |

| Output | Type | Meaning |
|---|---|---|
| `saved` | boolean | True. |

- Errors: FORBIDDEN, VALIDATION_FAILED

- Reads: properties

- Writes: properties, activity_logs

#### J05 `GET /admin/nearby-prices`

Returns the nearby hotels and the prices of the next 30 nights. Access: Staff: owner, manager. Limit: 120 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `property_id` | query | integer | Y | Hotel. |

| Output | Type | Meaning |
|---|---|---|
| `hotels` | list | Name. |
| `nights` | list | Own lowest price and each nearby price with source and date. |

- Errors: FORBIDDEN

- Reads: nearby_hotels, nearby_prices, rate_plans

- Writes: none

#### J06 `POST /admin/nearby-hotels`

Adds a nearby hotel. Access: Staff: owner, manager. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `property_id` | body | integer | Y | Hotel. |
| `name` | body | string | Y | 2 to 160 characters. |

| Output | Type | Meaning |
|---|---|---|
| `id` | integer | Nearby hotel. |

- Errors: VALIDATION_FAILED, FORBIDDEN

- Reads: nearby_hotels

- Writes: nearby_hotels, activity_logs

- The system refuses a sixth hotel.

#### J07 `DELETE /admin/nearby-hotels/{id}`

Removes a nearby hotel and its prices. Access: Staff: owner, manager. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `id` | path | integer | Y | Number of the row. |

| Output | Type | Meaning |
|---|---|---|
| `deleted` | boolean | True. |

- Errors: NOT_FOUND, FORBIDDEN

- Reads: nearby_hotels

- Writes: nearby_hotels, nearby_prices, activity_logs

#### J08 `PUT /admin/nearby-prices`

Saves a typed price for one night. Access: Staff: owner, manager. Limit: 60 each minute for one session.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `nearby_hotel_id` | body | integer | Y | Nearby hotel. |
| `date` | body | date | Y | Night. |
| `price_idr` | body | integer | Y | Price for 2 adults. 0 removes it. |

| Output | Type | Meaning |
|---|---|---|
| `saved` | boolean | True. |

- Errors: NOT_FOUND, VALIDATION_FAILED, FORBIDDEN

- Reads: nearby_hotels

- Writes: nearby_prices

#### Timed jobs

| Job | Frequency | Work |
|---|---|---|
| Save future bookings | Each day at 02:00 hotel time | Saves nights and revenue of the next 365 days. |
| Old nearby prices | Each day at 05:30 hotel time | Deletes nearby prices 400 days after their night. |
| Daily summary | Each day at 07:00 hotel time | Sends M29 to each owner who did not turn it off. |

#### Messages

| Message | Sent when | Receiver | Content |
|---|---|---|---|
| M29 Daily summary | 07:00 hotel time, if on | Owner | Arrivals, departures, guests in house, occupancy, money received the day before and open alerts. |

## 17.9 Error messages

| Code | Condition | Message shown | System action |
|---|---|---|---|
| RANGE_TOO_LONG | A date range of more than 2 years | Choose 2 years or less. | No report. |

## 17.10 Tests

The example hotel is the one of the table in 17.1.
