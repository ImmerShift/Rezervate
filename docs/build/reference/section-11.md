# Section 11 Guest bills and payments at the hotel: screens, messages, errors and timed jobs

Build only what the requirements of your build file need. Some rows belong to a later release.

This section covers the bill of a booking and extra charges. It also covers payment links, damage deposits, cash shifts, day closing and month lock. Money received at the desk is in 8.5, and refunds are in 8.7.

## 11.3 Extra charges

Screen or flow: Add a charge to a bill

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Category | One of the list. | 11.3.2 |
| 2 | Amount | Rupiah for one. | 11.3.6 |
| 3 | Quantity | 1 to 999. | 11.3.6 |
| 4 | Preview | Charge, service charge, tax and total. | 11.3.7 |
| 5 | Bill part | B at first. | 11.2.2 |
| 6 | Add button | Adds the line one time. | 11.1.9 |

## 11.4 Bill documents

Official tax documents and company invoices are in section 28.

## 11.5 Payment link for a deposit or a third party

Screen or flow: Staff make a payment link, and the payer pays

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Amount | Rupiah, at most the open balance. | 11.5.9 |
| 2 | Reason | Shown to the payer. | 11.5.1 |
| 3 | Payer name | Person or company. | 11.5.1 |
| 4 | Send link | Sends M21. | 11.5.6 |
| 5 | Open links | With the end date. | 11.5.3 |
| 6 | Cancel link | Stops it. | 11.5.7 |

## 11.6 Damage deposit

Screen or flow: Damage deposit of one stay

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Amount | Money that the hotel holds. | 11.6.1 |
| 2 | Way | Cash, card machine or link. | 11.6.2 |
| 3 | Return | In full or in part. | 11.6.3 |
| 4 | Kept part | Becomes a damage charge. | 11.6.4 |
| 5 | Reason | Necessary for a kept part. | 11.6.4 |
| 6 | Note | Shows the charge before Save. | 11.6.4 |

## 11.7 Cash shifts

Screen or flow: Close a cash shift

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Start amount | Cash at the start of the shift. | 11.7.1 |
| 2 | Cash movements | Payments and refunds of the shift. | 11.7.3 |
| 3 | Expected cash | Start plus payments minus refunds. | 11.7.4 |
| 4 | Counted cash | Amount the user counts. | 11.7.5 |
| 5 | Difference note | Necessary when the difference is not 0. | 11.7.6 |
| 6 | Close button | Locks the shift. | 11.7.7 |

## 11.8 Day closing

Screen or flow: Day closing screen

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Date to close | The current business date. | 11.8.4 |
| 2 | Open items | Missed arrivals, departures, rooms and shifts. | 11.8.1 |
| 3 | No show button | Marks a missed arrival. | 11.8.2 |
| 4 | Day figures | Guests, room income and money received. | 11.8.3 |
| 5 | Close button | Saves the record and moves the date. | 11.8.5 |

## 11.9 Month lock

Screen or flow: Lock and unlock a month

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Month list | State and person. | 11.9.1 |
| 2 | Lock button | Stops new lines in the month. | 11.9.2 |
| 3 | Unlock button | Owner only, with a reason. | 11.9.4 |
| 4 | Warning | Days with no day closing. | 11.9.5 |

## 11.10 Data

The tables cashier_shifts, night_audit_runs and payment_authorizations are in the base schema. The table damage_deposits and the column folio_lines.cashier_shift_id are new. Locked months are a setting of the business in accounts.

## 11.11 Interfaces

#### Messages

| Message | Sent when | Receiver | Content |
|---|---|---|---|
| M21 Payment request | Staff make a payment link | Payer | Amount, reason, hotel and a link that works for 7 days. |
| M45 Bill by email | Staff send a bill | Guest or company | Hotel, booking number, total, balance and the PDF. |

#### Timed jobs

| Job | Frequency | Work |
|---|---|---|
| Day closing check | Each day at 12:00 hotel time | Alerts the manager if the previous business date is not closed. |

## 11.12 Error messages

| Code | Condition | Message shown to staff | System action |
|---|---|---|---|
| MONTH_LOCKED | The business date is in a locked month | This month is locked. Use today. | No line. |
| SHIFT_REQUIRED | A cash action without an open shift | Open a cash shift first. | No change. |
| SHIFT_OPEN | The user has a shift open | You have an open shift. Close it first. | No new shift. |
| ALREADY_CLOSED | The date has a closing | This date is closed. | No change. |
| AMOUNT_TOO_LARGE | A return is above the deposit | The amount is more than the deposit. | No change. |
| LINK_EXPIRED | The payment link ended | This link ended. Ask the hotel for a new one. | No payment. |

## 11.13 Tests

The business date is 12 March 2027. The example booking has a balance of 2,354,660.
