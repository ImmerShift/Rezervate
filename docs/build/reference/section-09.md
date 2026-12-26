# Section 9 Calendar: screens, messages, errors and timed jobs

Build only what the requirements of your build file need. Some rows belong to a later release.

This section covers the calendar of rooms and dates. It also covers a move of a booking to a different room and a change of dates, rooms or guests. Bookings that staff make are in 10.2.

## 9.5 Data

This section adds no table. It uses reservations, reservation_items, unit_nights and blocks (3 and 6). The column reservations.original_refund_deadline_at holds the earliest refund deadline of the booking.

## 9.6 Interfaces

#### Messages

| Message | Sent when | Receiver | Content |
|---|---|---|---|
| M20 Booking changed | Staff change dates, rooms or guests | Guest | New dates, rooms, total, amount paid, balance and booking link. |

## 9.7 Error messages

| Code | Condition | Message shown to staff | System action |
|---|---|---|---|
| ROOM_TAKEN | A night of the new room or date is taken | This room is no longer available. Select a different room. | No change. |
| TOO_MANY_GUESTS | The room is too small | These rooms are too small for all guests. | No change. |
| STATE_NOT_ALLOWED | The booking status does not permit the action | This cannot be done for a booking in this status. | No change. |
| VERSION_CONFLICT | A different user changed the booking first | A different user changed this booking. Load it again. | No change. |
| DATE_PASSED | A changed night is before the business date | A past night cannot change. | No change. |

## 9.8 Tests

The example hotel has rooms GV1, GV2, GV3 and PS1. The business date is 8 March 2027.
