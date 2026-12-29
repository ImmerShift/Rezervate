# 0012 Multi-Tier Hospitality RBAC

Date: 2026-12-29.
Status: Proposed (pending final approval before migration).
Asked by: Enos.
Extends: [0009-staff-sign-in.md](0009-staff-sign-in.md) and `packages/domain/src/access.ts`.

## Decision

Replace the fixed 7-role list with a database-backed, 3-axis hospitality RBAC model powered by one new tenant table (`staff_roles`), two columns on `users` (`role_id`, `reports_to_user_id`), and one shared approval table (`approval_requests`).

Every API route continues to check one typed permission atom through `requireStaff(pool, permission, now)`. No route hardcodes job titles.

## Reason

A 6-villa boutique property needs 5 to 7 simple roles. A full resort with banquets (such as the Merusaka Nusa Dua structure) runs 9 operational departments across a 4 to 6 level authority ladder:

`Head of Department -> Division Lead -> Specialized Manager -> Supervisor -> Staff -> Admin Assistant`

Hardcoding 40 job titles into TypeScript breaks whenever a hotel renames a role or merges two divisions. Storing customizable role definitions per tenant in `staff_roles`, while keeping permission atoms and security guardrails fixed in `packages/domain/src/access.ts`, supports both boutique villas and full 5-star resorts with the same code.

---

## 1. Three-Axis Access Model

Every staff member's effective access is defined by three independent axes:

1. **Authority Tier (`tier`, integer `0` to `6`)** - Determines management hierarchy, approval routing, and mandatory 2FA.
2. **Permission Atoms (`permissions text[]`)** - Flat capability strings validated against a strict TypeScript registry in `packages/domain/src/access.ts`.
3. **Data Scope and Approval Caps** - `property_scope` (existing), `unit_scope` (existing), `department`, `managed_departments`, `record_scope` (`own`, `team`, `department`, `property`), `reports_to_user_id`, `max_discount_pct`, `max_refund_idr`, `can_extend_hold`, and `can_approve_comp`.

### Authority Ladder (`tier`)

| Tier | Code | Hospitality Meaning | Typical Examples |
| --- | --- | --- | --- |
| `6` | `owner` | Property Owner / GM | Owner, General Manager |
| `5` | `hod` | Head of Department | DoSM, Director of Rooms, Director of Engineering, Director of Finance, Director of F&B, Head Chef, IT Manager |
| `4` | `lead` | Division Lead | Director of Sales, Sales Revenue Manager, Director of Event, Director Marcomm, Front Office Manager |
| `3` | `manager` | Specialized Manager | Sr. Sales Manager, Sales Manager (MICE / Leisure / E-Commerce / Event), Digital Marketing Manager, Graphic Design Manager, Housekeeping Manager, Engineering Sr. Manager, Finance Sr. Manager, F&B Sr. Manager, Sr. Chef |
| `2` | `supervisor` | Shift / Queue Supervisor | Reservation Supervisor, Front Office Supervisor, Housekeeping Supervisor, Engineering Supervisor, Finance Supervisor, F&B Supervisor (Banquet Captain), Kitchen Supervisor (CDP), IT Supervisor |
| `1` | `staff` | Frontline Executive / Staff | Reservation Staff, Sales Executive, Sales Event Executive, Call Operator, Frontliner Staff, Front of House Staff, Housekeeping Staff, Engineering Staff, Finance Staff, F&B Staff, IT Staff |
| `0` | `coordinator` | Office / Dept Admin Assistant | Sales Administrator, Room Admin Assistant, Engineering Admin Assistant, Kitchen Staff Admin, IT Admin Assistant |

### Department Codes (`department` and `managed_departments`)

| Code | Scope |
| --- | --- |
| `executive` | Owner and General Manager |
| `sales` | Corporate MICE and Leisure Sales |
| `revenue_reservations` | Revenue Management, E-Commerce, and Reservations |
| `events` | Banquet and Event Operations |
| `marcomm` | Marketing Communications, Digital, and Creative Design |
| `front_office` | Reception, Call Operator, and Front of House |
| `housekeeping` | Room Cleaning, Inspection, Lost & Found, and Public Areas |
| `engineering` | Maintenance, Repairs, Out-of-Order Blocks, and Banquet AV Utilities |
| `fnb` | Restaurant, In-Villa Dining, and Banquet Floor Service |
| `kitchen` | Culinary Production, Catering Menus, and Dietary Safety |
| `finance` | Folios, Cash Shifts, Refunds, AR, and Owner Statements |
| `it` | Infrastructure, DNS/SSL, Webhooks, Devices, and Owner Lockout Recovery |

Multi-division department heads use `managed_departments` instead of custom code:
- **DoSM**: `department = 'sales'`, `managed_departments = ['sales', 'revenue_reservations', 'events', 'marcomm']`.
- **Director of Rooms**: `department = 'front_office'`, `managed_departments = ['front_office', 'housekeeping']`.

---

## 2. Typed Permission Registry (`packages/domain/src/access.ts`)

All permissions use lowercase `module.resource.action` strings. Unknown strings are rejected by Zod and database constraints.

### A. Data Sensitivity Slices (Enforced in API Response Serializers)

| Permission | What It Exposes |
| --- | --- |
| `arrivals.summary.read` | Guest name, room/villa code, stay dates, VIP badge, ETA, flight/transfer note, dietary/allergy flag. No contact PII, no passport, no money. |
| `guests.pii.read` | Guest email, WhatsApp number, country, passport/ID scan, full Guest 360 profile. |
| `guests.pii.write` | Create, edit, and merge guest profiles and preferences. |
| `guests.export_bulk` | Export guest lists or CDP audiences to CSV/JSON. Forces 2FA. |
| `guests.erase` | Execute privacy anonymization / deletion requests. Owner only. |
| `folio.read` | Room charges, banquet contract totals, deposits, payment history, balances. |
| `folio.charge.post` | Post standard charges (room nights, F&B orders, minibar, transfers). |
| `folio.adjust` | Post adjustments, comp waivers, or late-checkout fee waivers (capped by role). |
| `payments.collect` | Record cash, card, QRIS, or bank transfer payments and generate payment links. |
| `payments.void` | Void or reverse posted payment lines. |

### B. Hotel Front Office and Reservations

| Permission | Scope |
| --- | --- |
| `today.read` | View Today operational command center (cards filtered by held permissions). |
| `calendar.read` | View Room Tape Chart calendar and availability. |
| `bookings.read` | View booking list and reservation details. |
| `bookings.create` | Create new direct, phone, or walk-in bookings at published rates. |
| `bookings.modify` | Change dates, guest count, room preferences, or notes on existing bookings. |
| `bookings.room_move` | Reassign rooms or perform arrival-day upgrades. |
| `bookings.clash.resolve` | Resolve OTA sync clashes and pending block-now alerts (`staff_alerts`). |
| `bookings.hold.extend` | Extend tentative or unpaid payment hold deadlines. |
| `bookings.cancel` | Cancel bookings under standard policy rules. |
| `checkin.execute` | Verify guest ID, issue key/PIN, and mark reservation checked in. |
| `checkin.override_uninspected` | Override dirty/uninspected room check-in warning (always audited). |
| `checkout.execute` | Settle departing folio, mark checked out, and trigger `Dirty` room state. |
| `night_closing.run` | Run end-of-day checklist, mark no-shows, and roll business date. |
| `transfers.read` | View airport pickups, drop-offs, luggage, and buggy schedule. |
| `transfers.manage` | Create, assign, and complete transfers and Front of House tasks. |

### C. Revenue, Rates, Vouchers, and Distribution

| Permission | Scope |
| --- | --- |
| `rates.read` | View rate grid, seasons, and rate plans. |
| `rates.edit` | Edit nightly rates, seasonal overrides, and weekday rules within floor/ceiling. |
| `rates.floor_ceiling.manage` | Set `floor_rate_idr` and `ceiling_rate_idr` guardrails and approve below-floor quotes. |
| `rates.stop_sell.manage` | Toggle Stop-Sell, MinLOS, Closed-to-Arrival (CTA), and Closed-to-Departure (CTD). |
| `rate_plans.manage` | Create and edit rate plans, cancellation policies, and deposit terms. |
| `vouchers.read` | View promo codes and usage counts. |
| `vouchers.manage` | Create, edit, and pause promo codes and direct-booking offers. |
| `channels.read` | View OTA connections, room mappings, and sync health. |
| `channels.manage` | Edit OTA room mappings, rate markups, and trigger inventory pushes. |
| `channels.keys.manage` | Save or rotate OTA API credentials. Forces 2FA. |
| `rooms.catalog.read` | Read room types, units, and linked-room setup. |
| `rooms.catalog.manage` | Create and edit room types, units, and linked-room setup. |

### D. Banquet Sales, Operations, and Catalog

| Permission | Scope |
| --- | --- |
| `banquet.catalog.read` | Read banquet halls, combinable bays, menus, and AV amenities. |
| `banquet.catalog.manage` | Edit halls, combinable bay links, base hall rental fees, and buffers. |
| `banquet.menus.manage` | Create and edit catering menu packages, courses, and allergen tags. |
| `banquet.pipeline.read` | View banquet sales pipeline and corporate/agency accounts (filtered by `record_scope`). |
| `banquet.pipeline.manage` | Create, move, and update leads and site visits. |
| `banquet.proposal.draft` | Build and save draft proposals (cannot send binding quote to client). |
| `banquet.proposal.send` | Send binding proposals, promo codes, and e-signature links (within `max_discount_pct`). |
| `banquet.accounts.manage` | Manage corporate, government, wedding agency, and travel agent accounts. |
| `banquet.targets.manage` | Set monthly/quarterly sales rep quotas and view full team attainment. |
| `banquet.calendar.read` | View multi-hall banquet schedule and reset buffers. |
| `banquet.calendar.manage` | Create and reschedule banquet events and adjust setup/teardown buffers. |
| `banquet.waitlist.promote` | Promote waitlisted banquet inquiries to tentative holds. |
| `banquet.beo.draft` | Enter and update draft BEO notes, attendee lists, and attachments. |
| `banquet.beo.manage` | Finalize BEOs, Run-of-Show timelines, recurring series, and `.ics` feeds. |
| `banquet.seating.read` | View seating floor plan, table counts, and dietary/VIP table map. |
| `banquet.seating.manage` | Draw rooms, tag blueprints/partitions/doors/obstacles, and assign guests to tables. |
| `banquet.prep.read` | View Kitchen, Floor, and AV/Engineering Prep Sheets and allergy alerts. |
| `banquet.prep.check` | Check off live Prep Sheet station cues during event setup and service. |
| `banquet.checkin.run` | Operate Door Check-In QR badge scanner and walk-in counter. |
| `banquet.messaging.send` | Send segmented WhatsApp, Email, and SMS broadcasts to event attendees. |
| `banquet.reports.read` | View banquet revenue, hall utilization, and conversion funnel reports. |

### E. Marcomm, Public Sites, Reviews, and AI Concierge

| Permission | Scope |
| --- | --- |
| `marketing_site.manage` | Edit public marketing pages and landing copy. |
| `event_microsite.manage` | Create and publish public ticketed event microsites and pass tiers. |
| `brand_media.manage` | Upload logos, room/hall photos, menu visuals, and template graphics (zero PII/money). |
| `guest_guide.manage` | Edit digital guest guide sections and resort information. |
| `cdp.campaigns.manage` | Build and send marketing segments and cart-recovery campaigns. |
| `reviews.read` | Read guest reviews across Direct, Google, and OTAs. |
| `reviews.reply` | Publish public replies and feature reviews on the booking site. |
| `inbox.read` | View guest WhatsApp, email, and web chat threads. |
| `inbox.reply` | Reply to guest threads and dispatch internal tasks from chat. |
| `ai_concierge.takeover` | Take over live AI Concierge conversations and hand back to AI. |
| `ai_concierge.train` | Manage AI Concierge knowledge base, tone, and corrections. |

### F. Housekeeping, Engineering, F&B, and Kitchen

| Permission | Scope |
| --- | --- |
| `housekeeping.board.read` | View room readiness board (`unit_scope` applied for attendants). |
| `housekeeping.clean.mark` | Change room status `Dirty -> In Progress -> Clean` and log minibar/Lost & Found. |
| `housekeeping.inspect.mark` | Inspect cleaned rooms and mark `Clean -> Inspected` (Front Desk ready gate). |
| `housekeeping.assign` | Assign rooms/sections to attendants and manage Lost & Found records. |
| `housekeeping.damage.report` | Report room damage (auto-creates an Engineering repair ticket). |
| `engineering.tickets.read` | View maintenance and repair tickets. |
| `engineering.tickets.create` | Log new repair tickets from radio, WhatsApp, or desk requests. |
| `engineering.tickets.work` | Accept assigned tickets, upload photos, and mark work completed. |
| `engineering.tickets.verify` | Verify completed repair and return `OOO` room to `Dirty` for Housekeeping. |
| `engineering.ooo.approve` | Place or lift Out-of-Order (`OOO`) room or hall maintenance blocks. |
| `engineering.vendor_cost.approve` | Approve external vendor repair costs posted to property/owner ledgers. |
| `orders.read` | View in-villa dining and service orders. |
| `orders.create` | Log guest F&B, housekeeping, or amenity service orders. |
| `orders.kitchen.work` | Update kitchen queue status (`Pending -> Preparing -> Ready for Pickup`). |
| `orders.deliver` | Mark service orders delivered and trigger folio charge posting. |
| `orders.void_comp` | Void or comp F&B orders (within role cap). |
| `tables.floor_plan.manage` | Manage restaurant and dining terrace table layouts and seating. |

### G. Finance

| Permission | Scope |
| --- | --- |
| `finance.cash_shift.own` | Open, record cash entries, and close own cashier shift. |
| `finance.cash_shift.audit` | View and reconcile all staff cash shifts and bank/gateway settlements. |
| `finance.refund.draft` | Create a refund request with bank reference details (maker). |
| `finance.refund.approve` | Approve refunds up to `max_refund_idr` (checker, forces 2FA). |
| `finance.owner_statement.read` | View Villa Owner Statements (scoped to `unit_scope` for Villa Owner partners). |
| `finance.owner_statement.draft` | Draft monthly Villa Owner Statements (maker). |
| `finance.owner_statement.approve` | Approve Villa Owner Statements (checker, forces 2FA). |
| `finance.owner_statement.pay` | Mark approved owner statements as paid and record transfer proof. |
| `owner_stay.request` | Request personal owner-stay blocks on units inside actor's `unit_scope`. |
| `finance.reports.read` | View financial KPIs, tax summaries, ADR/RevPAR, and channel revenue. |
| `finance.tax_gateway.manage` | Configure tax/service percentages and Xendit/Midtrans gateway keys. Forces 2FA. |
| `finance.connectors.manage` | Manage Xero/QuickBooks accounting connectors and export financial CSVs. |

### H. IT, Security, Staff, and Platform Settings

| Permission | Scope |
| --- | --- |
| `staff.read` | View staff directory within actor's `managed_departments` and `property_scope`. |
| `staff.manage` | Invite, edit, deactivate staff and assign subordinate roles. Forces 2FA. |
| `staff.reset_auth_subordinate` | Issue temporary passwords and reset 2FA for lower-tier staff only. |
| `staff.owner_recovery` | Send password reset link and reset 2FA for a locked-out Owner (`IT Manager` only, forces 2FA). |
| `roles.manage` | Create and edit custom `staff_roles` rows within actor's permission subset. Forces 2FA. |
| `sessions.revoke` | Revoke active login sessions for staff accounts. |
| `audit_logs.read` | View immutable `activity_logs` and security alerts (redacted of guest PII for IT). |
| `api_keys.manage` | Create and revoke API keys (PII/finance scopes require Owner approval). Forces 2FA. |
| `webhooks.manage` | Configure webhook endpoints and view redacted delivery status logs. |
| `domain_ssl.manage` | Configure custom white-label domains, DNS checks, and SSL status. |
| `backups.read` | View automated backup health and schedule status. |
| `migration.prepare` | Upload, map, and dry-run legacy PMS import files. |
| `migration.commit` | Commit validated PMS import into live guest and reservation tables (Owner approval). |
| `property.settings.manage` | Edit property profile, check-in/out hours, localization, and feature modules. |
| `saas.billing.manage` | Manage Rezervate SaaS subscription plan, invoices, and cancellation. Owner only. |

---

## 3. Organization Profiles, Governance Toggles, and Growth Path

Villas, 3-to-4-star hotels, and 5-star resorts run different staff hierarchies and approval rules. Rezervate handles all three with one engine and zero hardcoded property-tier branches in route code:

1. **Three Onboarding Profiles** seed the initial rows in `staff_roles` (`villa`, `hotel`, or `resort`).
2. **Four Account Governance Toggles** in `accounts.settings.rbac` control strictness independently of property size, so a luxury 15-villa retreat can turn on 5-star controls while a small family villa stays lightweight.
3. **Safe Upgrade Path**: switching to a higher profile or enabling Banquets only inserts missing template roles (idempotent by `code`). It never deletes or overwrites active roles assigned to staff.

### Account Governance Toggles (`accounts.settings.rbac`)

| Toggle | `villa` Default | `hotel` Default | `resort` Default | Behavior in `packages/domain` |
| --- | --- | --- | --- | --- |
| `require_hk_inspection_gate` | `false` | `true` | `true` | `false`: `Clean` marks a room Ready for Check-In. `true`: only Supervisor+ marking `Inspected` marks it Ready. |
| `require_finance_maker_checker` | `false` | `false` | `true` | `true`: requester cannot approve their own Refund or Owner Statement (`decided_by !== requested_by`), skipped for solo 1-user accounts. |
| `require_approval_chain` | `false` | `true` | `true` | `false`: over-cap discounts or below-floor rates block or notify Owner directly. `true`: creates `approval_requests` walking up `reports_to_user_id`. |
| `require_ooo_approval` | `false` | `false` | `true` | `false`: Manager or Maintenance blocks a room immediately. `true`: Engineering `OOO` blocks on booked dates require DoE and Director of Rooms sign-off. |

### UI Scaling and Non-Negotiable Floors

- `villa` accounts default to **Simple Mode** in `user-management` (flat role selector; hides reporting tree and approval matrix until toggled to Department Mode).
- `hotel` and `resort` accounts default to **Department Mode** (department grouping, reporting tree, approval caps, and full permission matrix).
- **Never relaxed in any profile**: forced tenant RLS (`account_id`), last active `owner` protection, IT hard wall (zero PII/money/rates), mandatory 2FA on `owner` and `staff.owner_recovery`, instant session revocation on role edits, and immutable `activity_logs` on every money, room-status, and auth event.

### Profile 1: `villa` - Boutique and Villa Management (8 Roles, Release 1 Compatible)

| Code | Name | Tier | Department | Scope | Notes |
| --- | --- | --- | --- | --- | --- |
| `owner` | Owner | `6` | `executive` | `property` | Full access. Cannot be demoted or deactivated while last active owner. |
| `manager` | Villa Manager | `5` | `executive` | `property` | Operations, rates, OTAs, bookings, staff help, minor refunds. Excludes SaaS billing, data erase, and owner role edits. |
| `reservations` | Front Desk / Butler | `2` | `front_office` | `property` | Today, Calendar, Bookings, Check-In/Out, Payments, Inbox, AI Takeover, Transfers, Orders, Vouchers read. |
| `accountant` | Accountant | `4` | `finance` | `property` | Folios, Cash Audit, Refunds, Owner Statements, Financial Reports. |
| `marketing` | Marketing | `3` | `marcomm` | `property` | Guests/CDP, Reviews, Vouchers, Marketing Site, Microsites, AI Knowledge, Reports. |
| `housekeeping` | Housekeeping / Maintenance | `1` | `housekeeping` | `own` (`unit_scope`) | Room readiness (`Clean` marks ready when inspection gate is `false`), Damage/Repair log, Minibar, Orders. Zero PII/money. |
| `villa_owner` | Villa Owner (Partner) | `1` | `executive` | `own` (`unit_scope`) | Read-only Calendar and Monthly Owner Statements strictly for units in `users.unit_scope`, plus `owner_stay.request`. Zero access to other villas, guest PII, or other owners. |
| `it_support` | IT Support | `5` | `it` | `property` | Owner lockout recovery, DNS/SSL, Webhooks, redacted logs. Zero PII, money, or rates. |

### Profile 2: `hotel` - 3-to-4-Star Hotel (16 Roles)

Flattened 3-to-4-level department structure for 25 to 150 room properties without requiring 39 enterprise titles:

| Code | Name | Tier | Department | Key Scope |
| --- | --- | --- | --- | --- |
| `owner` | Owner / GM | `6` | `executive` | Full access, billing, security, final approvals. |
| `ops_mgr` | Operations Manager | `5` | `executive` | Cross-department oversight (FO, HK, Maintenance, F&B) and approvals. |
| `sales_ecom_mgr` | Sales & E-Commerce Manager | `4` | `sales` *(manages `sales`, `revenue_reservations`, `marcomm`)* | Combines Rates/OTAs/Direct Booking/Promos/Reviews and Corporate/Group Sales. |
| `reservation_staff` | Reservation & Sales Staff | `1` | `revenue_reservations` | Daily bookings, payment links, inbox/AI takeover, draft quotes. |
| `event_coord` | Event Coordinator | `3` | `events` | Small meeting/banquet calendar, BEOs, seating, prep sheets, client proposals. |
| `front_office_mgr` | Front Office Manager | `4` | `front_office` | Arrivals/departures, Night Closing, upgrades, guest escalations. |
| `frontliner_staff` | Front Desk Staff | `1` | `front_office` | Check-In/Out, own cash shift, walk-in bookings, guest chat. |
| `front_of_house_staff` | Bell / Driver | `1` | `front_office` | Arrivals/transfers summary (`arrivals.summary.read`), zero PII or money. |
| `hk_sup` | Housekeeping Supervisor | `2` | `housekeeping` | Assigns rooms and marks `Clean -> Inspected`. |
| `hk_staff` | Housekeeping Staff | `1` | `housekeeping` | Assigned rooms (`unit_scope`), `Clean` mark, damage report, zero PII/money. |
| `eng_sup` | Maintenance Lead | `2` | `engineering` | Repair tickets, OOO requests, vendor logs, zero PII/money. |
| `eng_staff` | Maintenance Technician | `1` | `engineering` | Assigned repair tickets and photos, zero PII/money. |
| `accountant` | Finance / Accountant | `4` | `finance` | Cash shift audit, refunds, owner statements, accounting exports, reports. |
| `fnb_kitchen_mgr` | F&B & Kitchen Manager | `4` | `fnb` *(manages `fnb`, `kitchen`)* | Menus, table floor plan, in-villa dining orders, banquet prep sheets. |
| `fnb_kitchen_staff` | F&B / Kitchen Staff | `1` | `fnb` | Orders queue, table map, dietary prep checklists, zero PII/money. |
| `it_support` | IT Support | `5` | `it` | Owner recovery, DNS/SSL, webhooks, redacted logs, zero PII/money/rates. |

### Profile 3: `resort` - 5-Star Resort and MICE (Merusaka-Ready - 9 Divisions, 39 Roles)

#### 1. Executive

| Code | Title | Tier | Record Scope | 2FA | Caps / Key Access | Blocked |
| --- | --- | --- | --- | --- | --- | --- |
| `owner` | Owner / General Manager | `6` | `property` | Yes | All permissions, `100%` discount, unlimited refund, billing, data erase, final approval on IT PII keys & migrations | None |

#### 2. Sales Department - Corporate, Leisure, Revenue, Reservations, Events, and Marcomm

```text
DoSM (5)
+-- Director of Sales (4)
|     +-- Sr. Sales Manager (3)
|           +-- Sales Manager MICE (3)     -> Sales Executive (1) -> Sales Administrator (0)
|           +-- Sales Manager Leisure (3)  -> Sales Executive (1) -> Sales Administrator (0)
+-- Sales Revenue Manager (4)
|     +-- Sales Ecommerce Manager (3)
|           +-- Reservation Supervisor (2)
|                 +-- Reservation Staff (1)
+-- Director of Event (4)
|     +-- Sales Manager Event (3)
|           +-- Sales Event Executive (1)
+-- Director / Manager Marcomm (4)
      +-- Digital Marketing Manager (3)
      +-- Graphic Design Manager (3)
```

