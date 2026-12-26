# 22 Backups, monitoring, jobs and failures

Release 1, build file 22 of 24.

## Before you start

| Item | Content |
|---|---|
| Read first | This file and `docs/build/CHECKLIST.md`. |
| Read for screens and messages | `docs/build/reference/section-25.md` |
| Read for tables | `docs/build/reference/section-25-data.md` |
| Read for requests | `docs/build/reference/section-25-requests.md` |
| Do not read | `docs/srs/rezervate-hotels/srs.html`, other build files and other reference files. |
| Make | Code and tests for the requirements of this file. |
| Done when | A person runs the test script and writes `docs/build/checks/22-operation.md` with `pass` on line 1. |

## 25.4 Backups and restore

- **25.4.1** The system must make an encrypted database backup each night at 03:15 Asia/Makassar.
- **25.4.2** The system must copy database changes to file storage at least every 15 minutes. (Open item A-67)
- **25.4.3** The system must keep 30 daily and 12 monthly backups.
- **25.4.4** The system must keep backups away from the server, and it must keep their keys away from the backups.
- **25.4.5** Each week, the system must restore the latest backup to an empty database and compare row counts and bill totals.
- **25.4.6** A restore must lose at most 15 minutes of data.
- **25.4.7** The team must be able to restore the service on a new server in 30 minutes. (Open item A-68)
- **25.4.8** After a restore, the system must ask the payment gateway and the channel service for payments and bookings that arrived after the copy time.
- **25.4.9** The team must write the restore steps and practice them each 3 months.

## 25.5 Monitoring and alerts

| Condition | Alert when |
|---|---|
| Booking page or API does not answer | 2 tests in a row fail |
| Server errors | More than 1 percent of requests fail for 5 minutes |
| Waiting jobs | The oldest job waits more than 5 minutes |
| Failed job | 3 failures in a row |
| Memory or disk | Above 80 percent |
| Certificate | Ends in less than 14 days |
| Backup | A backup or restore test fails |
| Payment messages | None for 24 hours while payment links are open |

- **25.5.1** A service outside the server must test the booking page and the API each minute.
- **25.5.2** The team must get an alert for each condition of the table. (Open item A-71)
- **25.5.3** Each alert must reach the team by email and by WhatsApp (M36).
- **25.5.4** The system must record the start, end and result of each job run.
- **25.5.5** The health address must answer within 2 seconds with the state of the database, queue, file storage and worker.
- **25.5.6** The team must get an alert when the server clock differs more than 30 seconds from a time source.
- **25.5.7** The team must set a monthly budget for server, file storage, AI, WhatsApp and email costs.
- **25.5.8** At 80 percent and at 100 percent of a budget, the team must get an alert.
- **25.5.9** Where a provider has a hard spend limit, the team must set it.
- **25.5.10** If one day costs more than 3 times a normal day, the team must get an alert. (Open item A-124)
- **25.5.11** The system must record each server fault and browser fault with time, page, version and request number.
- **25.5.12** A fault record must not hold names, contact data, link tokens or card data.
- **25.5.13** The team screen must group equal faults and show the count, first time and last time.
- **25.5.14** A new kind of fault after a release must send an alert within 10 minutes.
- **25.5.15** The system must keep fault records for 90 days.
- **25.5.16** The team must get an alert when 1 in 20 requests of a page is slow for 10 minutes. Slow means above the target of 25.6. (Open item A-125)

Screen or flow: Team screen of the service health

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Parts | Each part with its state. | 25.5.5 |
| 2 | Backups | Last backup, change copy and restore test. | 25.4.5 |
| 3 | Failed jobs | Job, due time and error. | 25.7.5 |
| 4 | Run again | Starts one more run of the job. | 25.7.5 |
| 5 | Level | Level of the failure. | 25.8.1 |
| 6 | Send | Sends M37 and shows the notice to staff. | 25.8.2 |
| 7 | End notice | Removes the notice and tells the hotels. | 25.8.4 |

## 25.6 Speed and capacity

| Measure | Target |
|---|---|
| Room search answer | 95 of 100 in less than 150 ms with warm data, and in less than 300 ms under the load of 3.12 |
| Database step of a room hold | Less than 15 ms |
| Main content of the booking page on a 4G phone | Less than 2.0 seconds |
| First answer of the chat assistant | 95 of 100 in less than 4 seconds |
| Data on a staff screen | 95 of 100 in less than 2 seconds |
| Service available in each month | 99.5 percent or more |

- **25.6.1** The system must meet the targets of the table. (Open item A-71)
- **25.6.2** Before launch, a load test must run 100 searches at the same time and 50 holds for the same room. (Open item A-69)

## 25.7 Timed jobs

The table lists each timed job of all sections. Jobs with a hotel time use the time zone of each hotel.

