# 12 Test cases

A release of the booking engine passes all of these.

## 12.1 Requirement tests

| Requirement | Requirement text | Test and expected result |
| --- | --- | --- |
| SET-01 | Let one business have one or more hotels and switch between them with one login. | An owner with 2 hotels switches in S00. Lists show only the chosen hotel. |
| SET-02 | Save for each hotel: name, address, map point, phone, email, time zone, check-in and check-out time. | Change check-in time to 14:00 in S30. A01 and M01 show 14:00. |
| SET-03 | Save for each hotel the service charge, the tax rate, whether tax applies on top of service, and whether prices include them. | Quote E-3 base values. Change tax to 11%. A new quote uses 11%. The old booking keeps its price_snapshot. |
| SET-04 | Save the DOKU keys encrypted and keep test mode apart from live mode. | Save DOKU keys. B34 returns only the last 4 characters. The database value is not readable text. Test mode shows a banner. |
| SET-05 | Give each business its own web address and accept its own domain. | Open the business address: its hotel shows. Open an unknown host: "Not found". |
| INV-01 | Let staff make a room type that is sold as one product with many rooms (pooled). | Make a pooled type with 4 rooms. Search shows 1 card for the type. |
| INV-02 | Let staff make a room that is sold by its own name (single). | Make 2 unique types with 1 room each. Search shows 2 cards. A second room on a unique type gives UNIQUE_TYPE_HAS_ROOM. |
| INV-03 | Save for each room type: name, description, size, beds, bathrooms, guests included, most guests, base price, extra guest fee, cleaning fee, minimum nights. | Save every field of B39. B38 returns the same values. |
| INV-04 | Save for each room: room number, floor, cleaning state and whether guests can book it online. | Set bookable_online off on 1 of 4 rooms. rooms_left drops by 1. |
| INV-05 | Let staff add up to 30 photos to a room type or room, set the cover and write a text for screen readers. | Upload 30 photos. The 31st gives TOO_MANY_PHOTOS. Set a new cover: search shows it. |
| INV-06 | Remove location data from each photo and make small and large copies. | Upload a photo with GPS data. All public copies have no metadata and are 1600, 800, 400 px wide. |
| INV-07 | Let staff write "Before you book" notes, such as stairs or open-air rooms. | Text in before_you_book_notes shows on G03 above the rates. |
| INV-08 | Let staff write room texts in each active language. Missing text shows English. | Indonesian name set: id page shows it. Not set: shows English. |
| INV-09 | Stop the removal of a room that has a future booking or block. | Switch off a room with a future booking: ROOM_IN_USE with the first date. |
| INV-10 | Let staff block a room for repair, owner stay, staff use or closure, with dates and a reason. | Block 1 April to 3 April: nights 1 and 2 April are taken, 3 April is free. |
| INV-11 | Refuse a block over a booked night and show the booking. | Block a booked night: ROOM_TAKEN with the date. |
| RAT-01 | Calculate each night price with the 7 steps above. | E-1: Saturday night price 1,350,000. Override case 999,500 gives 1,349,000. Ceiling case gives 1,700,000. |
| RAT-02 | Let staff change price, minimum stay, no arrival, no departure and stop sale for a date range and many room types at once. | B57 on 2 rooms, 8 nights: nights_changed 16. Fields not sent stay. |
| RAT-03 | Let staff make seasons with dates, priority and a price for each room type. | Two seasons overlap. The higher priority price is used. |
| RAT-04 | Copy the seasons of one year to the next year. | Copy 2027 to 2028 with +5%: season price 1,500,000 becomes 1,575,000. Again: SEASON_EXISTS. |
| RAT-05 | Let staff make rate plans with a percent or fixed change, a meal plan, stay limits, booking window and stay window. | Plan with percent -10 lowers each night by 10% before rounding. |
| RAT-06 | Let staff choose which rooms use each rate plan. | A plan not linked to the room does not show for it. |
| RAT-07 | Sell a night only if the plan and the date rules allow arrival, departure and the number of nights. | closed_to_arrival on check-in date gives NO_ARRIVAL. Below min nights gives MIN_NIGHTS. |
| RAT-08 | Tell the guest how many more nights unlock a plan, when the gap is 7 nights or less. | Plan needs 5 nights, search 3: card says add 2 nights. |
| RAT-09 | Ask the age of each child, from 0 to 17. | Add 1 child in search: an age is required before search. |
| RAT-10 | Treat children younger than the hotel's free age (default 5) as free. They do not use an included bed. | Free age 5: child of 5 adds no fee. Child of 6 counts. |
| RAT-11 | Place guests in rooms: one adult in each room first, then fill included places, then extra places. | E-2: the guests are placed as the example shows. |
| RAT-12 | Refuse a booking with fewer adults than rooms. | 2 rooms, 1 adult: TOO_FEW_ADULTS. |
| RAT-13 | Calculate the total in this order: rooms, extra guests, cleaning, minus voucher, plus extras, plus service charge, plus tax. | E-3: added, compounding total 3,363,800. Not compounding 3,336,000. |
| RAT-14 | When prices include service and tax, split them so the parts add to the price exactly. | E-3 included: 2,780,000 splits into service 229,752 and tax 252,727 with the rest, sum exact. |
| RAT-15 | Let staff make cancel rules with refund steps by days before arrival, a deposit percent and a balance date. | Save a rule with 2 steps, deposit 30, balance 14. A quote shows the right parts. |
| RAT-16 | Let staff make vouchers as percent (at most 80) or fixed amount, with dates, stay dates, rooms, minimum nights and use limit. | Percent 81 is refused. Voucher outside stay dates gives VOUCHER_INVALID. |
| RAT-17 | Never let a discount make the room part less than zero. | Fixed voucher larger than rooms: discount equals the room part, total not below 0 for rooms. |
| RAT-18 | Let staff make extras priced for each stay, each night or each guest, with a largest number. | Extra per_guest, 2 adults and 1 child: line equals price times 3 times quantity, as rule C-5 states. |
| RAT-19 | Update display exchange rates each day and let staff set a fixed rate. | Fixed rate set: estimates use it. Rate older than 72 h and no fixed rate: currency hidden. |
| SRC-01 | Show one search bar with check-in, check-out, adults, children with ages and voucher code. The button says "Check availability". | The bar has all fields and the button text "Check availability". |
| SRC-02 | Mark nights that cannot be booked in the date picker. | A sold out night cannot be chosen as arrival. |
| SRC-03 | Show each free room type with photo, short text, size, guests, total price for the stay and price for each night. | Card shows photo, text, size, guests, total and night price. |
| SRC-04 | Show "Only {n} rooms left" when 3 or fewer rooms are free. | 3 free rooms: "Only 3 rooms left". 4 free: no badge. |
| SRC-05 | Use at most 8 database queries for one search, for 5 rooms or 150 rooms. | Query count of A02 is 8 or less at 5 and 150 rooms (Q-02). |
| SRC-06 | Answer 95 of 100 searches in under 0.3 seconds with a cold cache. | Q-01 passes. |
| SRC-07 | Never show an old result after a booking, block or price change. | Book the last room. The next search does not show it. |
| SRC-08 | When nothing is free, show the reason, the nearest free dates within 7 days and a button to ask in chat. | Nothing free: reason, up to 4 other dates, WhatsApp button. |
| SRC-09 | Save each search without personal data, with the result. | One search_logs row for each search, with no name, email or address. |
| SRC-10 | Show for each rate plan the price, what it includes and the last free cancel date and time. | Each plan shows price, meals and the last free cancel date and time. |
| SRC-11 | Let a guest add 2 or more rooms of one hotel to one cart and pay once. | 2 rooms in 1 cart give 1 booking and 1 payment. |
| SRC-12 | Show which guests go to which room and each extra fee. | Cart shows guests of each room and the extra guest fee. |
| SRC-13 | Keep the cart when the guest changes language or currency, and after a page reload. | Change language and reload: the cart is the same. |
| SRC-14 | Check out in 3 steps: choose, details, pay. | The page shows the 3 steps. |
| SRC-15 | Ask for name, email, WhatsApp number with country code, country, arrival time and requests. Only name, email and number are required. | Only name, email and number are required. |
| SRC-16 | Let the guest fill name and email with Google sign-in. | Google sign in fills name and email. |
| SRC-17 | Keep what the guest typed when a check fails or the guest goes back. | PRICE_CHANGED, then go back: typed values are still there. |
| SRC-18 | Ask for a separate tick for marketing messages. It starts empty. | The marketing box starts empty. |
| SRC-19 | Show only the hotel's name, logo, colors and address on guest pages. | No Rezervate or other hotel name on guest pages. |
| SRC-20 | Offer English and Indonesian in stage 1 and add more languages later without code changes to pages. | Add a test language file: pages show it with no page code change. |
| SRC-21 | Meet the WCAG 2.2 AA access standard. Buttons are at least 44 by 44 pixels and all steps work with a keyboard. | Run the full booking with a keyboard only and with an automatic WCAG check: no failure. |
| SRC-22 | Offer a search bar and a review box that the hotel can place on its own website. | Put the 2 lines on a plain HTML page: the bar opens G02 with the dates. |
| SRC-23 | Record where each booking came from (ad, email, chat) and send events to the hotel's analytics only after consent. | utm_source=ad is stored on the booking. No analytics request before Accept. |
| GSS-01 | Send a private link that opens the booking with no password. Store only a hash of the link. | The link opens the booking. The database holds only the hash. Reset link: old link gives LINK_INVALID. |
| GSS-02 | Show past bookings in a guest account only after a one-time code proves the email or phone. | Code sign in shows bookings of that email only. |
| GSS-03 | Let the guest pay a balance, try a failed payment again and download receipts. | Pay balance, retry a failed payment and download the receipt from G09. |
| GSS-04 | Show the refund that the saved rule gives before the guest asks to cancel. | E-5: the preview on 06 March shows 798,600. |
| GSS-05 | Let the guest send a cancel or change request. Staff approve it. | Send a cancel request: alert on S04, M07 sent, booking unchanged until staff act. |
| GSS-08 | Let the guest send ID type and number, ID photo, nationality, birth date, arrival time and names of other guests. | Send 2 adults with all fields: 2 stay_guests rows. |
| GSS-09 | Encrypt the ID number and keep the ID photo in private storage. | id_number_enc is not readable. The photo address needs a signed link. |
| GSS-10 | Ask the guest to accept the house rules version and sign with a finger. Refuse an empty signature. | Empty signature: SIGNATURE_EMPTY. |
| GSS-11 | Make a registration card as a PDF. | A registration card PDF exists after J06. |
| GSS-13 | Delete ID photos after a period that the hotel sets. | Set 30 days. J08 removes ID data of a stay that ended 31 days ago, not 29. |
| HLD-01 | Check price, stay rules and free rooms again when the guest selects "Pay". | Change a price between quote and pay: PRICE_CHANGED with the new quote. |
| HLD-02 | Write the hold, the booking, the payment plan and the room nights in one database transaction. | Force a failure at the last write: no row of the booking stays. |
| HLD-03 | Accept only one booking for one room on one night. | Q-06 passes. |
| HLD-04 | Count the check-in night and not the check-out night. | Stay 12 to 14 takes nights 12 and 13. Another stay can arrive on 14. |
| HLD-05 | Remove ended holds for the requested rooms and dates before it writes a new hold. | An ended hold still in the table does not block a new hold. |
| HLD-06 | Keep a web hold for 45 minutes and a payment link for 30 minutes. | Hold ends at 45 minutes. Link ends at 30 minutes. |
| HLD-07 | Never let a second payment link stay open after the hold ends. | Retry with 10 minutes left: the link lives at most 10 minutes. With 1 minute: HOLD_ENDED. |
| HLD-08 | Give a free room of the chosen type, lowest room number first. Try the next room if another guest takes it. | Pooled rooms 101 and 102 free: 101 is given. |
| HLD-09 | Move bookings that have no confirmed room number when this frees one room for the full stay. | C-9 example: an unfixed booking moves and the long stay fits. |
| HLD-10 | Show a room type as free only if one room can take the full stay. | No single room is free for the full stay: the type shows sold out. |
| HLD-11 | Call no outside service while a database transaction is open. | Code review and test: no outside call inside a transaction. |
| HLD-14 | Allow at most 2 unpaid web holds for one email address at one business. | Third unpaid hold by one email: TOO_MANY_HOLDS. |
| HLD-15 | Run a bot check and allow 10 hold requests each minute from one address. | 11th hold request in a minute from one address: RATE_LIMITED. Bad token: BOT_CHECK_FAILED. |
| HLD-16 | Stop online booking by a guest marked "Do not book", without showing the mark. | Do not book guest: BOOKING_NOT_ALLOWED, no mark shown. |
| HLD-17 | Count one voucher use for each hold, and return it if the hold ends unpaid. | Hold with voucher raises uses_count by 1. Hold end lowers it. |
| HLD-18 | Save a copy of the price and of the cancel rule with each booking. | Change the rule after booking: refund preview uses the old rule. |
| HLD-19 | Offer full payment, deposit or pay at hotel, as the rate plan allows. | Deposit 0, 30 and 100 give pay at hotel, deposit and full payment. |
| HLD-20 | Make 1 to 3 payment parts whose sum is exactly the total. Put any rounding rest on the last part. | E-4: 798,600 and 1,863,400, sum 2,662,000. |
| HLD-21 | Ask for 100% now if the balance date is today or earlier. | Arrival in 5 days with balance_due_days 14: 100% due now. |
| HLD-22 | Confirm a pay-at-hotel booking with no payment, after the bot check and the hold limit. | Pay at hotel: status confirmed, no payment row, night rows confirmed. |
| HLD-23 | Charge in whole rupiah. Show other currencies only as an estimate with "Charged in IDR". | Currency AUD: estimate shown with "Charged in IDR". DOKU amount is IDR. |
| HLD-24 | Check the signature on the raw payment message before it reads the content. | Wrong signature: 401, nothing changes. |
| HLD-25 | Change nothing when the same payment message arrives again. | Send the same message 3 times: 1 bill line, 1 receipt. |
| HLD-26 | Keep the booking unconfirmed and alert staff if the paid amount is different. | Paid amount 1 rupiah less: booking not confirmed, alert amount_mismatch. |
| HLD-27 | Confirm a late payment if all nights are still free. | Payment after hold end with free nights: confirmed. |
| HLD-28 | Set "Paid, needs new room" if a late payment finds a night taken. Create an urgent task and alert the owner and manager. | Same with a taken night: paid_needs_rebooking, alert and M08. |
| HLD-29 | Record money for a canceled or no-show booking, add a waiting refund and keep the booking closed. | Payment for a cancelled booking: pending refund, booking stays cancelled. |
| HLD-30 | On first confirmation, write the bill lines and give the next receipt number with no gaps. | 20 confirmations at once: receipt numbers 1 to 20 with no gap. |
| HLD-32 | Free the nights, return the voucher use and update booking sites when a hold ends unpaid. | J01 frees nights and the voucher use. |
| HLD-33 | Close any open online link when staff record a cash or bank payment for the same part. | Staff record cash for a part with an open link: the link is superseded. |
| BIL-05 | Record cash, bank transfer, card machine and Wise payments by staff. | Record a bank payment: receipt number, lower balance. |
| BIL-08 | Make a receipt, a tax invoice with company tax number and a cancel note as PDF. | The receipt PDF has number, amount, guest, stay and balance. |
| BIL-10 | Calculate the refund from the saved rule and never give more than the guest paid. | Refund override above paid: REFUND_TOO_LARGE. |
| BIL-11 | Put each refund in a waiting list. Owner, manager or accountant approves it and records the bank reference. | Approve then mark paid: status processed, positive refund line, M05. |
| BIL-12 | Free the nights at once when a booking is canceled and update booking sites. | Cancel: the nights are free in the next search. |
| NTF-01 | New confirmed booking | Confirmed booking: M17 to owner, manager, front desk. |
| NTF-03 | Cancel or change request | Guest request: M07 and alert. |
| NTF-04 | Paid, needs new room, or booking site clash | Paid needs room: M08 to owner and manager. |
| NTF-05 | Payment amount mismatch | Mismatch: M09. |
| NTF-12 | Save each message with its state and retry failed sends with a growing wait. | Mail service down: retries with growing wait, status failed at the end. |
| NTF-13 | Show a list of unread alerts inside the staff app. | S04 shows open alerts with a count. |
| FDK-11 | Search bookings by number, name, email, phone, room and date. | Search by number, name, email and phone finds the booking. |
| FDK-12 | Show on one screen: stay, rooms, guest notes, check-in state, bill, messages and history. | S05 shows stay, rooms, check-in, bill, messages and history. |
| SUP-01 | Guide a new hotel: hotel, room types, rooms, rates, tax, rules, payment keys, domain, booking sites and staff. | A new hotel goes from tenant:create to live using only S29 and linked screens. |
| SUP-02 | Run a go-live check of domain security, payment test, prices above 0, rules, backup key and two-step login for owners. | Remove a price: go live gives SETUP_INCOMPLETE naming rates. |
| SUP-03 | Let the hotel set logo, colors, fonts from a list, sender name and reply address. | Set logo, color, font and reply address: pages and mail use them. |
| SUP-05 | Contain no other hotel's name, text or picture in any page, email or file. | Search all pages and mails of a new hotel for other hotel names: none. |
| SAF-01 | Keep staff logins and guest logins fully apart. | A guest cookie on a staff request gives UNAUTHENTICATED. |
| SAF-02 | Store passwords with Argon2id and end other sessions when a password changes. | Change password: other sessions end. The stored hash names argon2id. |
| SAF-03 | Require two-step login for owner, manager and accountant. | Owner without second factor cannot open S04. |
| SAF-04 | Limit login tries to 5 each minute for one address and email. | 6th sign in try in a minute: TOO_MANY_ATTEMPTS. |
| SAF-05 | Let an owner invite, change and remove users, and end their sessions at once. | Switch a user off: their next request gives UNAUTHENTICATED. |
| SAF-06 | Check the role on the server for every request, as in the table above. | For every staff request, call with each role: results match table 09. |
| SAF-07 | Limit a user to chosen hotels and rooms. | A user limited to hotel 1 asks a booking of hotel 2: NOT_FOUND. |
| SAF-08 | Separate businesses with database row rules that also apply to the table owner. The app user cannot skip them. | With business A selected, a query returns no row of business B, also as table owner. |
| SAF-09 | Find the business of a private link or webhook through a small lookup table that the row rules do not cover, holding only hashes and business numbers. | The webhook address of A cannot confirm a payment of B. |
| SAF-10 | Run background jobs one business at a time with that business selected. | A job for A writes only rows of A. |
| SAF-11 | Use security headers and a fresh script key on each page. Allow framing only for the widgets. | Response headers match 11.2. |
| SAF-12 | Block outside web requests to private network addresses. | A request to 127.0.0.1 or 10.0.0.1 from the server code is refused. |
| SAF-13 | Check file type by content, limit size and re-encode images. | A script renamed to .jpg: FILE_TYPE_NOT_ALLOWED. |
| SAF-14 | Keep secrets and personal data out of logs and error reports. | Scan logs of the test run for test ID numbers, codes and keys: none. |
| SAF-15 | Never store card numbers. DOKU handles the card page. | No card field exists in any table or page. |
| PRV-01 | Show a privacy notice for each hotel before the guest gives data. | The privacy notice opens on G01 consent bar and G05. |
| PRV-02 | Record what each guest agreed to and when. | A booking writes consents rows with time and text version. |
| PRV-03 | Keep a list of outside services that receive guest data, with the country. | Table 11.4 matches the outside hosts in the code. |
| PRV-04 | Delete or hide old data after periods the hotel sets. | J08 hides guest data after the set months and keeps money records. |
| GEN-01 | Store and calculate money as whole rupiah. It never uses decimal number types for money. | No money column or variable uses a decimal number type. |
| GEN-02 | Read all stay dates in the hotel's time zone. The default is Asia/Makassar. | At 23:30 UTC, "today" for Asia/Makassar is the next date. |
| GEN-03 | Store all moments in time as UTC and show them as local time with the zone name. | Stored moments are UTC. Screens show hotel time with zone name. |
| GEN-04 | Show dates with the day first and the month as a word. | Dates show as 12 March 2027. |
| GEN-05 | Never change or delete a bill line. A correction is a new line that points to the old line. | An update or delete of a bill line fails in the database. |
| GEN-06 | Keep the data of each business apart inside the database. | Same as SAF-08. |
| GEN-07 | Record who did each sensitive change, when, and what changed, without secrets. | Change a price: an activity row has user, time and old and new value. |
| GEN-08 | Give each booking a short number with the hotel's own prefix. | First booking of 2027 with prefix EXV: EXV-2027-00001. |
| GEN-09 | Use no preset that belongs to one hotel. Fines, staff pools, quiet hours and service lists start empty or neutral. | A new hotel has no fines, fees or house rules. |
| GEN-10 | Record the staff member or channel that made each sale. | Online booking has source website. |
| GEN-11 | Allow only the state changes in the table above. | Cancel an expired booking: STATE_NOT_ALLOWED. |
| GEN-12 | Save the old state, the new state, the user and the time for each change. | Each state change writes old state, new state, user and time. |
| NFR-01 | Load guest pages' main content in under 2 seconds on a 4G phone, with little layout movement. | Q-05 passes. |
| NFR-02 | Answer 95 of 100 staff actions in under 1 second with 100 rooms of sample data. | Q-04 passes. |
| NFR-03 | Be available 99.5% of each month and show a status page. | The monitor reports monthly availability. |
| NFR-04 | Back up the database continuously from the first live booking, so at most 15 minutes of data can be lost. | Restore to a time 20 minutes ago works. |
| NFR-05 | Restore the service on a new server within 2 hours, and test a restore every week. | The weekly restore job reports success and duration. |
| NFR-06 | Keep backups encrypted, outside the server, 30 daily and 12 monthly. | Backup list shows 30 daily and 12 monthly, encrypted. |
| NFR-07 | Alert our team on errors, slow pages, full disk and failed jobs. | Force a failed job: the team gets an alert. |
| NFR-08 | Run all money, booking and data separation tests on a real PostgreSQL database before each release. | CI runs money, booking and separation tests on PostgreSQL 16. |
| NFR-09 | Keep a test system with invented data only. | The test system holds no real data. |
| NFR-10 | Update the live system with no more than 1 minute of stop time and a way back. | A release shows less than 1 minute of errors and can be rolled back. |
| NFR-11 | Work on the last 2 versions of Chrome, Safari, Edge and Firefox, and on Android and iPhone screens from 360 pixels wide. | The booking flow passes on the listed browsers and at 360 px. |

## 12.2 Request tests

Each request has: T1 the example input gives 200 and the reply fields of part 06. One test for each error code, made by the "When" column of 10.2. For staff requests, one test for each role of table 09.

| Request | Cases |
| --- | --- |
| A01 | T1 success |
| A02 | T1 success; T2 DATE_OUT_OF_RANGE; T3 STAY_TOO_LONG; T4 TOO_FEW_ADULTS |
| A03 | T1 success |
| A18 | T1 success |
| A04 | T1 success; T2 DATE_OUT_OF_RANGE; T3 STAY_TOO_LONG; T4 NOT_SOLD_ONLINE; T5 PLAN_NOT_AVAILABLE; T6 BOOK_EARLIER; T7 CLOSED_DATES; T8 NO_ARRIVAL; T9 NO_DEPARTURE; T10 MIN_NIGHTS; T11 MAX_NIGHTS; T12 NO_ROOMS; T13 TOO_FEW_ADULTS; T14 TOO_MANY_GUESTS; T15 POLICY_MISMATCH; T16 EXTRA_INVALID |
| A05 | T1 success; T2 PRICE_CHANGED; T3 ROOM_TAKEN; T4 VOUCHER_INVALID; T5 BOOKING_NOT_ALLOWED; T6 TOO_MANY_HOLDS; T7 BOT_CHECK_FAILED; T8 PAYMENT_PROVIDER_DOWN; T9 IDEMPOTENCY_CONFLICT; T10 DATE_OUT_OF_RANGE; T11 STAY_TOO_LONG; T12 NOT_SOLD_ONLINE; T13 PLAN_NOT_AVAILABLE; T14 BOOK_EARLIER; T15 CLOSED_DATES; T16 NO_ARRIVAL; T17 NO_DEPARTURE; T18 MIN_NIGHTS; T19 MAX_NIGHTS; T20 NO_ROOMS; T21 TOO_FEW_ADULTS; T22 TOO_MANY_GUESTS; T23 POLICY_MISMATCH; T24 EXTRA_INVALID |
| A06 | T1 success; T2 LINK_INVALID |
| A07 | T1 success; T2 LINK_INVALID; T3 HOLD_ENDED; T4 PAYMENT_NOT_DUE; T5 PAYMENT_PROVIDER_DOWN; T6 IDEMPOTENCY_CONFLICT; T7 TOO_MANY_ATTEMPTS |
| A08 | T1 success; T2 LINK_INVALID; T3 NOT_FOUND |
| A09 | T1 success; T2 LINK_INVALID |
| A10 | T1 success; T2 LINK_INVALID; T3 STATE_NOT_ALLOWED |
| A11 | T1 success; T2 LINK_INVALID; T3 CHECKIN_NOT_OPEN; T4 SIGNATURE_EMPTY; T5 FILE_TOO_LARGE; T6 FILE_TYPE_NOT_ALLOWED; T7 STATE_NOT_ALLOWED |
| A19 | T1 success; T2 LINK_INVALID |
| A12 | T1 success; T2 BOT_CHECK_FAILED |
| A13 | T1 success; T2 CODE_WRONG; T3 CODE_EXPIRED; T4 TOO_MANY_ATTEMPTS |
| A14 | T1 success; T2 LOGIN_FAILED |
| A15 | T1 success |
| A16 | T1 success; T2 UNAUTHENTICATED |
| B01 | T1 success; T2 LOGIN_FAILED; T3 TOO_MANY_ATTEMPTS |
| B02 | T1 success; T2 CODE_WRONG; T3 CODE_EXPIRED; T4 TOO_MANY_ATTEMPTS |
| B07 | T1 success; T2 STATE_NOT_ALLOWED |
| B08 | T1 success; T2 CODE_WRONG; T3 TOO_MANY_ATTEMPTS |
| B03 | T1 success |
| B04 | T1 success; T2 UNAUTHENTICATED |
| B05 | T1 success |
| B06 | T1 success; T2 LINK_INVALID; T3 PASSWORD_WEAK |
| B09 | T1 success; T2 UNAUTHENTICATED; T3 FORBIDDEN |
| B16 | T1 success; T2 UNAUTHENTICATED; T3 FORBIDDEN |
| B10 | T1 success; T2 NOT_FOUND; T3 UNAUTHENTICATED; T4 FORBIDDEN |
| B11 | T1 success; T2 NOT_FOUND; T3 VERSION_CONFLICT; T4 UNAUTHENTICATED; T5 FORBIDDEN |
| B12 | T1 success; T2 NOT_FOUND; T3 STATE_NOT_ALLOWED; T4 VERSION_CONFLICT; T5 REFUND_TOO_LARGE; T6 UNAUTHENTICATED; T7 FORBIDDEN |
| B13 | T1 success; T2 NOT_FOUND; T3 STATE_NOT_ALLOWED; T4 AMOUNT_TOO_LARGE; T5 ROOM_TAKEN; T6 IDEMPOTENCY_CONFLICT; T7 UNAUTHENTICATED; T8 FORBIDDEN |
| B14 | T1 success; T2 NOT_FOUND; T3 STATE_NOT_ALLOWED; T4 ROOM_TAKEN; T5 TOO_MANY_GUESTS; T6 VERSION_CONFLICT; T7 UNAUTHENTICATED; T8 FORBIDDEN |
| B15 | T1 success; T2 NOT_FOUND; T3 STATE_NOT_ALLOWED; T4 UNAUTHENTICATED; T5 FORBIDDEN |
| B17 | T1 success; T2 NOT_FOUND; T3 UNAUTHENTICATED; T4 FORBIDDEN |
| B18 | T1 success; T2 UNAUTHENTICATED; T3 FORBIDDEN |
| B19 | T1 success; T2 NOT_FOUND; T3 UNAUTHENTICATED; T4 FORBIDDEN |
| B20 | T1 success; T2 NOT_FOUND; T3 STATE_NOT_ALLOWED; T4 UNAUTHENTICATED; T5 FORBIDDEN |
| B21 | T1 success; T2 NOT_FOUND; T3 UNAUTHENTICATED; T4 FORBIDDEN |
| B22 | T1 success; T2 NOT_FOUND; T3 UNAUTHENTICATED; T4 FORBIDDEN |
| B25 | T1 success; T2 UNAUTHENTICATED; T3 FORBIDDEN |
| B26 | T1 success; T2 NOT_FOUND; T3 STATE_NOT_ALLOWED; T4 REFUND_TOO_LARGE; T5 VALIDATION_FAILED; T6 UNAUTHENTICATED; T7 FORBIDDEN |
| B27 | T1 success; T2 NOT_FOUND; T3 STATE_NOT_ALLOWED; T4 UNAUTHENTICATED; T5 FORBIDDEN |
| B28 | T1 success; T2 NOT_FOUND; T3 STATE_NOT_ALLOWED; T4 UNAUTHENTICATED; T5 FORBIDDEN |
| B30 | T1 success; T2 UNAUTHENTICATED; T3 FORBIDDEN |
| B31 | T1 success; T2 VERSION_CONFLICT; T3 UNAUTHENTICATED; T4 FORBIDDEN |
| B32 | T1 success; T2 UNAUTHENTICATED; T3 FORBIDDEN |
| B33 | T1 success; T2 SETUP_INCOMPLETE; T3 UNAUTHENTICATED; T4 FORBIDDEN |
| B34 | T1 success; T2 UNAUTHENTICATED; T3 FORBIDDEN |
| B35 | T1 success; T2 VERSION_CONFLICT; T3 FILE_TOO_LARGE; T4 FILE_TYPE_NOT_ALLOWED; T5 DOMAIN_IN_USE; T6 UNAUTHENTICATED; T7 FORBIDDEN |
| B36 | T1 success; T2 CODE_WRONG; T3 UNAUTHENTICATED; T4 FORBIDDEN |
| B37 | T1 success; T2 PAYMENT_PROVIDER_DOWN; T3 UNAUTHENTICATED; T4 FORBIDDEN |
| B38 | T1 success; T2 UNAUTHENTICATED; T3 FORBIDDEN |
| B39 | T1 success; T2 CODE_IN_USE; T3 UNAUTHENTICATED; T4 FORBIDDEN |
| B40 | T1 success; T2 NOT_FOUND; T3 VERSION_CONFLICT; T4 CODE_IN_USE; T5 TYPE_IN_USE; T6 UNAUTHENTICATED; T7 FORBIDDEN |
| B41 | T1 success; T2 UNAUTHENTICATED; T3 FORBIDDEN |
| B42 | T1 success; T2 CODE_IN_USE; T3 NOT_FOUND; T4 UNIQUE_TYPE_HAS_ROOM; T5 UNAUTHENTICATED; T6 FORBIDDEN |
| B43 | T1 success; T2 NOT_FOUND; T3 VERSION_CONFLICT; T4 CODE_IN_USE; T5 ROOM_IN_USE; T6 UNAUTHENTICATED; T7 FORBIDDEN |
| B44 | T1 success; T2 FILE_TOO_LARGE; T3 FILE_TYPE_NOT_ALLOWED; T4 IMAGE_TOO_SMALL; T5 TOO_MANY_PHOTOS; T6 NOT_FOUND; T7 UNAUTHENTICATED; T8 FORBIDDEN |
| B45 | T1 success; T2 NOT_FOUND; T3 UNAUTHENTICATED; T4 FORBIDDEN |
| B46 | T1 success; T2 NOT_FOUND; T3 UNAUTHENTICATED; T4 FORBIDDEN |
| B47 | T1 success; T2 NOT_FOUND; T3 UNAUTHENTICATED; T4 FORBIDDEN |
| B48 | T1 success; T2 UNAUTHENTICATED; T3 FORBIDDEN |
| B49 | T1 success; T2 CODE_IN_USE; T3 NOT_FOUND; T4 UNAUTHENTICATED; T5 FORBIDDEN |
| B50 | T1 success; T2 NOT_FOUND; T3 VERSION_CONFLICT; T4 CODE_IN_USE; T5 UNAUTHENTICATED; T6 FORBIDDEN |
| B51 | T1 success; T2 UNAUTHENTICATED; T3 FORBIDDEN |
| B52 | T1 success; T2 CODE_IN_USE; T3 UNAUTHENTICATED; T4 FORBIDDEN |
| B53 | T1 success; T2 NOT_FOUND; T3 VERSION_CONFLICT; T4 CODE_IN_USE; T5 UNAUTHENTICATED; T6 FORBIDDEN |
| B54 | T1 success; T2 UNAUTHENTICATED; T3 FORBIDDEN |
| B55 | T1 success; T2 VERSION_CONFLICT; T3 UNAUTHENTICATED; T4 FORBIDDEN |
| B56 | T1 success; T2 UNAUTHENTICATED; T3 FORBIDDEN |
| B57 | T1 success; T2 VALIDATION_FAILED; T3 NOT_FOUND; T4 UNAUTHENTICATED; T5 FORBIDDEN |
| B58 | T1 success; T2 UNAUTHENTICATED; T3 FORBIDDEN |
| B59 | T1 success; T2 NOT_FOUND; T3 UNAUTHENTICATED; T4 FORBIDDEN |
| B60 | T1 success; T2 NOT_FOUND; T3 UNAUTHENTICATED; T4 FORBIDDEN |
| B61 | T1 success; T2 UNAUTHENTICATED; T3 FORBIDDEN |
| B62 | T1 success; T2 VALIDATION_FAILED; T3 NOT_FOUND; T4 UNAUTHENTICATED; T5 FORBIDDEN |
| B63 | T1 success; T2 ROOM_TAKEN; T3 NOT_FOUND; T4 UNAUTHENTICATED; T5 FORBIDDEN |
| B64 | T1 success; T2 NOT_FOUND; T3 UNAUTHENTICATED; T4 FORBIDDEN |
| B65 | T1 success; T2 UNAUTHENTICATED; T3 FORBIDDEN |
| B66 | T1 success; T2 NOT_FOUND; T3 VERSION_CONFLICT; T4 UNAUTHENTICATED; T5 FORBIDDEN |
| B67 | T1 success |
| B68 | T1 success; T2 UNAUTHENTICATED; T3 FORBIDDEN |
| B69 | T1 success; T2 CODE_IN_USE; T3 NOT_FOUND; T4 VERSION_CONFLICT; T5 VOUCHER_USED; T6 UNAUTHENTICATED; T7 FORBIDDEN |
| B70 | T1 success; T2 UNAUTHENTICATED; T3 FORBIDDEN |
| B71 | T1 success; T2 EMAIL_IN_USE; T3 UNAUTHENTICATED; T4 FORBIDDEN |
| B72 | T1 success; T2 NOT_FOUND; T3 LAST_OWNER; T4 UNAUTHENTICATED; T5 FORBIDDEN |
| B73 | T1 success; T2 LOGIN_FAILED; T3 PASSWORD_WEAK; T4 FORBIDDEN; T5 UNAUTHENTICATED |
| B74 | T1 success; T2 SEASON_EXISTS; T3 UNAUTHENTICATED; T4 FORBIDDEN |
| B75 | T1 success; T2 UNAUTHENTICATED; T3 FORBIDDEN |
| B76 | T1 success; T2 NOT_FOUND; T3 UNAUTHENTICATED; T4 FORBIDDEN |
| B77 | T1 success; T2 NOT_FOUND; T3 VALIDATION_FAILED; T4 UNAUTHENTICATED; T5 FORBIDDEN |
| B78 | T1 success; T2 CODE_IN_USE; T3 UNAUTHENTICATED; T4 FORBIDDEN |

## 12.3 Screen tests

For each screen, show every state and run every action.

| Screen | States to show | Actions to run |
| --- | --- | --- |
| G01 | loading, not live, missing date, error, unknown host, several hotels | Load hotel, Check availability, Open date picker, Accept or Refuse analytics, WhatsApp link |
| G02 | loading, nothing free, error, rate limited | View, Change search, Choose another date, Ask us, Continue |
| G03 | loading, not available, not found | Add, Change dates, Back to results |
| G04 | empty, pricing, price error, voucher refused | Remove, Change extras, guests or voucher, Add another room, Continue, Load extras |
| G05 | field error, empty cart | Sign in with Google, Privacy notice, Continue |
| G06 | price changed, room taken, held but no payment page, blocked guest, too many holds | Accept and pay, Change payment choice |
| G07 | closed by guest, link ended | Pay |
| G08 | loading, hold ended, link invalid | Load result, Try payment again, Open my booking, Send purchase event |
| G09 | loading, hold, request open, cancelled, link invalid | Load, Pay balance or Pay now, Download receipt, Ask to cancel or change, Send request, Online check-in |
| G10 | not open, done, sending | Load, Send |
| G15 | no bookings, signed out by time | Send code, Sign in, Continue with Google, Load bookings, Open, Sign out |
| G20 | script blocked | Check availability |
| S00 | no session, forbidden page, phone width, no bookings role | Load, Save account, Sign out |
| S01 | wrong login, locked, session ended | Sign in, Confirm code, Set up app, Turn on, Forgot password, Save new password |
| S04 | loading, empty, no match, offline, nothing open | Load list, Open row, Export, Change hotel, Open Needs attention, Done, Answer request |
| S05 | loading, not found, changed by another user, hold, paid needs room | Load, Edit and Save, Cancel booking, Record payment, Choose another room, Send message, Reset private link, Show ID data, Open file, Mark guest, Approve or record refund |
| S13 | empty, saving, field error, read only | Load types, Load rooms, Save new type, Save type, Save new room, Save room, Load photos, Upload, Change photo, Delete photo |
| S14 | loading, no rooms, taken, read only | Load grid, Apply bulk change, Load seasons, Save season, Delete season, Copy year, Load weekday rules, Save weekday rules, Close dates, Open dates, Open booking |
| S15 | empty, read only | Load plans, Add plan, Save plan, Load rules, Add rule, Save rule, Load house rules, Publish house rules |
| S16 | empty, read only | Load vouchers, Save voucher, Load extras, Save extra |
| S29 | not ready, live | Load, Open a step, Go live |
| S30 | saved, read only, test mode | Load hotel, Add hotel, Save hotel, Load settings, Save settings, Save keys, Test keys, Load rates, Set fixed rate |
| S31 | only you, invite not used | Load, Invite, Save |
| S33 | empty, state changed | Load, Approve, Mark as paid, Reject |
