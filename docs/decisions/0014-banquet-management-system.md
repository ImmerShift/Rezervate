# 0014 Banquet Management System (OPERA 26.5 Learnings and Rezervate Blueprint)

Date: 2026-12-29.
Status: Proposed (pending final confirmation on build sequence before migration).
Asked by: Enos.
Extends: [0012-hospitality-rbac.md](0012-hospitality-rbac.md), [revision-v-opera-foundation.md](../srs/rezervate-hotels/revision-v-opera-foundation.md), `packages/db/migrations/0020_opera_pms_foundation.sql`, and `packages/db/migrations/0021_department_issue_triggers.sql`.

## Decision

Adopt Oracle Hospitality OPERA Cloud 26.5 Sales and Event Management (Banquet and Catering) operational mechanics as the backend foundation of Rezervate's Banquet Management System, paired with Rezervate's native modern differentiators (interactive proposals + e-signature + instant QRIS/Xendit/Midtrans deposits, 2D seating floor plan builder, live interactive Prep Sheets, real-time department change alerts, QR door check-in, and public ticketed microsites).

Reuse Rezervate's existing multi-tenant PostgreSQL forced-RLS primitives (`properties`, `guests`, `reservations` as Posting Master, `charge_categories.tax_profile`, `folio_lines` Windows A/B/C and `deposit` ledger, `department_issues`, and `approval_requests`) so Banquets and Hotel PMS reconcile through one unified ledger and Night Audit.

## Reason

A simple event calendar breaks down in full-service hotels and 5-star MICE resorts (weddings, corporate summits, government conferences, gala dinners) because a single event spans 6 departments simultaneously (Sales, Events, Kitchen, F&B Service, Engineering/AV, Housekeeping, and Finance), shares physical inventory across concurrent events (combinable ballroom bays, projectors, stages, outdoor rain backups), and changes headcount or dietary specs right up to service time.

---

## 1. End-to-End Operational Architecture

```mermaid
flowchart LR
    Lead["Sales Inquiry / Lead"] --> Block["Business Block (Rooms + Catering Status)"]
    Block --> PM["Posting Master (PM Folio A/B/C)"]
    Block --> Event["Events & Sub-Events"]
    Event --> Space["Function Space Diary (Combo / Alternate / Buffers)"]
    Event --> Res["Event Resources (Menus / Packages / Equipment Pool)"]
    Space --> BEO["BEO & Event Change Log"]
    Res --> BEO
    BEO --> Prep["Department Prep Sheets & Live Alerts"]
    Event -->|"Status -> Actual"| Post["Event Posting & Banquet Check"]
    Post --> PM
```

---

## 2. Pillar 1 - Function Space Engine (Physical Reality Modeling)

### 2.1 Physical Specifications
Every function space stores physical engineering geometry (meters and kilograms) so Sales and Engineering/AV can verify staging, truss rigging, and exhibition fits without manual site visits:
- `length_m`, `width_m`, `area_sqm` (also drives RevPAS - Revenue per Available Square Meter).
- `min_height_m` (clearance under chandeliers, drop soffits, or beams) and `max_height_m` (peak ceiling height for trusses).
- `max_floor_load_kg_sqm` (for car launches, raised stages, or heavy equipment).
- Door clearance (`door_width_m`, `door_height_m`) and power utility notes (`power_amps`).

### 2.2 Combination Function Spaces ("Combo Spaces")
A divisible ballroom splits into atomic physical bays (`Ballroom A`, `Ballroom B`, `Ballroom C`) plus combinable spaces (`A+B`, `B+C`, `A+B+C`).
- Booking `Ballroom A+B` from `09:00` to `17:00` (including setup and teardown buffers) atomically blocks `A`, `B`, `A+B`, and `A+B+C`, while keeping `C` sellable.
- Rezervate enforces this at the database layer using a parent/component table (`function_space_links`, mirroring `unit_links`) and a PostgreSQL GiST exclusion constraint (`EXCLUDE USING gist`) on `(account_id, atomic_space_id, occupied_range)` so concurrent bookings can never double-book an atomic bay.

