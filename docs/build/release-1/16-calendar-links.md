# 16 Calendar links and conflicts

Release 1, build file 16 of 24.

## Before you start

| Item | Content |
|---|---|
| Read first | This file and `docs/build/CHECKLIST.md`. |
| Read for screens and messages | `docs/build/reference/section-13.md` |
| Read for tables | `docs/build/reference/section-13-data.md` |
| Read for requests | `docs/build/reference/section-13-requests.md` |
| Do not read | `docs/srs/rezervate-hotels/srs.html`, other build files and other reference files. |
| Make | Code and tests for the requirements of this file. |
| Done when | A person runs the test script and writes `docs/build/checks/16-calendar-links.md` with `pass` on line 1. |

## 13.1 Ways to connect

- **13.1.2** The system must not use both ways for one room on one booking site.
- **13.1.3** The "Booking sites" screen must show each connection, its way, its state and the time of the last success.
- **13.1.4** Only owner and manager must be able to add, change or stop a connection.
- **13.1.5** When a user stops a connection, the system must stop the sends and keep the saved bookings.
- **13.1.6** Before the stop, the screen must say that the booking sites keep the last data.

## 13.6 Calendar links

A calendar link gives only dates that are taken. It does not give prices or guest data.

- **13.6.1** The user must be able to add a calendar link of a booking site to one room.
- **13.6.2** The system must give each room a calendar address with a secret part of at least 32 characters.
- **13.6.3** That calendar must hold dates and the word "Reserved", with no guest data.
- **13.6.4** It must hold confirmed bookings, stays, room holds and closed dates, and no dates from other calendar links.
- **13.6.5** Owner and manager must be able to make a new address, and the old one must stop at once.
- **13.6.6** The system must read each added link each 15 minutes, and when a user presses "Sync now".
- **13.6.7** The system must read a link only over https, from an approved booking site, and never from a private network.
- **13.6.8** The system must stop a read after 8 seconds or 2 MB, and follow at most 2 redirects.
- **13.6.9** Dates from a link must close the room for guests. They must not change bookings or night rows.
- **13.6.10** The system must free dates only after 2 reads, at least 20 minutes apart, do not contain them.
- **13.6.11** If a read loses more than half of 4 or more future events, the system must keep all dates and ask staff.
- **13.6.12** The system must ignore its own dates that a booking site sends back.
- **13.6.13** After 3 failed reads in a row, the system must alert the owner and manager one time.
- **13.6.14** If the last good read is older than 60 minutes, the system must read the link before it makes a payment page.
- **13.6.15** The screen must say that a booking site can need hours to read a calendar, so a double booking is possible.
- **13.6.16** After a direct booking on a room with a link, the system must show "block now" until a user confirms it.
- **13.6.17** The system must refuse a Booking.com calendar link for a room type that has 2 or more rooms. (Open item A-127)
- **13.6.18** The screen must say that a Booking.com link needs at most 20 room types and no channel service.
- **13.6.19** The system must alert the owner when a room type with a Booking.com link gets a second room.

Screen or flow: Calendar links of a room

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Reminder | Direct booking on a room with a link. | 13.6.16 |
| 2 | Links | Room, site, address and last read. | 13.6.1 |
| 3 | Last good read | Read again if older than 60 minutes. | 13.6.14 |
| 4 | Add a link | Only https and approved sites. | 13.6.7 |
| 5 | Calendar address | Secret, with no guest data. | 13.6.2 |
| 6 | New address | Stops the old one. | 13.6.5 |
| 7 | Note | A double booking is possible. | 13.6.15 |

## 13.7 Conflicts

A conflict is a problem that a person must solve.

- **13.7.1** The system must show each conflict with the room, the dates, the sources and the proposed action.
- **13.7.2** The kinds must be: double booking, room hold clash, calendar link failed, send failed and check on the booking site.
- **13.7.3** Owner, manager and front desk must be able to resolve or ignore a conflict, with a note.
- **13.7.4** A double booking must send M22 to the owner and manager at once.
- **13.7.5** Open conflicts must also show in the list of things that need a person (8.2).
- **13.7.6** A closed conflict must keep the person, the time and the note.

Screen or flow: Booking sites screen with one conflict

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Connections | Name, way, state and last success. | 13.1.3 |
| 2 | Sync now button | Reads the calendar links or sends waiting changes. | 13.6.6 |
| 3 | Conflict card | Room, dates and both sources. | 13.7.1 |
| 4 | Booking that has the room | Opens the booking. | 13.7.1 |
| 5 | Booking that has no room | Opens the booking. | 13.4.10 |
| 6 | Resolve button | Asks for a note. | 13.7.3 |
| 7 | Add connection button | Owner and manager only. | 13.1.4 |

## Test script

A second person runs each test by hand and marks the result. The next build file starts when all tests pass.

### T-252

- Set up: A direct connection for one site and a calendar link for a second site
- Do: Try to add both ways for one site as manager, then as front desk
- Expect: Each connection shows its state. Both ways for one site are refused. Front desk cannot add.
- Requirements: 13.1.2, 13.1.3, 13.1.4
- [ ] Pass
- [ ] Fail, because:

### T-264

- Set up: A room with a link and 2 bookings
- Do: Read the calendar address, then make a new one
- Expect: Dates with "Reserved" only. The old address stops.
- Requirements: 13.6.1, 13.6.2, 13.6.3, 13.6.4, 13.6.5
- [ ] Pass
- [ ] Fail, because:

### T-265

- Set up: A link to a private address, a 3 MB file and a good link
- Do: Sync now
- Expect: The first 2 are refused. The good dates close the room and no booking changes.
- Requirements: 13.6.6, 13.6.7, 13.6.8, 13.6.9
- [ ] Pass
- [ ] Fail, because:

### T-266

- Set up: A feed that loses 1 event, then 5 of 8, and returns our dates
- Do: Read 3 times, 10 and 25 minutes apart
- Expect: Dates free only after 20 minutes. The large loss is held. Our own dates are ignored.
- Requirements: 13.6.10, 13.6.11, 13.6.12
- [ ] Pass
- [ ] Fail, because:

### T-267

- Set up: A link that fails, last good read 2 hours old
- Do: Fail 3 times, then start a payment
- Expect: One alert. A read happens before the payment page. The warning and "block now" show.
- Requirements: 13.6.13, 13.6.14, 13.6.15, 13.6.16
- [ ] Pass
- [ ] Fail, because:

### T-268

- Set up: A room type with 3 rooms and a type with 1 room
- Do: Add a Booking.com link to each, then add a second room to the second type
- Expect: The system refuses the first link and saves the second. The screen shows the limits, and the owner gets an alert.
- Requirements: 13.6.17, 13.6.18, 13.6.19
- [ ] Pass
- [ ] Fail, because:

### T-269

- Set up: One double booking and one failed send
- Do: Open the screen and resolve one
- Expect: Both show with dates and sources, M22 went out, and the resolved one keeps the note.
- Requirements: 13.7.1, 13.7.2, 13.7.3, 13.7.4, 13.7.5
- [ ] Pass
- [ ] Fail, because:

### T-270

- Set up: A working connection with 3 future bookings
- Do: Stop it, then remove a room type on the test server and save the links again
- Expect: The warning shows first. Sends stop, bookings stay. A removed type shows as broken and the owner gets an alert.
- Requirements: 13.1.5, 13.1.6
- [ ] Pass
- [ ] Fail, because:

### T-271

- Set up: Channel service down, then a booking in US dollars
- Do: Restart the server, wait 40 minutes, send the booking and close a conflict
- Expect: The send still waits and the screen shows its age. The system keeps the message. The dollar amount stays. The conflict keeps who closed it.
- Requirements: 13.7.6
- [ ] Pass
- [ ] Fail, because:
