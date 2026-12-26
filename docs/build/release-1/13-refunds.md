# 13 Staff cancellation, money and refunds

Release 1, build file 13 of 24.

## Before you start

| Item | Content |
|---|---|
| Read first | This file and `docs/build/CHECKLIST.md`. |
| Read for screens and messages | `docs/build/reference/section-08.md` |
| Read for tables | `docs/build/reference/section-08-data.md` |
| Read for requests | `docs/build/reference/section-08-requests.md` |
| Do not read | `docs/srs/rezervate-hotels/srs.html`, other build files and other reference files. |
| Make | Code and tests for the requirements of this file. |
| Done when | A person runs the test script and writes `docs/build/checks/13-refunds.md` with `pass` on line 1. |

## 8.4 Cancellation by staff

Staff cancel bookings and refunds for guests. Requirement 4.5.15 gives what the system frees.

- **8.4.1** Owner, manager and front desk must be able to cancel a booking with the status hold or confirmed. Section 13.5 gives the exception.
- **8.4.2** Before staff confirm a cancellation, the system must show the refund amount from the saved cancel rule.
- **8.4.3** Staff must give a reason of 3 to 500 characters.
- **8.4.4** Staff must be able to set the date on which the guest asked, and the refund rule must use that date.
- **8.4.5** Only the owner and manager must be able to set a different refund amount, from 0 to the paid amount.
- **8.4.6** At cancellation, the system must add bill lines that reverse the charges that the guest did not pay.
- **8.4.7** The refund for a booking with the status "paid, needs a room" must be the full paid amount.
- **8.4.8** A cancellation must change the status, nights, voucher, bill lines and refund in one database transaction.
- **8.4.9** A second cancellation of a cancelled booking must change nothing and show the message of STATE_NOT_ALLOWED.

Screen or flow: Cancel dialog of staff

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Refund amount | From the saved rule and the date the guest asked. | 8.4.2 |
| 2 | Guest asked on | Not a future date. | 8.4.4 |
| 3 | Refund amount field | Owner and manager only. | 8.4.5 |
| 4 | Reason | 3 to 500 characters. | 8.4.3 |
| 5 | Cancel booking button | Cancels at once. | 8.4.1 |

## 8.5 Money received at the hotel

- **8.5.1** Owner, manager, front desk and accountant must be able to record money received by bank transfer, cash, Wise or card machine.
- **8.5.2** The amount must be from 1 rupiah to the balance.
- **8.5.3** The date received must not be in the future.
- **8.5.4** Each record must get a receipt number, and the system must email the guest.
- **8.5.5** When money is recorded for a room hold, the booking must become confirmed.
- **8.5.6** A repeated request with the same request key must record the money one time only.

Screen or flow: Record a payment

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Way paid | Bank, cash, Wise or card machine. | 8.5.1 |
| 2 | Amount | At most the balance. | 8.5.2 |
| 3 | Received on | Not a future date. | 8.5.3 |
| 4 | Reference | Optional, for example a bank reference. | 8.5.1 |
| 5 | Record button | Adds the payment and the receipt. | 8.5.4 |

## 8.6 Paid booking without a room

- **8.6.1** Staff must be able to give a "paid, needs a room" booking a different free room at the price that the guest paid.
- **8.6.2** After staff give the booking a room, the system must send M01.
- **8.6.3** The list of free rooms must show which rooms are too small for all guests.

Screen or flow: Give a paid booking a room

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Status | Shown until the booking has a room. | 8.6.1 |
| 2 | Free rooms | Rooms that are free for all nights. | 8.6.1 |
| 3 | Too small | Marked, and the system refuses it. | 8.6.3 |
| 4 | Give this room button | Sets the booking to Confirmed at the paid price. | 8.6.1 |
| 5 | Email note | The guest gets M01. | 8.6.2 |

## 8.7 Refunds

The system records refunds. A person sends the money from the bank of the hotel.

- **8.7.1** Owner, manager and accountant must be able to see refunds by status.
- **8.7.2** Owner, manager and accountant must be able to approve a refund with an amount from 1 rupiah to the paid amount. (Open item A-19)
- **8.7.3** When the approved amount differs from the calculated amount, the user must write a note of 3 to 500 characters.
- **8.7.4** After the money leaves the bank, the user must record the bank reference and the date.
- **8.7.5** The system must not send money by itself.
- **8.7.6** Only the owner and manager must be able to reject a refund, with a reason.
- **8.7.7** When no refund of a booking is open, its payment status must become refunded.
- **8.7.8** The system must refuse the record of a sent refund before a user approves the refund.
- **8.7.9** The date of a sent refund must not be in the future.
- **8.7.10** The approved refunds of one booking must not be more than the amount that the guest paid.

Screen or flow: Refunds screen

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Status tabs | Waiting, approved, done and rejected. | 8.7.1 |
| 2 | Refund row | Paid amount, percent of the rule and refund. | 8.7.1 |
| 3 | Approve and reject | Reject is for owner and manager. | 8.7.6 |
| 4 | Approve form | Amount and note. | 8.7.3 |
| 5 | Mark as paid form | Bank reference and date. | 8.7.4 |

## 8.11 Speed and security

- **8.11.1** With 50,000 bookings, 95 of 100 requests for the booking list must answer in less than 1 second.
- **8.11.2** Staff must be able to use each function of section 8 with a keyboard only.

## Test script

A second person runs each test by hand and marks the result. The next build file starts when all tests pass.

### T-180

- Set up: Cancel on 1 March for a guest who asked on 26 February
- Do: Cancel with a reason
- Expect: Refund 1,009,140, the amount for 26 February. Reversal lines exist.
- Requirements: 8.4.1, 8.4.2, 8.4.3, 8.4.4, 8.4.6
- [ ] Pass
- [ ] Fail, because:

### T-181

- Set up: Front desk and manager, and a "needs a room" booking
- Do: Change the refund amount
- Expect: Front desk cannot. Manager can. The second booking refunds all paid money.
- Requirements: 8.4.5, 8.4.7
- [ ] Pass
- [ ] Fail, because:

### T-182

- Set up: Balance 2,354,660
- Do: Record 3,000,000, then a future date, then 2,354,660 two times with one request key
- Expect: First two fail. One payment, one receipt, one email.
- Requirements: 8.5.1, 8.5.2, 8.5.3, 8.5.4, 8.5.6
- [ ] Pass
- [ ] Fail, because:

### T-183

- Set up: A room hold
- Do: Record the deposit
- Expect: Booking is confirmed.
- Requirements: 8.5.5
- [ ] Pass
- [ ] Fail, because:

### T-184

- Set up: "Paid, needs a room" booking
- Do: Give a free room
- Expect: Confirmed at the paid price, M01 sent.
- Requirements: 8.6.1, 8.6.2
- [ ] Pass
- [ ] Fail, because:

### T-185

- Set up: 2 open refunds
- Do: Approve one with a smaller amount and no note, add a note, record it, reject the other
- Expect: Note is necessary. No money moves by the system. Payment status becomes refunded.
- Requirements: 8.7.1, 8.7.2, 8.7.3, 8.7.4, 8.7.5, 8.7.6, 8.7.7
- [ ] Pass
- [ ] Fail, because:

### T-189

- Set up: Cancel with the database stopped after the free nights, then cancel two times
- Do: Press Cancel
- Expect: First run changes nothing. Then one cancellation and one refund. The second try shows the message.
- Requirements: 8.4.8, 8.4.9
- [ ] Pass
- [ ] Fail, because:

### T-190

- Set up: "Paid, needs a room" booking for 2 adults
- Do: Open the free room list
- Expect: A room for 1 adult shows as too small and the system refuses it.
- Requirements: 8.6.3
- [ ] Pass
- [ ] Fail, because:

### T-191

- Set up: A new refund, then 2 refunds
- Do: Record it before approval, then with a future date, then approve more than paid
- Expect: All 3 fail.
- Requirements: 8.7.8, 8.7.9, 8.7.10
- [ ] Pass
- [ ] Fail, because:

### T-192

- Set up: 50,000 bookings
- Do: Run the load test, then cancel a booking with a keyboard only
- Expect: Targets met.
- Requirements: 8.11.1, 8.11.2
- [ ] Pass
- [ ] Fail, because:
