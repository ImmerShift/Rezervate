# Section 29 History of changes: screens, messages, errors and timed jobs

Build only what the requirements of your build file need. Some rows belong to a later release.

A hotel must be able to see who changed what, and when. Several sections already record single actions. This section gives the common rules.

## 29.3 The History screen

Screen or flow: History screen

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Filters | Date, person, group and booking. | 29.3.1 |
| 2 | Sentence | Who did what, and when. | 29.3.4 |
| 3 | Values | Old value and new value. | 29.1.2 |
| 4 | Download | CSV file of the list. | 29.3.12 |
| 5 | Newest first | The newest record is at the top. | 29.3.7 |

Screen or flow: One record in detail

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Sentence | The same words as in the list. | 29.3.4 |
| 2 | Who and when | Person, kind of actor, date and time. | 29.1.3 |
| 3 | Changed fields | Field, old value and new value. | 29.3.11 |
| 4 | Secret field | Says that it changed. No value. | 29.1.4 |
| 5 | Record and address | What the change is about, and the internet address. | 29.1.1 |

Screen or flow: History of one booking

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | History tab | On the booking page. | 29.3.3 |
| 2 | Sentences | Newest first. | 29.3.7 |
| 3 | Former names | A person who no longer works there. | 29.3.10 |

## 29.5 Data

The table activity_logs is in the base schema. The columns property_id and reservation_id are new. The old and new values are in the column metadata_redacted.

## 29.6 Interfaces

#### Timed jobs

| Job | Frequency | Work |
|---|---|---|
| Old history | Each day at 04:45 | Deletes history records older than 24 months. |
| Data removal in history | Each day at 04:50 | Replaces the personal data of removed guests in history records. |

## 29.7 Error messages

| Code | Condition | Message shown to staff | System action |
|---|---|---|---|
| HISTORY_TOO_LARGE | A download of more than 12 months | Select at most 12 months. | No file. |
