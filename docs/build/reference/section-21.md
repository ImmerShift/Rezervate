# Section 21 Data import from other systems: screens, messages, errors and timed jobs

Build only what the requirements of your build file need. Some rows belong to a later release.

A hotel that moves to Rezervate must bring its rooms, guests and bookings. This section covers the import from CSV and Excel files that other systems save.

## 21.4 Errors and undo

Screen or flow: Import finished

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Result | New, joined, skipped and failed rows. | 21.2.7 |
| 2 | Note | No message and no consent. | 21.3.7 |
| 3 | Save failed rows | To fix and import again. | 21.4.1 |
| 4 | Undo import | For 7 days. | 21.4.2 |
| 5 | Note | Changed records stay. | 21.4.3 |

## 21.5 Data

The tables import_jobs and import_rows are new.

| New column | Meaning |
|---|---|
| reservations.import_job_id | Import that made the booking. |
| guests.import_job_id | Import that made the guest record. |

## 21.6 Interfaces

#### Timed jobs

| Job | Frequency | Work |
|---|---|---|
| Import | After the user presses "Import" | Imports the rows in groups of 500 and saves progress. |
| Old files | Each day at 03:45 hotel time | Deletes files of imports that are older than 30 days. |

## 21.7 Error messages

| Code | Condition | Message shown | System action |
|---|---|---|---|
| FILE_NOT_VALID | Not a CSV or Excel file, or above 20 MB | Upload a CSV or Excel file up to 20 MB. | No import. |
| CARD_DATA_FOUND | A column holds card numbers | Remove card numbers from the file, then upload again. | File deleted. |
| UNDO_TOO_LATE_IMPORT | Undo after 7 days | This import is older than 7 days. | No change. |

## 21.8 Tests

The example file holds 3 rooms, 50 guests, 20 future bookings and 40 past stays from another system.
