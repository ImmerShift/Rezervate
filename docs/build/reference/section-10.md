# Section 10 Front desk: screens, messages, errors and timed jobs

Build only what the requirements of your build file need. Some rows belong to a later release.

This section covers the day screen, bookings that staff make, arrival, departure and guests who do not arrive. Bills, payments and day closing are in section 11.

## 10.1 Day screen

Screen or flow: Day screen on a computer and on a phone

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Business date | Date of all numbers on the screen. | 10.1.1 |
| 2 | Count cards | Arrivals, departures and guests in house. | 10.1.3 |
| 3 | Attention cards | No room number, rooms not ready, balances and holds that end. | 10.1.2 |
| 4 | Arrival list | Guest, room, time, balance and check-in state. | 10.1.4 |
| 5 | Search | Number, name, email or phone. | 10.1.5 |
| 6 | New booking button | Opens the form of 10.2. | 10.2.1 |

## 10.3 Arrival

Screen or flow: Arrival screen of one booking

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Guest and stay | Names, dates and room. | 10.3.1 |
| 2 | Room state | Warning when the room is not ready. | 10.3.3 |
| 3 | ID data | Online forms, or enter the data here. | 10.3.5 |
| 4 | Balance | Amount to collect and record. | 10.3.8 |
| 5 | Damage deposit | Record the amount and way. | 10.3.10 |
| 6 | Registration card | Print or sign on screen. | 10.3.7 |
| 7 | Check in button | Sets the status. | 10.3.11 |
| 8 | Contact and offers | Email, phone and consent of the booker. | 15.9.1 |
| 9 | Level and benefit | From the loyalty levels. | 15.13.8 |

## 10.4 Departure

Screen or flow: Departure screen of one booking

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Bill | Balance to collect. | 10.4.2 |
| 2 | Late departure | Adds a fee as a charge. | 10.4.8 |
| 3 | Damage deposit | Return or keep it. | 10.4.4 |
| 4 | Bill by email | Sends the bill. | 10.4.9 |
| 5 | Balance warning | Only owner and manager can continue. | 10.4.3 |
| 6 | Check out button | Sets the status and dirties the room. | 10.4.5 |

## 10.5 Guest who does not arrive

Screen or flow: Mark a booking as no show

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Dialog | Opens from the booking page. | 10.5.1 |
| 2 | Amounts | Paid, kept and refund. | 10.5.6 |
| 3 | Refund request | Staff approve it before money goes back. | 10.5.4 |
| 4 | Free night | Sold again at once. | 10.5.3 |
| 5 | No show button | Writes all values or none. | 10.5.2 |
| 6 | Undo note | While the nights are free. | 10.5.5 |

## 10.6 Data

This section adds no table. It uses reservations (checked_in_at, checked_out_at), reservation_items, unit_nights and online_checkins.

## 10.8 Error messages

| Code | Condition | Message shown to staff | System action |
|---|---|---|---|
| NO_ROOM_NUMBER | Check-in of a booking without a room | Give this booking a room number first. | No check-in. |
| ROOM_NOT_READY | The room is dirty or out of order | This room is not ready. | Warns. An owner or manager can continue with a reason. |
| BALANCE_OPEN | Money is still owed at check-out | The guest still owes {amount}. | An owner or manager can continue with a reason. |
| NOT_ARRIVAL_DAY | Check-in before the arrival date | This guest arrives on {date}. | No check-in. |
| ROOM_TAKEN | A night is taken | This room is no longer available. Select a different room. | No change. |
| PRICE_CHANGED | The price changed since the form opened | The price changed. Look at the new total. | Shows the new total. |

## 10.9 Tests

The business date is 12 March 2027. The example booking is EXV-2027-00001 with room GV1.
