# Rezervate Hotels software requirements specification

Revision V, 29 December 2026. Active specification. Release 1 code is implemented through Build 08 plus Revision V Phase A (`0020_opera_pms_foundation.sql`), Department Issue Triggers (`0021_department_issue_triggers.sql`) and IoT Smart Room Hub Foundation (`0022_iot_smart_room_hub.sql`).

## Specification documents

| File | Content | Status |
| --- | --- | --- |
| `srs-revision-v.html` | Complete shareable single-file Revision V HTML (Sections 1 to 37 and Appendix A, rebuilt via `node scripts/build-srs-html.mjs`). | Active Shareable |
| `srs.html` | Sections 1 to 34 and Appendix A (Revision U baseline). Open it in a browser. | Baseline |
| [revision-v-opera-foundation.md](revision-v-opera-foundation.md) | Revision V Phase A OPERA PMS foundation hooks (`IMP-1.2` to `IMP-5.11`) and Department Issue Notification Triggers (`IMP-6.5`). | Implemented (`0020`, `0021`) |
| [revision-v-banquet-management.md](revision-v-banquet-management.md) | Revision V Section 35: Banquet and Event Management (`35.1` to `35.9`, tests `BNQ-01` to `BNQ-20`). | Proposed (`0014`) |
| [revision-v-direct-marketing-and-growth.md](revision-v-direct-marketing-and-growth.md) | Revision V Section 36: Direct Marketing, Conversion, Metasearch, B2B/GDS and Indonesia Compliance (`36.1` to `36.11`, tests `DMG-01` to `DMG-24`). | Proposed (`0015`) |
| [revision-v-iot-and-smart-room.md](revision-v-iot-and-smart-room.md) | Revision V Section 37: IoT, Smart Access, GRMS, Room Sensors and FIAS Edge Bridge (`37.1` to `37.7`, tests `IOT-01` to `IOT-16`). | Implemented Foundation (`0022`, `0016`) |

Related architecture decisions that supersede earlier Revision U details when approved:
- [0012-hospitality-rbac.md](../../decisions/0012-hospitality-rbac.md) - Multi-tier hospitality RBAC (`villa`, `hotel`, `resort` profiles and `approval_requests`).
- [0013-multi-property-and-monthly-rentals.md](../../decisions/0013-multi-property-and-monthly-rentals.md) - Multi-property portfolios, monthly long-stay billing, refundable security deposits and utilities.
- [0014-banquet-management-system.md](../../decisions/0014-banquet-management-system.md) - OPERA 26.5 Banquet Management exploration and schema blueprint.
- [0015-direct-marketing-and-growth-suite.md](../../decisions/0015-direct-marketing-and-growth-suite.md) - Direct Marketing, Conversion, Metasearch, B2B/GDS and Indonesia Compliance blueprint.
- [0016-iot-and-smart-room-hub.md](../../decisions/0016-iot-and-smart-room-hub.md) - Two-lane IoT and Smart Room Hub (Cloud APIs + FIAS Edge Bridge) architecture and foundation.

## Revision U baseline SQL reference files

The SQL files below capture the Revision U schema draft (live production migrations live in `packages/db/migrations/0001` to `0022`).

| Order | File | Content |
| --- | --- | --- |
| 1 | `sections-3-to-8-new-tables.sql` | New tables and columns of sections 3 to 8 and 26. |
| 2 | `section-3-new-tables.sql` | Booking steps and saved carts (open items A-04 and A-06). |
| 3 | `sections-11-12-new-tables.sql` | Bills, cash shifts, day closing and cleaning. |
| 4 | `sections-13-23-new-columns.sql` | Booking sites, chat and messages. |
| 5 | `sections-15-17-new-tables.sql` | Guest records, reviews and reports. Also the stored Google permission (16.3) and the fields that find duplicate guests (15.6). |
| 6 | `sections-18-22-new-tables.sql` | Groups, room owners, guest guide, data import and platform. Also the new states of offers, orders and support access. |
| 7 | `sections-24-25-new-tables.sql` | Data safety, servers and operation. |
| 8 | `sections-27-33-new-tables.sql` | Booking box, accounting, history, offline desk, maintenance, AI summaries and connections. |
| 9 | `revision-k-new-columns.sql` | 1 column from the consistency check (16.1). |
| 10 | `revision-p-new-columns.sql` | Consent for offers, contact details and offers by email (15.9, 23.7). |
| 11 | `revision-q-new-tables.sql` | Saved guest groups, loyalty levels, automatic offers, Google hotel search, Xendit, staff phone alerts, nearby hotel prices, more languages and review files. |
| 12 | `revision-r-new-tables.sql` | Linked rooms, fault records, budgets, assistant tests and the front desk discount limit. |
| 13 | `revision-s-new-tables.sql` | The payment gateway that each hotel chooses, guest texts and support tickets. It removes the fields of the earlier 2 fixed gateways. |

Section 34 in `srs.html` marks each baseline requirement as Release 1, later or parked. The build files of Release 1 are in [`../../build/`](../../build/README.md).

Table 2.4 in `srs.html` lists Sections 1 to 34. Sections 35, 36 and 37 are maintained in the Revision V Markdown addenda linked above. Appendix A lists open decisions not yet approved.

## How to change a section

Each rule has a number, one action and one meaning, so that a developer can build it and a tester can test it. Use plain headings, the word "must" and no story. Each requirement needs at least one test. The language rules are in github.com/AminBlg/SimpleEnglish and ASD-STE100.