### 2.3 Setup Styles, Fire-Code Capacities and Turnaround Buffers
Capacity is modeled per `(function_space_id, setup_style_id)`, never as a single number on a hall:

| Setup Style | Min Pax | Max Pax (Fire Code) | Default Setup Buffer | Default Teardown Buffer |
| --- | ---: | ---: | ---: | ---: |
| Theater | 100 | 600 | 45 min | 30 min |
| Banquet Rounds (10/table) | 80 | 360 | 90 min | 60 min |
| Classroom | 60 | 240 | 60 min | 45 min |
| U-Shape / Boardroom | 20 | 60 | 45 min | 30 min |
| Standing Cocktail | 100 | 750 | 45 min | 30 min |

- Selecting a hall and setup style automatically expands the occupied diary block to `[start_at - setup_minutes, end_at + teardown_minutes]`.
- Event managers can override setup or teardown minutes per event (for example, 4-hour floral arch setup for a wedding) and the Function Diary updates immediately.

### 2.4 Alternate Space (Outdoor Rain / Weather Backup)
Critical for Bali and tropical resorts where beachfront lawns, cliffside decks, and garden venues require indoor weather contingency:
1. Outdoor venues carry `requires_alternate_space = true`.
2. Booking an outdoor space prompts for an indoor backup hall and spawns a linked Alternate Event (`is_alternate = true`, `alternate_of_event_id`) occupying the indoor hall for the same time window.
3. The Alternate Event deducts physical space inventory with `Rp 0` forecast/expected revenue so catering pace reports never double-count.
4. One-click Rain Switch ("Convert Alternate to Master") swaps the backup hall into the active Master Event, carrying over setup/teardown buffers, menus, AV resources, and BEO notes, releasing the outdoor venue, and firing instant `0021` notifications to Kitchen, Banquet Setup, Engineering/AV, and Front Desk.

### 2.5 Shareable Spaces
Foyers, exhibition terraces, and beach club decks support `is_shareable = true` bounded by both `max_concurrent_events` and `max_shared_capacity` (total overlapping attendees across all active events in that space).

### 2.6 Acoustic and Schedule Guards (`Loud Event` and `Do Not Move`)
- **`is_loud` (Loud Event):** Shows a clear acoustic badge on the Function Diary and warns staff attempting to book quiet sessions (boardrooms, conferences) in adjacent bays listed in `adjacent_space_ids`.
- **`is_do_not_move` (Do Not Move):** Locks `(start_at, end_at, function_space_id)` against accidental drags or shifts. Overriding requires `Director of Event`, `DoSM`, or `Owner` permission with an audited `do_not_move_reason` (matching `reservation_items.room_locked` from migration `0020`).

---

## 3. Pillar 2 - Decoupled Block and Event Lifecycle

### 3.1 Single Status vs. Split Room and Catering Status
A `banquet_blocks` record supports both MICE groups (sleeping rooms + events) and Catering-Only events (0 sleeping rooms).
- `status_mode = 'single'`: Room block and banquet events share one status.
- `status_mode = 'split'`: Room block can stay `tentative` while catering moves to `definite` once the banquet deposit settles.

### 3.2 Inventory-Deducting Status Classes

| Status Class | Locks Space and Equipment? | Included in Revenue Pace? | Billing Allowed? |
| --- | --- | --- | --- |
| `inquiry` (Non-Deduct) | No | Optional weighted pipeline | No |
| `tentative` (Deduct) | Yes (with `cutoff_date`; waitlist allowed behind) | Yes (Tentative Pace) | Deposit only |
| `definite` (Deduct) | Yes (signed contract + deposit) | Yes (On the Books) | Deposit + Pro-Forma |
| `actual` (Finalized) | Historical (consumed) | Yes (Actualized) | Yes (Event Posting and Banquet Check) |
| `cancelled` / `lost` | No (releases space and notifies waitlist) | No (logged in Turnaway report) | Cancellation fee only |

