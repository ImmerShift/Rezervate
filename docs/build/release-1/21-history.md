# 21 History records and nightly figures

Release 1, build file 21 of 24.

## Before you start

| Item | Content |
|---|---|
| Read first | This file and `docs/build/CHECKLIST.md`. |
| Read for screens and messages | `docs/build/reference/section-17.md`, `docs/build/reference/section-29.md` |
| Read for tables | `docs/build/reference/section-17-data.md`, `docs/build/reference/section-29-data.md` |
| Read for requests | `docs/build/reference/section-17-requests.md`, `docs/build/reference/section-29-requests.md` |
| Do not read | `docs/srs/rezervate-hotels/srs.html`, other build files and other reference files. |
| Make | Code and tests for the requirements of this file. |
| Done when | A person runs the test script and writes `docs/build/checks/21-history.md` with `pass` on line 1. |

## 29.1 What the system records

| Group | Examples |
|---|---|
| Bookings | New, changed, cancelled, check-in, check-out, room change |
| Money | Payments, refunds, bill lines, removed tax, cash shifts, day closing, month lock, invoices |
| Setup | Prices, closed dates, rate plans, rooms, settings, payment keys |
| People | Sign ins, failed sign ins, staff accounts, permissions |
| Data | Views of ID data, exports, data requests, removals |
| Rezervate team | Support access and each change in a hotel account |

- **29.1.1** The system must record each action of the table with person, time, kind, record and internet address.
- **29.1.2** For a change, the record must keep the old value and the new value of each changed field.
- **29.1.3** The record must show if a staff member, a guest, the system, the assistant or the Rezervate team did the action.
- **29.1.4** A record must not contain passwords, keys, ID numbers or card data, and must show only that such a field changed.
- **29.1.5** The system must save the record in the same database transaction as the change.
- **29.1.6** Each record of one hotel must hold the hotel, and each record about a booking must hold the booking.
- **29.1.7** A change of many nights or rooms in one action must make one record with the rooms, the dates and the count.
- **29.1.8** That record must keep the old value of each night that changed.
- **29.1.9** A refused action must make no change record. A failed sign in must make a record.

## 29.2 Protection of the history

- **29.2.1** No user of a hotel or of the Rezervate team must be able to change or delete a history record.
- **29.2.2** The database account of the application must not have the right to change or delete history records.
- **29.2.3** A separate job must delete history records that are older than 24 months. (Open item A-79)
- **29.2.4** Bills, payments and receipts must keep their own records for 10 years (24.7).
- **29.2.5** When the system removes the personal data of a guest, a separate job must replace that data in history records with "removed". (Open item A-97)

## 29.4 Speed and security

- **29.4.1** With 500,000 records, 95 of 100 History screens must show in less than 2 seconds. (Open item A-71)
- **29.4.2** A person must be able to use the filters and open a record with only a keyboard.

## 17.2 Dates and saved figures

- **17.2.5** Each night, the system must save the future bookings of the next 365 days.

## Test script

A second person runs each test by hand and marks the result. The next build file starts when all tests pass.

### T-349

- Set up: Saved figures of 7 days, then 3 new bookings
- Do: Open future bookings
- Expect: Change shows 3 bookings and their nights.
- Requirements: 17.2.5
- [ ] Pass
- [ ] Fail, because:

### T-493

- Set up: A price change, a key change and a refused change
- Do: Look at the records
- Expect: Old and new price show. The key shows only as changed. A change that fails leaves no record.
- Requirements: 29.1.1, 29.1.2, 29.1.3, 29.1.4, 29.1.5
- [ ] Pass
- [ ] Fail, because:

### T-494

- Set up: The application database account and records of 25 months
- Do: Try to delete a record, run the job
- Expect: The delete is refused. Old history goes. Bills stay.
- Requirements: 29.2.1, 29.2.2, 29.2.3, 29.2.4
- [ ] Pass
- [ ] Fail, because:

### T-496

- Set up: A price change of 2 rooms for 30 nights, a refused change and a wrong password
- Do: Read the records of the hotel and of one booking
- Expect: 1 record holds 60 old values with rooms, dates and count. The refused change has no record. The failed sign in has one.
- Requirements: 29.1.6, 29.1.7, 29.1.8, 29.1.9
- [ ] Pass
- [ ] Fail, because:

### T-497

- Set up: A guest whose data the system removes and a user who left
- Do: Run the two jobs, open the History screen
- Expect: The guest data reads "removed". Action and time stay. The sentences still read.
- Requirements: 29.2.5
- [ ] Pass
- [ ] Fail, because:

### T-500

- Set up: 500,000 records
- Do: Open the screen 100 times, then use it with a keyboard
- Expect: The time target passes. All steps work.
- Requirements: 29.4.1, 29.4.2
- [ ] Pass
- [ ] Fail, because:
