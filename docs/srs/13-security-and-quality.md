# Security, privacy and quality

## F-SAF-1 Logins

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| SAF-01 | Keep staff logins and guest logins fully apart. | A guest session opens no staff page. | S01, G15 · user_sessions, guest_sessions | Doc 01 SEC-01 |
| SAF-02 | Store passwords with Argon2id and end other sessions when a password changes. | Change the password. Other devices log out. | S01 · users | Doc 01 SEC-02 |
| SAF-03 | Require two-step login for owner, manager and accountant. | They cannot enter before setup. | S01 · users, auth_verification_tokens | Doc 01 SEC-03 |
| SAF-04 | Limit login tries to 5 each minute for one address and email. | Try 6 is refused. | S01 · users | Doc 01 SEC-05 |
| SAF-05 | Let an owner invite, change and remove users, and end their sessions at once. | A removed user sees the login page. | S31 · users, user_sessions | NEW |

## F-SAF-2 Roles

R means read. W means read and change.

| Area | Owner | Manager | Front desk | Housekeeping | Accountant | Marketing |
| --- | --- | --- | --- | --- | --- | --- |
| Day screen | R | R | R | none | R | R |
| Bookings and calendar | W | W | W | R without names and prices | R | none |
| Bills and payments | W | W | W | none | W | none |
| Reverse lines and refunds | W | W | none | none | W | none |
| Month lock | W | none | none | none | W | none |
| Night closing | W | W | W | none | R | none |
| Rooms and rates | W | W | R | none | R | R |
| Vouchers, extras, reviews | W | W | R | none | none | W |
| Booking sites | W | W | R | none | none | none |
| Cleaning and tasks | W | W | W | W | none | none |
| Inbox | W | W | W | none | none | R |
| AI settings | W | W | none | none | none | W |
| Reports | W | W | R | none | W | R |
| Users, keys, settings | W | none | none | none | none | none |

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| SAF-06 | Check the role on the server for every request, as in the table above. | A front desk refund request gets "Not allowed". | S31 · users | Doc 01 SEC-07 |
| SAF-07 | Limit a user to chosen hotels and rooms. | A limited user gets "Not allowed" for other rooms. | S31 · users | Doc 01 SEC-08 |

## F-SAF-3 Protection

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| SAF-08 | Separate businesses with database row rules that also apply to the table owner. The app user cannot skip them. | A direct query test passes for every table. | S35 · accounts | Doc 02 |
| SAF-09 | Find the business of a private link or webhook through a small lookup table that the row rules do not cover, holding only hashes and business numbers. | Each private link works with no login. | G09, G11, G17 · access_tokens | FIX. The database row rules would hide the token tables |
| SAF-10 | Run background jobs one business at a time with that business selected. | A job touches no other business. | S35 · accounts | FIX |
| SAF-11 | Use security headers and a fresh script key on each page. Allow framing only for the widgets. | A scan passes. | G01 · accounts | Doc 01 SEC-09 |
| SAF-12 | Block outside web requests to private network addresses. | A test address is refused. | S17 · channel_listings | Doc 01 SEC-10 |
| SAF-13 | Check file type by content, limit size and re-encode images. | A renamed program file is refused. | S13, G10 · unit_photos, online_checkins | Doc 01 SEC-12 |
| SAF-14 | Keep secrets and personal data out of logs and error reports. | A log search finds no password or card number. | S32 · activity_logs | Doc 01 SEC-13 |
| SAF-15 | Never store card numbers. DOKU handles the card page. | No card field exists in our forms or database. | G07 · payments | Doc 03 |

## F-PRV-1 Privacy

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| PRV-01 | Show a privacy notice for each hotel before the guest gives data. | The link is on G05 and in chat. | G05, G14 · properties | NEW. Data law |
| PRV-02 | Record what each guest agreed to and when. | The record shows the text version. | S22 · guests, consents | NEW |
| PRV-03 | Keep a list of outside services that receive guest data, with the country. | The owner can read it. | S30 · accounts | NEW. Data law. Decision D-08 |
| PRV-04 | Delete or hide old data after periods the hotel sets. | A job removes old chats and ID photos. | S30 · accounts | NEW |

## F-NFR-1 Speed, uptime and recovery

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| NFR-01 | Load guest pages' main content in under 2 seconds on a 4G phone, with little layout movement. | A lab test passes. | G01, G02 · unit_photos | Doc 07 NFR-03 |
| NFR-02 | Answer 95 of 100 staff actions in under 1 second with 100 rooms of sample data. | A load test passes. | S03, S05 · unit_nights | NEW |
| NFR-03 | Be available 99.5% of each month and show a status page. | Monthly report. | S35 · accounts | NEW. Decision D-09 |
| NFR-04 | Back up the database continuously from the first live booking, so at most 15 minutes of data can be lost. | A recovery test shows it. | S35 · activity_logs | Plan. Doc 07 allows 24 hours |
| NFR-05 | Restore the service on a new server within 2 hours, and test a restore every week. | The weekly test passes. | S35 · activity_logs | Doc 01 SEC-14. NEW: time |
| NFR-06 | Keep backups encrypted, outside the server, 30 daily and 12 monthly. | A backup without the key cannot be read. | S35 · activity_logs | Doc 01 SEC-14 |
| NFR-07 | Alert our team on errors, slow pages, full disk and failed jobs. | A forced error sends an alert. | S35 · activity_logs | NEW |
| NFR-08 | Run all money, booking and data separation tests on a real PostgreSQL database before each release. | The release stops on one failed test. | S35 · accounts | Doc 07 NFR-08 |
| NFR-09 | Keep a test system with invented data only. | No real guest data appears there. | S35 · accounts | Plan |
| NFR-10 | Update the live system with no more than 1 minute of stop time and a way back. | A release can be undone. | S35 · accounts | NEW |

## F-NFR-2 Browsers and phones

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| NFR-11 | Work on the last 2 versions of Chrome, Safari, Edge and Firefox, and on Android and iPhone screens from 360 pixels wide. | The main journeys pass on each. | G01 to G09, S03 · accounts | NEW |
