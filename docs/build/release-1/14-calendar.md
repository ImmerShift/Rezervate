# 14 Calendar and staff bookings

Release 1, build file 14 of 24.

## Before you start

| Item | Content |
|---|---|
| Read first | This file and `docs/build/CHECKLIST.md`. |
| Read for screens and messages | `docs/build/reference/section-09.md`, `docs/build/reference/section-10.md` |
| Read for requests | `docs/build/reference/section-09-requests.md`, `docs/build/reference/section-10-requests.md` |
| Do not read | `docs/srs/rezervate-hotels/srs.html`, other build files and other reference files. |
| Make | Code and tests for the requirements of this file. |
| Done when | A person runs the test script and writes `docs/build/checks/14-calendar.md` with `pass` on line 1. |

## 9.1 Calendar view

- **9.1.1** The calendar must show one row for each room and one column for each date.
- **9.1.2** Rooms must be in groups by room type, in the order set for the rooms (6.2).
- **9.1.3** The calendar must show 14 days from the business date, and the user must be able to show 30 or 60 days.
- **9.1.4** The user must be able to go to the previous week, the next week, today or a chosen date.
- **9.1.5** Each booking must show as one bar from its arrival date to its departure date.
- **9.1.6** A departure and an arrival on one date must both show, because one room can serve 2 guests on that date.
- **9.1.7** Room holds, confirmed bookings, stays and closed dates must each have a different style.
- **9.1.8** Each style must also have a word, so that a user who cannot see colors can read it.
- **9.1.9** When the user points at a bar or touches it, the system must show the booking number, guest, dates, guests and balance.
- **9.1.10** A press on a bar must open the booking page (8.3).
- **9.1.11** The calendar must use the night rows, so that it shows the same free and taken nights as the guest pages.
- **9.1.12** The calendar must show the number of bookings that have no room number.
- **9.1.13** Each room row must show the cleaning state of the room (12.1).
- **9.1.14** An open calendar must show a change that another user made within 30 seconds.
- **9.1.15** A limited user must see only the rooms inside the limit (26.1).
- **9.1.16** On a phone, the calendar must show one date, with each room and its state on that date.
- **9.1.17** The calendar must show 40 rooms and 60 days within 2 seconds.
- **9.1.18** A bar that starts before the first date, or ends after the last date, must show an arrow mark.
- **9.1.19** A booking with 2 or more rooms must show one bar in each room, and a move must move one room.
- **9.1.20** A hotel with no rooms must see a link to room setup in place of the grid.
- **9.1.21** When the calendar cannot load new data, it must keep the last data, show its time and offer Load again.
- **9.1.22** A person must be able to go between nights, open a booking and start a move with only a keyboard.

Screen or flow: Calendar, 7 of the 14 days shown

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Range and date buttons | Week before, week after, today and 14, 30 or 60 days. | 9.1.4 |
| 2 | Bookings without a room | Number of bookings with no room number. | 9.1.12 |
| 3 | Date columns | One column for each date. | 9.1.1 |
| 4 | Room type group | Rooms stay with their type. | 9.1.2 |
| 5 | Room row | Room code and cleaning state. | 9.1.13 |
| 6 | Booking bar | Guest, state word and booking number on press. | 9.1.5 |
| 7 | Room hold | Dashed bar with the time left. | 9.1.7 |
| 8 | Closed dates | Red bar with the reason. | 9.1.8 |

## 9.2 New entries from the calendar

- **9.2.1** The user must be able to select free nights of one room and start a booking, a room hold or closed dates.
- **9.2.2** The form that opens must have the room and the dates filled in.
- **9.2.3** The system must not start a booking on a date before the business date.

Screen or flow: New entry from free nights

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Selected nights | One room, one or more nights. | 9.2.1 |
| 2 | Menu | Booking, room hold or closed dates. | 9.2.1 |
| 3 | Note | The form has the room and dates. | 9.2.2 |
| 4 | Past date | Cannot start an entry. | 9.2.3 |

## 10.2 Booking made by staff

- **10.2.1** Owner, manager and front desk must be able to make a booking for a guest. The guest can walk in, phone, write on WhatsApp or use an agent.
- **10.2.2** Each booking must record its source: walk-in, phone, WhatsApp, agent, website or other.
- **10.2.3** The system must calculate the price with the same rules as the guest pages (3.8).
- **10.2.4** Only owner and manager must be able to change the price, with a reason.
- **10.2.5** The system must examine availability with the same rules as the guest pages, and must never take a taken night.
- **10.2.6** Only owner and manager must be able to pass a minimum stay or an arrival rule, with a reason.
- **10.2.7** Staff must be able to confirm a booking with no payment.
- **10.2.8** Staff must also be able to make a room hold of 2 to 72 hours, with or without a payment link.
- **10.2.9** An unpaid staff room hold must end at its time, and its nights must become free.
- **10.2.10** A staff booking must have the guest name and a phone number or an email address.
- **10.2.11** A repeated request with the same request key must make one booking only.
- **10.2.12** If the booking has an email address, the system must send M01 after the booking is confirmed.
- **10.2.13** If the booking has no email address, the booking page must say that no confirmation was sent.

Screen or flow: New booking made by staff

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Source | Where the guest came from. | 10.2.2 |
| 2 | Dates, room and guests | Only free rooms can be selected. | 10.2.5 |
| 3 | Guest name and contact | Name, and phone or email. | 10.2.10 |
| 4 | Price | Calculated by the rate rules. | 10.2.3 |
| 5 | Change price | Owner and manager only. | 10.2.4 |
| 6 | Way to keep the room | Confirm now, or a hold of 2 to 72 hours. | 10.2.8 |
| 7 | Create button | Makes one booking for one press. | 10.2.11 |
| 8 | Offers box and words | Staff read the words, then tick after a yes. | 15.9.11 |

## Test script

A second person runs each test by hand and marks the result. The next build file starts when all tests pass.

### T-196

- Set up: 4 rooms, 6 bookings, 2 on one day in GV1
- Do: Open the calendar, choose 30 days, go to next week
- Expect: Rooms in groups. Both bookings on the shared date show.
- Requirements: 9.1.1, 9.1.2, 9.1.3, 9.1.4, 9.1.5, 9.1.6
- [ ] Pass
- [ ] Fail, because:

### T-197

- Set up: 1 hold, 1 booking, 1 stay, 1 closed range
- Do: Look in gray scale, point at a bar, press it
- Expect: Each style has its word. The bar shows data and opens the booking page.
- Requirements: 9.1.7, 9.1.8, 9.1.9, 9.1.10
- [ ] Pass
- [ ] Fail, because:

### T-198

- Set up: 1 pooled booking without a room, 1 dirty room
- Do: Compare with the guest search
- Expect: Free and taken nights match. The count is 1 and the dirty room shows.
- Requirements: 9.1.11, 9.1.12, 9.1.13
- [ ] Pass
- [ ] Fail, because:

### T-199

- Set up: 2 users, 1 limited to 2 rooms
- Do: The first user closes a date
- Expect: The second screen shows it within 30 seconds. The limited user sees 2 rooms.
- Requirements: 9.1.14, 9.1.15
- [ ] Pass
- [ ] Fail, because:

### T-200

- Set up: 40 rooms, 60 days of sample data, 1 phone
- Do: Load on both
- Expect: Phone shows 1 date. Computer loads within 2 seconds.
- Requirements: 9.1.16, 9.1.17
- [ ] Pass
- [ ] Fail, because:

### T-201

- Set up: Free nights on GV2
- Do: Select 3 nights, then select a past date
- Expect: Form opens with room and dates. The past date is refused.
- Requirements: 9.2.1, 9.2.2, 9.2.3
- [ ] Pass
- [ ] Fail, because:

### T-209

- Set up: A 40 night stay, a booking of 2 rooms and a new hotel
- Do: Open the calendar for each
- Expect: The long bar has arrows. Each room has a bar. The new hotel sees the setup link.
- Requirements: 9.1.18, 9.1.19, 9.1.20
- [ ] Pass
- [ ] Fail, because:

### T-210

- Set up: A calendar on screen with the network off
- Do: Wait, then use only the keyboard
- Expect: The last data shows with its time and Load again. All keyboard actions work.
- Requirements: 9.1.21, 9.1.22
- [ ] Pass
- [ ] Fail, because:

### T-216

- Set up: A walk-in guest with an email
- Do: Make a booking with no payment
- Expect: Price equals the guest search. M01 is sent. The screen offers check-in.
- Requirements: 10.2.1, 10.2.2, 10.2.3, 10.2.7, 10.2.12
- [ ] Pass
- [ ] Fail, because:

### T-217

- Set up: A taken night and a minimum stay of 2
- Do: Front desk, then manager
- Expect: The taken night is refused for both. Only the manager can change price or pass the minimum. A booking with no phone and no email is refused.
- Requirements: 10.2.5, 10.2.6, 10.2.4, 10.2.10
- [ ] Pass
- [ ] Fail, because:

### T-218

- Set up: A phone booking with a 2 hour hold and a phone number only
- Do: Send the request two times, then wait 2 hours
- Expect: One booking. It ends and the nights are free. The page says that no confirmation was sent.
- Requirements: 10.2.8, 10.2.9, 10.2.11, 10.2.13
- [ ] Pass
- [ ] Fail, because:
