# 17 Guest records and data requests

Release 1, build file 17 of 24.

## Before you start

| Item | Content |
|---|---|
| Read first | This file and `docs/build/CHECKLIST.md`. |
| Read for screens and messages | `docs/build/reference/section-15.md` |
| Read for tables | `docs/build/reference/section-15-data.md` |
| Read for requests | `docs/build/reference/section-15-requests.md` |
| Do not read | `docs/srs/rezervate-hotels/srs.html`, other build files and other reference files. |
| Make | Code and tests for the requirements of this file. |
| Done when | A person runs the test script and writes `docs/build/checks/17-guest-records.md` with `pass` on line 1. |

## 15.1 The guest record

- **15.1.1** The system must keep one guest record for each person in a business, and all hotels of that business must use it.
- **15.1.2** A business must never see a guest record of a different business.
- **15.1.3** A record must hold name, email, phone, country and language.
- **15.1.4** A record must also hold the mark, special dates, food notes, preferences and notes.
- **15.1.5** Each booking from each source must make a guest record or join one.

## 15.2 How a booking joins a record

A wrong join is worse than a missed join, because it mixes the data of 2 persons.

- **15.2.1** If the email or phone is the same and the names agree, the system must join the booking to that record. (Open item A-42)
- **15.2.2** Names agree when each word of the shorter name is in the longer name, without titles and capital letters.
- **15.2.3** If only the email or phone is the same, the system must make a new record and list a possible same person.
- **15.2.4** The system must never join records on the name only.
- **15.2.5** The system must compare emails in lower case and phone numbers in international format.
- **15.2.6** The system must not use an email address that a booking site makes to hide the real address.
- **15.2.7** The work of joining must not stop or delay a booking.

| Saved record | New booking | Result |
|---|---|---|
| Ana Example, ana@example.com | Ana, ana@example.com | Joined |
| Ana Example, +62 812 0000 1111 | Mrs Ana Example, same phone | Joined |
| Ana Example, ana@example.com | Budi Santoso, ana@example.com | New record and possible same person |
| Ana Example, ana@example.com | Ana Example, other email and phone | New record |

## 15.8 Requests of a guest about own data

Indonesian law 27 of 2022 gives a person the right to see and correct their data, and to ask for deletion. It gives 3 x 24 hours for access and for correction ([articles 30 and 32](https://pasal.id/peraturan/uu/uu-no-27-tahun-2022)). Legal advice is necessary before the launch.

- **15.8.1** The page of a booking must have a "My data" link that sends a request to the hotel.
- **15.8.2** Staff must be able to record a request that arrives by email or in person.
- **15.8.3** Each request must have one kind: copy, correction or deletion.
- **15.8.4** While one request of the same booking and kind is open, the system must not make a second one.
- **15.8.5** A request must show its due time, 72 hours after receipt.
- **15.8.6** 24 hours before the due time, the system must alert the manager, if the request is open.
- **15.8.7** Before staff give out or delete data, they must record how they checked the person.
- **15.8.8** The copy file must hold the profile, bookings, payments, check-in forms, messages, chats and consents.
- **15.8.9** The link to the copy file must work for 5 minutes.
- **15.8.10** Before a deletion, the manager must type the name of the guest.
- **15.8.11** Deletion must remove the stored photos and signature, and tell the team if a file is still there after 24 hours.
- **15.8.12** Deletion must remove name, contact, birth date, identity numbers and their codes, photos, signature, chats and remarks.
- **15.8.13** Deletion must keep bookings, bill lines and payments, without data that names the person.
- **15.8.14** The system must refuse deletion while the guest has a current or future booking or an unpaid balance.
- **15.8.15** After deletion of a "do not book" guest, the system must keep a coded form of email and phone with the mark only. (Open item A-44)
- **15.8.16** The answer to the guest must say that backup copies keep the data until they expire.
- **15.8.17** The system must remove the personal data of a guest with no stay after the number of months that the hotel sets (7.5.9). (Open item A-45)

## Test script

A second person runs each test by hand and marks the result. The next build file starts when all tests pass.

### T-298

- Set up: 2 businesses, and Ana books at both hotels of the first one and at the other business
- Do: Make the 3 bookings
- Expect: 1 record with 2 bookings in the first business, 1 record in the other. Neither sees the other.
- Requirements: 15.1.1, 15.1.2, 15.1.3, 15.1.4, 15.1.5
- [ ] Pass
- [ ] Fail, because:

### T-299

- Set up: The 4 rows of the table in 15.2, one email typed in capital letters
- Do: Make each booking
- Expect: Results match the table.
- Requirements: 15.2.1, 15.2.2, 15.2.3, 15.2.4, 15.2.5
- [ ] Pass
- [ ] Fail, because:

### T-300

- Set up: 2 booking site bookings with hidden addresses, and a slow match step
- Do: Receive both
- Expect: 2 records. Both bookings are saved at once.
- Requirements: 15.2.6, 15.2.7
- [ ] Pass
- [ ] Fail, because:

### T-308

- Set up: A request from the booking page and one by email
- Do: Wait 48 hours
- Expect: Both show a due time 72 hours after receipt. An alert shows at 48 hours.
- Requirements: 15.8.1, 15.8.2, 15.8.3, 15.8.5, 15.8.6
- [ ] Pass
- [ ] Fail, because:

### T-309

- Set up: A guest with check-in data, chats and a bill
- Do: Ask for a copy, then for deletion
- Expect: Refused without the check note. The copy holds all groups. Bill totals stay. No name remains.
- Requirements: 15.8.7, 15.8.8, 15.8.12, 15.8.13, 15.8.16
- [ ] Pass
- [ ] Fail, because:

### T-310

- Set up: A guest with a future booking, a deleted "do not book" guest and a 6 year old record with the limit set to 60 months
- Do: Delete, book online again, run the job
- Expect: Deletion is refused. The deleted guest cannot book online. The old record loses its personal data.
- Requirements: 15.8.14, 15.8.15, 15.8.17
- [ ] Pass
- [ ] Fail, because:

### T-311

- Set up: 120 guests, a compare screen and a booking with an open request
- Do: Search, edit a record, press Join, press Join 2 times, send a second request
- Expect: 3 pages of 50. The system refuses the join and shows the new values. 1 join. No second request.
- Requirements: 15.8.4
- [ ] Pass
- [ ] Fail, because:

### T-312

- Set up: A guest with 2 photos, and file storage that fails once
- Do: Get the copy link, wait 6 minutes, delete with a wrong name, delete again
- Expect: The link stops. The wrong name stops the deletion. The system tries the file again.
- Requirements: 15.8.9, 15.8.10, 15.8.11
- [ ] Pass
- [ ] Fail, because:
