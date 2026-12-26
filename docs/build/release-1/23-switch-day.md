# 23 Load future bookings and switch from the old engine

Release 1, build file 23 of 24.

## Before you start

| Item | Content |
|---|---|
| Read first | This file and `docs/build/CHECKLIST.md`. |
| Read for screens and messages | `docs/build/reference/section-21.md`, `docs/build/reference/section-34.md` |
| Read for tables | `docs/build/reference/section-21-data.md` |
| Read for requests | `docs/build/reference/section-21-requests.md` |
| Do not read | `docs/srs/rezervate-hotels/srs.html`, other build files and other reference files. |
| Make | Code and tests for the requirements of this file. |
| Done when | A person runs the test script and writes `docs/build/checks/23-switch-day.md` with `pass` on line 1. |

## 21.1 What the import takes

- **21.1.3** Only the hotel owner must be able to import.
- **21.1.4** If a column holds payment card numbers, the system must refuse the file and delete it.

Screen or flow: Upload a file to import

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Source | The system that made the file. | 21.1.5 |
| 2 | What the file holds | Rooms, guests or bookings. | 21.1.1 |
| 3 | File area | CSV or Excel, up to 20 MB. | 21.1.2 |
| 4 | Upload | Owner only. | 21.1.3 |
| 5 | Past imports | State and date. | 21.3.9 |
| 6 | Undo | For 7 days. | 21.4.2 |

## 21.2 Match and check

- **21.2.6** The system must examine each row and list each error with its row number and reason.
- **21.2.7** Before the import, the user must see the number of new, joined, skipped and failed rows.
- **21.2.8** No data must change before the user presses "Import".

Screen or flow: Match columns and choose the date format

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Columns | File column, first value and system field. | 21.2.1 |
| 2 | First rows | The first 10 rows of the file. | 21.1.6 |
| 3 | Date format | The owner chooses it. | 21.2.3 |
| 4 | Dates as read | The first 5 dates. | 21.2.3 |
| 5 | Examine the file | Examines each row. Changes nothing. | 21.2.6 |
| 6 | Note | Country code of the hotel. | 21.2.5 |

Screen or flow: Import page with the check result

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | File and kind | Uploaded file and what it holds. | 21.1.1 |
| 2 | Column matching | File column beside system field. | 21.2.1 |
| 3 | Result counts | New, joined, skipped and failed rows. | 21.2.7 |
| 4 | Errors | Row, column and reason. | 21.2.6 |
| 5 | Save failed rows | File with the failed rows. | 21.4.1 |
| 6 | Import button | Starts the import. | 21.2.8 |

## 21.3 Import rules

- **21.3.3** A future booking must take its room nights.
- **21.3.4** If a future booking needs a taken night, the system must not import it, and must list it.
- **21.3.6** Imported payments must carry the category "imported_payment" and must not count in cash or day closing.
- **21.3.7** The import must not send a message to guests.

## 34.7 Switch from the old booking engine

- **34.7.1** The owner must be able to load future bookings from a CSV file that follows the Rezervate template.
- **34.7.2** The team must make 1 real booking and refund it before the hotel changes its booking link.
- **34.7.3** The hotel must keep its old booking engine ready for 14 days after the change. (Open item A-129)
- **34.7.4** To go back, the owner must close online booking and put the old booking link on the website.

## Test script

A second person runs each test by hand and marks the result. The next build file starts when all tests pass.

### T-386

- Set up: The example file, a 30 MB file and a file with card numbers
- Do: Upload as manager, then as hotel owner
- Expect: Manager refused. Big file and card file refused. Power Pro and Opera matching loads.
- Requirements: 21.1.3, 21.1.4
- [ ] Pass
- [ ] Fail, because:

### T-387

- Set up: 2 rows with a wrong date
- Do: Match columns and check
- Expect: Suggestions show. 2 errors with row numbers. Counts show. Nothing changes yet. The next file reuses the matching.
- Requirements: 21.2.6, 21.2.7, 21.2.8
- [ ] Pass
- [ ] Fail, because:

### T-388

- Set up: A booking for a taken night
- Do: Import
- Expect: Rooms and guests first. The clash is listed, not imported. Past revenue shows in last year's report.
- Requirements: 21.3.3, 21.3.4
- [ ] Pass
- [ ] Fail, because:

### T-389

- Set up: The example with payments and no consent
- Do: Import twice
- Expect: Cash totals do not change. No message goes. No consent. Each record shows its source. No duplicates.
- Requirements: 21.3.6, 21.3.7
- [ ] Pass
- [ ] Fail, because:

### T-535

- Set up: A hotel with 20 future bookings in the old engine
- Do: Load the template, make 1 test booking and refund it, then go back 1 time
- Expect: The 20 bookings take their nights. The refund shows in the records. The old link works again.
- Requirements: 34.7.1, 34.7.2, 34.7.3, 34.7.4
- [ ] Pass
- [ ] Fail, because:
