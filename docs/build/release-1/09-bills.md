# 09 Bill lines, receipts and balance payments

Release 1, build file 9 of 24.

## Before you start

| Item | Content |
|---|---|
| Read first | This file and `docs/build/CHECKLIST.md`. |
| Read for screens and messages | `docs/build/reference/section-04.md`, `docs/build/reference/section-11.md` |
| Read for tables | `docs/build/reference/section-04-data.md`, `docs/build/reference/section-11-data.md` |
| Read for requests | `docs/build/reference/section-04-requests.md`, `docs/build/reference/section-11-requests.md` |
| Do not read | `docs/srs/rezervate-hotels/srs.html`, other build files and other reference files. |
| Make | Code and tests for the requirements of this file. |
| Done when | A person runs the test script and writes `docs/build/checks/09-bills.md` with `pass` on line 1. |

## 11.1 Bill

- **11.1.1** Each booking must have a bill with charge, service charge, tax, discount, payment, refund and adjustment lines.
- **11.1.2** Each line must have a business date.
- **11.1.3** No user must be able to change or delete a line.
- **11.1.4** The database must refuse an update or a delete of a line.
- **11.1.5** A correction must be a new line that reverses the wrong line, with a reason.
- **11.1.6** Only owner, manager and accountant must be able to reverse a line.
- **11.1.7** The bill must show charges, payments and balance for each part and for the whole bill.
- **11.1.8** The balance must equal the charges minus the net payments.
- **11.1.9** A second send of the same charge or payment must add no second line.

Screen or flow: Bill of one booking

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Part tabs | All, A room, B extras and C company. | 11.2.1 |
| 2 | Line list | Date, text, part and amount. | 11.1.1 |
| 3 | Line menu | Reverse or move a line. | 11.1.5 |
| 4 | Totals | Charges, payments and balance. | 11.1.7 |
| 5 | Add charge button | Category, amount, quantity and note. | 11.3.1 |
| 6 | Record payment button | Money received at the desk (8.5). | 11.1.1 |
| 7 | Payment link button | Deposit or third party. | 11.5.1 |
| 8 | Download button | PDF of the bill or of one part. | 11.4.1 |

## 4.3 Payment of the balance

Requirements 3.5.6 and 3.5.7 also apply to a balance payment.

- **4.3.1** For a confirmed or checked in booking with an open part, the page must show a Pay button with the amount of the next part.
- **4.3.2** If 2 or more parts are open, the guest must also be able to pay all of them with 1 payment.
- **4.3.3** A payment link for a balance must work for 24 hours.
- **4.3.4** When a balance is paid, one database transaction must mark the part, add the bill line and receipt number, and queue M03.
- **4.3.5** For each open part, the system must send M15 at 09:00 hotel time 3 days before the due date.
- **4.3.6** The system must send M15 again at 09:00 hotel time on the due date.
- **4.3.7** A paid part or a cancelled booking must get no reminder.
- **4.3.8** If a part is still open after its due date, the system must make a staff alert at 10:00 hotel time on the next day.
- **4.3.9** The system must not cancel a booking because a balance is not paid.
- **4.3.10** If an open link for the same parts and amount has more than 5 minutes left, the Pay button must open that link.
- **4.3.11** If the amount of an open part changes, the system must mark the open link of that part as superseded.
- **4.3.12** The system must give the payment gateway the address of the booking page as the return address of each balance link.
- **4.3.13** After the guest returns, the page must ask for the payment status every 3 seconds for 2 minutes.
- **4.3.14** If no payment message arrived after those 2 minutes, the page must show "We wait for the message from the payment gateway. Look at this page again later."
- **4.3.15** If a second payment arrives for a paid part, the system must record it, make a refund for staff approval and make a staff alert. (Open item A-89)
- **4.3.16** If a balance payment arrives for a cancelled booking, the system must record it, make a refund for staff approval and make a staff alert. (Open item A-89)

## 4.4 Receipts

- **4.4.1** The page must list each payment with its receipt number, date, amount and a PDF file.
- **4.4.2** The receipt must show the hotel name, business name, address, receipt number, date, guest name, booking number and stay.
- **4.4.3** The receipt must show the payment method, amount received, booking total, balance and due date.
- **4.4.4** The system must not change a receipt number or its amount. A correction must be a new bill line.
- **4.4.5** The system must give a receipt only to a person who has the private link or the signed in account of its booking.
- **4.4.6** The receipt must be in the language of the booking.
- **4.4.7** The payments list must also show each refund that staff sent, with its date, amount and bank reference.
- **4.4.8** If the system cannot make a receipt file, the page must keep the payment row and show "The file is not ready. Try again."

Screen or flow: Layout of a receipt

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Hotel and business | Names and address. | 4.4.2 |
| 2 | Receipt number | Set one time. | 4.4.4 |
| 3 | Booking data | Date, guest, booking number, stay and method. | 4.4.2 |
| 4 | Amount received | Amount of this payment. | 4.4.3 |
| 5 | Totals | Booking total, balance and due date. | 4.2.3 |

## Test script

A second person runs each test by hand and marks the result. The next build file starts when all tests pass.

### T-74

- Set up: Balance open
- Do: Press Pay, then use the link after 25 hours
- Expect: The button shows 2,354,660. The old link does not work.
- Requirements: 4.3.1, 4.3.3
- [ ] Pass
- [ ] Fail, because:

### T-75

- Set up: Booking with 2 open parts
- Do: Select payment of all parts
- Expect: One link for the sum of both parts.
- Requirements: 4.3.2
- [ ] Pass
- [ ] Fail, because:

### T-76

- Set up: Open balance
- Do: The payment gateway reports the payment
- Expect: Part paid, bill line, receipt number and M03.
- Requirements: 4.3.4
- [ ] Pass
- [ ] Fail, because:

### T-77

- Set up: Balance due 26 February, not paid
- Do: Run the clock to 28 February
- Expect: M15 on 23 and 26 February, 1 alert on 27 February, booking still Confirmed.
- Requirements: 4.3.5, 4.3.6, 4.3.7, 4.3.8, 4.3.9
- [ ] Pass
- [ ] Fail, because:

### T-78

- Set up: Booking with 1 payment
- Do: Open the PDF, then ask for it with a different booking link
- Expect: All receipt data. The second request fails.
- Requirements: 4.4.1, 4.4.2, 4.4.3, 4.4.4, 4.4.5
- [ ] Pass
- [ ] Fail, because:

### T-95

- Set up: Open balance link with 23 hours left
- Do: Press Pay, then staff add a charge to the open part and press Pay
- Expect: The first press opens the same link. The second makes a new link and supersedes the old one.
- Requirements: 4.3.10, 4.3.11
- [ ] Pass
- [ ] Fail, because:

### T-96

- Set up: Balance payment, gateway message held back
- Do: Pay, return to the page and wait 2 minutes
- Expect: The page asks each 3 seconds, then shows the waiting message.
- Requirements: 4.3.12, 4.3.13, 4.3.14
- [ ] Pass
- [ ] Fail, because:

### T-97

- Set up: A paid part with a second open link, and a cancelled booking with a link
- Do: The payment gateway reports both payments
- Expect: 2 payment records, 2 refunds to approve, 2 alerts, no second receipt for the same part.
- Requirements: 4.3.15, 4.3.16
- [ ] Pass
- [ ] Fail, because:

### T-98

- Set up: Indonesian booking with a payment and a sent refund
- Do: Open the list and the receipt, then stop the file service and open it again
- Expect: Indonesian receipt, refund row with reference. Then the message, and the row stays.
- Requirements: 4.4.6, 4.4.7, 4.4.8
- [ ] Pass
- [ ] Fail, because:

### T-226

- Set up: A wrong minibar line
- Do: Update it in the database, then reverse it as front desk and as accountant
- Expect: The update is refused. Front desk cannot. Both lines stay.
- Requirements: 11.1.1, 11.1.2, 11.1.3, 11.1.4, 11.1.5, 11.1.6
- [ ] Pass
- [ ] Fail, because:

### T-227

- Set up: Room, 2 extras and 1 online payment
- Do: Open each part
- Expect: Part totals add to the whole. Extras are in B, room and payment in A.
- Requirements: 11.1.7, 11.1.8
- [ ] Pass
- [ ] Fail, because:

### T-236

- Set up: A charge of 0, a quantity of 1,000 and a double press
- Do: Save each
- Expect: The system refuses amounts and quantities outside the limits. The preview shows the total. 1 line only.
- Requirements: 11.1.9
- [ ] Pass
- [ ] Fail, because:
