# Channel sync: booking sites

Rezervate Hotels uses Channex for booking sites until our own channel manager exists. Calendar links (iCal) are a backup for sites Channex cannot reach.

Release: stage 3. Screens: S17, S18.

## F-CHN-1 Connect and match

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| CHN-01 | Store the Channex key and secret encrypted and block live keys in test systems. | A test system cannot change live rooms. | S17 · channel_connections | Doc 04 FR-K4-09 |
| CHN-02 | Match each room type or room and rate plan to the booking site's room and rate. | An unmatched room shows a warning. | S17 · channel_mappings | Doc 04 FR-K4-10 |
| CHN-03 | Add a price markup for each booking site. | With 18%, the site price is 18% higher than the hotel site. | S17 · channel_mappings | Doc 04 FR-K4-10 |
| CHN-04 | Send a full update of rooms and prices when a hotel connects and when staff ask. | The test account shows the same counts for 500 days. | S17 · channel_push_jobs | NEW. Channex test need |

## F-CHN-2 Send rooms and prices

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| CHN-05 | Send changes of free rooms, prices and date rules within 1 minute. | A desk booking lowers the site count within 1 minute. | S17 · channel_push_jobs, unit_nights | Doc 04 FR-K4-11 |
| CHN-06 | Join equal days into one range and stay inside the Channex rate limits. | 30 equal days make 1 record. | S17 · channel_push_jobs | Doc 04 FR-K4-11 |
| CHN-07 | Retry a failed send after 5, 15, 30 and 60 minutes, then raise an alert. | Block the network. The alert comes after try 5. | S18 · channel_push_jobs, conflicts | Doc 04 |
| CHN-08 | Send for a room type the number of rooms that can each take a stay, using the same rule as the website. | The count never exceeds what the desk can give. | S17 · unit_nights, units | FIX. See HLD-10 |

## F-CHN-3 Receive bookings

Channex sends a short message that says "something changed". The system then reads the booking from Channex and confirms receipt. The documents expect the full booking inside the first message. That does not work with the [Channex booking feed](https://docs.channex.io/api-v.1-documentation/bookings-collection), and the old Inspirit code has the same fault.

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| CHN-09 | Treat each Channex message only as a signal, after it checks the signature. | A false signature gets 401. | S17 · channel_webhook_events | FIX |
| CHN-10 | Read unconfirmed booking changes from the Channex feed, on each signal and every 5 minutes. | With the signal turned off, the booking arrives within 5 minutes. | S04 · channel_webhook_events, reservations | FIX |
| CHN-11 | Save the booking and guest details first, then confirm receipt to Channex. | Stop the save. The booking stays in the feed. | S04 · reservations, guests | FIX. Channex removes guest contacts after confirmation |
| CHN-12 | Process each booking change one time. | The same change twice gives one booking. | S04 · channel_webhook_events | Doc 04 FR-K4-12 |
| CHN-13 | Save the booking site name (such as Agoda) on each booking. | The report shows Agoda and Booking.com apart. | S24 · reservations | FIX. The documents file Agoda, Traveloka and others under one name, "channex_ota" |
| CHN-14 | Create the booking and take the nights for a new booking. For a room type, pick a free room. | The calendar shows it in under 1 minute. | S03 · reservations, unit_nights | Doc 04 FR-K4-12 |
| CHN-15 | If no room is free, still save the booking, raise a hard clash and alert the manager at once. | No booking is lost. | S18 · conflicts, reservations | Doc 04 |
| CHN-16 | On a change, swap the nights in one step. If the new nights are not free, keep the old ones and raise a clash with both versions. | The old stay stays safe. | S18 · conflicts, unit_nights | Doc 04 FR-K4-12 |
| CHN-17 | On a cancel, mark it canceled, free the nights and send the new count. | Sites show the room as free again. | S04 · reservations, unit_nights | Doc 04 |
| CHN-18 | Save the site's price, commission and how the guest pays (to the hotel or to the site). | The desk sees "Paid to Agoda" and does not charge the guest twice. | S05 · reservations, folio_lines | FIX |
| CHN-19 | Keep a booking with an unknown room match in a waiting list and alert staff. | Nothing is dropped. | S18 · conflicts, channel_webhook_events | FIX |

## F-CHN-4 Calendar links (iCal)

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| CHN-20 | Give each room a secret export link with no guest names. | The file shows "Reserved" only. | S17 · channel_listings | Doc 04 FR-K4-06 |
| CHN-21 | Import outside calendar events into a separate table that never writes room nights. | A site event blocks search and adds no room night. | S03 · external_events | Doc 04 FR-K4-02 |
| CHN-22 | Read each link every 15 minutes, only over HTTPS, only from approved site addresses, at most 2 MB. | A private network address is refused. | S17 · channel_listings, sync_logs | Doc 04 FR-K4-01 |
| CHN-23 | Remove an event only after it is missing in 2 reads at least 20 minutes apart. | One empty read removes nothing. | S03 · external_events | Doc 04 Guard 1 |
| CHN-24 | Stop removals and ask staff when a feed drops to less than half of 4 or more events. | A cut-off file does not free rooms. | S18 · external_events, conflicts | Doc 04 Guard 2 |
| CHN-25 | Ignore our own blocks when a site sends them back. | Free our block. No ghost block stays. | S03 · external_events | Doc 04 Guard 3 |
| CHN-26 | Alert once after 3 failed reads and clear the alert after a good read. | 10 failures give 1 alert. | S18 · channel_listings | Doc 04 Guard 4 |
| CHN-27 | Show a "Block now" task with dates and a link when a direct booking uses only a calendar link. | The task closes when staff confirm. | S18 · block_now_reminders | Doc 04 FR-K4-05 |
| CHN-28 | Support calendar links only for single rooms, not for room types. Show why. | The screen explains that Channex is needed. | S17 · channel_listings, unit_types | FIX. Decision D-05 |

## F-CHN-5 Clashes and messages

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| CHN-29 | List clashes by type: hard (two confirmed), soft (unpaid hold), feed (link broken), check (site data needs a look). | Each has an action and a note. | S18 · conflicts | Doc 04 FR-K4-04 |
| CHN-30 | Bring Booking.com, Airbnb and Expedia guest messages into the inbox and send replies back through Channex. | A reply arrives on the site. | S19 · ai_conversations, ai_messages | Doc 04 FR-K4-14 |
| CHN-31 | Count a night once in reports when both a booking and a calendar event cover it. | Occupancy never exceeds 100%. | S24 · reservation_items, external_events | Doc 04 FR-K4-13 |
| CHN-32 | Put the channel code behind one replaceable part, so another provider or our own channel manager can take over one site at a time. | A code test runs with a fake provider. | S17 · channel_connections | Plan |
