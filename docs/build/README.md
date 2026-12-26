# Build files of Release 1

Release 1 lets 1 hotel take live bookings. It has 878 requirements in 24 build files.
The full document is `../srs/rezervate-hotels/srs.html`. These files come from the same source.

## How to use them

1. Find the next step: the first build file in the table with no file in `checks/` that starts with `pass`.
2. Give the AI that build file and `CHECKLIST.md`. Its "Before you start" table names the reference files to open for each kind of work.
3. A second person runs the test script at the end of the build file.
4. The person writes the result in `checks/`. See [checks/README.md](checks/README.md).
5. Start the next file when all tests pass.

The database starts from the base schema in `../handover/`, then the SQL files in `../srs/rezervate-hotels/`.
The SQL files alone do not protect the base tables. Build file 01 must apply the row level security template
of handover document 02 to each table with hotel data.
Build only Release 1 requirements. Some name a function of a later release. That part applies when the function exists.

| No. | Build file | Requirements | Tests |
|---|---|---|---|
| 01 | [Code base, environments and hotel separation](release-1/01-foundation.md) | 29 | 7 |
| 02 | [Staff accounts and sign in](release-1/02-accounts.md) | 47 | 12 |
| 03 | [Hotel setup](release-1/03-hotel-setup.md) | 59 | 19 |
| 04 | [Rooms, photos, linked rooms and closed dates](release-1/04-rooms.md) | 43 | 15 |
| 05 | [Prices, rate plans, extras and vouchers](release-1/05-prices.md) | 64 | 23 |
| 06 | [Search and room results](release-1/06-search.md) | 29 | 16 |
| 07 | [Cart, guest details and room hold](release-1/07-hold.md) | 43 | 21 |
| 08 | [Payment gateway and payment](release-1/08-payment.md) | 44 | 20 |
| 09 | [Bill lines, receipts and balance payments](release-1/09-bills.md) | 33 | 12 |
| 10 | [Messages by email](release-1/10-messages.md) | 38 | 12 |
| 11 | [Guest booking page and cancellation](release-1/11-guest-page.md) | 48 | 20 |
| 12 | [Booking list, alerts and one booking](release-1/12-booking-list.md) | 38 | 11 |
| 13 | [Staff cancellation, money and refunds](release-1/13-refunds.md) | 30 | 10 |
| 14 | [Calendar and staff bookings](release-1/14-calendar.md) | 38 | 11 |
| 15 | [Room moves and date changes](release-1/15-changes.md) | 30 | 11 |
| 16 | [Calendar links and conflicts](release-1/16-calendar-links.md) | 30 | 9 |
| 17 | [Guest records and data requests](release-1/17-guest-records.md) | 29 | 8 |
| 18 | [Cart recovery and booking path records](release-1/18-cart-recovery.md) | 24 | 8 |
| 19 | [Booking box, links, brand and search engines](release-1/19-box-and-search-engines.md) | 44 | 10 |
| 20 | [Files, web protection and data failures](release-1/20-data-safety.md) | 42 | 11 |
| 21 | [History records and nightly figures](release-1/21-history.md) | 17 | 6 |
| 22 | [Backups, monitoring, jobs and failures](release-1/22-operation.md) | 43 | 14 |
| 23 | [Load future bookings and switch from the old engine](release-1/23-switch-day.md) | 13 | 5 |
| 24 | [Screen rules, languages, help and go live](release-1/24-go-live.md) | 23 | 6 |