| Code | Title | Tier | Dept | Scope | 2FA | Discount Cap | Key Permissions | Explicitly Blocked |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `dosm` | DoSM | `5` | `sales` *(manages `sales`, `revenue_reservations`, `events`, `marcomm`)* | `department` | Yes | `40%` + Comp + Hold | Full Sales, Revenue/E-Com/Res oversight, Events oversight, Marcomm oversight, Banquet/Hotel Reports, Team Staff Manage | Finance refunds/payouts, Cash shifts, SaaS billing, IT recovery |
| `director_sales` | Director of Sales | `4` | `sales` | `department` | Yes | `25%` + Hold | All MICE & Leisure pipeline/proposals/accounts/targets, reassign reps, read Hall/Room Calendar & Reports | Event BEO/Prep execution, Marcomm brand/site, Rate floors, Refunds |
| `sr_sales_mgr` | Sr. Sales Manager | `3` | `sales` | `team` | Opt | `20%` + Hold | Supervise MICE/Leisure managers & execs, approve team proposals within cap, read Calendar & Reports | Master hall/room pricing, Event execution, Refunds, Staff admin |
| `sales_mgr_mice` | Sales Manager MICE | `3` | `sales` | `team` | Opt | `15%` | Banquet Sales Pipeline, Proposal Builder (send), Corporate/Gov Accounts, Group Blocks, read Hall Calendar & Catalog | Editing Hall base rates, Kitchen/AV Prep, OTA sync, Refunds |
| `sales_mgr_leisure` | Sales Manager Leisure | `3` | `sales` | `team` | Opt | `15%` | Travel Agency / Tour Operator Accounts, Group Allotments, Leisure Offers, read Room Calendar & Rates | Below-floor rates (escalates to Revenue Mgr), Banquet BEOs, Refunds |
| `sales_exec` | Sales Executive | `1` | `sales` | `own` | Opt | `5%` | Own leads, site visits, draft & send standard proposals within cap, read Hall/Room availability | Other reps' pipelines, over-cap discounts (auto-routes approval), deleting leads |
| `sales_admin` | Sales Administrator | `0` | `sales` | `department` | Opt | `0%` | Enter CRM leads/contacts, prepare **draft** proposals & BEO paperwork, upload attendee rosters/docs, export lists | **Sending binding quotes/contracts**, any discount override, hold overrides, refunds, deletes |
| `sales_revenue_mgr` | Sales Revenue Manager | `4` | `revenue_reservations` | `property` | Yes | `30%` + Hold | **Master Rate Grid, Seasons, Rate Plans, Floor & Ceiling Rates (`floor_rate_idr`), MinLOS/CTA/CTD/Stop-Sell, Approve below-floor MICE/Leisure quotes**, Yield & Forecast Reports | Cash shifts, Refunds, Owner payouts, Event BEO prep, Staff admin |
| `sales_ecommerce_mgr` | Sales Ecommerce Manager | `3` | `revenue_reservations` | `property` | Yes | `15%` *(above floor)* | **Booking Sites & OTA Channel Sync (mappings, markups, sync logs), Direct Booking Engine, Vouchers/Promos (within floor), Cart Recovery, Reviews, AI Concierge conversion/training** | Overriding Floor Rates or Stop-Sells (escalates to Revenue Mgr), Refunds, Cash drawer |
| `reservation_sup` | Reservation Supervisor | `2` | `revenue_reservations` | `team` | Opt | `10%` + Hold | **Booking List, Room Calendar, Unassigned Arrivals, OTA Clash & Block-Now Resolution, Room Moves, Date Changes, Extend Holds, Group Rooming Lists, Standard Cancellations, AI Takeover** | Master Rate Plans, Floor Rates, OTA API keys, Refunds, Deletes |
| `reservation_staff` | Reservation Staff | `1` | `revenue_reservations` | `property` | Opt | `0%` | **New Bookings (published rate), Calendar read, Send Payment Links, Guest Profile updates, Guest Inbox / WhatsApp / AI Takeover, Transfers & Special Requests** | Rate/discount overrides, Lifting Stop-Sells, Resolving OTA clashes alone, Waiving cancel fees, Bulk PII export |
| `director_event` | Director of Event | `4` | `events` | `department` | Yes | `15%` + Hold | Full **Banquet Ops**: Hall Calendar, Waitlist Promotion, Event Hub/BEO, Seating/Floor Plans, Kitchen & AV Prep, Door Check-In, Event Messaging, Banquet Reports; **read-only** Sales Pipeline | Sales rep quotas, Room/OTA rates, Finance refunds |
| `sales_mgr_event` | Sales Manager Event | `3` | `events` | `team` | Opt | `5%` | End-to-end assigned events: BEOs, Run-of-Show, Seating/Floor Plans, Prep Sheets, Door Check-In, Attendee Messaging | Master Hall pricing/catalog edits, Sales discount approvals, Refunds |
| `sales_event_exec` | Sales Event Executive | `1` | `events` | `own` | Opt | `0%` | Assigned events: seating assignments, Door Check-In scanner, Prep Sheet checklists, pre-approved attendee reminders | Editing BEO contracts/prices, Hall catalog, deleting events |
| `director_marcomm` | Director / Mgr Marcomm | `4` | `marcomm` | `department` | Yes | `0%` | **Marketing Site, Public Event Microsite, CDP Campaigns, Promo Codes (within floor), Reviews, Guest Guide, Brand/Domain Media**, read Occupancy/Analytics | Room/Hall base rates, Folios/Refunds, Staff/Security |
| `digital_mkt_mgr` | Digital Marketing Manager | `3` | `marcomm` | `property` | Opt | `0%` | Promo Codes (within floor), Public Event Microsite publishing, CDP Campaigns, Reviews, SEO/Widget, Campaign Analytics | Room/Hall rates, Cash/Refunds, Raw passport/ID scans |
| `graphic_design_mgr` | Graphic Design Manager | `3` | `marcomm` | `property` | Opt | `0%` | `brand_media.manage`, `guest_guide.manage`, photo galleries, menu/microsite visual banners & copy | **Zero access** to Guest PII, Bookings, Folios, Money, Rates, or CRM leads |

#### 3. Front Office and Housekeeping (Under Director of Rooms)

```text
Director of Rooms (5)
+-- Front Office Manager (4)
|     +-- Front Office Supervisor (2)
|           +-- a. Call Operator (1)
|           +-- b. Frontliner Staff (1)
|           +-- c. Front of House Staff (1)
+-- Housekeeping Manager (3)
      +-- Housekeeping Supervisor (2)
            +-- Housekeeping Staff (1)
            +-- Room Admin Assistant (0)
```

| Code | Title | Tier | Dept | Scope | 2FA | Key Permissions | Explicitly Blocked |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `director_rooms` | Director of Rooms | `5` | `front_office` *(manages `front_office`, `housekeeping`)* | `department` | Yes | Full Front Office & Housekeeping oversight, OOO approvals (with DoE), VIP blocking, Reviews, Operational Reports, Rooms Division staff management | Rate Floor overrides (Revenue Mgr), Refunds above cap & Owner payouts (Finance), SaaS billing |
| `front_office_mgr` | Front Office Manager | `4` | `front_office` | `department` | Yes | Today, Arrivals/Departures, Check-In/Out, Room Calendar, Booking Detail, Night Closing, room moves/upgrades, small folio adjustments, Reviews, AI Concierge | Master Rate Floors, Refunds/Owner payouts, OTA API keys |
| `front_office_sup` | Front Office Supervisor | `2` | `front_office` | `team` | Opt | Arrival-day upgrades/moves, override uninspected-room alert (logged), verify Frontliner cash shift variance, small late-checkout waivers, escalated guest chats | Voiding settled payments, Refunds, Rate edits, Night Closing sign-off |
| `call_operator` | Call Operator | `1` | `front_office` | `property` | Opt | `arrivals.summary.read`, Guest Inbox / Staff Chat / AI escalations, **create & dispatch Orders/Tasks** to HK/Engineering/F&B/Transfers | **No passport/ID, no folio money/payments, no check-in/out, no rate edits** |
| `frontliner_staff` | Frontliner Staff | `1` | `front_office` | `property` | Opt | Check-In (ID/passport, key PIN, deposit), Check-Out (folio settle, trigger `Dirty`), Walk-in Booking (published rate), own Cash Shift open/close, Guest 360 | Voiding/refunding payments, Floor Rate overrides, Bulk PII export |
| `front_of_house_staff` | Front of House Staff | `1` | `front_office` | `property` | Opt | `arrivals.summary.read`, `transfers.read`, `transfers.manage` (VIP, villa, ETA, flight, luggage, today's Banquet hall schedule) | **Zero access** to Folio money, Rates, Passport/ID, Phone/Email exports |
| `hk_mgr` | Housekeeping Manager | `3` | `housekeeping` | `department` | Opt | Attendant section assignments (`unit_scope`), room status overrides, OOO block requests, damage/minibar reports, Lost & Found, Banquet hall reset schedule | Direct folio posting without Desk/Finance, Room rates, Refunds, Guest billing |
| `hk_sup` | Housekeeping Supervisor | `2` | `housekeeping` | `team` | Opt | **`housekeeping.inspect.mark` (`Clean -> Inspected` gate)**, urgent arrival prioritization, verify damage & Lost & Found | OOO blocks, Guest billing/passports, Room rates |
| `hk_staff` | Housekeeping Staff | `1` | `housekeeping` | `own` (`unit_scope`) | Opt | Mobile board for assigned rooms (`arrivals.summary.read` only), `Dirty -> In Progress -> Clean`, one-tap Report Damage (creates Engineering ticket), log minibar | **Cannot mark `Inspected`**, no other sections, **zero Guest PII or money** |
| `room_admin_asst` | Room Admin Assistant | `0` | `housekeeping` | `department` | Opt | Log guest room requests (pillow, cot, turndown), print/update attendant sheets, draft Lost & Found and minibar logs | **Cannot mark `Inspected`**, cannot block OOO rooms, **zero Guest PII or money** |

#### 4. Engineering Department

```text
Director of Engineering (5) -> Sr. Manager (3) -> Supervisor (2) -> Staff (1) & Admin Assistant (0)
```

| Code | Title | Tier | Dept | Scope | 2FA | Key Permissions | Explicitly Blocked |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `director_engineering` | Director of Engineering | `5` | `engineering` | `department` | Yes | Full Repairs & Maintenance, **approve Out-of-Order (`OOO`) room & hall blocks**, approve vendor repair costs, Banquet Floor Plan (power/AV) & AV Prep Sheet, manage Engineering staff | **Zero Guest PII**, zero Room/Banquet pricing, zero Bookings/Folios/Refunds |
| `eng_sr_mgr` | Engineering Sr. Manager | `3` | `engineering` | `department` | Opt | All tickets & SLAs, approve minor OOO blocks & vendor costs within cap, Banquet AV/utility checklists | Major vendor spend (escalates to DoE), Guest PII, Billing |
| `eng_sup` | Engineering Supervisor | `2` | `engineering` | `team` | Opt | Assign technicians, prioritize VIP/occupied repairs, **verify completed repair (returns `OOO` room to `Dirty`)**, Banquet AV setup/teardown | Blocking occupied rooms without FO alert, approving vendor invoices, Guest PII |
| `eng_staff` | Engineering Staff | `1` | `engineering` | `own` | Opt | Accept assigned tickets (mobile), upload repair photos, log parts/time, mark work done (pending verify), check Banquet AV cues | Lifting OOO blocks directly, viewing vendor costs, Guest PII/Rates |
| `eng_admin_asst` | Engineering Admin Assistant | `0` | `engineering` | `department` | Opt | Log tickets from radio/HK/desk, draft vendor work orders, print daily maintenance sheets, equipment logs | Blocking/unblocking rooms or halls, approving spend, deleting tickets, Guest PII |

#### 5. Finance Department

```text
Director of Finance (5) -> Sr. Manager (3) -> Supervisor (2) -> Finance Staff (1)
```

| Code | Title | Tier | Dept | Scope | 2FA | Key Permissions | Explicitly Blocked |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `director_finance` | Director of Finance | `5` | `finance` | `property` | Yes | Full Finance, Cash Audit, Refunds (high cap), **Approve & Pay Villa Owner Statements**, **Tax/Service & Xendit/Midtrans Gateway Settings**, Accounting Connectors, Revenue Reports, Audit Logs, manage Finance staff | Room/Hall inventory, OTA rate parity, IT owner recovery |
| `finance_sr_mgr` | Finance Sr. Manager | `3` | `finance` | `property` | Yes | Approve Refunds (within cap), Approve Villa Owner Statements, Corporate MICE AR/credit verification, Night Closing & gateway reconciliation | Gateway keys & tax settings (DoF/Owner), Staff admin outside Finance |
| `finance_sup` | Finance Supervisor | `2` | `finance` | `property` | Yes | Income Audit: reconcile cashier shifts & gateway payouts, verify Hotel & Banquet 30% deposits, **draft** Refunds & Owner Statements (Maker) | **Cannot self-approve own draft (Maker-Checker)**, Gateway keys |
| `finance_staff` | Finance Staff | `1` | `finance` | `property` | Opt | Read Folios, Bills, Receipts, Cash Shifts & Banquet Ledgers, post verified bank transfers/AR entries, export accounting CSVs | Approving refunds/payouts, editing bookings/rates, gateway/tax settings |

#### 6. F&B Service and Kitchen Departments

```text
F&B:     Director of F&B (5) -> Sr. Manager (3) -> Supervisor / Banquet Captain (2) -> F&B Staff (1)
Kitchen: Head Chef (5) -> Sr. Chef (3) -> Supervisor / CDP (2) -> Kitchen Staff Admin (0)
```

| Code | Title | Tier | Dept | Scope | 2FA | Key Permissions | Explicitly Blocked |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `director_fnb` | Director of F&B | `5` | `fnb` | `department` | Yes | Catering Menu pricing (`banquet.menus.manage`), Restaurant Table Floor Plan, In-Villa F&B Orders, Banquet Service Prep Sheet, F&B Revenue Reports, manage F&B staff | Room rates/OTAs, Refunds, Owner payouts, Guest passport PII |
| `fnb_sr_mgr` | F&B Sr. Manager | `3` | `fnb` | `department` | Opt | Restaurant floor plan, Banquet service execution, Seating dietary maps, approve F&B order voids/comps (within cap) | Master Hall rental fees, Hotel folios/refunds, Guest PII |
| `fnb_sup` | F&B Supervisor / Banquet Captain | `2` | `fnb` | `team` | Opt | Live Banquet Prep Sheet, Seating Dietary/VIP Map, Door Check-In VIP/allergy view, restaurant table seating, dispatch in-villa orders & post confirmed F&B charges | Editing BEO contracts/prices, voiding paid folios, Guest contact/passport PII |
| `fnb_staff` | F&B Staff | `1` | `fnb` | `own` | Opt | Mobile assigned In-Villa Orders, Restaurant Table Floor Plan, Banquet Table Dietary & Run-of-Show view | **Zero access** to Room rates, Guest PII, Payments/Folios, BEO pricing |
| `head_chef` | Head Chef | `5` | `kitchen` | `department` | Yes | Master Catering Menu courses & allergen matrix (`banquet.menus.manage`), approve custom BEO dietary requests, Banquet Calendar forecast, Kitchen Prep Sheets, manage Kitchen staff | **Zero Guest PII**, zero Folios/Payments, zero Room Rates, zero Sales discounts |
| `sr_chef` | Sr. Chef | `3` | `kitchen` | `department` | Opt | Daily Banquet Kitchen Prep Sheet (plating matrix, allergy trays, firing cues), In-Villa Kitchen Queue, `.ics` kitchen feed, Staff Chat | Contract pricing/discounts, Guest PII, Folios |
| `kitchen_sup` | Kitchen Supervisor (CDP) | `2` | `kitchen` | `team` | Opt | Check off live Kitchen Prep cues, mark In-Villa Dining orders `Preparing -> Ready for Pickup` | Editing menu catalog/prices, Guest PII, Folios |
| `kitchen_admin` | Kitchen Staff Admin | `0` | `kitchen` | `department` | Opt | Print BEO Kitchen Prep Sheets, export upcoming banquet pax forecasts for purchasing, draft menu/allergen copy | Approving menus, viewing contract prices, Guest PII, Folios |

#### 7. IT Department

```text
IT Manager (5) -> IT Supervisor (2) -> IT Staff (1) & IT Admin Assistant (0)
```

| Code | Title | Tier | Dept | Scope | 2FA | Key Permissions | Hard Security Boundary (Blocked) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `it_mgr` | IT Manager | `5` | `it` | `property` | Yes | **`staff.owner_recovery` (only role besides Owner CLI)**, Audit Logs (redacted), Session Revocation, Domain/DNS/SSL, API Keys & Webhooks, Connectors, PMS Migration Dry-Run, Backup Health, Banquet AV/Network Prep, manage IT team | **Hard-blocked in domain code**: zero Guest PII, zero Folios/Money/Refunds, zero Rates, **cannot assign `owner` role** |
| `it_sup` | IT Supervisor | `2` | `it` | `team` | Yes | Helpdesk: reset 2FA & temp passwords for `tier <= 2` staff (**never Owner or HoDs**), revoke compromised sessions, redacted sync/webhook error logs, DNS/SSL status, Banquet QR-scanner/AV device support | **No `staff.owner_recovery`**, no API keys or webhook secrets, no RBAC role edits, zero PII/Money/Rates |
| `it_staff` | IT Staff | `1` | `it` | `own` | Opt | System/connector health, redacted sync error codes, read-only session diagnostics, IT & Banquet AV/Wi-Fi/scanner hardware tickets | Cannot reset auth/2FA, cannot edit DNS/webhooks/API keys, no backups, zero PII/Money/Rates |
| `it_admin_asst` | IT Admin Assistant | `0` | `it` | `department` | Opt | Draft staff onboarding/offboarding IT checklists & account requests (**Owner/IT Mgr approves**), device/QR-scanner/projector loaner logs | Cannot activate accounts, reset auth, touch API keys/DNS/webhooks, or read audit logs; zero PII/Money/Rates |

---

## 4. Database Schema and Forced RLS (`packages/db`)

Every new table carries `account_id bigint not null` and forced PostgreSQL Row Level Security matching `packages/db/src/tenant.ts`.

### A. `staff_roles`

```sql
CREATE TABLE staff_roles (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  account_id bigint NOT NULL REFERENCES accounts(id),
  code varchar(40),
  name varchar(80) NOT NULL,
  department varchar(24) NOT NULL,
  managed_departments text[] NOT NULL DEFAULT '{}',
  tier smallint NOT NULL CHECK (tier BETWEEN 0 AND 6),
  permissions text[] NOT NULL DEFAULT '{}',
  record_scope varchar(16) NOT NULL DEFAULT 'own'
    CHECK (record_scope IN ('own', 'team', 'department', 'property')),
  max_discount_pct smallint NOT NULL DEFAULT 0 CHECK (max_discount_pct BETWEEN 0 AND 100),
  max_refund_idr bigint NOT NULL DEFAULT 0 CHECK (max_refund_idr >= 0),
  can_extend_hold boolean NOT NULL DEFAULT false,
  can_approve_comp boolean NOT NULL DEFAULT false,
  requires_2fa boolean NOT NULL DEFAULT false,
  is_system boolean NOT NULL DEFAULT false,
  row_version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (account_id, code)
);
```

### B. Additions to `users`

```sql
ALTER TABLE users
  ADD COLUMN role_id bigint REFERENCES staff_roles(id),
  ADD COLUMN reports_to_user_id bigint REFERENCES users(id),
  ADD CONSTRAINT users_no_self_manager CHECK (reports_to_user_id IS NULL OR reports_to_user_id <> id);

CREATE INDEX users_account_role_idx ON users (account_id, role_id);
CREATE INDEX users_account_manager_idx ON users (account_id, reports_to_user_id);
```

Migration backfill plan:
1. Seed Preset A (`owner`, `manager`, `reservations`, `accountant`, `marketing`, `housekeeping`, `it_support`) into `staff_roles` for every existing `account_id`.
2. Backfill `users.role_id` by joining `users.account_id = staff_roles.account_id AND users.role = staff_roles.code`.
3. Set `users.role_id NOT NULL` after backfill verification. Keep `users.role` synced for system codes (`owner`, `it_support`) during transition, then remove in a follow-up migration.

### C. `approval_requests`

```sql
CREATE TABLE approval_requests (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  account_id bigint NOT NULL REFERENCES accounts(id),
  property_id bigint REFERENCES properties(id),
  request_type varchar(32) NOT NULL CHECK (request_type IN (
    'proposal_discount', 'rate_below_floor', 'hold_extension',
    'refund', 'owner_statement', 'comp', 'ooo_block',
    'api_key_sensitive_scope', 'migration_commit'
  )),
  subject_type varchar(40) NOT NULL,
  subject_id bigint NOT NULL,
  requested_by_user_id bigint NOT NULL REFERENCES users(id),
  assigned_approver_user_id bigint REFERENCES users(id),
  payload jsonb NOT NULL DEFAULT '{}',
  status varchar(16) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  decided_by_user_id bigint REFERENCES users(id),
  decision_note varchar(500),
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX approval_requests_inbox_idx
  ON approval_requests (account_id, status, assigned_approver_user_id);
```

---

## 5. Hard Security Invariants (`packages/domain/src/access.ts`)

All 9 rules below run as pure TypeScript functions with unit tests and zero database/network calls:

1. **No Privilege Escalation (`canManageStaff`):**
   - `owner` (`tier 6`) manages any user (except demoting/deactivating the last active owner).
   - Non-owner with `staff.manage` can only manage users where:
     - `actor.tier > target.tier` (strictly lower tier),
     - `actor.managedDepartments.includes(target.department)`,
     - target's `property_scope` is a subset of actor's `property_scope`,
     - target's role `permissions` are a strict subset of actor's own `permissions`.
2. **IT Department Hard Wall (`IT_FORBIDDEN_PERMISSIONS`):**
   - Domain validation rejects saving or evaluating any role with `department = 'it'` that contains `guests.*`, `folio.*`, `payments.*`, `rates.*`, `bookings.*`, `finance.*`, `banquet.pipeline.*`, `banquet.proposal.*`, `banquet.reports.*`, or `saas.billing.*`.
   - `IT Manager` cannot assign or edit `owner` roles.
3. **API Key & PMS Migration Owner Gate:**
   - Creating an API key with `guests.pii.*`, `folio.*`, `finance.*`, or `bookings.*` scopes, or committing a live PMS migration, by a non-owner creates a `pending` `approval_requests` row assigned to an active `owner`. The key stays inactive until Owner approves.
4. **Finance Maker-Checker Rule (`canDecideApproval`):**
   - When `accounts.settings.rbac.require_finance_maker_checker` is `true` and the account has more than 1 active user, `approver.userId !== request.requestedByUserId` is mandatory on `refund` and `owner_statement` approvals. Solo owners in 1-person properties remain unblocked.
5. **Housekeeping `Clean -> Inspected` Gate:**
   - When `accounts.settings.rbac.require_hk_inspection_gate` is `true`, only `housekeeping.inspect.mark` (`tier >= 2`, Housekeeping Supervisor+) transitions a room to `Inspected` (Ready for Check-In). When `false` (`villa` default), `Clean` satisfies Check-In readiness. Engineering closing an `OOO` block always transitions the room to `Dirty`, never directly to `Inspected`.
6. **Approval Chain Escalation (`resolveApprover`):**
   - Walks up `reports_to_user_id` skipping inactive users (`is_active = false`) until finding an active user whose role meets the required permission and numeric cap (`max_discount_pct`, `max_refund_idr`, `rates.floor_ceiling.manage`).
   - Falls back to an active `hod` (`tier 5`) whose `managed_departments` includes the requester's department, then to an active `owner` (`tier 6`).
7. **Reporting Cycle Guard (`wouldCreateReportingCycle`):**
   - Rejects any `reports_to_user_id` update that creates a loop (`A -> B -> A`).
8. **Mandatory 2FA (`needsSecondCode`):**
   - Required automatically when `tier >= 4` (`owner`, `hod`, `lead`), OR role holds any of: `staff.owner_recovery`, `staff.manage`, `roles.manage`, `finance.refund.approve`, `finance.owner_statement.approve`, `finance.tax_gateway.manage`, `channels.keys.manage`, `api_keys.manage`, `guests.export_bulk`, `guests.erase`.
9. **Instant Session Revocation and Audit Logging:**
   - Updating a `staff_roles` row's permissions or tier, changing a user's `role_id` or `reports_to_user_id`, or deactivating a user immediately deletes all affected `user_sessions` and writes to `activity_logs`. Every `staff.owner_recovery` action also emails the Owner.

---

## 6. API and Web Integration

- **`requireStaff(pool, permission, now)` in `apps/api/src/staff/require-staff.ts`:**
  - `readSession` joins `users` + `staff_roles` in the same query (one round trip) and populates `request.staff` with `{ userId, tier, department, managedDepartments, permissions: Set<Permission>, recordScope, propertyScope, unitScope, caps }`.
  - Existing routes keep their `requireStaff` pattern while switching from legacy 17-action map to the typed `Permission` registry.
- **Role Management Endpoints (`apps/api/src/staff/roles-routes.ts`):**
  - `GET /admin/roles` - List account roles and permission catalog.
  - `POST /admin/roles` - Create custom role (enforces `roles.manage`, permission subset, IT hard wall).
  - `PATCH /admin/roles/:id` - Update role (enforces `row_version`, revokes affected sessions, logs to `activity_logs`).
  - `POST /admin/roles/apply-preset` - Seed Profile 1 (`villa`), Profile 2 (`hotel`), or Profile 3 (`resort`) idempotently during onboarding or upgrade (inserts missing template codes only; never overwrites active roles).
- **Approval Endpoints (`apps/api/src/staff/approvals-routes.ts`):**
  - `GET /admin/approvals` - Approver's pending inbox plus requester's submitted items.
  - `POST /admin/approvals/:id/decide` - Approve or reject (enforces `canDecideApproval`, Maker-Checker, atomic state transition on target record).
- **Web UI (`apps/web`):**
  - Implements Stitch `user-management` Desktop and Mobile screens: Role Permission Matrix, Approval Caps editor, Department/Reporting Tree selector (`reports_to_user_id`), Active Sessions revocation, and Onboarding Preset picker.
  - Sidebar hides any module or submenu where the signed-in user holds zero permissions.

---

## 7. Required Verification Tests

Every change to access or money rules ships with automated tests:

| Test ID | Scenario | Expected Result |
| --- | --- | --- |
| `RBAC-01` | Cross-tenant isolation on `staff_roles` and `approval_requests` | Account A cannot read, assign, or decide Account B rows (forced RLS). |
| `RBAC-02` | Privilege escalation by `Director of Sales` (`tier 4`) trying to grant `finance.refund.approve` or create `tier 5` DoSM | `403 forbidden`. |
| `RBAC-03` | `Graphic Design Manager` calls `/admin/guests`, `/admin/finance`, `/admin/bookings` vs `/admin/rooms/:id/photos` | `403` on PII/money/bookings; `200` on media upload. |
| `RBAC-04` | `Sales Administrator` (`tier 0`) drafts proposal vs attempts to send binding quote or apply 5% discount | `200` on draft; `403` on send and discount. |
| `RBAC-05` | `Front of House` and `Call Operator` read Today/Arrivals payload | Response contains name, room, VIP, ETA only; email, WhatsApp, passport, and folio amounts omitted. |
| `RBAC-06` | `Sales Executive` (5% cap) requests 18% discount; `Sales Mgr MICE` (15% cap) skipped; `Director of Sales` (25% cap) inactive | Auto-routes to active `DoSM` (`40%` cap). |
| `RBAC-07` | `Sales Ecommerce Manager` creates promo below `units.floor_rate_idr` | Blocked from direct publish; routes `rate_below_floor` approval to `Sales Revenue Manager`. |
| `RBAC-08` | `Housekeeping Staff` attempts `Clean -> Inspected`; `Housekeeping Supervisor` marks `Inspected` | `403` for Staff; `200` for Supervisor. |
| `RBAC-09` | `Engineering Supervisor` closes `OOO` repair on unit | Unit transitions to `Dirty` (never `Inspected`), alerting Housekeeping. |
| `RBAC-10` | `Finance Supervisor` drafts refund and attempts to self-approve | `403` (Maker-Checker enforced when account has > 1 active user). |
| `RBAC-11` | `IT Manager` tries to add `guests.pii.read` to IT role or assign `owner` role; `IT Supervisor` attempts `staff.owner_recovery` | `400/403` blocked by domain hard wall. |
| `RBAC-12` | `IT Manager` creates API key with `guests.pii.read` scope | Key stored inactive; `api_key_sensitive_scope` approval routed to `Owner`. |
| `RBAC-13` | Setting `reports_to_user_id` loop (`A -> B -> A`) | `400 validationFailed`. |
| `RBAC-14` | Editing permissions on an active `staff_roles` row | All `user_sessions` for users holding that role are deleted immediately; next request returns `401`. |
| `RBAC-15` | Demoting or deactivating the last active `owner` | `409 lastOwner`. |
| `RBAC-16` | `Villa Owner (Partner)` with `unit_scope = [unitA]` queries calendar, bookings, and owner statements | Sees `unitA` calendar and own statement only; `403`/filtered on `unitB` and zero guest PII returned. |
| `RBAC-17` | Governance toggle `require_hk_inspection_gate = false` (`villa`) vs `true` (`hotel`/`resort`) | `Clean` room passes Check-In readiness when `false`; triggers uninspected warning when `true`. |
| `RBAC-18` | Upgrading account profile from `villa` to `hotel` or `resort` while staff hold active roles | Inserts missing role templates only; preserves existing assigned `role_id` rows and active sessions for untouched roles. |

---

## 8. Open Decisions Before Implementation

1. **Banquet tax and service charge:** Reuse `accounts.tax_percent` and `accounts.service_charge_percent`, or allow a separate banquet override?
2. **Over-cap discounts and below-floor rates:** Confirm Draft + "Request Approval" workflow (assumed in Section 4C) vs hard-block.
3. **Implementation order:** Build this RBAC upgrade before starting Banquets, or after Hotels Release 1 (`09-24`)?
