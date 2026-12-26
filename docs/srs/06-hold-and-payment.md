# Room hold and payment

This part starts when the guest selects "Pay" and ends when the booking is confirmed or the room is free again. The pass check in each row is also the test for that requirement.

Release: stage 1. Screens: G05, G06, G07, G08, S02, S05, S18.

## F-HLD-1 What happens, step by step

1. The guest enters name, email, phone and arrival time on G05.
2. The guest sees the full price, the amount to pay now and the cancel rule on G06.
3. The guest selects "Pay".
4. The system checks the price, the stay rules and the free rooms again.
5. The system holds the room for 45 minutes.
6. The system reads old linked calendars again, outside the database transaction.
7. The system makes a DOKU payment link that stays open for 30 minutes.
8. The guest pays on the DOKU page (G07).
9. DOKU sends a signed payment message to the system.
10. The system confirms the booking, writes the bill and sends the receipt.
11. The guest sees G08. Staff see the booking on S02.

## F-HLD-2 Booking states

| State | Meaning | Event | Next state |
| --- | --- | --- | --- |
| Hold | The room is kept while the guest pays | Payment received | Confirmed |
| Hold | | Hold time ends | Expired |
| Expired | The room is free again | Late payment, room still free | Confirmed |
| Expired | | Late payment, room taken | Paid, needs new room |
| Paid, needs new room | We have the money but not the room | Staff give another room or date | Confirmed |
| Paid, needs new room | | Staff refund the guest | Canceled |
| Confirmed | The hotel expects the guest | Check-in | Checked in |
| Confirmed | | Cancel | Canceled |
| Confirmed | | Guest does not arrive | No-show |

## F-HLD-3 Hold the room

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| HLD-01 | Check price, stay rules and free rooms again when the guest selects "Pay". | Raise a rate after the search. G06 shows the new price and asks the guest to accept it. | G06 · reservations, date_overrides | Doc 03 FR-K3-01. NEW: price notice |
| HLD-02 | Write the hold, the booking, the payment plan and the room nights in one database transaction. | Force an error on the last write. The database keeps none of the rows. | G06 · reservations, reservation_items, payment_schedules, unit_nights | Doc 03 FR-K3-01 |
| HLD-03 | Accept only one booking for one room on one night. | Send 50 requests at the same time for the last Suite. Exactly 1 succeeds and 49 get "Room no longer free". | G06 · unit_nights | Doc 03 BR-01, AT-01 |
| HLD-04 | Count the check-in night and not the check-out night. | Book 10 to 12 March. A second guest can book 12 to 13 March in the same room. | G02 · unit_nights | Doc 03 BR-02 |
| HLD-05 | Remove ended holds for the requested rooms and dates before it writes a new hold. | End a hold and stop the background job. A new booking for that night succeeds. | G06 · unit_nights | FIX |
| HLD-06 | Keep a web hold for 45 minutes and a payment link for 30 minutes. | The hold end is 45 minutes after creation. The DOKU link end is 30 minutes after creation. | G06, G07 · reservations, payments | Doc 03 BR-05 |
| HLD-07 | Never let a second payment link stay open after the hold ends. | Retry at minute 40. The new link ends at or before minute 45. | G08 · payments | FIX |
| HLD-08 | Give a free room of the chosen type, lowest room number first. Try the next room if another guest takes it. | Two guests book Deluxe at the same time. They get two different rooms. | G06 · unit_nights, units | Doc 03 BR-33 |
| HLD-09 | Move bookings that have no confirmed room number when this frees one room for the full stay. | Set 2 Suites, one booked night 1 and the other night 2. A 2-night booking succeeds after one move. | G06, S03 · unit_nights, reservation_items | FIX |
| HLD-10 | Show a room type as free only if one room can take the full stay. | With both Suites fixed to their room numbers, the same search shows no Suite. | G02 · unit_nights, units | FIX |
| HLD-11 | Call no outside service while a database transaction is open. | A code test fails if a web request starts inside a transaction. The hold transaction takes less than 20 ms. | G06 · reservations | Doc 01 ARCH-02 |
| HLD-12 | Read a linked calendar again before payment if its last good read is older than 60 minutes. | Add a booking on the test calendar. The guest is stopped before the payment link. | G06, S18 · channel_listings, external_events, conflicts | Doc 04 Guard 5 |
| HLD-13 | Continue the booking and give staff a check task if that calendar does not answer in 8 seconds. | Block the calendar address. Payment opens and a task appears on S11. | S11 · operational_tasks | NEW. Decision D-01 |

## F-HLD-4 Protect the hotel from misuse

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| HLD-14 | Allow at most 2 unpaid web holds for one email address at one business. | The third hold shows "You already have 2 unpaid bookings". | G06 · reservations | Doc 03 BR-06 |
| HLD-15 | Run a bot check and allow 10 hold requests each minute from one address. | A request with no bot check token fails. Request 11 fails. | G06 · activity_logs | Doc 01 SEC-05 |
| HLD-16 | Stop online booking by a guest marked "Do not book", without showing the mark. | The guest sees only "Please contact the hotel". | G06 · guests | Doc 03 BR-24 |
| HLD-17 | Count one voucher use for each hold, and return it if the hold ends unpaid. | A voucher with 1 use works again after the hold ends. | G06 · promo_codes | Doc 03 BR-20 to BR-23 |

## F-HLD-5 Price and payment terms

Worked example: a Deluxe room, Friday and Saturday, rate 1,000,000 plus 10% on each weekend night. Service charge is 10% and tax is 10% on top of the service charge.

| Line | IDR |
| --- | --- |
| Room, 2 nights | 2,200,000 |
| Service charge | 220,000 |
| Tax | 242,000 |
| Total | 2,662,000 |
| Deposit now, 30% | 798,600 |
| Balance, due 14 days before arrival | 1,863,400 |

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| HLD-18 | Save a copy of the price and of the cancel rule with each booking. | Change the rate and the rule. The old booking shows the old values. | S05 · reservations | Doc 02 |
| HLD-19 | Offer full payment, deposit or pay at hotel, as the rate plan allows. | A plan with a 30% deposit shows the two amounts above. | G06 · policies, rate_plans, payment_schedules | Plan |
| HLD-20 | Make 1 to 3 payment parts whose sum is exactly the total. Put any rounding rest on the last part. | For each test total, the sum of the parts equals the total. | G06 · payment_schedules | Doc 03 BR-15 to BR-19 |
| HLD-21 | Ask for 100% now if the balance date is today or earlier. | Book 10 days before arrival with a 14-day rule. There is one part. | G06 · payment_schedules | Doc 03 BR-15 to BR-19 |
| HLD-22 | Confirm a pay-at-hotel booking with no payment, after the bot check and the hold limit. | The booking is confirmed and the bill shows the full balance. | G08 · reservations, folio_lines | Plan. Decision D-02 |
| HLD-23 | Charge in whole rupiah. Show other currencies only as an estimate with "Charged in IDR". | Select AUD. The payment link amount stays in IDR. | G06 · payments, fx_rates | Doc 03 BR-03, BR-04 |

## F-HLD-6 Payment messages

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| HLD-24 | Check the signature on the raw payment message before it reads the content. | Change one byte. The system answers 401 and changes nothing. | None · payments | Doc 01 SEC-11 |
| HLD-25 | Change nothing when the same payment message arrives again. | Send it twice. There is one payment line and one receipt. | S07 · payments, folio_lines | Doc 03 FR-K3-02 |
| HLD-26 | Keep the booking unconfirmed and alert staff if the paid amount is different. | Send a smaller amount. S02 shows an alert. | S02, S05 · payments, activity_logs | Doc 03 FR-K3-02 |
| HLD-27 | Confirm a late payment if all nights are still free. | End the hold, then send the payment. The booking is confirmed. | G08, S05 · unit_nights, reservations | Doc 03 BR-08 |
| HLD-28 | Set "Paid, needs new room" if a late payment finds a night taken. Create an urgent task and alert the owner and manager. | Fill the night, then send the payment. The task and two alerts appear. | S02, S11 · reservations, operational_tasks, message_logs | Doc 03 BR-08 |
| HLD-29 | Record money for a canceled or no-show booking, add a waiting refund and keep the booking closed. | Pay a canceled booking. A refund waits on S33. | S33 · folio_lines, refunds | Doc 03 BR-09 |
| HLD-30 | On first confirmation, write the bill lines and give the next receipt number with no gaps. | Confirm 20 bookings at the same time. The numbers run 1 to 20. | S07 · folio_lines, receipt_numbers | Doc 03 BR-28 to BR-32 |
| HLD-31 | After confirmation, tell the guest and the hotel, and send new room counts to booking sites. | Within 1 minute: guest email, staff alert and a new count on the test channel. | S02 · message_logs, channel_push_jobs | Doc 03 FR-K3-02. Founder: "they get notifications" |
| HLD-32 | Free the nights, return the voucher use and update booking sites when a hold ends unpaid. | 2 minutes after the hold end, the room shows as free on the site and test channel. | G02, S03 · unit_nights, promo_codes, channel_push_jobs | Doc 07 job 1 |
| HLD-33 | Close any open online link when staff record a cash or bank payment for the same part. | Record cash. The old link status becomes "Replaced". | S07 · payments | Doc 03 FR-K3-04 |

## F-HLD-7 What the guest sees when something fails

| Case | Message to the guest | What the system does |
| --- | --- | --- |
| Room taken during payment step | "This room is no longer free. Here are other rooms for your dates." | Shows G02 with free rooms |
| Price changed | "The price changed to Rp {amount}. Do you want to continue?" | Waits for the guest |
| DOKU does not answer | "We cannot open the payment page. Your room is kept until {time}." | Shows "Try again" |
| Card refused | "The payment did not go through. Try again or use QRIS." | Keeps the hold |
| Hold ended | "Your time ended. Search again to see if the room is free." | Frees the room |
| Voucher not valid | "This code does not work for these dates." | Shows the price without the code |

## F-HLD-8 Open decisions

| ID | Question | What the text above assumes |
| --- | --- | --- |
| D-01 | If an old Airbnb or Booking.com calendar does not answer, do we stop the booking or continue? | Continue, and staff check it |
| D-02 | For pay at hotel, must the guest confirm a phone number or give a card? | No. Only the bot check and the hold limit |
