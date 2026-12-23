# Import from another PMS, setup and white label

A hotel must be able to move in without our help. A missed future booking becomes a double booking.

Release: a spreadsheet load with our help is in stage 3. The full tool is in stage 5. Screens: S28, S29, S30, S35.

## F-IMP-1 Import

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| IMP-01 | Accept CSV and Excel files with guests, past stays, future bookings, balances, rooms and rates. | A sample of each loads. | S28 · import_batches | Founder: easy import |
| IMP-02 | Suggest a match between file columns and our fields. The user confirms each. | Nothing loads before confirm. | S28 · import_batches | Plan |
| IMP-03 | Show a preview with counts, duplicates and errors with row numbers. | A bad date shows its row. | S28 · import_rows | Plan |
| IMP-04 | Refuse a future booking that clashes with another and list it for the user. | No double night is made. | S28 · import_rows, unit_nights | NEW |
| IMP-05 | Compare totals with the old system before the hotel goes live: rooms, future nights and balances. | A difference shows in red. | S28 · import_batches | Plan |
| IMP-06 | Undo a whole import until the hotel goes live. | All imported rows go. | S28 · import_batches, import_rows | Plan |
| IMP-07 | Mark imported money as imported, outside live cash. | Today's cash does not change. | S28 · folio_lines | Doc 03 BR-36 |
| IMP-08 | Give imported guests no marketing consent unless the old data shows it. | A test file without consent sends nothing. | S28 · guests | Plan |
| IMP-09 | Prepare ready column maps for Power Pro and Opera first. | A sample of each maps itself. | S28 · import_batches | Plan. Needs sample files |

## F-SUP-1 Setup

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| SUP-01 | Guide a new hotel: hotel, room types, rooms, rates, tax, rules, payment keys, domain, booking sites and staff. | A new user finishes without help. | S29 · properties | Doc 05 FR-UX-38 |
| SUP-02 | Run a go-live check of domain security, payment test, prices above 0, rules, backup key and two-step login for owners. | A missing item blocks go-live. | S29 · properties | Doc 05 FR-UX-38 |
| SUP-03 | Let the hotel set logo, colors, fonts from a list, sender name and reply address. | Guest pages and emails show them. | S30 · accounts | Doc 05 FR-UX-01 |
| SUP-04 | Send email from the hotel's name and let the hotel add its own sending domain. | A test email shows the hotel's name. | S30 · accounts | NEW |
| SUP-05 | Contain no other hotel's name, text or picture in any page, email or file. | A search of a new business finds none. | G01, S29 · accounts | FIX |

## F-SUP-2 Our team

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| SUP-06 | Let the Rezervate team create, pause and close a business. | A paused business cannot take new bookings. | S35 · accounts | Doc 00 |
| SUP-07 | Give our team no access to a business's data unless the owner allows it for a limited time. Log every view. | Without permission, support sees health data only. | S35, S32 · platform_admins, support_grants, activity_logs | FIX. The documents give a "developer" role inside each hotel |
| SUP-08 | Let an owner export all their data and close the business. | The export holds rooms, guests, bookings and bills. | S30 · accounts | NEW |
