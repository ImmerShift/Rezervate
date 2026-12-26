# Guest data, reviews and reports

The hotel owns its guests. Rezervate keeps one profile for each guest, however they booked.

Release: profiles start in stage 1. Tools on top are in stage 6. Screens: S21 to S24.

## F-CRM-1 Guest profile

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| CRM-01 | Keep one profile with contacts, country, language, stays, spend, requests, chats, reviews and notes. | A second stay adds to the same profile. | S22 · guests, reservations | Founder: customer data platform |
| CRM-02 | Suggest duplicates with the same email or phone. Staff confirm each merge. | No merge happens by itself. | S21 · guests | Plan |
| CRM-03 | Undo a merge within 30 days. | Both profiles return with their bookings. | S22 · guests, activity_logs | NEW |
| CRM-04 | Add booking site guests to the same list, with the contacts the site gives. | A site guest appears with a source. | S21 · guests | Plan |
| CRM-05 | Let staff add notes by category: preference, food, incident, VIP care and billing. | A food note shows on the arrivals list. | S22 · guest_remarks | Doc 02 |
| CRM-06 | Mark a guest as VIP or "Do not book". Only manager and owner can set "Do not book", with a reason. | The reason is in the log. | S22 · guests, activity_logs | Doc 03 BR-24. NEW: who |
| CRM-07 | Let staff add up to 30 photos of a guest's visit when the guest agreed. | No photo upload without the consent mark. | S22 · guest_photos | Doc 02. NEW: consent |
| CRM-08 | Make guest groups by rules, such as stayed twice and not back for one year. | The group count updates. | S21 · guests | Plan |
| CRM-09 | Share full profiles only between linked businesses of one owner. Unlinked businesses never share. | A test shows no data across unlinked businesses. | S22 · accounts, guests | Founder |

## F-CRM-2 Messages to groups and data rights

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| CRM-10 | Send WhatsApp or email offers only to guests who agreed and did not stop. | A test list without consent gets nothing. | S21 · broadcast_campaigns, broadcast_recipients, guests | Doc 06 FR-AI-14 |
| CRM-11 | Count bookings and money from each campaign within 14 days of the click. | A booking from the link adds to the campaign. | S21 · broadcast_campaigns, broadcast_recipients | Doc 06 FR-AI-15 |
| CRM-12 | Manage WhatsApp templates and show their Meta approval state. | A rejected template cannot be sent. | S34 · whatsapp_templates | Doc 06 FR-AI-13 |
| CRM-13 | Give a guest a copy of their data when staff confirm the request. | The export holds the profile and bookings. | S22 · guests | NEW. Data law |
| CRM-14 | Remove personal data on request and keep bill records without the name. | The bill totals do not change. | S22 · guests, online_checkins, folio_lines | Doc 01 SEC-13 |

## F-REV-1 Reviews

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| REV-01 | Show Google reviews and imported booking site reviews in one list. | Each shows its source. | S23 · reviews, review_sources | Doc 05 FR-UX-37 |
| REV-02 | Make a QR poster that opens the review page. | The code opens the hotel's review link. | S23, G18 · review_sources | Doc 05 |
| REV-03 | Ask every guest for a review in the same way. It does not send unhappy guests another way. | The message is the same for all. | S34 · automation_workflows | FIX. [Google policy](https://support.google.com/contributionpolicy/answer/7400114) |
| REV-04 | Offer a private message to the manager on the same page, for every guest. | A guest can do both. | G18 · support_tickets, ticket_messages | FIX |
| REV-05 | Draft a reply in the review's language. Staff approve it. | No reply is posted by itself. | S23 · reviews | Doc 06 |
| REV-06 | Group repeated complaints and let staff make a repair task. | 5 Wi-Fi comments show as one topic. | S23 · reviews, operational_tasks | Plan |
| REV-07 | Show chosen reviews on the booking site. | Only chosen reviews show. | S23, G01 · reviews | Doc 02 |

## F-RPT-1 Reports

Occupancy is sold nights divided by available nights. ADR is room revenue divided by sold nights. RevPAR is room revenue divided by available nights.

| ID | Report | The system must show | Pass check | Screen and data |
| --- | --- | --- | --- | --- |
| RPT-01 | Arrivals and departures | Time, balance, check-in done, breakfast and notes, printable | Matches the day screen | S24 · reservations, online_checkins |
| RPT-02 | Daily money | Payments, refunds and reversals by method and cash difference | Equals the bills | S24 · folio_lines, cashier_shifts |
| RPT-03 | Performance | Occupancy, ADR, RevPAR and net cash by month | Matches a hand calculation | S24 · reservation_items, units |
| RPT-04 | Booking sources | Count and money by site, chat, desk and each booking site, with commission | Totals equal all bookings | S24 · reservations |
| RPT-05 | Forecast | Sold nights and money for 30, 60, 90 and 180 days, and unpaid bookings at risk | Holds ending in 24 hours show | S24 · otb_snapshots, payment_schedules |
| RPT-06 | Lost demand | Dates guests searched and could not book | Equals the search log | S24 · search_logs |
| RPT-07 | Summary in plain words | What changed and which dates are empty | All numbers come from the reports | S24 · otb_snapshots |

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| RPT-08 | Leave rooms marked "not in statistics" out of occupancy, but keep them in daily lists. | A staff room does not lower occupancy. | S24 · units | Doc 03 BR-37 |
| RPT-09 | Export each report as CSV that cannot run a formula when opened. | A guest name starting with "=" is safe. | S24 · activity_logs | Doc 01 SEC-13 |
| RPT-10 | Save a daily picture of future bookings so the forecast can show pace. | Yesterday's picture does not change. | S24 · otb_snapshots | Doc 07 job 10 |
| RPT-11 | Show each user only the hotels and rooms in their scope. | A limited user sees only theirs. | S24 · users | Doc 01 SEC-08 |
