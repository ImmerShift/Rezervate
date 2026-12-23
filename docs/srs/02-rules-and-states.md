# Rules and states

These rules are always true in every part of the product. Each rule has its own test.

## F-GEN-1 Words we use

| Word | Meaning | Name in the database |
| --- | --- | --- |
| Business | The company that pays for Rezervate. It owns its data | accounts |
| Hotel | One property of a business. A villa estate is also a hotel | properties |
| Room | One physical room or villa that can be sold | units |
| Room type | A group of rooms sold as the same product | unit_types |
| Booking | One stay order by one guest, for one or more rooms | reservations |
| Hold | A booking that keeps rooms for a short time before payment | reservations |
| Guest | The person who books or stays | guests |
| Bill | All charges and payments of one booking | folio_lines |
| Booking site | An outside website such as Agoda or Booking.com (OTA) | channel tables |
| Voucher | A discount code that the hotel makes | promo_codes |
| Business date | The hotel's working day. Night closing moves it forward | properties |

## F-GEN-2 Money, dates and records

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| GEN-01 | Store and calculate money as whole rupiah. It never uses decimal number types for money. | A code check finds no decimal type in a money column or calculation. | S07 · folio_lines, payments | Doc 02 DB-01 |
| GEN-02 | Read all stay dates in the hotel's time zone. The default is Asia/Makassar. | A booking made at 00:30 local time shows the correct local date. | S03 · properties, accounts | Doc 02 DB-03 |
| GEN-03 | Store all moments in time as UTC and show them as local time with the zone name. | The check-in time shows "15:00 WITA". | G09 · reservations | Doc 05 FR-UX-02 |
| GEN-04 | Show dates with the day first and the month as a word. | A date shows as "Fri 12 Feb 2027". | G06, S05 · reservations | Doc 05 FR-UX-02 |
| GEN-05 | Never change or delete a bill line. A correction is a new line that points to the old line. | A direct database update of a bill line fails. | S07 · folio_lines | Doc 02 DB-06 |
| GEN-06 | Keep the data of each business apart inside the database. | With business A selected, a query returns no row of business B. With no business selected, it returns nothing. | S35 · accounts | Doc 02 DB-04 |
| GEN-07 | Record who did each sensitive change, when, and what changed, without secrets. | Change a rate. The log shows the user, the time and both values. | S32 · activity_logs | Doc 01 SEC-13 |
| GEN-08 | Give each booking a short number with the hotel's own prefix. | Two hotels get numbers with different prefixes. | S05 · accounts, reservations | Doc 02. FIX: no fixed "INS" |
| GEN-09 | Use no preset that belongs to one hotel. Fines, staff pools, quiet hours and service lists start empty or neutral. | A new business shows no Inspirit value anywhere. | S30 · accounts, house_rules, guest_service_catalog | FIX |
| GEN-10 | Record the staff member or channel that made each sale. | A desk sale shows the user. A site sale shows the site. | S07 · folio_lines, reservations | Plan |

## F-GEN-3 Booking states

| ID | From state | Event | To state | Condition | Pass check | Screen and data |
| --- | --- | --- | --- | --- | --- | --- |
| ST-01 | None | Staff send an offer | Quote | No room is held | No room night is taken. | S25 · proposals, reservations |
| ST-02 | None | Guest, chat or staff reserve | Hold | All nights free | Room nights exist with a hold end time. | G06 · reservations, unit_nights |
| ST-03 | Quote | Guest accepts | Hold | All nights free | Room nights exist after accept. | G11 · proposals, unit_nights |
| ST-04 | Hold | Payment or desk deposit | Confirmed | Amount matches | A wrong amount does not confirm. | G08 · reservations |
| ST-05 | Hold | Time ends | Expired | No payment | Room nights are removed. | S05 · reservations |
| ST-06 | Expired | Late payment | Confirmed | All nights still free | Booking shows confirmed once. | G08 · unit_nights |
| ST-07 | Expired | Late payment | Paid, needs new room | A night is taken | Urgent task appears. | S11 · reservations |
| ST-08 | Paid, needs new room | Staff move the stay | Confirmed | New nights free | Old nights are gone and new ones exist. | S05 · unit_nights |
| ST-09 | Paid, needs new room | Staff refund | Canceled | Refund recorded | Refund is in the waiting list. | S33 · refunds |
| ST-10 | Confirmed | Check in | Checked in | Room number set | Refused without a room number. | S05 · reservations, units |
| ST-11 | Confirmed | Cancel | Canceled | Staff approve. Refund follows the saved rule | Refund equals the saved rule. | S05 · reservations, refunds |
| ST-12 | Confirmed | Night closing or desk | No-show | Arrival date passed | Later nights are free. | S09 · reservations, unit_nights |
| ST-13 | Checked in | Check out | Checked out | Balance paid or approved by a manager | Refused with a balance and no approval. | S05 · reservations, units |

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| GEN-11 | Allow only the state changes in the table above. | Try to check in a canceled booking. The system refuses. | S05 · reservations | Doc 03 FR-K1-01 |
| GEN-12 | Save the old state, the new state, the user and the time for each change. | The booking history shows each step. | S05 · activity_logs | NEW |

## F-GEN-4 Other state lists

| Item | States in order | Notes |
| --- | --- | --- |
| Booking payment | Unpaid, Deposit paid, Paid in full, Refund waiting, Refunded | Follows the bill |
| Payment link | Waiting, Paid, Ended, Failed, Replaced | One open link for each payment part |
| Room cleaning | Dirty, Clean, Inspected, Out of order | Check-out sets Dirty |
| Task | New, Assigned, Seen, In progress, Done, Checked, Canceled | "Seen" means the staff member accepted it |
| Booking site clash | Open, Solved, Ignored | |
| Chat | AI answers, Waiting for staff, Staff answer | |
| Offer | Draft, Sent, Seen, Accepted, Ended, Declined | |
| Refund | Waiting, Approved, Paid, Refused | |
| Villa statement | Draft, Approved, Paid | |
