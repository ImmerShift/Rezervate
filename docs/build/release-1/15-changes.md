# 15 Room moves and date changes

Release 1, build file 15 of 24.

## Before you start

| Item | Content |
|---|---|
| Read first | This file and `docs/build/CHECKLIST.md`. |
| Read for screens and messages | `docs/build/reference/section-09.md` |
| Read for requests | `docs/build/reference/section-09-requests.md` |
| Do not read | `docs/srs/rezervate-hotels/srs.html`, other build files and other reference files. |
| Make | Code and tests for the requirements of this file. |
| Done when | A person runs the test script and writes `docs/build/checks/15-changes.md` with `pass` on line 1. |

## 9.3 Move to a different room

- **9.3.1** Owner, manager and front desk must be able to move a booking to a different free room.
- **9.3.2** The user must be able to move a booking with drag and drop or with a menu on the booking.
- **9.3.3** The system must move the night rows in one transaction. If one night is taken, it must change nothing.
- **9.3.4** The system must refuse a room that is too small for the guests.
- **9.3.5** A move to a different room must keep the sold price of the booking.
- **9.3.6** If the new room has a different room type, the system must ask the user to confirm the move.
- **9.3.7** The user must be able to set a room number on a booking that has none.
- **9.3.8** If the guest is checked in, the system must ask for a reason, record the move and mark the old room dirty.
- **9.3.9** A drag must show the new room and dates, and must wait for a press before the system saves.
- **9.3.10** A press on Cancel or the Escape key must leave the booking as it was.
- **9.3.11** The system must refuse a change from an old view of a booking and show VERSION_CONFLICT.
- **9.3.12** A move during a stay must keep all nights before the business date in the old room.
- **9.3.13** During a drag, the calendar must show which rooms can take the booking, and not by color alone.

Screen or flow: Move a booking to a different room

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Current room | Room and dates of the booking. | 9.3.1 |
| 2 | Free room | Can be selected. | 9.3.1 |
| 3 | Taken room | Shown and cannot be selected. | 9.3.3 |
| 4 | Different room type | Asks the user to confirm. | 9.3.6 |
| 5 | Price note | The sold price does not change. | 9.3.5 |
| 6 | Move button | Moves all later nights or none. | 9.3.3 |

## 9.4 Change of dates, rooms or guests

- **9.4.1** Owner, manager and front desk must be able to change dates, rooms and guests of a confirmed booking or stay. Section 13.5 gives the exception.
- **9.4.2** Before the user confirms a change, the system must show the old total, the new total and the difference.
- **9.4.3** A night that stays in the booking must keep its sold night price. (Open item A-20)
- **9.4.4** A new night must use the current price of that night (3.8).
- **9.4.5** The system must examine the new dates with the same availability rules as a guest search (3.3).
- **9.4.6** Only owner and manager must be able to pass a minimum stay or an arrival rule, with a reason.
- **9.4.7** The system must never give a taken night to a second booking.
- **9.4.8** The system must change night rows, price lines and bill lines in one transaction.
- **9.4.9** If the new total is higher, the balance must increase, and the user must be able to send a payment link for it.
- **9.4.10** If the guest paid more than the new total, the system must make a refund request for the removed nights with the saved cancel rule. (Open item A-21)
- **9.4.11** Only owner and manager must be able to set a different refund amount in this request.
- **9.4.12** A later arrival date must not move a refund deadline later.
- **9.4.13** After a change, the system must email the guest the new dates, rooms and total (M20).
- **9.4.14** The system must record who made the change, the time, the old values and the new values.
- **9.4.15** The system must refuse a change of a night before the business date.
- **9.4.16** A change that keeps all values must make no record and no message.
- **9.4.17** If the system cannot make the payment link of a change, the change must stay and the screen must say that no link went.

Screen or flow: Change the dates of a booking

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | New dates | Arrival and departure date. | 9.4.1 |
| 2 | Rooms and guests | Room, adults and children. | 9.4.1 |
| 3 | Price of the change | Old total, new total and difference. | 9.4.2 |
| 4 | Refund deadline | Stays at the earlier date. | 9.4.12 |
| 5 | Payment link choice | For a higher total. | 9.4.9 |
| 6 | Change button | Writes all values or none. | 9.4.8 |

## Test script

A second person runs each test by hand and marks the result. The next build file starts when all tests pass.

### T-202

- Set up: Booking in GV1, GV2 free, GV3 partly taken
- Do: Drag to GV2, then use the menu to GV3
- Expect: Move to GV2 succeeds at the same total. Move to GV3 changes nothing.
- Requirements: 9.3.1, 9.3.2, 9.3.3, 9.3.5
- [ ] Pass
- [ ] Fail, because:

### T-203

- Set up: 3 guests, PS1 for 2 guests, 1 booking without a room
- Do: Move to PS1, then set a room number
- Expect: PS1 is refused. A type change asks for a confirmation. The number is saved.
- Requirements: 9.3.4, 9.3.6, 9.3.7
- [ ] Pass
- [ ] Fail, because:

### T-204

- Set up: Checked in guest in GV1
- Do: Move to GV3
- Expect: A reason is necessary. GV1 becomes dirty.
- Requirements: 9.3.8
- [ ] Pass
- [ ] Fail, because:

### T-205

- Set up: 2 night booking, price rise after booking
- Do: Add 1 night
- Expect: Old total, new total and difference show. Old nights keep their price. M20 is sent.
- Requirements: 9.4.1, 9.4.2, 9.4.3, 9.4.4, 9.4.9, 9.4.13, 9.4.14
- [ ] Pass
- [ ] Fail, because:

### T-206

- Set up: A minimum stay of 3 and one night taken
- Do: Front desk, then manager, shortens or moves
- Expect: Front desk cannot pass the rule. A manager can with a reason. No taken night is given. No partial change.
- Requirements: 9.4.5, 9.4.6, 9.4.7, 9.4.8
- [ ] Pass
- [ ] Fail, because:

### T-207

- Set up: Paid booking, free cancel until 26 February
- Do: Remove 1 night, then move arrival later
- Expect: Refund request follows the rule. The deadline stays at 26 February.
- Requirements: 9.4.10, 9.4.11, 9.4.12
- [ ] Pass
- [ ] Fail, because:

### T-208

- Set up: Stay that started 2 days ago
- Do: Change the first night
- Expect: Refused with "A past night cannot change.".
- Requirements: 9.4.15
- [ ] Pass
- [ ] Fail, because:

### T-211

- Set up: 2 users on one booking
- Do: Drag and press Escape, then save the older view after the other user saved
- Expect: No change after Escape. The older save shows VERSION_CONFLICT.
- Requirements: 9.3.9, 9.3.10, 9.3.11
- [ ] Pass
- [ ] Fail, because:

### T-212

- Set up: A booking and the payment gateway switched off
- Do: Save with no change, then add 1 night with a payment link
- Expect: No record and no M20 for the first. The system adds the night, and the screen says that no link went.
- Requirements: 9.4.16, 9.4.17
- [ ] Pass
- [ ] Fail, because:

### T-213

- Set up: A 4 night stay in GV1 that started 2 days ago
- Do: Move it to GV2
- Expect: 2 nights stay in GV1 and 2 nights move to GV2. The total does not change.
- Requirements: 9.3.12
- [ ] Pass
- [ ] Fail, because:

### T-214

- Set up: 3 guests, GV2 free, GV3 partly taken, PS1 for 2 guests
- Do: Drag the booking, then view the screen in gray scale
- Expect: Only GV2 has the mark, and the mark is still clear.
- Requirements: 9.3.13
- [ ] Pass
- [ ] Fail, because:
