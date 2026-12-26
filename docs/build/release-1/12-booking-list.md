# 12 Booking list, alerts and one booking

Release 1, build file 12 of 24.

## Before you start

| Item | Content |
|---|---|
| Read first | This file and `docs/build/CHECKLIST.md`. |
| Read for screens and messages | `docs/build/reference/section-08.md` |
| Read for tables | `docs/build/reference/section-08-data.md` |
| Read for requests | `docs/build/reference/section-08-requests.md` |
| Do not read | `docs/srs/rezervate-hotels/srs.html`, other build files and other reference files. |
| Make | Code and tests for the requirements of this file. |
| Done when | A person runs the test script and writes `docs/build/checks/12-booking-list.md` with `pass` on line 1. |

## 8.1 Booking list

- **8.1.1** The booking list must show the booking number, guest, room, arrival date, departure date, status and amount due.
- **8.1.2** Staff must be able to search by booking number, guest name, email address or phone number.
- **8.1.3** Staff must be able to filter the list by status, payment status and a range of dates.
- **8.1.4** The date range must apply to the arrival date, the departure date or the booking date, as the user selects.
- **8.1.5** Owner, manager and accountant must be able to export the filtered list as a CSV file.
- **8.1.6** A CSV cell that starts with =, +, - or @ must get an apostrophe in front.
- **8.1.7** On a phone, the list must show the guest name, status, booking number and dates of each booking.
- **8.1.8** The booking list must show 25 bookings on each page.
- **8.1.9** The list must show the latest arrival date first, and staff must be able to sort by arrival date or booking date.
- **8.1.10** If no booking matches, the list must show "No booking matches." and a button that clears the filters.
- **8.1.11** An export must have at most 10,000 rows, and the system must ask the user to select a shorter range.
- **8.1.12** Owner, manager and accountant must see the money received and refunded for each day and each month.
- **8.1.13** The money view must split each total into online, bank transfer, cash and card machine.
- **8.1.14** The CSV export must hold the total, amount paid, balance, payment way and payment date of each booking.

Screen or flow: Booking list on a computer and on a phone

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Search | Searches after the user stops typing. | 8.1.2 |
| 2 | Status filter | One or more statuses. | 8.1.3 |
| 3 | Date range | Range and date kind. | 8.1.4 |
| 4 | Export button | Not shown to front desk users. | 8.1.5 |
| 5 | Row | Opens the booking. | 8.1.1 |
| 6 | Needs attention tab | Shows the number of open alerts. | 8.2.2 |
| 7 | Pages | 25 bookings on a page. | 8.1.1 |

## 8.2 Things that need a person

- **8.2.1** The system must show staff a list of open alerts, with the latest first.
- **8.2.2** The menu and the browser tab must show the number of open alerts.
- **8.2.3** The list of alerts must load again every 60 seconds.
- **8.2.4** Staff must be able to close an alert with a note.
- **8.2.5** Staff must answer a guest request with done or declined, and a reply of 3 to 1,000 characters.
- **8.2.6** A closed alert must keep its note, the user and the time.
- **8.2.7** The system must not make a second open alert for the same booking and cause.
- **8.2.8** When staff answer a request, the system must close its alert.

| Alert | Cause | Sections |
|---|---|---|
| Guest request | A guest asks to cancel or change | 4.5, 4.6 |
| Paid booking has no room | A late payment arrived after a different booking took the room | 3.5 |
| Amount is different | A paid amount differs from the requested amount | 3.5 |
| Balance overdue | A balance is not paid after its due date | 4.3 |
| Records do not agree | The daily money check found a payment without a bill line, or a similar fault | 8.9 |
| Closed room has a booking | A closed date of a fault report has a booking | 12.5 |
| Day not closed | The previous business date is not closed at 12:00 | 11.8 |
| Booking site problem | A double booking, a failed send or a failed calendar link | 13.7 |
| Chat needs a person | The assistant handed a conversation to staff | 14.8 |
| Low rating | A guest gave 1 to 3 stars | 16.2 |
| Data request due | An open request has 24 hours left | 15.8 |
| Offer room taken | A client could not accept an offer | 18.1 |
| Group release near | 7 days before the release date | 18.4 |
| New guest order | A guest ordered a service | 20.5 |
| Guest problem report | A guest reported a problem | 20.5 |
| Support access request | The Rezervate team asks for access | 22.3 |
| Data failure notice | A failure of data protection affects the hotel | 24.8 |
| Web address problem | An own address or its certificate failed | 27.3 |
| Fault past its time | A fault report is open too long | 31.1 |
| Door code failed | The lock service did not get a code | 33.2 |

Screen or flow: Things that need a person, on a phone

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Open count | The same number as in the menu. | 8.2.2 |
| 2 | Alert card | Kind, time, booking and message. | 8.2.1 |
| 3 | Answer | Opens the reply form. | 8.2.5 |
| 4 | Done | Closes an alert with a note. | 8.2.4 |
| 5 | Reply form | Done or declined, with a reply. | 8.2.5 |
| 6 | Refresh line | The list loads again. | 8.2.3 |

Screen or flow: Needs attention list with a reply to a guest

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Needs attention tab | Number of open alerts. | 8.2.2 |
| 2 | Alert | Kind, time, booking and message. | 8.2.1 |
| 3 | Refund for today | Shown for a cancel request. | 8.4.2 |
| 4 | Answer button | Opens the reply form. | 8.2.5 |
| 5 | Done button | Closes the alert with a note. | 8.2.4 |
| 6 | Reply form | Done or declined, with a reply to the guest. | 8.2.5 |

## 8.3 One booking

- **8.3.1** The staff booking page must show the stay, rooms, price lines, payments, refunds, online check-in, messages and history.
- **8.3.2** Owner, manager and front desk must be able to correct the guest name, email, phone, arrival time and requests.
- **8.3.3** Dates, rooms and prices must change only through the change function of section 9.4.
- **8.3.4** If a different user changed the booking first, the system must refuse the save and ask the user to load it again.
- **8.3.5** Owner, manager and front desk must be able to send the confirmation, payment link or check-in invitation again.
- **8.3.6** Owner and manager must be able to stop the current private link and email a new one.
- **8.3.7** Owner and manager must be able to mark a guest as VIP or "do not book", and a "do not book" mark needs a reason.
- **8.3.8** The guest must never see this mark.
- **8.3.9** The system must record each time a staff member opens ID data of a booking.
- **8.3.10** The system must record each change of guest data with the old value and the new value.
- **8.3.11** When staff change the email address of a guest, the system must stop the old private link and email a new link. (Open item A-92)
- **8.3.12** The booking page of staff must have a button that opens WhatsApp with the guest number and a prepared text.
- **8.3.13** The text must hold the guest name, hotel name, dates, total and balance, in the booking language.
- **8.3.14** For an unpaid room hold, the text must also hold the payment link.
- **8.3.15** Without a phone number, the button must have no effect and must give the reason.
- **8.3.16** The system must record who pressed the button, and it must not mark a message as sent.

Screen or flow: Mark a guest and send a new link

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | VIP or do not book | One mark for each guest. | 8.3.7 |
| 2 | Reason | Necessary for do not book. | 8.3.7 |
| 3 | Message | Says why the mark did not save. | 8.3.7 |
| 4 | Hidden note | The guest never sees the mark. | 8.3.8 |
| 5 | Send a new link | Stops the old link. | 8.3.6 |

Screen or flow: One booking on a computer

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Status | Booking status and payment status. | 8.3.1 |
| 2 | Actions menu | Cancel, record payment, send again, new link. | 8.3.5 |
| 3 | Stay and rooms | Dates, room and guests. | 8.3.3 |
| 4 | Guest | Contact data, with Edit and Mark. | 8.3.2 |
| 5 | Price lines | As sold. | 8.3.1 |
| 6 | Payments | Each payment with its receipt number. | 8.5.1 |
| 7 | Refunds | Status and amounts. | 8.7.1 |
| 8 | Online check-in | "Show ID data" records the view. | 8.3.9 |
| 9 | Messages | Each message, with its status. | 8.3.5 |
| 10 | History | Time, person and action. | 8.3.1 |

## Test script

A second person runs each test by hand and marks the result. The next build file starts when all tests pass.

### T-175

- Set up: 30 bookings
- Do: Search "Ana", filter Confirmed by arrival date, then open on a phone
- Expect: Only matching rows. The phone shows name, status, number and dates.
- Requirements: 8.1.1, 8.1.2, 8.1.3, 8.1.4, 8.1.7
- [ ] Pass
- [ ] Fail, because:

### T-176

- Set up: A guest name "=SUM(A1)"
- Do: Export as owner, then as front desk
- Expect: The cell has an apostrophe. Front desk has no export.
- Requirements: 8.1.5, 8.1.6
- [ ] Pass
- [ ] Fail, because:

### T-177

- Set up: 1 cancel request and 1 amount alert
- Do: Wait 60 seconds, answer declined and close the other
- Expect: Count goes from 2 to 0. M06 goes to the guest.
- Requirements: 8.2.1, 8.2.2, 8.2.3, 8.2.4, 8.2.5
- [ ] Pass
- [ ] Fail, because:

### T-178

- Set up: 2 staff open the booking
- Do: Both change the arrival time
- Expect: First saves. Second gets the load again message. No edit field for dates or price.
- Requirements: 8.3.1, 8.3.2, 8.3.3, 8.3.4
- [ ] Pass
- [ ] Fail, because:

### T-179

- Set up: Booking with check-in
- Do: Send confirmation, make a new link, mark "do not book" without a reason, open ID data
- Expect: Old link stops. The mark needs a reason and no guest page shows it. The view is recorded.
- Requirements: 8.3.5, 8.3.6, 8.3.7, 8.3.8, 8.3.9
- [ ] Pass
- [ ] Fail, because:

### T-186

- Set up: 30 bookings, then 10,001 bookings
- Do: Open the list, sort by booking date, search "zzz", then export all
- Expect: 25 on page 1. The order changes. The empty message has a clear button. The export asks for a shorter range.
- Requirements: 8.1.8, 8.1.9, 8.1.10, 8.1.11
- [ ] Pass
- [ ] Fail, because:

### T-187

- Set up: A cancel request
- Do: Run the money check two times, answer the request and close a second alert with a note
- Expect: One open alert. The answer closes the request alert. The note, user and time stay.
- Requirements: 8.2.6, 8.2.7, 8.2.8
- [ ] Pass
- [ ] Fail, because:

### T-188

- Set up: A booking with a wrong email
- Do: Change the email address
- Expect: The change record has both values. The old link stops and the new address gets a link.
- Requirements: 8.3.10, 8.3.11
- [ ] Pass
- [ ] Fail, because:

### T-193

- Set up: An unpaid room hold in Indonesian with a phone number
- Do: Press the WhatsApp button
- Expect: WhatsApp opens with the number, an Indonesian text and the payment link. History shows the press.
- Requirements: 8.3.12, 8.3.13, 8.3.14, 8.3.16
- [ ] Pass
- [ ] Fail, because:

### T-194

- Set up: A booking with an email address only
- Do: Press the WhatsApp button
- Expect: Nothing opens and the page says that there is no number.
- Requirements: 8.3.15
- [ ] Pass
- [ ] Fail, because:

### T-195

- Set up: 2 online payments, 1 cash payment and 1 refund on 2 days
- Do: Open the money view and export the list
- Expect: The day and month totals equal the records. The file holds these values for each booking.
- Requirements: 8.1.12, 8.1.13, 8.1.14
- [ ] Pass
- [ ] Fail, because:
