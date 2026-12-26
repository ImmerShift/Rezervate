# 11 Guest booking page and cancellation

Release 1, build file 11 of 24.

## Before you start

| Item | Content |
|---|---|
| Read first | This file and `docs/build/CHECKLIST.md`. |
| Read for screens and messages | `docs/build/reference/section-04.md` |
| Read for tables | `docs/build/reference/section-04-data.md` |
| Read for requests | `docs/build/reference/section-04-requests.md` |
| Do not read | `docs/srs/rezervate-hotels/srs.html`, other build files and other reference files. |
| Make | Code and tests for the requirements of this file. |
| Done when | A person runs the test script and writes `docs/build/checks/11-guest-page.md` with `pass` on line 1. |

## 4.1 Private link

The private link is the address of the booking page. The guest gets it in the confirmation email and does not need an account. Requirement 3.5.27 also applies.

- **4.1.1** The guest must be able to open, pay, check in and ask to cancel a booking without an account.
- **4.1.2** The link token must be the HMAC-SHA256 value of the business number, the booking number and the link version, made with the secret LINK_SIGNING_KEY.
- **4.1.3** The database must hold only the SHA-256 value of the token.
- **4.1.4** The link must work until 90 days after the departure date.
- **4.1.5** When staff increase the link version, each earlier link must stop at once.
- **4.1.6** If a token is wrong, replaced or out of date, the system must show the message "This link is not valid.", a sign in button and no booking data.
- **4.1.7** The booking page must tell search engines not to list it, and it must not send its address to other websites.
- **4.1.8** The system must not write a link token to logs or to analytics tools.
- **4.1.9** The system must find a booking by the SHA-256 value of the token, and it must compare that value in constant time.
- **4.1.10** The booking page and each receipt file must tell browsers and proxies not to keep a copy.
- **4.1.11** The system must refuse each link request from a network address that sent 30 wrong tokens in the last minute.

## 4.2 Booking details

- **4.2.1** The page must show the booking number, status, dates, nights, rooms, guests, rate, extras, total, paid amount, balance, due date, cancel rule and hotel contact.
- **4.2.2** The page must show the prices and the cancel rule that the system saved with the booking, not the current ones.
- **4.2.3** The paid amount must be the sum of payments minus the sum of refunds, and the balance must be the total minus the paid amount.
- **4.2.4** The page must open in the language of the booking, and the guest must be able to change it.
- **4.2.5** The page must show only the actions that the table below gives for the booking status.
- **4.2.6** For a booking with 2 or more rooms, the page must show the room type, rate and guests of each room.
- **4.2.7** The page must list each charge that staff added to the bill after the booking, with its date and amount.
- **4.2.8** For a booking with the status hold, the page must show the time that remains and the Pay button.
- **4.2.9** For a booking with the status "paid, needs a room", the page must show the message of requirement 3.5.26.
- **4.2.10** If the page cannot get the booking data, it must show "We cannot show your booking now. Try again." and no amounts.

| Stored status | Name on the page | Actions on the page |
|---|---|---|
| hold | Waiting for payment | Pay, cancel, WhatsApp the hotel |
| confirmed | Confirmed | Pay the balance, receipts, online check-in, ask to cancel or change |
| paid_needs_rebooking | Paid, needs a room | Receipts, WhatsApp the hotel |
| checked_in | Checked in | Pay the balance, receipts, WhatsApp the hotel |
| checked_out | Checked out | Receipts, book again |
| cancelled | Cancelled | Receipts, book again |
| expired | Expired | Book again |
| no_show | No show | Receipts, WhatsApp the hotel |

Screen or flow: Booking page on a computer and on a phone

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Booking number and status | Status name from the table above. | 4.2.5 |
| 2 | Stay summary | Dates, nights, room, rate and guests. | 4.2.1 |
| 3 | Money summary | Total, paid, balance and due date. | 4.2.3 |
| 4 | Pay button | Shows the amount of the next open part. | 4.3.1 |
| 5 | Payments and receipts | One row for each payment, with a PDF. | 4.4.1 |
| 6 | Cancel rule | The rule as sold, with calendar dates. | 4.2.2 |
| 7 | Online check-in button | Shows only while check-in is open. | 5.1.1 |
| 8 | Ask to change or cancel | Opens the request form. | 4.5.8 |
| 9 | WhatsApp the hotel | Opens a chat with the hotel number. | 4.2.1 |

## 4.5 Cancellation

A guest asks to cancel, and staff of the hotel do the cancellation and the refund. An unpaid room hold is different, because requirement 3.5.20 lets the guest cancel it.

- **4.5.1** Before the guest sends a cancel request, the page must show the refund amount for a cancellation made today.
- **4.5.2** The system must take the refund percent from the cancel rule saved with the booking. It must use the largest number of days in that rule that is not more than the days left before arrival.
- **4.5.3** If no number of days in the rule fits, the refund percent must be 0. (Open item A-130)
- **4.5.4** The days left must be the arrival date minus the date of today, both in hotel time.
- **4.5.5** The refund amount must not be less than 0 or more than the paid amount.
- **4.5.6** The page must offer cancellation only for a booking with the status hold or confirmed and an arrival date after today.
- **4.5.7** A cancel request for a confirmed booking must go to staff, and the booking must not change until they act.
- **4.5.8** The guest must select "Cancel the booking" or "Change dates or rooms". The refund amount must show only for a cancellation.
- **4.5.9** The request message must have 3 to 1,000 characters.
- **4.5.10** A booking must have at most 1 open request. A second request must replace the message and the type of the first.
- **4.5.11** A new request must send M07 to the owner, manager and front desk, and it must make a staff alert.
- **4.5.12** A cancel request must record its date in hotel time, and the staff cancel page must show that date first.
- **4.5.13** From the arrival date, the request form must offer only "Change dates or rooms".
- **4.5.14** While a request is open, the booking page must show its type, time and text, and a button to change the text.

Screen or flow: Request to cancel or change on a computer and on a phone

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Title | Opened from the booking page. | 4.5.6 |
| 2 | Request type | Cancel or change. | 4.5.8 |
| 3 | Refund today | Amount and percent from the saved rule. | 4.5.1 |
| 4 | Message | 3 to 1,000 characters. | 4.5.9 |
| 5 | Send request button | One open request for each booking. | 4.5.10 |
| 6 | Back to the booking | Closes the form without a request. | 4.5.7 |

- **4.5.15** When staff cancel a booking, the system must free its nights, close its payment links and return the voucher use.
- **4.5.16** After a cancellation, the system must send M04 with the refund amount.
- **4.5.17** A cancelled booking must show no Pay button, and it must show the refund as waiting, as sent with its date, or as not due.
- **4.5.18** When staff record a refund as paid, the system must send M05 with the amount, date and bank reference.

## 4.6 Change requests

- **4.6.1** A change of dates, rooms or guests must be a request. The booking must keep its dates, price and rooms until staff change it. (Open item A-13)
- **4.6.2** A request must have one of these statuses: open, done or declined.
- **4.6.3** When staff close a request, the system must send M06 with their answer to the guest.

## 4.11 Speed and security

- **4.11.1** The booking page must show its main content in less than 2 seconds on a 4G phone.
- **4.11.2** A guest must be able to use each function of section 4 with a keyboard only.
- **4.11.3** For each network address, the system must permit at most 5 code requests, 10 code tries and 5 cancel or change requests each minute.
- **4.11.4** 95 of 100 requests for the data of one booking must answer in less than 300 ms.
- **4.11.5** The booking page, the request form and the account pages must pass WCAG 2.2 level AA.
- **4.11.6** The system must refuse a request that changes data when a different website sends it.

## Test script

A second person runs each test by hand and marks the result. The next build file starts when all tests pass.

### T-69

- Set up: A new booking, no account
- Do: Open the link in the email, then read the database
- Expect: The page opens. The database holds no token, only its SHA-256 value.
- Requirements: 4.1.1, 4.1.2, 4.1.3
- [ ] Pass
- [ ] Fail, because:

### T-70

- Set up: A link, then a new link version
- Do: Open the first link, and open a link 91 days after departure
- Expect: Both show "This link is not valid." and no booking data.
- Requirements: 4.1.4, 4.1.5, 4.1.6
- [ ] Pass
- [ ] Fail, because:

### T-71

- Set up: A booking page
- Do: Read the page headers and the server logs
- Expect: The page is closed to search engines. No token is in a log.
- Requirements: 4.1.7, 4.1.8
- [ ] Pass
- [ ] Fail, because:

### T-72

- Set up: Booking of the example, then a new rate and cancel rule
- Do: Open the page
- Expect: Old price and old rule. Total 3,363,800, paid 1,009,140, balance 2,354,660.
- Requirements: 4.2.1, 4.2.2, 4.2.3
- [ ] Pass
- [ ] Fail, because:

### T-73

- Set up: One booking in each status
- Do: Open each page and change the language
- Expect: Actions agree with the status table. Data does not change with the language.
- Requirements: 4.2.4, 4.2.5
- [ ] Pass
- [ ] Fail, because:

### T-79

- Set up: Example booking
- Do: Open the request form on 26 February and on 1 March
- Expect: 1,009,140 and 504,570.
- Requirements: 4.5.1, 4.5.2
- [ ] Pass
- [ ] Fail, because:

### T-80

- Set up: Example booking
- Do: Open the form on 6 March, then make a rule of percent of total
- Expect: 0 on 6 March. Never more than 1,009,140.
- Requirements: 4.5.3, 4.5.5
- [ ] Pass
- [ ] Fail, because:

### T-81

- Set up: A booking with arrival today, and a checked in booking
- Do: Open each page
- Expect: No cancel action.
- Requirements: 4.5.6
- [ ] Pass
- [ ] Fail, because:

### T-82

- Set up: Confirmed booking
- Do: Send a cancel request, then a change request, then a message of 2 characters
- Expect: 1 open request with the second text, M07, booking unchanged. The short message gets an error.
- Requirements: 4.5.7, 4.5.8, 4.5.9, 4.5.10, 4.5.11
- [ ] Pass
- [ ] Fail, because:

### T-83

- Set up: Open cancel request
- Do: Staff cancel, approve and record the refund
- Expect: Night rows gone, M04, refund status on the page, M05, no Pay button.
- Requirements: 4.5.15, 4.5.16, 4.5.17, 4.5.18
- [ ] Pass
- [ ] Fail, because:

### T-84

- Set up: Open change request
- Do: Staff decline it with an answer
- Expect: Status declined, M06, dates and price unchanged.
- Requirements: 4.6.1, 4.6.2, 4.6.3
- [ ] Pass
- [ ] Fail, because:

### T-89

- Set up: Release build
- Do: Run speed and access tests, then send 11 code tries in one minute
- Expect: Targets met. The eleventh try is refused.
- Requirements: 4.11.1, 4.11.2, 4.11.3
- [ ] Pass
- [ ] Fail, because:

### T-90

- Set up: A valid link, then 31 wrong tokens from one address
- Do: Open them in one minute, then open the valid link from the same address
- Expect: The first 30 get "This link is not valid." The later requests get 429.
- Requirements: 4.1.9, 4.1.11
- [ ] Pass
- [ ] Fail, because:

### T-91

- Set up: A booking page and a receipt
- Do: Read the response headers
- Expect: Both tell the browser not to keep a copy.
- Requirements: 4.1.10
- [ ] Pass
- [ ] Fail, because:

### T-92

- Set up: Booking with 2 rooms, then staff add a charge of 50,000
- Do: Open the page
- Expect: Both rooms with guests and rates. The charge with its date and amount.
- Requirements: 4.2.6, 4.2.7
- [ ] Pass
- [ ] Fail, because:

### T-93

- Set up: One booking with an open room hold and one with "paid, needs a room"
- Do: Open each page
- Expect: Time left and Pay on the first. The message on the second, with no Pay button.
- Requirements: 4.2.8, 4.2.9
- [ ] Pass
- [ ] Fail, because:

### T-94

- Set up: Booking page, API stopped
- Do: Open the page, then start the API and press Try again
- Expect: A message and no amounts. Then the booking data.
- Requirements: 4.2.10
- [ ] Pass
- [ ] Fail, because:

### T-99

- Set up: Arrival 12 March, hotel time 26 February 23:59 and 27 February 00:01
- Do: Open the request form both times
- Expect: 14 days and 100 percent, then 13 days and 50 percent.
- Requirements: 4.5.4
- [ ] Pass
- [ ] Fail, because:

### T-100

- Set up: Confirmed booking
- Do: Send a cancel request on 20 February, then open the form on 12 March
- Expect: The staff page shows 20 February. The page shows the open request. On 12 March only the change option shows.
- Requirements: 4.5.12, 4.5.13, 4.5.14
- [ ] Pass
- [ ] Fail, because:

### T-103

- Set up: Release build
- Do: Run the load and access tests, then send a cancel request from a different website
- Expect: Targets met. The system refuses the request.
- Requirements: 4.11.4, 4.11.5, 4.11.6
- [ ] Pass
- [ ] Fail, because:
