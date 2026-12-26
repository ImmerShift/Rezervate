# 10 Messages by email

Release 1, build file 10 of 24.

## Before you start

| Item | Content |
|---|---|
| Read first | This file and `docs/build/CHECKLIST.md`. |
| Read for screens and messages | `docs/build/reference/section-23.md` |
| Read for tables | `docs/build/reference/section-23-data.md` |
| Read for requests | `docs/build/reference/section-23-requests.md` |
| Do not read | `docs/srs/rezervate-hotels/srs.html`, other build files and other reference files. |
| Make | Code and tests for the requirements of this file. |
| Done when | A person runs the test script and writes `docs/build/checks/10-messages.md` with `pass` on line 1. |

## 23.2 Sending

- **23.2.1** The system must queue each message in the same transaction as the event that causes it.
- **23.2.2** One event must send one message one time on each way, also when a job runs again.
- **23.2.3** When the provider accepts it, a queued message must go out within 60 seconds.
- **23.2.4** If a send fails, the system must try again after 1, 5, 30 and 120 minutes.
- **23.2.5** After the last failed try, the booking page must show the message as not sent, with the reason.
- **23.2.6** Staff must be able to send a message of a booking again.
- **23.2.8** If the receiver refuses an email, the system must mark the address and show it on the booking page.
- **23.2.9** A failed message must never undo or block a booking or a payment.
- **23.2.10** Each message must have one state: queued, held, sent, delivered, read or failed.
- **23.2.11** When a signed report of the provider arrives, the system must change the state of the message.
- **23.2.12** The system must refuse a provider report with a wrong signature.
- **23.2.13** The system must not send email to a marked address until staff change the address.

## 23.3 Sender and content

- **23.3.1** A guest email must show the hotel name as sender, and replies must go to the hotel email.
- **23.3.2** The sending domain must have its SPF, DKIM and DMARC records set.
- **23.3.3** A message must use the language of the booking, and English when that language has no text.
- **23.3.4** A text must use only the listed fields, and the system must replace each field one time.
- **23.3.5** No message must contain a password, card number, identity number or identity photo.
- **23.3.6** A link that opens guest data must stop working after its time limit.
- **23.3.7** Amounts must show in rupiah, with "Rp".
- **23.3.8** Dates must show day, month name and year, in the time zone of the hotel.

## 23.4 Message texts

- **23.4.1** Owner and manager must be able to change the text of guest messages of their hotel.
- **23.4.2** The system must refuse a text that drops a required field, such as the booking number in M01.
- **23.4.3** The user must be able to see a preview with sample data and send a test to their own address.
- **23.4.4** The user must be able to return to the standard text.

Screen or flow: Message texts of one hotel

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Message list | Code, name, way and on or off. | 23.6.1 |
| 2 | Language tabs | English and Indonesian. | 23.3.3 |
| 3 | Text field | The text with its fields. | 23.4.1 |
| 4 | Field list | Only these fields can be used. | 23.3.4 |
| 5 | Preview | The text with sample data. | 23.4.3 |
| 6 | Approval state | State of the WhatsApp template. | 23.4.7 |
| 7 | Test and reset | Send a test or return to the standard text. | 23.4.4 |

## 23.5 Consent and quiet hours

- **23.5.2** The guest details page (3.5) and online check-in (5) must show a box for WhatsApp messages that is not ticked.
- **23.5.3** A message about an active booking must not need marketing consent.
- **23.5.4** Marketing messages must go only to guests who agreed to marketing.
- **23.5.5** Each marketing message must give a simple way to stop.
- **23.5.6** The system must record an opt-out at once and apply it to all hotels of that business.
- **23.5.7** Between 22:00 and 07:00 hotel time, the system must hold messages that no guest action caused.
- **23.5.8** A held message must go at 07:05.
- **23.5.9** The stop page must say that the guest gets no more marketing messages, and it must not ask for a sign in.
- **23.5.10** A guest who stopped marketing must still get messages about an active booking.

Screen or flow: Stop page on a phone

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Message | No sign in. | 23.5.9 |
| 2 | Note | Booking messages still arrive. | 23.5.10 |

## 23.9 Records

- **23.9.1** The system must record each message with time, way, receiver, code, state and error.
- **23.9.2** The booking page must list the messages of the booking.
- **23.9.3** The system must delete message records after 24 months. (Open item A-38)

Screen or flow: Messages of one booking

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Message row | Code, way, state and time. | 23.9.1 |
| 2 | State | Sent, delivered, read or failed. | 23.2.10 |
| 3 | Send again | Sends one message again. | 23.2.6 |
| 4 | Note | Says why the way changed or why the address has a mark. | 23.2.8 |
| 5 | State column | The state of each message. | 23.9.2 |

## 23.13 Speed and security

- **23.13.1** The send job must send 1,000 waiting messages in less than 10 minutes when the provider accepts them.
- **23.13.2** The secret part of a stop link and of a report address must have at least 128 bits of randomness.

## Test script

A second person runs each test by hand and marks the result. The next build file starts when all tests pass.

### T-397

- Set up: A paid booking, with the send job run 2 times
- Do: Watch the queue
- Expect: One M01 on each way within 60 seconds. The booking does not wait for it.
- Requirements: 23.2.1, 23.2.2, 23.2.3, 23.2.9
- [ ] Pass
- [ ] Fail, because:

### T-398

- Set up: Email provider down, then a wrong WhatsApp number
- Do: Wait 3 hours and press "Send again"
- Expect: 5 tries, "not sent" with the reason, email used for WhatsApp, and the refused address marked.
- Requirements: 23.2.4, 23.2.5, 23.2.6, 23.2.8
- [ ] Pass
- [ ] Fail, because:

### T-399

- Set up: Booking in Indonesian
- Do: Read M01
- Expect: Hotel name as sender, Indonesian text, "Rp" amounts and full dates. Domain records pass a check.
- Requirements: 23.3.1, 23.3.2, 23.3.3, 23.3.7, 23.3.8
- [ ] Pass
- [ ] Fail, because:

### T-400

- Set up: A text with an unknown field and a sign in link 61 minutes old
- Do: Save and open
- Expect: The text is refused. No secret data in any message. The old link stops.
- Requirements: 23.3.4, 23.3.5, 23.3.6
- [ ] Pass
- [ ] Fail, because:

### T-401

- Set up: Manager, a WhatsApp template not yet approved
- Do: Change M01, remove the booking number, preview, reset
- Expect: Removal refused. Preview and reset work. The state shows, and the send goes by email.
- Requirements: 23.4.1, 23.4.2, 23.4.3, 23.4.4
- [ ] Pass
- [ ] Fail, because:

### T-402

- Set up: A guest with booking consent only, then STOP
- Do: Send M15 and a marketing message
- Expect: M15 goes. Marketing does not. After STOP, no marketing from any hotel of the business.
- Requirements: 23.5.2, 23.5.3, 23.5.4, 23.5.5, 23.5.6
- [ ] Pass
- [ ] Fail, because:

### T-403

- Set up: M26 on, a booking cancelled, a send due at 23:00
- Do: Run the clock
- Expect: The held message goes at 07:05. The cancelled booking gets nothing. Times match the table.
- Requirements: 23.5.7, 23.5.8
- [ ] Pass
- [ ] Fail, because:

### T-405

- Set up: A booking with 4 messages
- Do: Open it, then run the clock 25 months
- Expect: 4 records with states. Then the records are deleted.
- Requirements: 23.9.1, 23.9.2, 23.9.3
- [ ] Pass
- [ ] Fail, because:

### T-406

- Set up: A sent WhatsApp message
- Do: Send a signed "delivered" report, then an unsigned "read" report
- Expect: The message shows delivered. The system refuses the unsigned report.
- Requirements: 23.2.10, 23.2.11, 23.2.12
- [ ] Pass
- [ ] Fail, because:

### T-407

- Set up: An address that refused an email
- Do: Send M03, then change the address and send again
- Expect: Nothing goes to the old address. The new address gets the email.
- Requirements: 23.2.13
- [ ] Pass
- [ ] Fail, because:

### T-409

- Set up: A marketing message link
- Do: Press it, then make a payment
- Expect: The page asks for no sign in. The payment receipt arrives.
- Requirements: 23.5.9, 23.5.10
- [ ] Pass
- [ ] Fail, because:

### T-411

- Set up: 1,000 queued messages
- Do: Run the send job, then read the stop links
- Expect: Target met. Each secret part has 128 bits or more.
- Requirements: 23.13.1, 23.13.2
- [ ] Pass
- [ ] Fail, because:
