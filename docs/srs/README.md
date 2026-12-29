# System requirements (SRS) for Rezervate Hotels

Start with [the requirements specification](rezervate-hotels/README.md), Revision V (Revision U baseline in `srs.html` plus Revision V addenda for OPERA PMS Phase A, Department Issue Triggers, Section 35 Banquets, Section 36 Direct Marketing and Growth and Section 37 IoT and Smart Room Hub).

The files below and `booking-engine/` are earlier drafts, written before Revision U and Revision V were authored. Where they differ from `rezervate-hotels/`, `rezervate-hotels/` applies.

Read the part you need. Each requirement row has an ID, a pass check, a screen, the data and a source.

| Part |
| --- |
| [02 Rules and states](02-rules-and-states.md) |
| [03 Setup, rooms and rates](03-setup-rooms-and-rates.md) |
| [04 Search, booking pages and guest self-service](04-search-and-guest.md) |
| [05 Front desk, bills and closing](05-front-desk-and-bills.md) |
| [06 Room hold and payment](06-hold-and-payment.md) |
| [07 Housekeeping, repairs, tasks and staff messages](07-housekeeping-and-tasks.md) |
| [08 Channel sync: booking sites](08-booking-sites.md) |
| [09 Guest chat, AI and inbox](09-chat-and-ai.md) |
| [10 Guest data, reviews and reports](10-guests-reviews-reports.md) |
| [11 Guest guide, groups, offers, villa owners and tips](11-guide-groups-owners.md) |
| [12 Import from another PMS, setup and white label](12-import-and-white-label.md) |
| [13 Security, privacy and quality](13-security-and-quality.md) |
| [14 Screens](14-screens.md) |
| [15 Data](15-data.md) |
| [16 Interfaces, code layout and background jobs](16-interfaces.md) |
| [17 Trace map](17-trace-map.md) |
| [18 Open issues and decisions](18-open-issues.md) |

## Marks

| Mark | Meaning |
| --- | --- |
| HLD-03 | Requirement ID. Its test has the same ID |
| F-HLD-3 | Feature group |
| G05, S07 | Guest screen, staff screen |
| D-01 | A decision that is still open |
| Doc 03 BR-01 | Taken from the documents in `../handover/` |
| Plan | Taken from the build plan, not yet approved |
| Founder | Taken from the founder's messages |
| NEW | Added by Claude. Check it |
| FIX | Changes something that does not work in the handover documents |

## Keeping it true

- Put the requirement ID in the commit message and in the test name.
- When a requirement changes, change its row here in the same pull request.
- Parts 15 and 17 were generated from the schema document and from parts 02 to 13. Update them when tables, screens or requirement IDs change.
- Editable copy with comments: https://claude.ai/artifact/JFtbEpGcFMR2rh1bNzqC28. This folder is the copy taken on 23 December 2026.