| Section | Job | Frequency | Work |
|---|---|---|---|
| 3 | Release rooms | Every 60 seconds | Sets each expired room hold to expired, deletes its night rows, returns the voucher use and closes its payment links. It does not release a booking whose payment is already paid. |
| 3 | Payment status | 5 minutes, 30 minutes and 6 hours after a link ends | Asks the payment gateway for the status. A paid result runs the same work as a payment message. |
| 3 | Payment reminder | Every 60 seconds | Sends M02 one time for a room hold that is more than 3 minutes old and not paid. |
| 3 | Old data | Each day at 03:00 hotel time | Deletes request keys after 24 hours, search records after 24 months and saved cart links after 7 days. |
| 4 | Balance reminder | Each hour | Sends M15 for parts due today or in 3 days, when the hotel time is 09:00. It records the time, so that one part gets each reminder one time. |
| 4 | Overdue balance | Each day at 10:00 hotel time | Makes 1 staff alert for each open part with a due date before today. |
| 5 | Registration card | After each check-in | Makes the PDF, saves it in private storage and records its key. |
| 5 | Check-in invitation | Each day at 09:00 hotel time | Sends M16 for confirmed bookings with arrival in 3 days and no check-in. |
| 5 | Delete ID data | Each day at 03:00 hotel time | Deletes ID photos and ID numbers that are past their limit or belong to a cancelled booking, and records the time. |
| 7 | Exchange rates | Each day at 05:00 in Asia/Makassar | Reads rates for rupiah. A failure keeps the earlier rate. |
| 8 | Money check | Each day at 04:00 hotel time | Makes an alert when money and room records do not agree. Examples are a payment without a bill line and a confirmed booking without night rows. |
| 11 | Day closing check | Each day at 12:00 hotel time | Alerts the manager if the previous business date is not closed. |
| 12 | Cleaning list | Each day at 05:30 hotel time | Makes the departure, stay and arrival tasks of the day. |
| 13 | Send changes | Each minute, and at once after a change | Sends queued dates within the limits. |
| 13 | Ask for bookings | Each 5 minutes | Asks for unconfirmed bookings. |
| 13 | Google state | Each day at 06:00 hotel time | Reads the state of each hotel with Google hotel search from the channel service. |
| 13 | Read calendar links | Each 15 minutes | Reads each link and compares the dates. |
| 13 | Full send | Each night at 02:00 hotel time | Sends a full set for each hotel that had a failed send that day. |
| 14 | Follow-up | Each 5 minutes | Sends the follow-up of 14.7. |
| 14 | Waiting guest | Each minute | Sends the wait notice of 14.8. |
| 14 | Old conversations | Each day at 03:00 hotel time | Deletes conversations with no booking that are older than 12 months. |
| 15 | Loyalty levels | Each day at 04:00 hotel time | Sets the level of each guest, and makes and stops personal vouchers. |
| 15 | Duplicate search | Each day at 03:45 hotel time | Lists pairs, and joins the records with the same ID number and names that agree. |
| 15 | Data request alert | Each hour | Alerts the manager 24 hours before the due time of an open request. |
| 15 | Old guest records | Each day at 03:30 hotel time | Removes personal data after the number of months that the hotel set. |
| 16 | Review request | Each day at 11:00 hotel time | Sends M27 for the stays that ended the day before. |
| 16 | Booking site reviews | Each hour | Reads new reviews from the channel service. |
| 16 | Google reviews | Each day at 04:30 hotel time | Reads new and changed Google reviews. |
| 16 | Old Google text | Each day at 05:00 hotel time | Deletes names and texts that are due. |
| 17 | Save future bookings | Each day at 02:00 hotel time | Saves nights and revenue of the next 365 days. |
| 17 | Old nearby prices | Each day at 05:30 hotel time | Deletes nearby prices 400 days after their night. |
| 17 | Daily summary | Each day at 07:00 hotel time | Sends M29 to each owner who did not turn it off. |
| 18 | Release warning | Each day at 09:00 hotel time | Alerts staff about groups with a release date in 7 days. |
| 18 | Release | Each day at 00:10 hotel time | Opens held rooms without a name on the release date. |
| 18 | Offer end | Each day at 00:10 hotel time | Marks offers after their end date as not valid. |
| 21 | Import | After the user presses "Import" | Imports the rows in groups of 500 and saves progress. |
| 21 | Old files | Each day at 03:45 hotel time | Deletes files of imports that are older than 30 days. |
| 22 | Access end | Each 5 minutes | Ends support access after 24 hours. |
| 22 | Closed accounts | Each day at 04:00 | Deletes data of accounts that closed 30 days ago. |
| 22 | Old copy files | Each day at 04:15 | Deletes account copy files older than 7 days. |
| 22 | Health alert | Each 5 minutes | Alerts the team about failed backups and jobs. |
| 23 | Send queue | Each 10 seconds | Sends queued messages and retries. |
| 23 | Stay messages | Each 5 minutes | Queues M25, M26 and M27 when due. |
| 23 | Automatic offers | Each day at 10:00 hotel time | Queues the offers that are due that day. |
| 23 | Old records | Each day at 03:00 hotel time | Deletes message records older than 24 months. |
| 24 | Old server logs | Each day at 03:45 | Deletes server logs older than 30 days. |
| 24 | Retention test | Each day at 05:15 | Counts data that is older than its limit and alerts the team. |
| 25 | Database backup | Each day at 03:15 Asia/Makassar | Makes the encrypted backup and removes old copies. |
| 25 | Change copy | Each 15 minutes at the latest | Copies database changes to file storage. |
| 25 | Restore test | Each Sunday at 04:00 Asia/Makassar | Restores the latest backup and compares it. |
| 25 | Outside test | Each minute | Tests the booking page and the API from outside. |
| 27 | Web address check | Each 10 minutes | Checks records and certificates of own addresses. |
| 28 | Invoice reminders | Each day at 10:00 hotel time | Sends M40 for late invoices. |
| 29 | Old history | Each day at 04:45 | Deletes history records older than 24 months. |
| 29 | Data removal in history | Each day at 04:50 | Replaces the personal data of removed guests in history records. |
| 30 | Day list email | Each day at 06:00 hotel time | Sends M41 for hotels that turned it on. |
| 31 | Late faults | Each 15 minutes | Alerts the manager about reports past their time. |
| 31 | Planned work | Each day at 05:45 hotel time | Makes the reports of plans that are due in 7 days. |
| 31 | Old lost items | Each day at 04:50 | Deletes records of items closed more than 12 months ago. |
| 32 | Weekly summary | Each Monday at 07:00 hotel time | Makes and sends the summaries. |
| 32 | Old summaries | Each day at 04:55 | Deletes summaries older than 24 months. |
| 33 | Door codes | Each 5 minutes | Makes codes for arrivals and removes codes after departures. |

- **25.7.1** A job must not run twice at the same time.
- **25.7.2** A job that did not run during a stop must run when the service is back.
- **25.7.3** A job that runs a second time must not send or charge a second time.
- **25.7.4** A failed job must run again up to 4 times with a longer wait each time, and then stay failed.
- **25.7.5** The team must see each failed job with its error and must be able to start it again.

## 25.8 Failures of the service

| Level | Example | Team starts work | Hotels told |
|---|---|---|---|
| 1 | Guests cannot book or pay | Within 15 minutes, at every hour | At once |
| 2 | Staff work or messages fail | Within 1 hour | Within 1 hour |
| 3 | A small fault, and the work has a different way | On the next working day | In the release note |

- **25.8.1** The team must start work on a failure within the time of the table. (Open item A-70)
- **25.8.2** The team must tell hotel owners about a level 1 failure by email and WhatsApp (M37).
- **25.8.3** After a level 1 failure, the team must write within 5 working days what happened, the cause and the correction.
- **25.8.4** While a level 1 or level 2 notice is open, each staff screen must show it with the time of the next update.

Screen or flow: Staff screen during a failure

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Notice | What fails, since when and what staff can do. | 25.8.4 |
| 2 | Level and next update | Level of 25.8 and the next time. | 25.8.4 |
| 3 | Screen below | Staff work continues where it can. | 25.9.1 |

## 25.9 When one part is down

| Part down | Guests see | Staff see | The system does |
|---|---|---|---|
| Database | The service is busy. Try again in a minute. | The same message | Changes nothing and alerts the team |
| Queue and cache | Search and booking work | Messages wait | Keeps each task in the database |
| Worker | Search and booking work | Messages wait | Runs late jobs when the worker is back |
| Chat desk | The chat button shows the contacts of the hotel | A notice that the chat desk is down | Alerts the team |
| File storage | Photos do not show. ID upload asks to try later. | Files do not open | Keeps all booking data |
| Payment gateway | The payment page is not available message of 3.7 | Staff cannot make payment links | Keeps the room hold |
| Channel service | No change | Notice on the booking site screen | Tries again and alerts |
| Email service | The confirmation shows on the page | The message waits | Tries again, and uses WhatsApp when permitted |
| Meta (WhatsApp) | Gets email | The message shows the change to email | Tries again |
| AI model provider | A person will answer | The chat comes to the inbox | Hands the chat over |

- **25.9.1** When one part is down, the system must act as the table shows.
- **25.9.2** The system must record each message and task in the database before it puts it in the queue.
- **25.9.3** After a stop of the queue, the worker must put each waiting task of the database in the queue again, one time.

## 25.10 Access to the server

- **25.10.1** Only the front proxy must be reachable from the internet. The database, queue and chat desk must have no public address.
- **25.10.2** Only named team members, each with their own key and a second factor, must have access to the server.
- **25.10.3** The system must record each sign in to the server.
- **25.10.4** The team must install a critical security update within 7 days after it is available. (Open item A-96)

## Test script

A second person runs each test by hand and marks the result. The next build file starts when all tests pass.

### T-438

- Set up: 40 days of backups
- Do: Look at the storage and run the weekly job
- Expect: 30 daily and 12 monthly copies, encrypted and away from the server. The restore test passes.
- Requirements: 25.4.1, 25.4.2, 25.4.3, 25.4.4, 25.4.5
- [ ] Pass
- [ ] Fail, because:

### T-439

- Set up: A lost server at 14:00 with a payment at 13:55
- Do: Restore on a new server
- Expect: Up within 30 minutes, at most 15 minutes lost. The payment returns from the payment gateway. The steps are written.
- Requirements: 25.4.6, 25.4.7, 25.4.8, 25.4.9
- [ ] Pass
- [ ] Fail, because:

### T-440

- Set up: Stop the API and fill the disk
- Do: Wait
- Expect: Both alerts arrive by email and WhatsApp. Job runs have records.
- Requirements: 25.5.1, 25.5.2, 25.5.3, 25.5.4
- [ ] Pass
- [ ] Fail, because:

### T-441

- Set up: The load test
- Do: Run it
- Expect: All targets pass. Exactly 1 of the 50 holds wins.
- Requirements: 25.6.1, 25.6.2
- [ ] Pass
- [ ] Fail, because:

### T-442

- Set up: The server is off from 10:55 to 11:05
- Do: Start it
- Expect: The review requests of 11:00 go once. No job runs twice.
- Requirements: 25.7.1, 25.7.2, 25.7.3
- [ ] Pass
- [ ] Fail, because:

### T-443

- Set up: A level 1 failure in the night
- Do: Run the drill
- Expect: Work starts within 15 minutes. Owners get M37. A report exists within 5 days.
- Requirements: 25.8.1, 25.8.2, 25.8.3
- [ ] Pass
- [ ] Fail, because:

### T-444

- Set up: A release and a server clock set 40 seconds wrong
- Do: Release, call the health address, wait
- Expect: The release has a record. The answer comes within 2 seconds with each part. An alert arrives.
- Requirements: 25.5.5, 25.5.6
- [ ] Pass
- [ ] Fail, because:

### T-445

- Set up: A job with a calendar link that fails
- Do: Wait for the retries, then press Run again
- Expect: 4 retries with longer waits, then failed. The team sees the error. The new run has its own record.
- Requirements: 25.7.4, 25.7.5
- [ ] Pass
- [ ] Fail, because:

### T-446

- Set up: Stop each part one at a time, with a level 2 notice open
- Do: Use the booking page and the staff screens
- Expect: Each part behaves as the table of 25.9 shows. Staff see the notice until the team ends it.
- Requirements: 25.8.4, 25.9.1
- [ ] Pass
- [ ] Fail, because:

### T-447

- Set up: 20 messages wait and Redis stops
- Do: Start Redis again
- Expect: All 20 messages go one time each.
- Requirements: 25.9.2, 25.9.3
- [ ] Pass
- [ ] Fail, because:

### T-448

- Set up: The live server
- Do: Scan it from outside, sign in without a key, read the update record
- Expect: Only the web ports answer. The sign in fails. Each sign in has a record. No critical update is older than 7 days.
- Requirements: 25.10.1, 25.10.2, 25.10.3, 25.10.4
- [ ] Pass
- [ ] Fail, because:

### T-449

- Set up: An AI budget of 100 with a hard limit
- Do: Record costs of 80, then 100, then 1 very high day
- Expect: Alerts arrive at 80 and at 100, and for the high day. The provider limit is set.
- Requirements: 25.5.7, 25.5.8, 25.5.9, 25.5.10
- [ ] Pass
- [ ] Fail, because:

### T-450

- Set up: A release with a fault on the cart page
- Do: Open the page 50 times with a name in the form
- Expect: 1 group shows 50 with no name. An alert arrives within 10 minutes. Old records go after 90 days.
- Requirements: 25.5.11, 25.5.12, 25.5.13, 25.5.14, 25.5.15
- [ ] Pass
- [ ] Fail, because:

### T-451

- Set up: A delay on the room search
- Do: Run searches for 15 minutes
- Expect: 1 alert names the room search.
- Requirements: 25.5.16
- [ ] Pass
- [ ] Fail, because:
