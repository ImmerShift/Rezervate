# Setup, rooms and rates

A hotel sets this part up once and changes it often. All prices that guests see come from here.

Release: stage 1. Screens: S13, S14, S15, S16, S30.

## F-SET-1 Business and hotel

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| SET-01 | Let one business have one or more hotels and switch between them with one login. | A user with 2 hotels changes hotel from the top bar. | S30 · accounts, properties | Doc 05 FR-UX-27 |
| SET-02 | Save for each hotel: name, address, map point, phone, email, time zone, check-in and check-out time. | The guest pages show the saved values. | S30 · properties | Doc 02 |
| SET-03 | Save for each hotel the service charge, the tax rate, whether tax applies on top of service, and whether prices include them. | Change the tax rate. New quotes use it and old bookings do not. | S30 · accounts | Doc 02 |
| SET-04 | Save the DOKU keys encrypted and keep test mode apart from live mode. | The key is never shown again in full. Test mode shows a banner. | S30 · accounts | Doc 01, Doc 02 DB-07 |
| SET-05 | Give each business its own web address and accept its own domain. | book.hotelname.com opens that hotel only. An unknown host shows "Not found". | S30 · accounts | Doc 01 ARCH-07 |

## F-INV-1 Rooms and room types

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| INV-01 | Let staff make a room type that is sold as one product with many rooms (pooled). | 24 Deluxe rooms show as one card on G02. | S13 · unit_types, units | Doc 03 BR-33 |
| INV-02 | Let staff make a room that is sold by its own name (single). | Each villa shows as its own card. | S13 · units | Doc 05 FR-UX-10 |
| INV-03 | Save for each room type: name, description, size, beds, bathrooms, guests included, most guests, base price, extra guest fee, cleaning fee, minimum nights. | A booking over the most guests is refused. | S13 · unit_types, units | Doc 02 |
| INV-04 | Save for each room: room number, floor, cleaning state and whether guests can book it online. | A room not for online sale does not appear in search. | S13 · units | Doc 02 |
| INV-05 | Let staff add up to 30 photos to a room type or room, set the cover and write a text for screen readers. | The 31st photo is refused. | S13 · unit_photos | Doc 02 |
| INV-06 | Remove location data from each photo and make small and large copies. | A downloaded guest copy has no location data. | S13 · unit_photos | Doc 01 SEC-12 |
| INV-07 | Let staff write "Before you book" notes, such as stairs or open-air rooms. | The notes show on G03 before the guest pays. | S13, G03 · unit_types, units | Doc 05 FR-UX-03 |
| INV-08 | Let staff write room texts in each active language. Missing text shows English. | Turn on Indonesian. A missing text shows in English. | S13 · unit_types | Doc 05 FR-UX-08 |
| INV-09 | Stop the removal of a room that has a future booking or block. | The system lists the bookings that stop the removal. | S13 · units, unit_nights | NEW |
| INV-10 | Let staff block a room for repair, owner stay, staff use or closure, with dates and a reason. | The blocked nights show as not free on all sites. | S03 · blocks, unit_nights | Doc 02 |
| INV-11 | Refuse a block over a booked night and show the booking. | Block a booked night. The system refuses. | S03 · blocks, unit_nights | NEW |

## F-RAT-1 How one night price is made

The system applies these steps in order for each room and each night.

1. Take the price for that date, if staff set one.
2. If not, take the season price of the season with the highest priority. If two have the same priority, take the newer one.
3. If not, take the base price.
4. Apply the weekday change.
5. Apply the rate plan change.
6. Round the price. The default is to the nearest 1,000 rupiah.
7. Keep the price between the lowest and highest price for that room.

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| RAT-01 | Calculate each night price with the 7 steps above. | A test table of 20 cases gives the exact rupiah. | S14 · date_overrides, seasons, season_rates, weekday_rules, rate_plans, units | Doc 03 FR-K2-01 |
| RAT-02 | Let staff change price, minimum stay, no arrival, no departure and stop sale for a date range and many room types at once. | Set stop sale for 3 days. Search shows no room on those nights. | S14 · date_overrides | Doc 05 FR-UX-32 |
| RAT-03 | Let staff make seasons with dates, priority and a price for each room type. | A "High season" price applies only inside its dates. | S14 · seasons, season_rates | Doc 02 |
| RAT-04 | Copy the seasons of one year to the next year. | The new year has the same seasons, one year later. | S14 · seasons, season_rates | Doc CONCEPTS |
| RAT-05 | Let staff make rate plans with a percent or fixed change, a meal plan, stay limits, booking window and stay window. | "Breakfast +250,000" adds 250,000 to each night. | S15 · rate_plans | Doc 02 |
| RAT-06 | Let staff choose which rooms use each rate plan. | A plan not linked to a room does not show for it. | S15 · unit_rate_plans | Doc 02 |
| RAT-07 | Sell a night only if the plan and the date rules allow arrival, departure and the number of nights. | A 2-night search with a 3-night minimum shows "3-night minimum". | G02 · date_overrides, rate_plans, weekday_rules | Doc 03 FR-K2-02 |
| RAT-08 | Tell the guest how many more nights unlock a plan, when the gap is 7 nights or less. | A 5-night search shows "Stay 7 nights to get the weekly price". | G02 · rate_plans | Doc 03 FR-K2-03 |

## F-RAT-2 Extra guests, children and totals

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| RAT-09 | Ask the age of each child, from 0 to 17. | The search shows one age box for each child. | G01 · reservation_items | Doc 05 FR-UX-09 |
| RAT-10 | Treat children younger than the hotel's free age (default 5) as free. They do not use an included bed. | Two adults and a child of 4 pay no extra guest fee. | G02 · accounts, reservation_items | Doc 03 BR-25 |
| RAT-11 | Place guests in rooms: one adult in each room first, then fill included places, then extra places. | 2 rooms, 3 adults and 2 older children give the fewest extra fees. | G04 · reservation_items | Doc 03 FR-K1-04 |
| RAT-12 | Refuse a booking with fewer adults than rooms. | 1 adult with 2 rooms shows a clear message. | G04 · reservation_items | Doc 03 FR-K1-04 |
| RAT-13 | Calculate the total in this order: rooms, extra guests, cleaning, minus voucher, plus extras, plus service charge, plus tax. | The worked example in 06 gives 2,662,000. | G06 · reservations | Doc 03 FR-K2-04 |
| RAT-14 | When prices include service and tax, split them so the parts add to the price exactly. | For 1,000 test totals, the parts add with no rest. | G06 · reservations | Doc 03 FR-K2-04 |

## F-RAT-3 Cancel rules, vouchers, extras and currencies

| ID | The system must | Pass check | Screen and data | From |
| --- | --- | --- | --- | --- |
| RAT-15 | Let staff make cancel rules with refund steps by days before arrival, a deposit percent and a balance date. | "Free until 14 days before" shows the exact date to the guest. | S15 · policies | Doc 02 |
| RAT-16 | Let staff make vouchers as percent (at most 80) or fixed amount, with dates, stay dates, rooms, minimum nights and use limit. | An 81% voucher is refused. | S16 · promo_codes | Doc 03 BR-20 |
| RAT-17 | Never let a discount make the room part less than zero. | A large fixed voucher gives a room part of 0. | G06 · promo_codes, reservations | Doc 03 FR-K2-04 |
| RAT-18 | Let staff make extras priced for each stay, each night or each guest, with a largest number. | An airport pickup adds one time for the stay. | S16 · addons, reservation_addons | Doc 02 |
| RAT-19 | Update display exchange rates each day and let staff set a fixed rate. | With the source down, the last rate stays and staff see its date. | S30 · fx_rates | Doc 03 FR-K2-05 |
| RAT-20 | Suggest a price change from booking pace and searches, using fixed rules and no AI. Staff accept or ignore it. | 80% booked and many searches show "raise 10%". No price changes without a user. | S14 · otb_snapshots, search_logs | Doc 05 FR-UX-32 |
