# 04 Rooms, photos, linked rooms and closed dates

Release 1, build file 4 of 24.

## Before you start

| Item | Content |
|---|---|
| Read first | This file and `docs/build/CHECKLIST.md`. |
| Read for screens and messages | `docs/build/reference/section-06.md` |
| Read for tables | `docs/build/reference/section-06-data.md` |
| Read for requests | `docs/build/reference/section-06-requests.md` |
| Do not read | `docs/srs/rezervate-hotels/srs.html`, other build files and other reference files. |
| Make | Code and tests for the requirements of this file. |
| Done when | A person runs the test script and writes `docs/build/checks/04-rooms.md` with `pass` on line 1. |

## 6.1 Changes to setup data

- **6.1.1** Only the owner and manager must be able to change room types, rooms, photos, prices, rate plans, cancel rules and house rules.
- **6.1.2** Front desk and accountant users must be able to read this data.
- **6.1.3** When 2 users edit the same record, the system must refuse the second save and ask that user to load the record again.
- **6.1.4** The system must record each change of setup data with the user, the time, the old value and the new value.
- **6.1.5** A change of a price, a rule or a room must not change an existing booking.
- **6.1.6** When a user leaves a changed form, the page must ask "Leave without saving?".
- **6.1.7** If a value is not valid, the form must keep all typed values and show the message below the field.

## 6.2 Room types and rooms

A room type holds the values that equal rooms share. A room is one unit that a guest can reserve.

- **6.2.1** A room type must have a code, name, sale mode, bedrooms, bathrooms, guests in the price, most guests and base night price.
- **6.2.2** The sale mode must be "Many equal rooms" or "One of a kind".
- **6.2.3** A room type with the sale mode "One of a kind" must hold at most 1 room.
- **6.2.4** A room must take its sizes, guest limits and fees from its room type, and a change of the type must update its rooms.
- **6.2.5** Each room type code and each room code must be used one time only in a hotel.
- **6.2.6** Guests in the price must be from 1 to the most guests, and the most guests must be from 1 to 30.
- **6.2.7** The base night price must be from 10,000 to 1,000,000,000 rupiah.
- **6.2.8** A room can have a lowest and a highest night price, and the highest must not be less than the lowest.
- **6.2.9** Staff must be able to stop the online sale of one room.
- **6.2.10** The system must refuse to switch off a room that a booking or closed date uses in the future.
- **6.2.11** The system must refuse to change the sale mode or switch off a room type while it has future bookings.
- **6.2.12** Staff must be able to enter names and texts in Indonesian, and an empty Indonesian text must show the English text.
- **6.2.13** Owner and manager must be able to mark a room as a whole unit that contains other rooms. (Open item A-118)
- **6.2.14** A booking, room hold or closed date on a whole unit must close each room inside it for those nights.
- **6.2.15** A booking, room hold or closed date on a room inside must close its whole unit for those nights.
- **6.2.16** A room can be inside 1 whole unit only. A whole unit must not be inside a different one.
- **6.2.17** The system must take the nights of all linked rooms in the same database transaction.
- **6.2.18** The system must refuse a new link when 2 of the rooms have a booking on the same future night.
- **6.2.19** The calendar must mark a night that a linked room closes, with the name of that room.
- **6.2.20** The calendar link of a room (13.6) must also hold the nights that its linked rooms close.
- **6.2.21** A night that a linked room closes must not count as sold or as revenue.

Screen or flow: Rooms screen

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Add room type button | Opens an empty form. | 6.2.1 |
| 2 | Room type list | Name, sale mode, room count and photo count. | 6.2.2 |
| 3 | Add room button | Adds one room to the open type. | 6.2.3 |
| 4 | Edit tabs | Details, price, texts and photos. | 6.2.12 |
| 5 | Sale mode | Many equal rooms, or one of a kind. | 6.2.2 |
| 6 | Guest limits | Guests in the price and most guests. | 6.2.6 |
| 7 | Base price | Used when no date price or season applies. | 6.2.7 |
| 8 | Save button | Saves if no other user changed the record. | 6.1.3 |

## 6.3 Photos

- **6.3.1** The system must accept a JPEG, PNG or WebP photo of at most 10 MB and at least 1600 pixels wide.
- **6.3.2** For each photo, the system must make copies 1600, 800 and 400 pixels wide, turned upright and without file data.
- **6.3.3** Each photo must have a description of 3 to 160 characters.
- **6.3.4** A room type or a room must have at most 30 photos.
- **6.3.5** The first photo must become the cover, and staff must be able to change the cover and the order.
- **6.3.6** When staff delete the cover photo, the next photo must become the cover.
- **6.3.7** If one file of an upload fails, the system must keep the other files and name each failed file.
- **6.3.8** The system must read the file content to find the type of an uploaded photo.

Screen or flow: Photos of a room type

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Add photos button | Takes several files. | 6.3.1 |
| 2 | Cover badge | The first photo. | 6.3.5 |
| 3 | Description | 3 to 160 characters for each photo. | 6.3.3 |
| 4 | Order arrows | Move a photo left or right. | 6.3.5 |
| 5 | Delete | Removes one photo. | 6.3.6 |
| 6 | Upload message | Names each failed file. | 6.3.7 |

## 6.5 Closed dates

- **6.5.1** Owner, manager and front desk must be able to close a room for dates with a reason: owner stay, repair, closed or staff use.
- **6.5.2** The system must refuse to close a night that a booking or hold has, and it must show the first such date.
- **6.5.3** The same users must be able to open closed dates again.
- **6.5.4** The system must refuse to close a night in the past.
- **6.5.5** One closed date entry must have at most 366 nights.
- **6.5.6** The end date of a closed date entry must be the date on which the room opens again.
- **6.5.7** A closed date entry can have a note of at most 200 characters.

Screen or flow: Close dates form

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Room | One room for each entry. | 6.5.1 |
| 2 | Room opens again on | The first night that guests can reserve again. | 6.5.6 |
| 3 | Reason | Owner stay, repair, closed or staff use. | 6.5.1 |
| 4 | Message | Names the first taken date. | 6.5.2 |
| 5 | Close dates button | Closes all nights or none. | 6.5.2 |
| 6 | Open button | Opens the dates again. | 6.5.3 |

## Test script

A second person runs each test by hand and marks the result. The next build file starts when all tests pass.

### T-126

- Set up: Users with each role
- Do: Save a room type with each user
- Expect: Owner and manager save. Front desk and accountant can only read. Other roles see nothing.
- Requirements: 6.1.1, 6.1.2
- [ ] Pass
- [ ] Fail, because:

### T-127

- Set up: 2 users open the same room type
- Do: Both save, then a third edit is left unsaved
- Expect: The second save fails. The change record has old and new values. The page asks before it closes.
- Requirements: 6.1.3, 6.1.4, 6.1.6
- [ ] Pass
- [ ] Fail, because:

### T-128

- Set up: A booking at the old price
- Do: Change the base price and the cancel rule
- Expect: The booking keeps its price and rule.
- Requirements: 6.1.5
- [ ] Pass
- [ ] Fail, because:

### T-129

- Set up: New types
- Do: Add a second room to Pool Suite, use a code again, then change Garden Villa to 4 most guests
- Expect: Both first actions fail. All 3 Garden Villas show 4 guests.
- Requirements: 6.2.1, 6.2.2, 6.2.3, 6.2.4, 6.2.5
- [ ] Pass
- [ ] Fail, because:

### T-130

- Set up: A room form
- Do: Save 31 guests, a price of 5,000 and a highest price below the lowest
- Expect: Each value gets an error.
- Requirements: 6.2.6, 6.2.7, 6.2.8
- [ ] Pass
- [ ] Fail, because:

### T-131

- Set up: GV1 has a booking next month
- Do: Stop its online sale, then switch off GV1 and change the sale mode
- Expect: The sale stops. The other two actions fail with a date.
- Requirements: 6.2.9, 6.2.10, 6.2.11
- [ ] Pass
- [ ] Fail, because:

### T-132

- Set up: A room type with no Indonesian text
- Do: Open the page in Indonesian
- Expect: English text shows.
- Requirements: 6.2.12
- [ ] Pass
- [ ] Fail, because:

### T-133

- Set up: 30 photos
- Do: Upload a 900 pixel photo, a 31st photo and one without a description
- Expect: All fail. Each good photo has 3 sizes without file data, and one is the cover.
- Requirements: 6.3.1, 6.3.2, 6.3.3, 6.3.4, 6.3.5
- [ ] Pass
- [ ] Fail, because:

### T-138

- Set up: GV2 has a booking on 12 March
- Do: Close GV2 from 10 to 15 March, then close 1 to 5 March and open them
- Expect: First fails and shows 12 March. Second closes and opens.
- Requirements: 6.5.1, 6.5.2, 6.5.3
- [ ] Pass
- [ ] Fail, because:

### T-143

- Set up: A room form and a weekday form
- Do: Save a price of 5,000, then change Saturday to +10 percent
- Expect: The form keeps the values and shows the message. The sample night shows the new Saturday price.
- Requirements: 6.1.7
- [ ] Pass
- [ ] Fail, because:

### T-144

- Set up: 3 photos, a PDF renamed to .jpg and 2 good files
- Do: Upload the 3 files, then delete the cover
- Expect: 2 photos arrive and the page names the renamed file. The next photo is the cover.
- Requirements: 6.3.6, 6.3.7, 6.3.8
- [ ] Pass
- [ ] Fail, because:

### T-148

- Set up: GV2, today 1 March
- Do: Close from 28 February, then 400 nights, then 10 to 15 March with a note
- Expect: The first 2 fail. The third closes 10 to 14 March and the room opens on 15 March.
- Requirements: 6.5.4, 6.5.5, 6.5.6, 6.5.7
- [ ] Pass
- [ ] Fail, because:

### T-151

- Set up: A villa with rooms V1 and V2 inside it
- Do: Book V1 for 3 nights, then search for the whole villa
- Expect: The villa is not free, the calendar names V1, and the villa calendar link holds the nights.
- Requirements: 6.2.13, 6.2.14, 6.2.15, 6.2.19, 6.2.20
- [ ] Pass
- [ ] Fail, because:

### T-152

- Set up: The same villa
- Do: Send 2 Pay requests at once, for the villa and for V2, then try a second level of rooms
- Expect: 1 request gets the nights. The system refuses the second level and the link.
- Requirements: 6.2.16, 6.2.17, 6.2.18
- [ ] Pass
- [ ] Fail, because:

### T-153

- Set up: The villa with 1 booking on V1
- Do: Open the rooms report for those nights
- Expect: Only V1 counts as sold. The revenue appears 1 time.
- Requirements: 6.2.21
- [ ] Pass
- [ ] Fail, because:
