# Section 4 Guest booking page: screens, messages, errors and timed jobs

Build only what the requirements of your build file need. Some rows belong to a later release.

This section covers the page of one booking: its details, the payment of the balance, receipts, cancellation, change requests and the optional guest account. The staff work on these requests is in section 8.

## 4.7 Guest account

The account is optional. It lists the bookings of one email address at one hotel business.

Screen or flow: Sign in and booking list on a computer and on a phone

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Email | Address that the guest used for the booking. | 4.7.1 |
| 2 | Send code button | Sends M10 after the bot check. | 4.7.5 |
| 3 | Code boxes | 6 digits. | 4.7.2 |
| 4 | Google button | A second way to sign in. | 4.7.6 |
| 5 | Booking row | Number, arrival date and status. | 4.7.8 |
| 6 | Open button | Opens the booking page. | 4.7.8 |
| 7 | Sign out | Ends the session. | 4.7.7 |

## 4.9 Interfaces

Requests A06, A07 and A10 are in 3.5.6 and section 3.10. The requests below are new.

#### Timed jobs

| Job | Frequency | Work |
|---|---|---|
| Balance reminder | Each hour | Sends M15 for parts due today or in 3 days, when the hotel time is 09:00. It records the time, so that one part gets each reminder one time. |
| Overdue balance | Each day at 10:00 hotel time | Makes 1 staff alert for each open part with a due date before today. |

#### Messages

| Message | Sent when | Receiver | Content |
|---|---|---|---|
| M03 Payment received | A balance payment is paid | Guest | Amount, receipt number, balance left and booking link. |
| M04 Booking cancelled | Staff cancel a booking, or a guest cancels an unpaid room hold | Guest and hotel | Booking number, dates and refund amount. |
| M05 Refund sent | Staff record a refund as paid | Guest | Amount, date and bank reference. |
| M06 Request answer | Staff close a request | Guest | Answer of the staff and booking link. |
| M07 Guest request | A guest sends a request | Owner, manager and front desk | Guest name, message, stay, refund for today and link for staff. |
| M10 Sign in code | A guest asks for a code | Guest | Code and its time limit. |
| M15 Balance reminder | 3 days before the due date and on the due date | Guest | Amount, due date and booking link. |

## 4.10 Error messages

These codes are new. Section 3.11 gives the other codes.

| Code | Condition | Message shown to the guest | System action |
|---|---|---|---|
| CODE_WRONG | The code is not correct | This code is not correct. | Counts 1 wrong try. |
| CODE_EXPIRED | The code is older than 10 minutes | This code is too old. Ask for a new code. | No session. |
| TOO_MANY_ATTEMPTS | 5 wrong tries, or too many requests | Too many tries. Ask for a new code. | Ends the code. |
| LOGIN_FAILED | The Google token is not valid | Google sign in did not work. Try again. | No session. |
| UNAUTHENTICATED | No session, or the session ended | Sign in to continue. | Shows the sign in form. |
| STATE_NOT_ALLOWED | The booking status does not permit the action | This action is not possible for this booking. | No change. |

## 4.12 Tests

The example booking is EXV-2027-00001 for 12 to 14 March 2027. The total is 3,363,800, and the guest paid 1,009,140 on 1 February. The balance is due on 26 February. The full refund ends on 26 February, and the 50 percent refund ends on 5 March.
