# Search, booking pages and guest self-service

This is the part that guests judge. The founder's earlier work shows that bugs and poor screens lose bookings.

Release: stage 1, with self-service in stage 2. Screens: G01 to G05, G09, G10, G15.

## F-SRC-1 Search

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| SRC-01 | Show one search bar with check-in, check-out, adults, children with ages and voucher code. The button says "Check availability". | The same label shows on every page. | G01 · reservation_items | Doc 05 FR-UX-03 |
| SRC-02 | Mark nights that cannot be booked in the date picker. | A full night shows as not free before the guest selects it. | G01 · unit_nights, external_events, date_overrides | Doc 05 FR-UX-09 |
| SRC-03 | Show each free room type with photo, short text, size, guests, total price for the stay and price for each night. | The total equals the total at payment. | G02 · unit_types, unit_photos | Doc 05 FR-UX-10 |
| SRC-04 | Show "Only {n} rooms left" when 3 or fewer rooms are free. | With 2 free, the card says 2. | G02 · unit_nights | Doc 03 FR-K1-03 |
| SRC-05 | Use at most 8 database queries for one search, for 5 rooms or 150 rooms. | A query counter shows 8 or fewer in both cases. | G02 · units, unit_nights | Doc 03 FR-K1-02 |
| SRC-06 | Answer 95 of 100 searches in under 0.3 seconds with a cold cache. | A load test passes. | G02 · units | Doc 07 NFR-01 |
| SRC-07 | Never show an old result after a booking, block or price change. | Book the last room. The next search does not show it. | G02 · unit_nights | Doc 03 FR-K1-02 |
| SRC-08 | When nothing is free, show the reason, the nearest free dates within 7 days and a button to ask in chat. | A full weekend shows other dates. | G02 · unit_nights, date_overrides | Doc 05 FR-UX-12 |
| SRC-09 | Save each search without personal data, with the result. | A full search appears in the lost demand report. | S24 · search_logs | Doc 02 |

## F-SRC-2 Room page and cart

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| SRC-10 | Show for each rate plan the price, what it includes and the last free cancel date and time. | A guest sees "Free cancellation until Fri 29 Jan 2027, 15:00 WITA". | G03 · rate_plans, policies | Doc 05 FR-UX-11 |
| SRC-11 | Let a guest add 2 or more rooms of one hotel to one cart and pay once. | 2 Deluxe and 1 Suite make one booking with 3 room lines. | G04 · reservations, reservation_items | Doc 05 FR-UX-13 |
| SRC-12 | Show which guests go to which room and each extra fee. | The cart shows the split before checkout. | G04 · reservation_items | Doc 05 FR-UX-13 |
| SRC-13 | Keep the cart when the guest changes language or currency, and after a page reload. | Reload G04. The rooms remain. | G04 · reservation_items | NEW |
| SRC-14 | Check out in 3 steps: choose, details, pay. | A test user reaches the payment page in 3 screens. | G02, G05, G06 · reservations | Doc 05 FR-UX-14 |
| SRC-15 | Ask for name, email, WhatsApp number with country code, country, arrival time and requests. Only name, email and number are required. | An empty email shows an error next to the box. | G05 · guests, reservations | Doc 05 FR-UX-14. NEW: required list |
| SRC-16 | Let the guest fill name and email with Google sign-in. | The fields fill from the Google account. | G05, G15 · guest_users | Doc 01 SEC-04 |
| SRC-17 | Keep what the guest typed when a check fails or the guest goes back. | Go back from G06. All fields stay filled. | G05 · guests | NEW |
| SRC-18 | Ask for a separate tick for marketing messages. It starts empty. | A guest with no tick gets no campaign. | G05 · guests | NEW. Data law |

## F-SRC-3 Look, language and access

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| SRC-19 | Show only the hotel's name, logo, colors and address on guest pages. | No "Rezervate" text shows unless the hotel allows it. | G01 · accounts, properties | Founder: white label |
| SRC-20 | Offer English and Indonesian in stage 1 and add more languages later without code changes to pages. | Every guest word in checkout changes with the language. | G01 to G09 · unit_types, message_templates | Plan. Doc 05 FR-UX-08 |
| SRC-21 | Meet the WCAG 2.2 AA access standard. Buttons are at least 44 by 44 pixels and all steps work with a keyboard. | An automatic check finds no error and a keyboard test completes a booking. | G01 to G09 · unit_types | Doc 05 FR-UX-04 |
| SRC-22 | Offer a search bar and a review box that the hotel can place on its own website. | The box opens the booking pages with the chosen dates. | G01, S30 · accounts | Doc 05 FR-UX-15 |
| SRC-23 | Record where each booking came from (ad, email, chat) and send events to the hotel's analytics only after consent. | With no consent, no tracking script loads. | G06 · reservations | Doc 07 |

## F-GSS-1 My booking

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| GSS-01 | Send a private link that opens the booking with no password. Store only a hash of the link. | A changed link shows "Not found". | G09 · reservations | Doc 05 FR-UX-17 |
| GSS-02 | Show past bookings in a guest account only after a one-time code proves the email or phone. | A new account with another person's email shows no booking. | G15 · guest_users, auth_verification_tokens | Doc 05 FR-UX-17 |
| GSS-03 | Let the guest pay a balance, try a failed payment again and download receipts. | A paid balance shows on the bill at once. | G09 · payment_schedules, payments, folio_lines | Doc 05 FR-UX-19 |
| GSS-04 | Show the refund that the saved rule gives before the guest asks to cancel. | The amount equals the staff amount. | G09 · policies, refunds | Doc 05 FR-UX-19 |
| GSS-05 | Let the guest send a cancel or change request. Staff approve it. | The request appears on S11 and the booking does not change before approval. | G09, S11 · operational_tasks, reservations | Founder: staff handle refunds. Reading |
| GSS-06 | On a date change, keep the earlier refund deadline if the new arrival is later. | Move the arrival one month later. The full refund window does not open again. | S05 · reservations | Doc 03 BR-27 |
| GSS-07 | For a change that costs more, keep the old booking until the extra payment arrives. | Let the extra payment end. The old dates remain. | S05 · reservations, payments, unit_nights | Doc 03 FR-K1-05 |

## F-GSS-2 Online check-in

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| GSS-08 | Let the guest send ID type and number, ID photo, nationality, birth date, arrival time and names of other guests. | The desk sees "Check-in done". | G10, S05 · online_checkins | Doc 05 FR-UX-18 |
| GSS-09 | Encrypt the ID number and keep the ID photo in private storage. | The database shows no plain number. The photo link needs a staff login. | G10 · online_checkins | Doc 02 DB-07 |
| GSS-10 | Ask the guest to accept the house rules version and sign with a finger. Refuse an empty signature. | A blank box is refused. | G10 · online_checkins, house_rules | Doc 01 SEC-12 |
| GSS-11 | Make a registration card as a PDF. | Staff print the card from S05. | S05 · online_checkins | Doc 05 FR-UX-18 |
| GSS-12 | Collect passport data for each foreign guest and export it for the immigration report (APOA). Mark check-out too. | A booking with 2 foreign guests gives 2 report rows. | S05, S24 · online_checkins, stay_guests | NEW. [Immigration duty](https://www.cnnindonesia.com/nasional/20250327173414-25-1213826/ditjen-imigrasi-pengelola-penginapan-wajib-laporkan-tamu-wna-via-apoa) |
| GSS-13 | Delete ID photos after a period that the hotel sets. | After the period, the photo is gone and the booking remains. | S30 · online_checkins | NEW. Decision D-03 |