### 3.3 Priority Waitlist, Master/Sub-Events and Selective Copy
- **Priority Waitlist:** When a space is already occupied, inquiries queue on `banquet_waitlist` by `(function_space_id, desired_range, priority_rank)`. Cancelling or releasing an expired hold alerts Sales to promote Waitlist #1, with sub-events inheriting parent status. Managers can compare Current vs. Waitlisted rupiah value and force availability on expired holds.
- **Master/Sub-Events and Copy Event:** Multi-day conferences structure Registration, Plenary, Coffee Breaks, Lunch, Breakouts, and Gala Dinners under one block. Selective Copy copies events across days or halls with toggles for resources/menus, notes, pricing, forecast, `is_loud`, and `is_do_not_move`.
- **Turnaway Tracking (`Regret` vs. `Denial`):** Every lost or cancelled inquiry records `turnaway_kind`: `regret` (client declined due to price/competitor/budget) vs. `denial` (hotel turned away due to sold-out halls or rooms).

---

## 4. Pillar 3 - 4-Stage Revenue and Cover Ladder + F&B Minimums

### 4.1 Forecast -> Expected -> Guaranteed -> Actual
Every event tracks 4 distinct attendee counts and whole-rupiah (`BIGINT`) totals broken down by Catering Revenue Type (`space_rental`, `food`, `beverage`, `av`, `decor_misc`):
1. **Forecast:** Early estimate derived from Event Type defaults before menus are attached.
2. **Expected:** Automatically calculated from attached spaces, menus, packages, and equipment multiplied by `expected_pax`.
3. **Guaranteed:** Contractual headcount submitted 48 to 72 hours prior (`guarantee_due_at`), driving Kitchen prep (typically Guaranteed + 5% over-set buffer) and minimum billing.
4. **Actual:** Realized covers and consumption quantities entered once status moves to `actual`. Final billing uses `max(guaranteed_qty, actual_qty)` for fixed-guarantee items.
- **Reporting Cascade:** Pace and forecast reports automatically read `Actual ?? Guaranteed ?? Expected ?? Forecast` per revenue type to prevent double-counting.

### 4.2 Space Rental Codes and F&B Revenue Minimum Shortfalls
- Spaces support `flat`, `hourly`, `half_day`, `full_day`, and `per_person` rental codes plus seasonal overrides.
- When `min_fb_revenue_idr` is set on a space or block (for example, `Rp 200,000,000` minimum F&B spend to waive ballroom rental), the system calculates `shortfall_idr = max(0, min_fb_revenue_idr - actual_or_guaranteed_fb_idr)` and surfaces the exact shortfall line item for the Banquet Check.

---

## 5. Pillar 4 - Menus, Consumption Billing, Packages and Equipment Pools

### 5.1 Standard vs. Consumption `(C)` Menus and Servings
- **Standard Menus:** Priced `per_person` or `per_table` (e.g., 8 or 10 pax). Each dish carries `included_in_menu`: `true` rolls into the menu flat rate; `false` bills separately as an upgrade.
- **Consumption Menus `(C)`:** Billed strictly on actual post-event usage (open bar drinks, wine bottles opened, espresso cart cups). Projected quantities never print on the client BEO and are used solely for Expected/Guaranteed revenue forecasting.
- **Dietary and Allergen Matrix:** Structured tags (`vegetarian`, `vegan`, `halal`, `pork_free`, `nut_free`, `gluten_free`, `dairy_free`) on both menus and items, linking straight to table plating maps.

### 5.2 Catering Packages vs. Catering Templates
- **Catering Package (Linked + Priced + Revenue/Cost Splits):** Bundles events, space, menus, and standard AV under one flat or per-person price (e.g., Full-Day Meeting Package `Rp 680,000++ / pax`) while maintaining `catering_package_splits` per `(event, revenue_type, charge_category_id)` so Finance splits Food, Beverage, Space Rental, and AV accurately with distinct Indonesia tax profiles (`PBJT 10%` vs `PPN 11%` + Service Charge) and optional internal cost splits.
- **Catering Template (Unlinked Structural Blueprint):** Reusable itinerary structure (such as a 2-Day Wedding schedule) with zero locked price that copies freely into a block.

### 5.3 Shared Physical Equipment Inventory Pools
Finite assets (LED walls, projectors, stages, dance floors, wireless microphones, lighting rigs) are stored in `banquet_inventory_items` with `total_stock_qty`, `item_class`, `charge_category_id`, `responsible_department`, `print_on_beo`, and `is_external_rental`.
- Attaching equipment checks concurrent allocations across all overlapping Deduct events on that time range.
- If `allocated + requested > total_stock_qty`, the system warns Sales and allows marking the overflow as `is_external_rental = true` (routing vendor sourcing and cost approval to Engineering).

---

## 6. Pillar 5 and 6 - BEO Isolation, Revision Alerts and Department Prep

### 6.1 Internal vs. External Visibility and Doorcards
- Every event note, menu dish, and equipment item carries explicit `is_internal` / `print_on_beo` controls so internal operational remarks (VIP handling, margin notes, kitchen prep warnings, vendor costs) never print on client BEOs or Pro-Forma invoices.
- `doorcard_title` stores clean public signage copy separate from internal block titles.

### 6.2 Event Production Change Log Wired to Department Triggers (`0021`)
`banquet_event_changes` records immutable diffs across status, schedule, space, pax, menu, resource, and rain-switch edits.
- Any BEO revision within 48 hours of an event automatically triggers `reportDepartmentIssueInTx` (`0021_department_issue_triggers.sql`) to alert only the affected departments:
  - Pax jump or allergy update -> `fnb_kitchen` (Kitchen + Banquet Captain)
  - Setup style change or Rain Switch -> `housekeeping`, `maintenance` (Engineering/AV), `front_desk`
  - Equipment stock shortage -> `maintenance` (Engineering)

### 6.3 Department-Sliced Prep Sheets
Every menu item and equipment item carries a `responsible_department`, letting each role from [0012-hospitality-rbac.md](0012-hospitality-rbac.md) open a clean execution checklist:
- **Kitchen (`head_chef`, `sr_chef`, `kitchen_sup`):** Firing times, guaranteed covers + over-set buffer, allergen tray counts (zero contract pricing or guest PII).
- **F&B Service (`fnb_sup` Banquet Captain, `fnb_staff`):** Run-of-Show cues, bar consumption counters, VIP/dietary table map.
- **Engineering/AV (`eng_sup`, `eng_staff`):** Power/rigging checks, AV stock checkout, sound check cues.
- **Housekeeping (`hk_mgr`, `hk_sup`):** Hall setup/teardown clocks and public area servicing.

---

## 7. Pillar 7 - Posting Master (`PM`), Pro-Forma Invoice and Banquet Checks

Rezervate unifies Banquet and Room accounting on the existing `reservations` + `folio_lines` (`0019` + `0020`) ledger:
1. **Posting Master (`PM`):** Each `banquet_blocks` row links to a Posting Master `reservations` record using folio Windows `A` (Master Company/Client), `B` (On-Site Extras), and `C` (Agency/Third Party).
2. **Catering Deposits:** Pre-event milestone payments (30% / 50% / 20% via Xendit/Midtrans/Bank Transfer) post to `folio_lines` with `ledger_type = 'deposit'`.
3. **Pro-Forma Invoice:** Generates a formal preliminary invoice combining linked Room Block + Catering Packages + Events + Taxes for client procurement/deposit payment without posting premature revenue.
4. **Actualization and Banquet Check:** Once an event reaches `actual`, final covers, Consumption `(C)` counts, and any F&B minimum shortfall generate an itemized **Banquet Check** selectable **by Revenue Type** (Folio Style 21) or **by Event** (Folio Style 22) for on-site tablet e-signature. Cashier/Finance posts the check atomically into `folio_lines` (`guest` or `ar` ledger) using each item's `charge_categories.tax_profile` (`pbjt_service`, `ppn_vat`, or `exempt`) and rolls cleanly into Night Audit.

---

## 8. Pillar 8 - Analytics and Commercial Governance

- **Function Space Utilization and RevPAS:** `actual_occupied_hours / sellable_hours_per_day` per space and daypart (Morning, Afternoon, Evening) plus `total_banquet_revenue_idr / area_sqm`.
- **Catering Production Pace:** Covers and rupiah revenue by Status, Meal Period (`breakfast`, `am_break`, `lunch`, `pm_break`, `dinner`, `reception`), Event Type, Market Segment, and Sales Manager vs. Budget and Same-Time-Last-Year (STLY).
- **Turnaway Report:** Lost inquiries and rupiah value split by `regret` vs. `denial`.
- **Approval Governance:** Discounts exceeding a rep's `max_discount_pct` or waivers of `min_fb_revenue_idr` create `approval_requests` (`0012`) walking up `reports_to_user_id` (`Sales Exec -> Sales Mgr MICE -> Director of Sales -> DoSM -> Owner`).

---

## 9. OPERA Cloud 26.5 vs. Rezervate Comparison Matrix

| Capability | OPERA Cloud 26.5 | Rezervate Banquet Design | Direction |
| --- | --- | --- | --- |
| Combo Spaces (`A`, `B`, `A+B`, `A+B+C`) | Native | Atomic bay GiST range exclusion | Adopt from OPERA |
| Outdoor Alternate Space (Rain Backup) | Native (0 double-count) | Native + 1-click Rain Switch firing `0021` dept alerts | Adopt + Upgrade |
| Setup Styles + Fire-Code Caps + Buffers | Native per `(space, style)` | Native + linked to 2D floor plan templates | Adopt + Upgrade |
| Shareable Spaces + `Loud Event` + `Do Not Move` | Native flags | Native flags + adjacent-bay acoustic diary warning | Adopt from OPERA |
| Split Room vs. Catering Status + Waitlist | Native | Native + auto-promote notifications | Adopt from OPERA |
| 4-Stage Revenue (`Forecast/Expected/Guaranteed/Actual`) | Native + cascade | Native + whole-rupiah `BIGINT` + F&B minimum shortfall | Adopt from OPERA |
| Standard vs. Consumption `(C)` Menus + Packages vs. Templates | Native + package splits | Native + `charge_categories.tax_profile` (`PBJT` vs `PPN`) | Adopt + Localize |
| Shared Physical Equipment Stock Pools | Native stock warnings | Native + auto-route external rental to Engineering | Adopt + Upgrade |
| BEO Notes Isolation + Change Log | Static PDF BEO + Change View | BEO Revision Diffs + instant `<48h` Dept Triggers (`0021`) | Rezervate Leapfrog |
| Interactive Proposals + E-Sign + QRIS/Xendit Deposits | Requires 3rd-party (Proposales) | Built-in native | Rezervate Wins |
| 2D Seating Floor Plan (Blueprints, Partitions, VIP/Allergy Map) | Requires 3rd-party (Prismm) | Built-in native | Rezervate Wins |
| Live Interactive Prep Sheets + Tablet Banquet Check Sign-Off | Static PDF / paper check | Built-in native | Rezervate Wins |
| Door Check-In QR Scanner, Ticketed Microsites, WhatsApp Broadcasts | Requires 3rd-party (Cvent/Eventbrite) | Built-in native | Rezervate Wins |

---

## 10. PostgreSQL Forced-RLS Schema Blueprint (12 Core Tables)

All tables require `account_id BIGINT NOT NULL`, forced RLS (`tenant_isolation_policy`), tenant-scoped composite foreign keys, `account_id`-leading indexes, minimal `rezervate_app` grants (never `TRUNCATE`), and whole-rupiah `BIGINT` money:

1. `function_spaces` - physical dimensions, area, ceiling heights, floor load, sellable hours, combo/outdoor/shareable flags, default rental, `min_fb_revenue_idr`, `adjacent_space_ids`.
2. `function_space_links` - `(account_id, combo_space_id, component_space_id)` mapping combo halls to atomic bays.
3. `function_space_setup_styles` - `(function_space_id, style_code, min_pax, max_pax, setup_minutes, teardown_minutes, layout_template_json)`.
4. `banquet_blocks` - sales/event owner, client/company, linked room block & Posting Master `reservation_id`, `catering_status`, `room_status`, `status_mode`, `cutoff_date`, `turnaway_kind`, `turnaway_reason`, `min_fb_revenue_idr`.
5. `banquet_events` - parent/sub-event link, `alternate_of_event_id`, `is_alternate`, space, setup style, event type, meal period, `doorcard_title`, time window + buffer overrides, `is_loud`, `is_do_not_move`, 4-stage pax (`forecast_pax`, `expected_pax`, `guaranteed_pax`, `actual_pax`), `beo_version`.
6. `function_space_allocations` - atomic bay `occupied_range TSTZRANGE` with `EXCLUDE USING gist` preventing overlapping exclusive allocations.
7. `banquet_waitlist` - priority queue per `(function_space_id, desired_range, priority_rank)`.
8. `catering_menus` and `catering_menu_items` - Standard vs. Consumption `(C)`, `serving_mode`, `included_in_menu`, `dietary_tags[]`, `responsible_department`, `charge_category_id`, `print_on_beo`.
9. `catering_packages` and `catering_package_splits` - linked package pricing with per-revenue-type price/cost splits mapped to `charge_categories`.
10. `banquet_inventory_items` - shared physical equipment stock pools (`item_class`, `total_stock_qty`, `responsible_department`, `is_external_rental`, `charge_category_id`).
11. `banquet_event_resources` - attached spaces, menus, packages, and equipment with 4-stage quantities, internal/external notes, `print_on_beo`, and `posted_folio_line_id`.
12. `banquet_event_changes` - immutable BEO revision diff log storing `change_kind`, `before_json`, `after_json`, and `notified_departments[]`.

---

## 11. Recommended 3-Phase Rollout and Open Decisions Resolved

### Phased Rollout
- **Banquet Phase 1 - Core Function Diary, Combo Bays and Rain Backup:** `function_spaces`, `function_space_links`, `function_space_setup_styles`, `banquet_blocks`, `banquet_events`, `function_space_allocations` (GiST lock), `Loud Event`, `Do Not Move`, 1-click Rain Switch, Priority Waitlist, and pure domain logic (`packages/domain/src/banquet.ts`).
- **Banquet Phase 2 - Menus, Equipment Pools, BEO Alerts and Posting Master Billing:** `catering_menus`, `catering_packages` (revenue splits), `banquet_inventory_items` (stock overlap warnings), `banquet_event_resources`, `banquet_event_changes` wired into `0021` department notifications, 4-stage revenue cascade + F&B minimum shortfall calculation, Pro-Forma Invoice, and Banquet Check posting to `folio_lines`.
- **Banquet Phase 3 - Rezervate Differentiators and Analytics:** 2D seating floor plan canvas + dietary/VIP table maps, interactive proposals + e-signature + Xendit/Midtrans deposit schedule, live Prep Sheet mobile checklists, QR door check-in, public ticketed event microsites, Space Utilization / RevPAS, Catering Production Pace, and Turnaway reports.

### Alignment with Open Questions in [0012-hospitality-rbac.md](0012-hospitality-rbac.md)
1. **Banquet Tax and Service Charge:** Reuse `charge_categories.tax_profile` (`pbjt_service`, `ppn_vat`, `exempt` from `0020_opera_pms_foundation.sql`) rather than adding a separate banquet tax switch.
2. **Over-Cap Discounts and Minimum-Spend Waivers:** Route via `approval_requests` (`0012` Section 4C) up `reports_to_user_id`.
3. **Implementation Order:** Complete Hotels Release 1 (`09-24`) and the `0012` RBAC migration before Banquet Phase 1 so `banquet.*` permission atoms and `approval_requests` are active from day one.
