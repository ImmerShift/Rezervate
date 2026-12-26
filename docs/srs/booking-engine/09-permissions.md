# 09 Permissions

The server checks this on every staff request. A user limited to hotels or rooms gets NOT_FOUND for other records. "reservations" is the front desk. "yes" means allowed. The developer role is not offered in this volume.

| ID | Action | owner | manager | reservations | housekeeping | accountant | marketing |
| --- | --- | --- | --- | --- | --- | --- | --- |
| B03 | End this staff session. | yes | yes | yes | yes | yes | yes |
| B04 | Who is signed in and what they can see. | yes | yes | yes | yes | yes | yes |
| B09 | Booking list of the active hotel. | yes | yes | yes | no | yes | no |
| B16 | The booking list as a CSV file, with the same filters as B09. | yes | yes | no | no | yes | no |
| B10 | Everything about one booking. | yes | yes | yes | no | yes | no |
| B11 | Correct guest contact details and arrival notes. | yes | yes | yes | no | no | no |
| B12 | Cancel a booking and open a refund when money is due back. | yes | yes | yes | no | no | no |
| B13 | Record money the hotel received itself. | yes | yes | yes | no | yes | no |
| B14 | Give a paid booking that lost its room another free room. | yes | yes | yes | no | no | no |
| B15 | Send a booking message again. | yes | yes | yes | no | no | no |
| B17 | Stop the old private link and email a new one. | yes | yes | no | no | no | no |
| B18 | Things that need a person. | yes | yes | yes | no | yes | no |
| B19 | Close an alert. | yes | yes | yes | no | yes | no |
| B20 | Answer a guest request. | yes | yes | yes | no | no | no |
| B21 | Full online check-in data. | yes | yes | yes | no | no | no |
| B22 | ID photo, signature or registration card. | yes | yes | yes | no | no | no |
| B25 | Refunds by state. | yes | yes | no | no | yes | no |
| B26 | Approve the amount to pay back. | yes | yes | no | no | yes | no |
| B27 | Record that the money left the hotel bank. | yes | yes | no | no | yes | no |
| B28 | Decide that nothing is paid back. | yes | yes | no | no | no | no |
| B30 | Hotel profile. | yes | yes | no | no | no | no |
| B31 | Change the hotel profile. | yes | no | no | no | no | no |
| B32 | Go live checklist. | yes | yes | no | no | no | no |
| B33 | Open online booking. | yes | no | no | no | no | no |
| B34 | Business settings. | yes | no | no | no | no | no |
| B35 | Change business settings. | yes | no | no | no | no | no |
| B36 | Save payment keys. | yes | no | no | no | no | no |
| B37 | Check the saved keys with the provider. | yes | no | no | no | no | no |
| B38 | Room types with room counts. | yes | yes | yes | no | yes | yes |
| B39 | Add a room type. | yes | yes | no | no | no | no |
| B40 | Change a room type. | yes | yes | no | no | no | no |
| B41 | Single rooms. | yes | yes | yes | no | yes | yes |
| B42 | Add a room. | yes | yes | no | no | no | no |
| B43 | Change or switch off a room. | yes | yes | no | no | no | no |
| B44 | Upload one photo. Multipart form. | yes | yes | no | no | no | no |
| B45 | Photos of one type or room. | yes | yes | yes | no | yes | yes |
| B46 | Change text, cover or order. | yes | yes | no | no | no | no |
| B47 | Remove a photo. | yes | yes | no | no | no | no |
| B48 | Rate plans. | yes | yes | yes | no | yes | yes |
| B49 | Add a rate plan. | yes | yes | no | no | no | no |
| B50 | Change or stop a rate plan. | yes | yes | no | no | no | no |
| B51 | Cancel and deposit rules. | yes | yes | yes | no | yes | yes |
| B52 | Add a cancel and deposit rule. | yes | yes | no | no | no | no |
| B53 | Change a rule. | yes | yes | no | no | no | no |
| B54 | Current house rules. | yes | yes | yes | no | yes | yes |
| B55 | Save new house rules as a new version. | yes | yes | no | no | no | no |
| B56 | Price and limits for each room and night. | yes | yes | yes | no | yes | yes |
| B57 | Change many room nights at once. | yes | yes | no | no | no | no |
| B58 | Seasons with their room prices. | yes | yes | yes | no | yes | yes |
| B59 | Add or replace a season. | yes | yes | no | no | no | no |
| B60 | Remove a season. | yes | yes | no | no | no | no |
| B61 | Weekday price and arrival rules. | yes | yes | yes | no | yes | yes |
| B62 | Set the seven weekday rules of one or more rooms. | yes | yes | no | no | no | no |
| B63 | Close a room for dates. | yes | yes | yes | no | no | no |
| B64 | Open a closed room again. | yes | yes | yes | no | no | no |
| B65 | Extras a guest can add. | yes | yes | yes | no | no | yes |
| B66 | Add or change an extra. | yes | yes | no | no | no | yes |
| B68 | Voucher codes and their use. | yes | yes | yes | no | no | yes |
| B69 | Add a voucher or change its limits. | yes | yes | no | no | no | yes |
| B70 | Staff accounts. | yes | no | no | no | no | no |
| B71 | Invite a staff member. | yes | no | no | no | no | no |
| B72 | Change role, hotels or switch a user off. | yes | no | no | no | no | no |
| B73 | Change own name, language, password or active hotel. | yes | yes | yes | yes | yes | yes |
| B74 | Copy the seasons of one year to another year. | yes | yes | no | no | no | no |
| B75 | Display exchange rates. | yes | no | no | no | no | no |
| B76 | Set or remove a fixed rate. | yes | no | no | no | no | no |
| B77 | Mark a guest as normal, VIP or do not book. | yes | yes | no | no | no | no |
| B78 | Add a second or later hotel. | yes | no | no | no | no | no |

## Requests without a staff role

| ID | Who |
| --- | --- |
| A01 | Anyone |
| A02 | Anyone |
| A03 | Anyone |
| A18 | Anyone |
| A04 | Anyone |
| A05 | Anyone, Idempotency-Key |
| A06 | Private link |
| A07 | Private link, Idempotency-Key |
| A08 | Private link |
| A09 | Private link |
| A10 | Private link |
| A11 | Private link |
| A19 | Private link |
| A12 | Anyone |
| A13 | Anyone |
| A14 | Anyone |
| A15 | Guest signed in |
| A16 | Guest signed in |
| B01 | Anyone |
| B02 | Signed in, step one |
| B07 | Signed in, step one |
| B08 | Signed in, step one |
| B05 | Anyone |
| B06 | Anyone |
| B67 | Anyone |
