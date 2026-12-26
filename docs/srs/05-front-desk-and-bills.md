# Front desk, bills and closing

Staff must run a full day from the room calendar, the day screen and the booking screen.

Release: stage 2. Screens: S02 to S09, S33.

## F-FDK-1 Day screen and calendar

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| FDK-01 | Show today: arrivals, departures, in-house guests, unpaid balances, rooms not ready, bookings without a room number, open clashes, ending holds and late tasks. | Each count opens its list. | S02 · reservations, units, conflicts, operational_tasks | Doc 05 FR-UX-28 |
| FDK-02 | Show the commission saved this month by direct bookings, from the rate the hotel sets. | At 17%, a direct booking of 1,000,000 adds 170,000. | S02 · reservations, accounts | Doc 05 FR-UX-28 |
| FDK-03 | Show a calendar with rooms as rows and dates as columns, with a color and a text label for each state. | A color-blind user can read the state. | S03 · unit_nights, reservations, blocks, external_events | Doc 05 FR-UX-29 |
| FDK-04 | Let staff move a booking to another free room by drag or by menu. | A move onto a booked room is refused and nothing changes. | S03 · unit_nights, reservation_items | Doc 05 FR-UX-29 |
| FDK-05 | Let staff make a booking, an offer or a block by selecting empty dates. | The form opens with the room and dates. | S03, S06 · reservations, blocks | Doc 05 FR-UX-29 |
| FDK-06 | Show 40 rooms and 60 days and respond to scroll in under 0.2 seconds. | A test with sample data passes. | S03 · unit_nights | NEW |
| FDK-07 | Update open calendars when another user or a booking site changes a room, within 10 seconds. | Two screens show the same state. | S03 · unit_nights | NEW |

## F-FDK-2 Bookings at the desk

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| FDK-08 | Let staff make a booking with source website, WhatsApp, phone, walk-in or agent. | The source shows in reports. | S06 · reservations | Doc 05 FR-UX-31 |
| FDK-09 | Let only a manager or owner change the price by hand, with a reason. | A front desk user sees no price box. | S06 · reservations, activity_logs | Doc 05 FR-UX-31 |
| FDK-10 | Let staff confirm with no deposit, or keep an option hold of 2 to 72 hours, with or without a payment link. | The hold ends by itself. | S06 · reservations, payments | Doc 05 FR-UX-31 |
| FDK-11 | Search bookings by number, name, email, phone, room and date. | Part of a name finds the booking. | S04 · reservations, guests | NEW |
| FDK-12 | Show on one screen: stay, rooms, guest notes, check-in state, bill, messages and history. | A desk user finds all without another page. | S05 · reservations, guests, folio_lines, message_logs | Doc 05 FR-UX-30 |
| FDK-13 | Require a room number before check-in. | Check-in without a room is refused. | S05 · reservation_items | Doc 03 FR-K1-01 |
| FDK-14 | Warn if the room is not clean at check-in. A manager can override with a reason. | A dirty room shows a warning. | S05 · units, activity_logs | NEW |
| FDK-15 | At check-out, show the balance, mark the room dirty and make a cleaning task. | The room appears on S10. | S05, S10 · units, housekeeping_tasks | Doc 03 |
| FDK-16 | Let a guest extend, shorten or change rooms during the stay, with the new price shown first. | A one-night extension adds one night line. | S05 · reservation_items, unit_nights, folio_lines | Doc 03 FR-K1-05 |

## F-BIL-1 Bill

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| BIL-01 | Keep 3 parts on each bill: A for room, B for personal extras, C for a company or group. | A company pays A and the guest pays B. | S07 · folio_lines | Doc 03 BR-34 |
| BIL-02 | Show charges, payments and balance for each part and for the whole bill. | Balance equals charges minus payments. | S07 · folio_lines | Doc 03 FR-K5-01 |
| BIL-03 | Move a line between parts with a minus line and a plus line. | The total does not change. | S07 · folio_lines | Doc 03 FR-K5-02 |
| BIL-04 | Let staff add a charge with a category, amount, tax and note. | A minibar charge appears in part B. | S07 · folio_lines | Doc 05 FR-UX-30 |
| BIL-05 | Record cash, bank transfer, card machine and Wise payments by staff. | Each method shows in the daily money report. | S07 · payments, folio_lines | Doc 02 |
| BIL-06 | Reverse a wrong line with a new line and a reason. Only owner, manager or accountant can do it. | Both lines stay visible. | S07 · folio_lines | Doc 01 SEC-07 |
| BIL-07 | Accept a charge from another business of the same owner, when the hotel links it. | A restaurant charge can post to part B with its source. | S07 · folio_lines | Founder: room charge. Kept for later modules |
| BIL-08 | Make a receipt, a tax invoice with company tax number and a cancel note as PDF. | The PDF totals equal the bill. | S07, G09 · folio_lines, receipt_numbers | Doc 03 FR-K5-03 |
| BIL-09 | Send a signed payment link for a deposit or a third-party payer, with the reason and a signature. | The paid link adds a line and a signed PDF. | S07, G16 · payment_authorizations | Doc 03 FR-K3-07 |

## F-BIL-2 Cancel and refund

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| BIL-10 | Calculate the refund from the saved rule and never give more than the guest paid. | A table of dates gives the expected amounts. | S05 · reservations, refunds | Doc 03 BR-10 to BR-14 |
| BIL-11 | Put each refund in a waiting list. Owner, manager or accountant approves it and records the bank reference. | A front desk user cannot approve. | S33 · refunds | Doc 01 SEC-07 |
| BIL-12 | Free the nights at once when a booking is canceled and update booking sites. | The room shows free within 1 minute. | S05 · unit_nights, channel_push_jobs | Doc 03 |

## F-BIL-3 Shifts, night closing and month lock

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| BIL-13 | Let a cashier open a shift with a start amount and close it with a counted amount. | The screen shows expected, counted and difference. | S08 · cashier_shifts | Doc 03 BR-38 |
| BIL-14 | Link each cash payment to the open shift. | A cash payment with no open shift asks the user to open one. | S07 · cashier_shifts, folio_lines | Doc 03 BR-38 |
| BIL-15 | Guide the night closing: missed arrivals, pending departures, bookings without room, open shifts, open clashes. | Staff see each list before closing. | S09 · night_audit_runs | Doc 03 FR-K5-06 |
| BIL-16 | Mark missed arrivals as no-show if staff choose, apply the rule and free later nights. | The freed nights show as free. | S09 · reservations, unit_nights | Doc 03 BR-39 |
| BIL-17 | Save a fixed record of the day and move the business date forward by 1 day. Only one closing for each date. | A second run for the same date is refused. | S09 · night_audit_runs, properties | Doc 03 BR-39 |
| BIL-18 | Let the owner or accountant lock a month. New lines cannot use a date in that month. | A backdated line is refused. A correction posts on today. | S24 · accounts, folio_lines | Doc 03 BR-35 |
| BIL-19 | Keep imported old payments out of live cash totals. | An imported payment does not change today's cash. | S24 · folio_lines | Doc 03 BR-36 |
