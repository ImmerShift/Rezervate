# 0011 Rooms and prices

Date: 2026-12-27. Asked by: Enos, "oke start" for Section D.

## Decision

- Photos are checked and resized with the free `sharp` library. Enos agreed. 1 photo is processed at a
  time, because 1 large picture can need hundreds of MB of memory.
- Photo files are in a local folder (`FILE_DIR`) until the storage service of the production server is set.
  The original photo is kept private as uploaded, so it can still hold the place where it was taken. The
  3 copies that the system shows hold no file data.
- A room keeps its own values. It does not copy the columns of its type.
- A room code is unique in 1 hotel.
- A request that adds a rate plan, a rule, an extra or a voucher names the hotel (`property_id`). A second
  tab can change the current hotel while a form is open.
- A room change can carry the rooms inside (`part_ids`), so 1 refused save changes nothing. Request H11
  stays.
- A second save is refused for rooms, types, rules, rate plans, seasons, weekday rules, the price calendar,
  extras and vouchers (6.1.3). Migration 0016 adds `row_version` to seasons.
- A season price is 0 (the room price) or Rp 10,000 or more. A weekday rule that makes a night cost less
  than Rp 10,000 is refused.
- A price of 1 date still gets the weekday change and the rate plan change on top (3.8.5).
- The starting values of the cancel rule templates are our proposal. The requirements give none. Each hotel
  can change them.
- The front desk reads extras and vouchers and changes nothing (requests B65 and B68).

## Not built yet

- The request limits for each session (build file 14).
- 6.1.5 and 6.2.19 to 6.2.21. They need the bookings screen and the calendar.
- A color for a season, the order of rate plans, a default cancel rule and a caption for a photo.
- Public extras (request B67). The booking page needs it.
- A rate plan with a large Rupiah discount can still make a night cost almost nothing. The search of the
  booking page (build file 06) must refuse such a night.
- A limit of a staff member to some rooms (26.1.4). No screen sets it yet.
