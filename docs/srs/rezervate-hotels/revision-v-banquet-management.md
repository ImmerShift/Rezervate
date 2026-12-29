# Revision V - Section 35: Banquet and Event Management

Revision V, 29 December 2026.
Decision source: [0014-banquet-management-system.md](../../decisions/0014-banquet-management-system.md) and [0012-hospitality-rbac.md](../../decisions/0012-hospitality-rbac.md).
Target release: Enterprise Resort and MICE (after Hotels Release 1 and RBAC migration `0012`).

Each rule uses one number, one action and one test ID (`BNQ-01` to `BNQ-20`). All money values are whole Rupiah (`BIGINT`). Every table must carry `account_id`, forced PostgreSQL Row Level Security and tenant-scoped foreign keys (`24.2.1`).

---

## 35.1 Function spaces, combination bays and setup styles

- **35.1.1** Each property must store its function spaces in `function_spaces` with physical dimensions (`length_m`, `width_m`, `area_sqm`, `min_height_m`, `max_height_m`, `max_floor_load_kg_sqm`), `sellable_hours_per_day`, rental defaults and `min_fb_revenue_idr`. (Test: `BNQ-01`)
- **35.1.2** A divisible hall must link each combination space to its atomic component bays in `function_space_links`. Booking a combination space must lock every component bay for the full occupied range in `function_space_allocations`. (Test: `BNQ-02`)
- **35.1.3** `function_space_allocations` must prevent overlapping exclusive bookings on the same atomic bay with a PostgreSQL GiST exclusion constraint on `(account_id, atomic_space_id, occupied_range)`. (Test: `BNQ-02`)
- **35.1.4** Each `(function_space_id, setup_style_id)` pair in `function_space_setup_styles` must store fire-code `min_pax`, `max_pax`, default `setup_minutes` and default `teardown_minutes`. (Test: `BNQ-03`)
- **35.1.5** When staff schedule an event, the system must compute `occupied_range` as `[start_at - setup_minutes, end_at + teardown_minutes]` and reject attendee counts above `max_pax` for the selected setup style. (Test: `BNQ-03`)
- **35.1.6** A space flagged `is_shareable = true` must allow overlapping events only when concurrent event count stays at or below `max_concurrent_events` and total overlapping attendees stay at or below `max_shared_capacity`. (Test: `BNQ-04`)

## 35.2 Alternate rain spaces, loud events and schedule locks

- **35.2.1** When staff book an outdoor space flagged `requires_alternate_space = true`, the system must prompt for an indoor backup space and create a linked alternate event (`is_alternate = true`, `alternate_of_event_id`) occupying the backup space for the same time window. (Test: `BNQ-05`)
- **35.2.2** An alternate event must deduct physical space inventory while recording `0` forecast and expected revenue so catering pace reports never double-count revenue. (Test: `BNQ-05`)
- **35.2.3** Converting an alternate event to the master event (rain switch) must transfer setup buffers, menus, equipment and BEO notes atomically, release the outdoor space and send immediate high-priority notifications (`0021`) to `fnb_kitchen`, `housekeeping`, `maintenance` and `front_desk`. (Test: `BNQ-06`)
- **35.2.4** An event flagged `is_loud = true` must display an acoustic warning when staff schedule a non-loud event in any bay listed in `function_spaces.adjacent_space_ids` during an overlapping time range. (Test: `BNQ-07`)
- **35.2.5** An event flagged `is_do_not_move = true` must lock `start_at`, `end_at` and `function_space_id` for standard staff. Only `director_event`, `dosm` or `owner` may override the lock with an audited `do_not_move_reason`. (Test: `BNQ-08`)

## 35.3 Decoupled room and catering statuses, waitlist and turnaways

- **35.3.1** Each `banquet_blocks` record must support `status_mode = 'single'` (rooms and catering share 1 status) or `status_mode = 'split'` (independent `room_status` and `catering_status`), including catering-only blocks with 0 sleeping rooms. (Test: `BNQ-09`)
- **35.3.2** Event statuses must enforce inventory deduction rules: `inquiry` must not lock spaces or equipment; `tentative` and `definite` must lock spaces and equipment; `actual` must unlock billing; `cancelled` and `lost` must release locks immediately. (Test: `BNQ-09`)
- **35.3.3** When a requested function space is occupied, staff must be able to queue the event in `banquet_waitlist` with a `priority_rank`. Releasing an occupied slot must notify sales to promote rank 1, and sub-events must inherit parent status. (Test: `BNQ-10`)
- **35.3.4** Copying an event across dates or spaces must let staff select which elements to copy: resources, menus, notes, pricing, forecast, `is_loud` and `is_do_not_move`. (Test: `BNQ-10`)
- **35.3.5** Moving a block or inquiry to `cancelled` or `lost` must require a `turnaway_kind` (`regret` or `denial`) and a `turnaway_reason`. (Test: `BNQ-11`)

## 35.4 Four-stage revenue ladder and F&B revenue minimums

- **35.4.1** Each event and resource must track 4 attendee counts (`forecast_pax`, `expected_pax`, `guaranteed_pax`, `actual_pax`) and whole-rupiah totals grouped by Catering Revenue Type (`space_rental`, `food`, `beverage`, `av`, `decor_misc`). (Test: `BNQ-12`)
- **35.4.2** Catering forecast and pace reports must evaluate revenue per revenue type in strict fallback order: `Actual`, then `Guaranteed`, then `Expected`, then `Forecast`. (Test: `BNQ-12`)
- **35.4.3** Fixed-guarantee items must bill `max(guaranteed_qty, actual_qty)` when the event reaches `actual`. (Test: `BNQ-13`)
- **35.4.4** When `min_fb_revenue_idr` is configured on a space or block, the system must compute `shortfall_idr = max(0, min_fb_revenue_idr - qualifying_fb_idr)` and add the shortfall line to the Banquet Check unless waived through `approval_requests` (`0012`). (Test: `BNQ-13`)

## 35.5 Menus, consumption billing, packages and shared equipment pools

- **35.5.1** Standard menus (`is_consumption = false`) must scale by `serving_mode` (`per_person` or `per_table`), rolling items marked `included_in_menu = true` into the menu rate and billing `included_in_menu = false` items separately. (Test: `BNQ-14`)
- **35.5.2** Consumption menus (`is_consumption = true`) must bill strictly on `actual_qty` after the event and must omit projected quantities from client-facing BEO documents. (Test: `BNQ-14`)
- **35.5.3** Catering packages must store `catering_package_splits` mapping each revenue component to a `charge_category_id` (`0020`) so tax profiles (`pbjt_service`, `ppn_vat`, `exempt`) and internal cost splits calculate accurately. Catering templates must copy structure without locked prices. (Test: `BNQ-15`)
- **35.5.4** Physical equipment items in `banquet_inventory_items` must track `total_stock_qty`. Attaching equipment to an event must sum overlapping Deduct allocations across the property and warn when `allocated + requested > total_stock_qty`, allowing overflow items to be marked `is_external_rental = true` routed to `engineering`. (Test: `BNQ-16`)

## 35.6 BEO isolation, revision alerts and department prep sheets

- **35.6.1** Notes, menu items and equipment marked `is_internal = true` or `print_on_beo = false` must never appear on client-facing BEOs, proposals or Pro-Forma invoices. `doorcard_title` must remain separate from internal block names. (Test: `BNQ-17`)
- **35.6.2** Every edit to status, schedule, space, setup style, guaranteed pax, menu or resource after BEO issuance must write an immutable diff row to `banquet_event_changes`. (Test: `BNQ-18`)
- **35.6.3** Any BEO revision occurring within 48 hours of `start_at` must trigger `reportDepartmentIssueInTx` (`0021`) notifying only the affected responsible departments (`fnb_kitchen`, `housekeeping`, `maintenance`, `front_desk`). (Test: `BNQ-18`)
- **35.6.4** Kitchen, F&B Service, Engineering/AV and Housekeeping Prep Sheets must filter items by `responsible_department` and must strip contract prices and guest contact PII for kitchen, housekeeping and engineering roles (`0012`). (Test: `BNQ-17`)

## 35.7 Posting Master, Pro-Forma invoice and Banquet Check billing

- **35.7.1** Each `banquet_blocks` record must link to a Posting Master `reservations` record using `folio_lines` Windows `A` (Master Client), `B` (On-Site Extras) and `C` (Agency). Pre-event catering deposits must post to `ledger_type = 'deposit'` (`0020`). (Test: `BNQ-19`)
- **35.7.2** Generating a Pro-Forma Invoice must combine linked rooms, packages, events and estimated taxes for pre-payment without writing revenue lines to `folio_lines`. (Test: `BNQ-19`)
- **35.7.3** Event Posting must require `event.status = 'actual'` and a checked-in Posting Master. Generating a Banquet Check must support grouping by Revenue Type (Style 21) or by Event (Style 22) and must post each line under its `charge_category_id` tax profile (`pbjt_service`, `ppn_vat` or `exempt`) into `folio_lines` (`guest` or `ar` ledger). (Test: `BNQ-19`)

## 35.8 Banquet analytics and RBAC enforcement

- **35.8.1** Banquet reports must calculate Function Space Utilization (`actual_occupied_hours / sellable_hours_per_day`), RevPAS (`total_banquet_revenue_idr / area_sqm`), Catering Production Pace by Sales Manager and Meal Period, and Turnaways split by `regret` vs. `denial`. (Test: `BNQ-20`)
- **35.8.2** Discounts exceeding `staff_roles.max_discount_pct` or waivers of `min_fb_revenue_idr` must create an `approval_requests` row walking up `reports_to_user_id` (`0012`). `sales_admin` must be blocked from sending binding proposals or finalizing BEOs. (Test: `BNQ-20`)

---

## 35.9 Test map (`BNQ-01` to `BNQ-20`)

| Test ID | Covers | Pass check |
| --- | --- | --- |
| `BNQ-01` | `35.1.1` | Tenant A cannot read or mutate Tenant B rows across all 12 banquet tables under forced RLS; dimensions save accurately. |
| `BNQ-02` | `35.1.2`, `35.1.3` | Concurrent bookings on `Ballroom A+B` and `Ballroom B` produce 1 winner and 1 exclusion conflict; `Ballroom C` stays free. |
| `BNQ-03` | `35.1.4`, `35.1.5` | Setup and teardown buffers block adjacent overlapping bookings; pax above fire-code `max_pax` returns `400`. |
| `BNQ-04` | `35.1.6` | Shareable foyer allows overlapping groups up to `max_concurrent_events` and `max_shared_capacity`, rejecting the next overflow. |
| `BNQ-05` | `35.2.1`, `35.2.2` | Outdoor booking creates linked indoor alternate holding inventory with `0 IDR` forecast revenue. |
| `BNQ-06` | `35.2.3` | Rain switch swaps alternate to master atomically, frees outdoor space and creates `0021` notifications for all 4 operational departments. |
| `BNQ-07` | `35.2.4` | Booking a quiet event adjacent to an overlapping `is_loud = true` bay returns an acoustic conflict warning. |
| `BNQ-08` | `35.2.5` | Standard staff cannot move a `is_do_not_move = true` event (`403`); `director_event` override succeeds and logs reason. |
| `BNQ-09` | `35.3.1`, `35.3.2` | Split-status block keeps rooms `tentative` while catering moves to `definite`; `inquiry` does not deduct space inventory. |
| `BNQ-10` | `35.3.3`, `35.3.4` | Cancelling a held slot alerts waitlist rank 1; selective Copy Event copies only selected components. |
| `BNQ-11` | `35.3.5` | Cancelling or losing a block without `turnaway_kind` and `turnaway_reason` fails validation (`400`). |
| `BNQ-12` | `35.4.1`, `35.4.2` | Pace report resolves `Actual -> Guaranteed -> Expected -> Forecast` cleanly without double-counting. |
| `BNQ-13` | `35.4.3`, `35.4.4` | Fixed guarantee bills `max(guaranteed, actual)`; F&B spend below `min_fb_revenue_idr` emits exact shortfall line. |
| `BNQ-14` | `35.5.1`, `35.5.2` | Included standard items roll into flat price; Consumption `(C)` items hide projected qty on client BEO and bill actuals only. |
| `BNQ-15` | `35.5.3` | Package revenue splits compute `PBJT 10%` on Food/Space and `PPN 11%` on AV separately in whole Rupiah. |
| `BNQ-16` | `35.5.4` | Requesting a 3rd LED wall when property stock is 2 triggers stock warning and supports `is_external_rental = true`. |
| `BNQ-17` | `35.6.1`, `35.6.4` | Client BEO excludes `is_internal` notes; Kitchen/HK/Engineering Prep Sheets omit prices and guest PII. |
| `BNQ-18` | `35.6.2`, `35.6.3` | Pax or allergy edit within 48h writes `banquet_event_changes` diff and alerts affected departments via `0021`. |
| `BNQ-19` | `35.7.1`, `35.7.2`, `35.7.3` | Pro-Forma posts 0 revenue lines; deposit posts to `deposit` ledger; Banquet Check posts only when status is `actual`. |
| `BNQ-20` | `35.8.1`, `35.8.2` | Utilization, RevPAS and Turnaway totals match exact math; over-cap discount creates `approval_requests` and blocks `sales_admin` send. |
