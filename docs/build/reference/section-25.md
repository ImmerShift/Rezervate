# Section 25 Servers and operation: screens, messages, errors and timed jobs

Build only what the requirements of your build file need. Some rows belong to a later release.

This section covers the server parts, releases, backups, monitoring, speed, timed jobs and failures of the service. The plan for the start is 1 server in Singapore.

## 25.11 Data

The tables job_runs and service_notices are new and belong to the Rezervate team.

## 25.12 Interfaces

#### Timed jobs

| Job | Frequency | Work |
|---|---|---|
| Database backup | Each day at 03:15 Asia/Makassar | Makes the encrypted backup and removes old copies. |
| Change copy | Each 15 minutes at the latest | Copies database changes to file storage. |
| Restore test | Each Sunday at 04:00 Asia/Makassar | Restores the latest backup and compares it. |
| Outside test | Each minute | Tests the booking page and the API from outside. |

#### Messages

| Message | Sent when | Receiver | Content |
|---|---|---|---|
| M36 System alert | A condition of 25.5 is true | Rezervate team | Condition, value, time and part. |
| M37 Service failure | A level 1 failure starts or ends | Hotel owner | What fails, since when, what staff can do and the next update time. |

## 25.13 Error messages

| Code | Condition | Message shown | System action |
|---|---|---|---|
| SERVICE_BUSY | A part is down or full | The service is busy. Try again in a minute. | No change, team log entry. |
