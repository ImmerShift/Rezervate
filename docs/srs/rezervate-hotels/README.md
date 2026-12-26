# Rezervate Hotels software requirements specification

Revision T, 26 December 2026. Draft. Not approved. No code exists.

| File | Content |
| --- | --- |
| `srs.html` | Sections 1 to 34 and Appendix A. Open it in a browser. |

The SQL files run after the base schema (document 02 of the founder), in this order.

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

All 13 files were applied without error on PostgreSQL 16. The test database did not have the `vector` extension, so the table `ai_knowledge_chunks` of the base schema was not made.

Section 34 marks each requirement as Release 1, later or parked. The build files of Release 1 are in [`../../build/`](../../build/README.md). They come from the same source as `srs.html`, so change the two together.

Table 2.4 in the document lists all sections. Appendix A lists the decisions that are not approved.

## How to change a section

Each rule has a number, one action and one meaning, so that a developer can build it and a tester can test it. Use plain headings, the word "must" and no story. Each requirement needs at least one test. The language rules are in github.com/AminBlg/SimpleEnglish and ASD-STE100.
