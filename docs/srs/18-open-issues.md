# Open issues and decisions

## Decisions for the founder

| ID | Question | What the blueprint assumes now | Affects |
| --- | --- | --- | --- |
| D-01 | If an old Airbnb or Booking.com calendar does not answer, do we stop the booking or continue? | Continue, and staff check it | HLD-13 |
| D-02 | For pay at hotel, must the guest confirm a phone number or give a card? | No. Bot check and hold limit only | HLD-22 |
| D-03 | How long do we keep ID photos? | The hotel sets it. We suggest a default after legal advice | GSS-13 |
| D-04 | Must housekeeping work with no network for a long time? | Short gaps only | HSK-06 |
| D-05 | Do hotels without Channex need calendar links for room types? | No. Room types need Channex | CHN-28 |
| D-06 | Inbox product: LibreDesk or Chatwoot? | Test both before stage 4 | CHT-03 |
| D-07 | Who pays tips out to staff, and how? | The hotel pays and records it | TIP-03 |
| D-08 | Do we accept guest data on a server in Singapore and with foreign AI providers? | Yes, after legal advice | PRV-03 |
| D-09 | What uptime do we promise hotels? | 99.5% each month | NFR-03 |
| D-10 | Must the front desk record ID for every guest in a room? | Yes for foreign guests, for the immigration report | GSS-12 |

## Gaps found in the original documents

| ID | Gap | What the blueprint does |
| --- | --- | --- |
| ISS-01 | Ended holds keep their room nights until a job runs, so a new booking can fail | HLD-05 |
| ISS-02 | A payment retry link can stay open after the hold ends | HLD-07 |
| ISS-03 | A room type can show as free when no single room can take the full stay | HLD-09, HLD-10, CHN-08 |
| ISS-04 | The database row rules hide the tables that private links and webhooks read first | SAF-09, SAF-10 |
| ISS-05 | The Channex design expects the full booking in the first message. Channex needs a read and a confirm step | CHN-09 to CHN-11 |
| ISS-06 | Booking site names and commission are not saved | CHN-13, CHN-18 |
| ISS-07 | No field or screen for the immigration report on foreign guests | GSS-12 |
| ISS-08 | Sending only happy guests to Google breaks Google review policy | REV-03, REV-04 |
| ISS-09 | Settings and text of one hotel are built into the product design | GEN-09, GDE-02, SUP-05 |
| ISS-10 | A developer role inside each hotel can reach payment keys | SUP-07 |
| ISS-11 | The LibreDesk feature list names email, live chat and WhatsApp only. The documents expect Instagram and others | CHT-03, D-06 |
| ISS-12 | Server memory limits differ between documents (2.8 and 3.2 GB) and the first server is small | Measure before launch |
| ISS-13 | Table, job and rule counts differ between documents. The schema holds 79 Phase 1 tables by our count | Part 15 is the list to use |
| ISS-14 | The documents lock Node.js 22, which stops getting fixes on 30 April 2027 | Suggest Node.js 24. The founder decides |
| ISS-15 | The documents mention a clinic AI safety rule that is not written down | Outside Rezervate Hotels. Fix before the clinic module |
| ISS-16 | No plan for importing from another system such as Power Pro or Opera | Part 12 |
| ISS-17 | No rule for how long guest data is kept | PRV-04, D-03 |

## Legal points that need advice

These are not legal advice.

1. Indonesia's new data protection rule (GR 33/2026) takes effect on 16 January 2027.
2. Hotels must report foreign guests to immigration through APOA.
3. Guest data leaves Indonesia if the server or AI provider is abroad.

## Sources checked

- [Channex bookings collection](https://docs.channex.io/api-v.1-documentation/bookings-collection), read 23 December 2026.
- [Google review content policy](https://support.google.com/contributionpolicy/answer/7400114).
- [Immigration reporting duty for foreign guests](https://www.cnnindonesia.com/nasional/20250327173414-25-1213826/ditjen-imigrasi-pengelola-penginapan-wajib-laporkan-tamu-wna-via-apoa).
- [Simplified English writing rules](https://github.com/AminBlg/SimpleEnglish).
- [Node.js release schedule](https://github.com/nodejs/release). Node.js 22 ends on 30 April 2027 and Node.js 24 on 30 April 2028.
