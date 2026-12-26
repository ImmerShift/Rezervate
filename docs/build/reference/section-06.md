# Section 6 Rooms, rates and rules setup: screens, messages, errors and timed jobs

Build only what the requirements of your build file need. Some rows belong to a later release.

This section covers the staff screens that set what the hotel sells. These are room types, rooms, photos, prices and closed dates. They also cover rate plans, rules, extras and vouchers. Section 3.8 gives the rules that turn these values into a price.

## 6.8 Data

The tables house_rules and promo_codes are in 5.9 and 3.9.

## 6.10 Error messages

| Code | Condition | Message shown to staff | System action |
|---|---|---|---|
| VERSION_CONFLICT | A second user saved first | Someone else changed this. Load it again and try again. | No change. |
| FORBIDDEN | The role cannot do the action | Your role cannot do this. | No change. |
| NOT_FOUND | The record does not exist, or the user cannot see it | This record was not found. | No change. |
| CODE_IN_USE | A code is used two times | This code is already used. | No change. |
| TYPE_IN_USE | A room type has future bookings | This room type has future bookings. | No change. |
| ROOM_IN_USE | A room has a future booking or block | This room is booked or closed from {date}. | No change. |
| UNIQUE_TYPE_HAS_ROOM | A second room for a type of one | A one of a kind room type can hold 1 room. | No change. |
| IMAGE_TOO_SMALL | A photo is narrower than 1600 pixels | The photo must be at least 1600 pixels wide. | Refuses the file. |
| TOO_MANY_PHOTOS | More than 30 photos | 30 photos is the limit. Remove one first. | Refuses the file. |
| SEASON_EXISTS | The target year has a season with the same name | That year already has these seasons. | Copies nothing. |
| VOUCHER_USED | Change of a used code or discount | A used voucher keeps its code and discount. | No change. |
| LINK_CLASH | 2 linked rooms have a booking on the same night | These rooms have bookings on {date}. Change one booking first. | No link. |

## 6.12 Tests

The example hotel has the room type Garden Villa with rooms GV1, GV2 and GV3, and the room type Pool Suite with 1 room.
