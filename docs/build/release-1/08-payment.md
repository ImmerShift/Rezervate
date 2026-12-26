# 08 Payment gateway and payment

Release 1, build file 8 of 24.

## Before you start

| Item | Content |
|---|---|
| Read first | This file and `docs/build/CHECKLIST.md`. |
| Read for screens and messages | `docs/build/reference/section-03.md`, `docs/build/reference/section-07.md` |
| Read for tables | `docs/build/reference/section-03-data.md`, `docs/build/reference/section-07-data.md` |
| Read for requests | `docs/build/reference/section-03-requests.md`, `docs/build/reference/section-07-requests.md` |
| Do not read | `docs/srs/rezervate-hotels/srs.html`, other build files and other reference files. |
| Make | Code and tests for the requirements of this file. |
| Done when | A person runs the test script and writes `docs/build/checks/08-payment.md` with `pass` on line 1. |

## 7.4 Payment gateway

- **7.4.1** Only an owner with a new second factor code must be able to save the keys of the payment gateway.
- **7.4.2** The system must store each gateway key encrypted and must show only its last 4 characters.
- **7.4.3** An owner must be able to test the saved keys with the payment gateway.
- **7.4.4** After a change of the keys, the system must email each owner.
- **7.4.5** While the keys are test keys, each page of the hotel must show a test banner.
- **7.4.6** Each business must use its own account at its payment gateway, so that guest money goes to the hotel. (Open item A-18)
- **7.4.7** Each business must have its own address for the payment messages of each gateway.
- **7.4.8** Logs and change records must not hold a gateway key.
- **7.4.9** An owner must be able to choose the payment gateway of the business from the list of Rezervate. (Open item A-112)
- **7.4.10** Rezervate must never hold, receive or send the money of a guest.
- **7.4.11** The payment tab must show the key fields that the chosen gateway needs.
- **7.4.12** A gateway on the list must give a payment page, a signed payment message, a status request and a test mode.

Screen or flow: Settings, payment tab

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Test banner | Shown while the keys are test keys. | 7.4.5 |
| 2 | Secret | Only the last 4 characters. | 7.4.2 |
| 3 | Second factor code | Required to save the keys. | 7.4.1 |
| 4 | Test keys button | Asks the payment gateway to accept the keys. | 7.4.3 |
| 5 | Answer | The result of the last test. | 7.4.3 |
| 6 | Address for payment messages | Own address for each business. | 7.4.7 |
| 7 | Payment gateway | Chosen from the list. | 7.4.9 |

## 7.6 Payment messages and a change of gateway

These rules apply to each gateway of the list. Rezervate builds the connection of a gateway 1 time. A new gateway is 1 new build file.

- **7.6.1** The system must refuse a payment message whose signature or token is wrong for its gateway.
- **7.6.2** The system must compare the invoice number and amount of each payment message with its record before it records money.
- **7.6.3** A repeated payment message must not record a second payment.
- **7.6.4** After a change of gateway, an open payment link must stay with the gateway that made it.
- **7.6.5** The payment rules of 3.5 and 4.3 must apply to each gateway.

## 3.5 Payment

This section starts after the room hold exists, and it ends when the booking is Confirmed or expired.

#### Payment link

- **3.5.1** After the database transaction ends, the system must ask the payment gateway for a payment link for the amount due today.
- **3.5.2** The system must not call the payment gateway while a database transaction is open.
- **3.5.3** A payment link must end after 30 minutes or when the room hold ends, whichever is first.
- **3.5.4** If less than 2 minutes remain on the room hold, the system must not make a payment link.
- **3.5.5** If the gateway fails or does not answer in 10 seconds, the system must keep the hold and show this message: "The payment page is not available. We reserve your room until {time}. Try again."
- **3.5.6** The guest must be able to ask for a new payment link while the room hold is active. The limit is 5 links for one payment part.
- **3.5.7** When the system makes a new payment link, it must mark the earlier open link for the same part as superseded.
- **3.5.8** The system must not receive, save or log card numbers. The guest types card data only on the payment gateway page.

#### Payment message

- **3.5.9** The system must refuse a payment message with a wrong signature or a time error of more than 300 seconds. It answers 401 and changes no data.
- **3.5.10** The system must answer a correct payment message within 5 seconds. If the database fails, it must answer 500, so that the payment gateway sends the message again.
- **3.5.11** If a payment message repeats for a payment that is already paid, the system must change nothing.
- **3.5.12** If the paid amount is different from the requested amount, the system must not mark the payment as paid. It must alert the hotel.
- **3.5.13** When a correct payment arrives before the room hold expires, the system must set the booking to Confirmed.
- **3.5.14** In the same database transaction, the system must change the night rows to confirmed, write the bill lines and give a receipt number.
- **3.5.15** A late payment arrives after the room hold expired. If all its nights are available, the system must reserve them again and set the booking to Confirmed.
- **3.5.16** If a late payment arrives and a night is not available, the system must set the booking to "paid, needs a room" and alert the hotel.
- **3.5.17** When a booking becomes Confirmed, the system must send a confirmation to the guest and a notice to the hotel.

#### Release of the room

- **3.5.18** If the guest does not pay in 45 minutes, the system must release the room.
- **3.5.19** When the system releases a room, it must return the voucher use and close the open payment links.
- **3.5.20** The guest must be able to cancel an unpaid room hold from the booking page, and the system must then release the room.
- **3.5.21** If a room hold is more than 3 minutes old and not paid, the system must send one email with the payment link.
- **3.5.22** If a payment link ends with no message, the system must ask the gateway for the status after 5 and 30 minutes and 6 hours.

#### Result page

- **3.5.23** While the booking status is "hold", the result page must ask for the status every 3 seconds for 2 minutes, and then every 15 seconds.
- **3.5.24** For a Confirmed booking, the result page must show the booking number, the paid amount, the balance, the balance due date and the receipt number.
- **3.5.25** The result page must show only the first letter and the domain of the email address, for example a***@example.com.
- **3.5.26** If a payment arrived but no room is available, the result page must show this message: "We received your payment. The hotel will contact you."
- **3.5.27** The booking page must open only with its private link or after the guest signs in with the same email address.

Screen or flow: Result page on a computer and on a phone

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Status | Confirmed, waiting for payment, not paid, hotel will contact you, or cancelled. | 3.5.23 |
| 2 | Booking number | Number with the hotel prefix. | 3.4.19 |
| 3 | Email line | Part of the address only. | 3.5.25 |
| 4 | Amounts | Paid, balance, due date and receipt number. | 3.5.24 |
| 5 | Open my booking | Opens the private booking page. | 3.5.27 |

## Test script

A second person runs each test by hand and marks the result. The next build file starts when all tests pass.

### T-36

- Set up: Hold made 44 minutes ago
- Do: Ask to pay again
- Expect: No link, because less than 2 minutes remain. A new hold gets a 30 minute link.
- Requirements: 3.5.1, 3.5.2, 3.5.3, 3.5.4
- [ ] Pass
- [ ] Fail, because:

### T-37

- Set up: The payment gateway does not answer
- Do: Press Pay
- Expect: The message shows and the hold stays.
- Requirements: 3.5.5
- [ ] Pass
- [ ] Fail, because:

### T-38

- Set up: One open link
- Do: Ask for a new link 5 times
- Expect: Each new link closes the earlier one. The system refuses the sixth request.
- Requirements: 3.5.6, 3.5.7
- [ ] Pass
- [ ] Fail, because:

### T-39

- Set up: A paid test booking
- Do: Read database and logs
- Expect: No card number is present.
- Requirements: 3.5.8
- [ ] Pass
- [ ] Fail, because:

### T-40

- Set up: Payment message with a wrong signature
- Do: Send it
- Expect: 401 and no change.
- Requirements: 3.5.9
- [ ] Pass
- [ ] Fail, because:

### T-41

- Set up: Correct payment message
- Do: Send it two times
- Expect: Each answer in less than 5 seconds. One payment line.
- Requirements: 3.5.10, 3.5.11
- [ ] Pass
- [ ] Fail, because:

### T-42

- Set up: Message with a lower amount
- Do: Send it
- Expect: Payment stays pending. The hotel gets M09.
- Requirements: 3.5.12
- [ ] Pass
- [ ] Fail, because:

### T-43

- Set up: Room hold
- Do: Send a correct message
- Expect: Confirmed, confirmed night rows, bill lines, receipt, M01 and M17.
- Requirements: 3.5.13, 3.5.14, 3.5.17
- [ ] Pass
- [ ] Fail, because:

### T-44

- Set up: Expired hold, room free
- Do: Send a paid message
- Expect: Confirmed.
- Requirements: 3.5.15
- [ ] Pass
- [ ] Fail, because:

### T-45

- Set up: Expired hold, room taken
- Do: Send a paid message
- Expect: "Paid, needs a room", M08 and the result page message.
- Requirements: 3.5.16, 3.5.26
- [ ] Pass
- [ ] Fail, because:

### T-46

- Set up: Room hold without payment
- Do: Wait 45 minutes
- Expect: Room released, voucher use returned, links closed.
- Requirements: 3.5.18, 3.5.19
- [ ] Pass
- [ ] Fail, because:

### T-47

- Set up: Unpaid room hold
- Do: Press Change or cancel, then select Yes
- Expect: The system releases the room, returns the voucher use and closes the payment links.
- Requirements: 3.5.20
- [ ] Pass
- [ ] Fail, because:

### T-48

- Set up: Room hold without payment
- Do: Wait
- Expect: M02 after 3 minutes. The system asks the payment gateway for the status at 10:35, 11:00 and 16:30 for a hold that starts at 10:00.
- Requirements: 3.5.21, 3.5.22
- [ ] Pass
- [ ] Fail, because:

### T-49

- Set up: Paid test booking
- Do: Return from the payment gateway, then open the booking address without the token
- Expect: Result shows number, amounts, receipt and a***@example.com. No access without the token.
- Requirements: 3.5.23, 3.5.24, 3.5.25, 3.5.27
- [ ] Pass
- [ ] Fail, because:

### T-159

- Set up: Owner
- Do: Save keys with an old code, then with a new one, and test
- Expect: First fails. Keys save, M13 goes out, and only 4 characters show.
- Requirements: 7.4.1, 7.4.2, 7.4.3, 7.4.4
- [ ] Pass
- [ ] Fail, because:

### T-160

- Set up: 2 businesses with test keys
- Do: Open each booking page and send a payment message to each
- Expect: Test banner shows. Each message goes to its own business.
- Requirements: 7.4.5, 7.4.6, 7.4.7
- [ ] Pass
- [ ] Fail, because:

### T-169

- Set up: New gateway keys
- Do: Save them and search the logs and the change records
- Expect: No key.
- Requirements: 7.4.8
- [ ] Pass
- [ ] Fail, because:

### T-172

- Set up: An owner and a gateway in test mode
- Do: Choose the gateway, save its keys and take 1 test payment
- Expect: The tab shows the key fields. The money goes to the account of the hotel.
- Requirements: 7.4.9, 7.4.11, 7.4.10, 7.4.12
- [ ] Pass
- [ ] Fail, because:

### T-173

- Set up: A test account of a gateway
- Do: Send a message with a wrong token, a wrong amount and the same correct message 2 times
- Expect: The system refuses the first, records no money for the second and records 1 payment for the third.
- Requirements: 7.6.1, 7.6.2, 7.6.3
- [ ] Pass
- [ ] Fail, because:

### T-174

- Set up: An open link of one gateway, then a change to a second gateway
- Do: Pay the old link, then make a new booking
- Expect: The first gateway records the old payment. The second gateway records the new one.
- Requirements: 7.6.4, 7.6.5
- [ ] Pass
- [ ] Fail, because:
