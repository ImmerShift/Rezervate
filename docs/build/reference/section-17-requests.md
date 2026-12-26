# Section 17 Reports: requests

Build only what the requirements of your build file need. Some rows belong to a later release.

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
