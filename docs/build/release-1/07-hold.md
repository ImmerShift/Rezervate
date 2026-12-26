# 07 Cart, guest details and room hold

Release 1, build file 7 of 24.

## Before you start

| Item | Content |
|---|---|
| Read first | This file and `docs/build/CHECKLIST.md`. |
| Read for screens and messages | `docs/build/reference/section-03.md` |
| Read for tables | `docs/build/reference/section-03-data.md` |
| Read for requests | `docs/build/reference/section-03-requests.md` |
| Do not read | `docs/srs/rezervate-hotels/srs.html`, other build files and other reference files. |
| Make | Code and tests for the requirements of this file. |
| Done when | A person runs the test script and writes `docs/build/checks/07-hold.md` with `pass` on line 1. |

## 3.3 Cart and guest details

- **3.3.1** When the guest presses Add, the system must put the room with the selected rate in the cart.
- **3.3.2** The cart must not reserve a room.
- **3.3.3** A cart must hold 1 to 9 rooms of one hotel.
- **3.3.4** All rooms in one cart must use the same cancel rule. If they do not, the system must show this message: "These rates have different cancel rules. Book them separately."
- **3.3.5** The guest must be able to remove each room from the cart.
- **3.3.6** Each extra of the hotel must show a quantity of 0 until the guest changes it.
- **3.3.7** The cart page and the review page must show the same price lines and the same total.
- **3.3.8** The cart, details and review pages must show three steps (rooms, details, payment) and mark the current step.
- **3.3.9** The guest must be able to book without an account or a password.
- **3.3.10** The guest can sign in with Google, and the system must then fill the name and email fields.
- **3.3.11** The details page must require only the full name, email address and WhatsApp number.
- **3.3.12** If a field breaks its rule, the system must show the message below that field.
- **3.3.13** If the email domain is a frequent typing error, the system must suggest the correct address.
- **3.3.14** The box that accepts offers must be empty when the page opens.
- **3.3.15** The details page must have a link to the privacy notice of the hotel.

Screen or flow: Cart page on a computer and on a phone

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Step indicator | Step 1 of 3. | 3.3.8 |
| 2 | Room line | Room, rate, guests and extra guest fee. | 3.3.7 |
| 3 | Remove link | Removes the room and calculates the price again. | 3.3.5 |
| 4 | Add another room | Returns to the results. | 3.3.3 |
| 5 | Extras | Quantity control for each extra. | 3.3.6 |
| 6 | Voucher code | Adds or changes the code. | 3.2.7 |
| 7 | Price lines | Each part of the price. | 3.3.7 |
| 8 | Total | Sum of the price lines. | 3.2.5 |
| 9 | Continue button | Opens the details page. | 3.3.8 |

Screen or flow: Guest details page on a computer and on a phone

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Step indicator | Step 2 of 3. | 3.3.8 |
| 2 | Sign in with Google | Optional. | 3.3.10 |
| 3 | Full name | Required. 2 to 160 characters with at least one letter. | 3.3.11 |
| 4 | Email | Required. At most 190 characters. | 3.3.13 |
| 5 | WhatsApp number | Required. The country code comes from the browser. | 3.3.11 |
| 6 | Country and arrival time | Optional. | 3.3.11 |
| 7 | Requests | Optional. At most 1,000 characters. | 3.3.11 |
| 8 | Offers box | Empty when the page opens. | 3.3.14 |
| 9 | Privacy notice | Text of the hotel about personal data. | 3.3.15 |
| 10 | Continue button | Opens the review page. | 3.3.12 |
| 11 | WhatsApp box | Empty when the page opens. For booking messages. | 23.5.2 |

## 3.4 Room hold

The room hold starts when the guest presses Pay on the review page. It reserves the rooms while the guest pays.

#### Review page

- **3.4.1** The review page must show each room, rate, date, guest count, arrival time, departure time, price line and the total.
- **3.4.2** The review page must show the cancel rule as calendar dates.
- **3.4.3** The review page must show the amount due today and, if there is a balance, the balance and its due date.
- **3.4.4** If the rate permits a deposit, the guest must be able to select the deposit or the full total.
- **3.4.5** The terms box accepts the terms and the cancel rule. It must be empty when the page opens, and Pay must not operate until the guest selects it.
- **3.4.6** The Pay button must show the amount due today. (Open item A-03)
- **3.4.7** After the first press, the Pay button must not send a second request until the system answers.

Screen or flow: Review page on a computer and on a phone

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Step indicator | Step 3 of 3. | 3.3.8 |
| 2 | Stay summary | Room, rate, dates, guests, arrival and departure times. | 3.4.1 |
| 3 | Price lines | The same lines as the cart. | 3.3.7 |
| 4 | Total | The same total as the cart. | 3.3.7 |
| 5 | Amounts | Amount due today and balance. | 3.4.3 |
| 6 | Payment choice | Deposit or full total. Hidden if the rate permits only one. | 3.4.4 |
| 7 | Cancel rule | Refund for each date range. | 3.4.2 |
| 8 | Accept box | Required. | 3.4.5 |
| 9 | Bot check | Turnstile gives a token to the request. | 3.4.8 |
| 10 | Pay button | Sends the request one time. | 3.4.7 |

#### Start of the hold

- **3.4.8** Before the system reads or writes booking data, it must examine the bot check token, the rate limit and the request key.
- **3.4.9** If one or more fields break their rules, the system must return all field errors in one answer and must not reserve a room.
- **3.4.10** If the guest record has the status do_not_book, the system must not reserve a room, and it must show this message: "We cannot accept this booking online. Contact the hotel."
- **3.4.11** If the email address has 2 unpaid room holds that did not expire, the system must not make a third one.
- **3.4.12** If an unpaid room hold exists for the same email address, rooms and dates, the system must not make a second one. It must send the payment link to that address again. (Open item A-01)
- **3.4.13** Before the system reserves a room, it must calculate the price again from the current rates, rules and voucher.
- **3.4.14** If the new total is different from the total that the guest saw, the system must not reserve a room. It must show the new total and ask the guest to accept it.
- **3.4.15** When the guest presses Pay, the system must reserve the room for 45 minutes.
- **3.4.16** The system must write the booking, room lines, extras, payment parts and night rows in one database transaction.
- **3.4.17** The system must save the full price and the cancel rule with the booking. A later change of a rate or a rule must not change this booking.
- **3.4.18** If the cart uses a voucher, the system must lock the voucher record until the transaction ends. The lock stops a second use of the last voucher.
- **3.4.19** Each booking must get a number that has the hotel prefix, the year and a sequence, for example EXV-2027-00001.
- **3.4.20** The system must save the version of the terms that the guest accepted and, if the guest selected it, the consent to offers.
- **3.4.21** If the system receives the same request key with the same data again, it must send the first answer and make no second booking.
- **3.4.22** If the amount due today is 0 (pay at hotel), the system must set the booking to Confirmed without a payment link.

#### Room allocation

- **3.4.23** The database must permit only one night row for each room and date.
- **3.4.24** If the database refuses a night row for a room type with several rooms, the system must try the next available room of that type.
- **3.4.25** If the room is no longer available, the system must show this message: "This room is no longer available. Select a different room."
- **3.4.26** Before the system reserves a room, it must remove expired night rows for the same room and dates.
- **3.4.27** If no room of a type is available for all nights, the system can move other bookings to equal rooms. It must not move a room block or a booking with a room fixed by staff.

#### Booking status

- **3.4.28** A booking status must change only as Figure 17 shows.

## Test script

A second person runs each test by hand and marks the result. The next build file starts when all tests pass.

### T-15

- Set up: 1 available room, two browsers
- Do: Both add the room to the cart
- Expect: Both carts hold the room. No night row exists.
- Requirements: 3.3.1, 3.3.2
- [ ] Pass
- [ ] Fail, because:

### T-16

- Set up: Cart with 9 rooms
- Do: Add a room, then remove one
- Expect: The system refuses the tenth room. Remove works.
- Requirements: 3.3.3, 3.3.5
- [ ] Pass
- [ ] Fail, because:

### T-17

- Set up: Two rates with different cancel rules
- Do: Add both
- Expect: The cancel rule message shows.
- Requirements: 3.3.4
- [ ] Pass
- [ ] Fail, because:

### T-18

- Set up: Example cart
- Do: Open cart and review
- Expect: Extras start at 0. Lines and total are the same on both pages. The pages mark steps 1 and 3.
- Requirements: 3.3.6, 3.3.7, 3.3.8
- [ ] Pass
- [ ] Fail, because:

### T-19

- Set up: Guest without an account
- Do: Fill name, email and number only
- Expect: The review page opens. With Google sign in, name and email fill.
- Requirements: 3.3.9, 3.3.10, 3.3.11
- [ ] Pass
- [ ] Fail, because:

### T-20

- Set up: Email ana@gmial.com
- Do: Leave the field
- Expect: A suggestion for ana@gmail.com shows below the field.
- Requirements: 3.3.12, 3.3.13
- [ ] Pass
- [ ] Fail, because:

### T-21

- Set up: New visit
- Do: Open details
- Expect: The offers box is empty and the privacy link works.
- Requirements: 3.3.14, 3.3.15
- [ ] Pass
- [ ] Fail, because:

### T-22

- Set up: Example cart, deposit 30 percent
- Do: Open review
- Expect: All lines, refund dates, 1,009,140 today, 2,354,660 by 26 February and both choices.
- Requirements: 3.4.1, 3.4.2, 3.4.3, 3.4.4
- [ ] Pass
- [ ] Fail, because:

### T-23

- Set up: Accept box empty, then selected
- Do: Press Pay, then press it twice fast
- Expect: No request with the empty box. The button shows 1,009,140. The browser sends one request.
- Requirements: 3.4.5, 3.4.6, 3.4.7
- [ ] Pass
- [ ] Fail, because:

### T-24

- Set up: Wrong bot token, then 2 wrong fields
- Do: Send each request
- Expect: The system refuses the first request and writes nothing. Second returns both field errors.
- Requirements: 3.4.8, 3.4.9
- [ ] Pass
- [ ] Fail, because:

### T-25

- Set up: Guest marked do_not_book
- Do: Press Pay
- Expect: The message shows, and the system does not reserve a room.
- Requirements: 3.4.10
- [ ] Pass
- [ ] Fail, because:

### T-26

- Set up: Email with 2 unpaid holds
- Do: Press Pay
- Expect: TOO_MANY_HOLDS.
- Requirements: 3.4.11
- [ ] Pass
- [ ] Fail, because:

### T-27

- Set up: Unpaid hold, then back from the payment gateway
- Do: Press Pay again
- Expect: No second hold. The system sends M02 again.
- Requirements: 3.4.12
- [ ] Pass
- [ ] Fail, because:

### T-28

- Set up: The price of both nights goes up to 1,210,000 after the review page opens
- Do: Press Pay
- Expect: No room hold. New total 3,603,380 shows.
- Requirements: 3.4.13, 3.4.14
- [ ] Pass
- [ ] Fail, because:

### T-29

- Set up: Correct request
- Do: Press Pay, then change the rate
- Expect: Hold ends 45 minutes after its start. All rows exist. The booking keeps the old price. Number EXV-2027-00001.
- Requirements: 3.4.15, 3.4.16, 3.4.17, 3.4.19, 3.4.20
- [ ] Pass
- [ ] Fail, because:

### T-30

- Set up: Voucher with 1 use left
- Do: 2 guests press Pay at the same time
- Expect: One gets the voucher. The other gets VOUCHER_INVALID.
- Requirements: 3.4.18
- [ ] Pass
- [ ] Fail, because:

### T-31

- Set up: Same request key and data
- Do: Send two times
- Expect: Two equal answers and one booking.
- Requirements: 3.4.21
- [ ] Pass
- [ ] Fail, because:

### T-32

- Set up: Rate with deposit 0
- Do: Press Pay
- Expect: Booking is Confirmed and no payment link exists.
- Requirements: 3.4.22
- [ ] Pass
- [ ] Fail, because:

### T-33

- Set up: 1 free Garden Villa
- Do: 50 guests press Pay at the same time
- Expect: 1 room hold. 49 see "This room is no longer available."
- Requirements: 3.4.23, 3.4.25, 3.4.24
- [ ] Pass
- [ ] Fail, because:

### T-34

- Set up: Expired hold rows for a room
- Do: A new guest presses Pay
- Expect: The system removes the old rows, sets the old booking to expired and makes the new hold.
- Requirements: 3.4.26, 3.4.28
- [ ] Pass
- [ ] Fail, because:

### T-35

- Set up: Ben 12 to 14 March in GV1, Sari 14 to 16 March in GV2, rooms not fixed
- Do: Ana books 12 to 16 March
- Expect: Ben moves to GV2 and Ana gets GV1.
- Requirements: 3.4.27
- [ ] Pass
- [ ] Fail, because:
