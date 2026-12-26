# Section 3 Web booking engine: screens, messages, errors and timed jobs

Build only what the requirements of your build file need. Some rows belong to a later release.

## 3.9 Data

Each table with hotel data has an account_id column and forced row level security. One hotel cannot read the data of a different hotel.

| Step | Tables read | Tables written |
|---|---|---|
| Search and room pages | rooms, rates, date rules, night rows, vouchers | search_logs |
| Cart | the same, and extras | booking_step_events |
| Pay | the same, and the cancel rule | idempotency_keys, guests, reservations, reservation_items, reservation_addons, payment_schedules, unit_nights, promo_codes, reference_numbers, consents, payments |
| Payment message | payments, reservations | payments, reservations, unit_nights, payment_schedules, folio_lines, receipt_numbers, message_logs, staff_alerts |
| Release of the room | reservations | reservations, unit_nights, payment_schedules, payments, promo_codes, message_logs |

## 3.10 Interfaces

All requests and answers use JSON. Addresses start with /api/v1. An "N" in the column "Required" means the field is optional.

#### Payment gateway

The system calls the payment gateway outside database transactions and waits at most 10 seconds.

| Call | Time of call | Data sent | Data kept |
|---|---|---|---|
| Create a payment page | After a room hold, and when the guest asks to pay again | Invoice number, amount, link life in minutes, guest name, email and phone, return address, message address of the hotel | Page address and end time |
| Ask payment status | Timed job, or a staff member | Invoice number | Status, amount and transaction number of the gateway |

The builder must read the current documents of the gateway for field names and signature method, and record the document version in the source code (open item A-07).

#### Timed jobs

| Job | Frequency | Work |
|---|---|---|
| Release rooms | Every 60 seconds | Sets each expired room hold to expired, deletes its night rows, returns the voucher use and closes its payment links. It does not release a booking whose payment is already paid. |
| Payment status | 5 minutes, 30 minutes and 6 hours after a link ends | Asks the payment gateway for the status. A paid result runs the same work as a payment message. |
| Payment reminder | Every 60 seconds | Sends M02 one time for a room hold that is more than 3 minutes old and not paid. |
| Old data | Each day at 03:00 hotel time | Deletes request keys after 24 hours, search records after 24 months and saved cart links after 7 days. |

#### Messages

| Message | Sent when | Receiver | Content |
|---|---|---|---|
| M01 Booking confirmed | A booking becomes Confirmed | Guest | Booking number, dates, times, rooms, total, paid amount, balance and its due date, cancel rule, booking link and hotel contact. |
| M02 Payment link | The payment reminder job, or a second Pay on the same room | Guest | The time at which the room hold ends, the amount due and the link. |
| M08 Room needed | A late payment has no available room | Owner and manager | Guest name, amount and the link to the booking. |
| M09 Amount is different | A paid amount is different from the requested amount | Owner, manager and accountant | Requested amount, received amount and the link to the booking. |
| M17 New booking | A booking becomes Confirmed | Owner, manager and front desk | Guest name, rooms, dates, total, paid amount and the link to the booking. |
| M18 Room released (A-05) | A room hold expires | Guest | The time at which the room hold ended, a statement that the guest paid nothing and a link to book again. |
| M19 Your cart (A-04) | The guest asks for a cart link | Guest | Rooms, dates, current total, a note that the price can change and a link that works for 7 days. |

## 3.11 Error messages

| Code | Condition | Message shown to the guest | System action |
|---|---|---|---|
| VALIDATION_FAILED | A field breaks its rule | Correct the marked fields. | Returns each field error. |
| DATE_OUT_OF_RANGE | Date in the past or more than 540 days ahead | Select dates from today to 18 months ahead. | No search. |
| STAY_TOO_LONG | More than 90 nights | Online booking is for 90 nights or less. Contact the hotel. | No search. |
| CLOSED_DATES | A night is closed for sale | Some of these nights are not available. Select different dates. | No offer for that room. |
| MIN_NIGHTS | Stay is shorter than the minimum | The minimum stay for these dates is {nights} nights. Select a longer stay. | No offer for that rate. |
| NO_ROOMS | No room for all nights | No room is available for these dates. Select different dates. | Shows other dates. |
| NOT_SOLD_ONLINE | The room or room type is not active or not sold online | You cannot book this room online. | No offer for that room. |
| PLAN_NOT_AVAILABLE | The rate is off, private, not for this room or outside its dates | This rate is not available for these dates. | No offer for that rate. |
| BOOK_EARLIER | The rate needs an earlier booking | You must book this rate at least {days} days before arrival. | No offer for that rate. |
| NO_ARRIVAL | Arrival is not permitted on the date | Arrival is not possible on {date}. Select a different date. | No offer. |
| NO_DEPARTURE | Departure is not permitted on the date | Departure is not possible on {date}. Select a different date. | No offer. |
| MAX_NIGHTS | Stay is longer than the maximum | This rate permits {nights} nights or less. | No offer for that rate. |
| TOO_FEW_ADULTS | Fewer adults than rooms | Each room needs at least one adult. | No search. |
| TOO_MANY_GUESTS | The rooms cannot take all guests | These rooms are too small for all guests. Add a room. | No offer. |
| EXTRA_INVALID | Extra is off, private or above its largest quantity | One of the extras is not available. Remove it. | No price. |
| VOUCHER_INVALID | Voucher tests fail | This voucher code is not valid for this stay. Use a different code or continue without it. | Price without the code. |
| POLICY_MISMATCH | Rates with different cancel rules | These rates have different cancel rules. Book them separately. | Keeps the cart. |
| PRICE_CHANGED | Total is different | The price changed. Read the new total and accept it. | No room hold. |
| ROOM_TAKEN | Another booking has the room | This room is no longer available. Select a different room. | No room hold. |
| TOO_MANY_HOLDS | 2 unpaid holds for the email | You have 2 unpaid bookings. Pay or cancel one of them first. | No room hold. |
| HOLD_EXISTS (A-01) | Unpaid hold for the same rooms and dates | You have an unpaid booking for this room. We sent the payment link to your email. | No second room hold. |
| BOOKING_NOT_ALLOWED | Guest status is do_not_book | We cannot accept this booking online. Contact the hotel. | No room hold. |
| BOT_CHECK_FAILED | Bot check fails | The security check failed. Try again. | No room hold. |
| PAYMENT_PROVIDER_DOWN | The payment gateway does not answer | The payment page is not available. We reserve your room until {time}. Try again. | Room hold stays. |
| HOLD_ENDED | Payment asked after the hold expired | The time to pay is over. Search again. | No payment link. |
| PAYMENT_NOT_DUE | No payment part is open | No payment is due. | No payment link. |
| STATE_NOT_ALLOWED | The booking status does not permit the action | You cannot do this for this booking. | No change. |
| NOT_FOUND | No record for this hotel | This page does not exist. | No data shown. |
| FORBIDDEN | The staff role has no access | Your role cannot open this page. | Refuses the request. |
| TOO_MANY_ATTEMPTS | More than 5 payment links for one part | You cannot make more payment links. Contact the hotel. | No payment link. |
| IDEMPOTENCY_CONFLICT | Same request key with different data | This page sent different data before. Reload the page. | No change. |
| LINK_INVALID | Wrong or ended private link | This link is not valid. | No data shown. |
| RATE_LIMITED | Too many requests from one address | Too many requests. Wait one minute. | Refuses the request. |
| INTERNAL_ERROR | System fault | A system error occurred. Try again. | Records the request number and alerts the Rezervate team. |

## 3.13 Tests

Each requirement in section 3 has at least one test. The example hotel is "Example Villas" with 3 Garden Villas. The example search is 12 to 14 March 2027, 2 adults and children of 8 and 3, made on 1 February 2027.
