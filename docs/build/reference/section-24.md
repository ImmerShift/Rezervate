# Section 24 Data safety: screens, messages, errors and timed jobs

Build only what the requirements of your build file need. Some rows belong to a later release.

This section gives the rules that keep the data of hotels and guests safe. This document treats the hotel as the controller of guest data and Rezervate as its processor, as [UU 27/2022](https://www.abnrlaw.com/lib/files/IND-ENG-UU%2027-2022%20Pelindungan%20Data%20Pribadi%20%28ABNR%29.pdf) uses these words. [Government Regulation 33 of 2026](https://ddslaw.id/pp-33-tahun-2026-pelindungan-data-pribadi/) gives detail rules and applies from 16 January 2027. Legal advice is necessary for both.

Sign in and permissions are in section 26. Requests of a guest about own data are in 15.8.

## 24.12 Data

The tables terms_acceptances and security_incidents are new. The table security_incidents belongs to the Rezervate team and has no hotel column.

## 24.13 Interfaces

#### Timed jobs

| Job | Frequency | Work |
|---|---|---|
| Old server logs | Each day at 03:45 | Deletes server logs older than 30 days. |
| Retention test | Each day at 05:15 | Counts data that is older than its limit and alerts the team. |

#### Messages

| Message | Sent when | Receiver | Content |
|---|---|---|---|
| M35 Data failure notice | The team records a failure that affects a hotel | Hotel owner | Data, time, way it happened, actions and contact. |

## 24.14 Error messages

| Code | Condition | Message shown | System action |
|---|---|---|---|
| TERMS_NOT_ACCEPTED | Open online booking before the terms are accepted | Accept the data terms first. | Booking stays closed. |
| LINK_ENDED | A private file link after 5 minutes | This link ended. Open the file again. | Nothing sent. |
| REQUEST_REFUSED | A change request from a different origin or a wrong signature | Refused. | Nothing changed, team log entry. |
| FILE_DELETED | A file that a deletion job removed | The system deleted this file on {date}. | Nothing sent. |
| VALUE_UNREADABLE | No key opens an encrypted value | The system cannot read this value. | Team alert. |

## 24.15 Tests

The example has 2 hotel accounts, A and B.
