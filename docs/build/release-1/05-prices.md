# 05 Prices, rate plans, extras and vouchers

Release 1, build file 5 of 24.

## Before you start

| Item | Content |
|---|---|
| Read first | This file and `docs/build/CHECKLIST.md`. |
| Read for screens and messages | `docs/build/reference/section-03.md`, `docs/build/reference/section-06.md` |
| Read for tables | `docs/build/reference/section-03-data.md`, `docs/build/reference/section-06-data.md` |
| Read for requests | `docs/build/reference/section-03-requests.md`, `docs/build/reference/section-06-requests.md` |
| Do not read | `docs/srs/rezervate-hotels/srs.html`, other build files and other reference files. |
| Make | Code and tests for the requirements of this file. |
| Done when | A person runs the test script and writes `docs/build/checks/05-prices.md` with `pass` on line 1. |

## 6.4 Prices for dates

The rate grid shows each room and each night. A change from the grid is a date price, which wins over the season price and the base price.

- **6.4.1** The rate grid must show each room and each night with its price, its booking or closed state and its sale limits.
- **6.4.2** Each price in the grid must show its source with a letter: B for base, S for season and D for date price.
- **6.4.3** The grid must show 14 days on a phone and 31 days on a computer.
- **6.4.4** Staff must be able to change the price and sale limits of many rooms and nights with 1 action.
- **6.4.5** The sale limits are minimum nights, no arrival, no departure and stop sale.
- **6.4.6** A bulk change must not change a field that the user did not set.
- **6.4.7** A bulk change must save all its nights or none of them.
- **6.4.8** The system must refuse a change of a night in the past.
- **6.4.9** A season must have a name, first night, last night, priority and a price for each room.
- **6.4.10** When 2 seasons cover a night, the season with the higher priority must give the price.
- **6.4.11** When the priorities are equal, the season that the hotel made last must give the price.
- **6.4.12** Staff must be able to copy the seasons of one year to a later year with a price change in percent.
- **6.4.13** Each room must have 7 weekday rules, each with a price change and a setting that permits arrival.
- **6.4.14** The weekday screen must show the price of each day of one sample week for the selected room.
- **6.4.15** The change form must let staff remove the date price or a sale limit of the selected nights.
- **6.4.16** One bulk change must have at most 200 rooms and 366 nights.
- **6.4.17** Before staff save a bulk change, the form must show the number of rooms and nights that it changes.
- **6.4.18** If a different user changed one of the nights after the grid loaded, the system must refuse the bulk change.
- **6.4.19** The system must refuse a season with a last night before its first night.
- **6.4.20** A season priority must be from 0 to 1,000, and a new season must start with 10.
- **6.4.21** A season price of 0 must mean that the room uses its base price in that season.
- **6.4.22** If the target year has a season with the same name, the copy must change nothing and show the message of SEASON_EXISTS.

Screen or flow: Rate grid with the change form

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Grid, seasons and weekday tabs | Three views of the same prices. | 6.4.9 |
| 2 | Change button | Opens the change form. | 6.4.4 |
| 3 | Change form | Rooms, dates, days of the week and new values. | 6.4.6 |
| 4 | Date price | D marks a price for one date. | 6.4.2 |
| 5 | Closed date | The cell shows "closed" and the reason. | 6.5.1 |
| 6 | Grid | One row for each room, one column for each night. | 6.4.1 |
| 7 | Dates of the change | No night in the past. | 6.4.8 |
| 8 | Change button of the form | Saves all nights or none. | 6.4.7 |
| 9 | Close and open dates | Blocks or frees the selected cells. | 6.5.1 |

Screen or flow: Rate grid on a phone

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Room | The phone shows one room at a time. | 6.4.3 |
| 2 | Night row | Date, price, sale limits and closed state. | 6.4.1 |
| 3 | Source letter | B, S or D. | 6.4.2 |
| 4 | Change prices button | Opens the change form. | 6.4.4 |
| 5 | Closed night | Shows the reason. | 6.5.1 |

Screen or flow: Seasons of the hotel

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Add season button | Opens the season form. | 6.4.9 |
| 2 | Priority column | The higher number wins. | 6.4.10 |
| 3 | Season row | Name, nights, priority and rooms. | 6.4.9 |
| 4 | Copy box | Copies one year with a price change in percent. | 6.4.12 |
| 5 | Copy seasons button | Changes nothing on a name clash. | 6.4.22 |

Screen or flow: Weekday rules of one room

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Room | Each room has its own 7 rules. | 6.4.13 |
| 2 | Price change | Percent or rupiah. | 6.4.13 |
| 3 | Arrival permitted | Yes or no for each day. | 6.4.13 |
| 4 | Sample night | The price of each day of one sample week. | 6.4.14 |
| 5 | Save button | Saves all 7 days. | 6.1.3 |

## 6.6 Rate plans, cancel rules and house rules

- **6.6.1** A rate plan must have a code, name, cancel rule, price change, meals and at least 1 room.
- **6.6.2** The price change of a rate plan must be none, a percent from -90 to 200, or a fixed amount.
- **6.6.3** A rate plan can limit the nights, the days of advance booking, the booking dates and the stay dates.
- **6.6.4** A cancel rule must have refund steps, a deposit percent from 0 to 100 and the days before arrival when the balance is due.
- **6.6.5** Each refund step has a number of days before arrival and a percent. No number of days must be used two times.
- **6.6.6** The refund percent must not rise when the number of days becomes smaller.
- **6.6.7** The cancel rule form must show a sample sentence with calendar dates below the refund steps.
- **6.6.8** The system must give the templates flexible, moderate, strict and non refundable.
- **6.6.9** Each save of the house rules must make a new version, and earlier check-ins must keep their version.
- **6.6.10** Staff must be able to switch off a rate plan. The booking page must hide it, and earlier bookings must keep their price and rule.

Screen or flow: Rate plans and cancel rules

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Rate plans, cancel rules and house rules tabs | Three lists on one screen. | 6.6.1 |
| 2 | Cancel rule list | Name and deposit percent. | 6.6.4 |
| 3 | Template | Fills the refund steps. | 6.6.8 |
| 4 | Refund steps | Days before arrival and percent. | 6.6.6 |
| 5 | Sample sentence | Shows the dates for a sample arrival. | 6.6.7 |
| 6 | Deposit and balance days | 0 percent means pay at hotel. | 6.6.4 |
| 7 | Guest text | Shown to the guest before payment. | 3.4.2 |
| 8 | Save button | Old bookings keep the old rule. | 6.1.5 |

## 6.7 Extras and vouchers

- **6.7.1** An extra must have a name, price, charge unit (stay, night or guest) and largest quantity.
- **6.7.2** A voucher must have a code and a percent or a fixed amount.
- **6.7.3** A voucher can limit the booking dates, the stay dates, the nights, the number of uses and the rooms.
- **6.7.4** A percent voucher must be from 1 to 80 percent.
- **6.7.5** After the first use of a voucher, its code and discount must not change.
- **6.7.6** Marketing users must be able to change extras and vouchers.
- **6.7.7** A voucher code must have 3 to 40 letters, digits or hyphens, and the system must compare codes without regard to capital letters.
- **6.7.8** Staff must be able to stop a voucher, and a stopped voucher must not lower a new price.

Screen or flow: Vouchers and extras

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Add button | New voucher or extra. | 6.7.2 |
| 2 | Voucher list | Code, value, uses, end date and state. | 6.7.2 |
| 3 | Code | Saved in capital letters. | 6.7.5 |
| 4 | Value | Percent or rupiah. | 6.7.4 |
| 5 | Use limit | Empty means no limit. | 6.7.3 |
| 6 | Save button | Adds or changes the voucher. | 6.7.6 |
| 7 | Extra list | Name, charge unit, price and online state. | 6.7.1 |

## 6.11 Speed and security

- **6.11.1** The rate grid with 50 rooms and 31 nights must load in less than 2 seconds.
- **6.11.2** A bulk change of 10 rooms and 90 nights must finish in less than 3 seconds.

## 3.8 Price and availability rules

The web pages, chat and staff screens must use the same program code for these rules.

#### Money and dates

- **3.8.1** Money must be a whole number of rupiah. The code must not use floating point numbers for money.
- **3.8.2** The system must round half values up to 1 rupiah.
- **3.8.3** "Today" must be the calendar date in the time zone of the hotel.

#### Price of one night

- **3.8.4** The base price of one night must be the first of these prices that exists: date override, season with the highest priority, room.
- **3.8.5** The system must apply the weekday rule to the base price, and then apply the rate change.
- **3.8.6** The system must round a night price to the price step of the hotel (1,000 rupiah by default). The price must stay between the floor and ceiling prices of the room.

#### Sale tests

- **3.8.7** The system must offer a room and rate only when they pass all 13 tests in Figure 9.
- **3.8.8** When a test fails, the system must return the reason code of the first failed test.
- **3.8.9** The minimum stay is the largest of the rate minimum and the arrival date minimum.

#### Guests and totals

- **3.8.10** A child younger than the free age limit of the hotel (5 by default) must not count as a guest.
- **3.8.11** The system must put one adult in each room first. It must then place the other adults and then the children, oldest first. Each goes to the first room below the included number.
- **3.8.12** When all rooms hold the included number, the system must place the next guest in the first room that holds fewer than the largest number.
- **3.8.13** The system must refuse a search or a price with fewer adults than rooms.
- **3.8.14** Each guest above the included number in a room must pay the extra guest fee for each night.
- **3.8.15** The rooms subtotal is the night prices, plus extra guest fees, plus one cleaning fee for each room.
- **3.8.16** A voucher must lower the rooms subtotal only, by at most 80 percent or by a fixed amount that is not more than the subtotal.
- **3.8.17** An extra must cost its price times quantity, times nights for a price per night, or times guests for a price per guest.
- **3.8.18** A voucher is valid only if it is active, has uses left and applies to each room in the cart. Its dates must include the booking date and each night, and the stay must be long enough.
- **3.8.19** The system must add service charge and then tax, or show them as included, as the hotel sets them.

#### Payment parts

- **3.8.20** The system must make the payment parts as the table below shows.

| Condition | Payment parts |
|---|---|
| Deposit percent is 0 and the guest does not select full payment | One part, "Pay at hotel", for the total, due on the arrival date. |
| The guest selects full payment, the deposit percent is 100, or the balance due date is today or earlier | One part, "Full payment", for the total, due today. |
| All other cases | "Deposit" (total times deposit percent) due today, and "Balance" (total minus deposit) due before arrival by the number of days in the cancel rule. |

For the example booking, the total is 3,363,800 and the deposit percent is 30. The deposit is 1,009,140 and the balance is 2,354,660, due on 26 February 2027.

#### Refund dates

- **3.8.21** The system must take the refund percent from the cancel rule that the system saved with the booking.
- **3.8.22** The last full refund date is the arrival date minus the days of the 100 percent window, at 23:59 hotel time.

#### Example calculation

| Line | Amount (IDR) |
|---|---|
| 2 nights, Garden Villa, at 1,100,000 | 2,200,000 |
| Extra guest, 1 child of 8, 150,000 for each of 2 nights | 300,000 |
| Cleaning, once | 200,000 |
| Voucher WELCOME10, 10 percent of 2,700,000 | -270,000 |
| Airport pickup, for the stay | 350,000 |
| Service charge, 10 percent of 2,780,000 | 278,000 |
| Tax, 10 percent of 3,058,000 | 305,800 |
| Total | 3,363,800 |

The child of 3 is free. Without the airport pickup, the total is 2,940,300 with the voucher and 3,267,000 without it.

## Test script

A second person runs each test by hand and marks the result. The next build file starts when all tests pass.

### T-55

- Set up: Values with half rupiah, hotel time zone WITA
- Do: Calculate
- Expect: Half values go up. Today is the WITA date.
- Requirements: 3.8.1, 3.8.2, 3.8.3
- [ ] Pass
- [ ] Fail, because:

### T-56

- Set up: Base 1,000,000, Saturday +10 percent, breakfast +250,000
- Do: Price one Saturday night
- Expect: 1,350,000.
- Requirements: 3.8.4, 3.8.5, 3.8.6
- [ ] Pass
- [ ] Fail, because:

### T-57

- Set up: Closed to arrival and below minimum stay
- Do: Search
- Expect: NO_ARRIVAL, the first failed test.
- Requirements: 3.8.7, 3.8.8, 3.8.9
- [ ] Pass
- [ ] Fail, because:

### T-58

- Set up: 2 rooms, 3 adults, children of 12, 8 and 3
- Do: Place guests
- Expect: Room 1 has 1 extra guest and room 2 has none.
- Requirements: 3.8.10, 3.8.11, 3.8.14
- [ ] Pass
- [ ] Fail, because:

### T-59

- Set up: Rooms with 2 included and 3 largest. First 3 adults and children of 12 and 8, then 1 adult for 2 rooms
- Do: Place guests, then search
- Expect: The child of 8 is the extra guest in room 1. The second search shows TOO_FEW_ADULTS.
- Requirements: 3.8.12, 3.8.13
- [ ] Pass
- [ ] Fail, because:

### T-60

- Set up: Example cart
- Do: Calculate
- Expect: Total 3,363,800.
- Requirements: 3.8.15, 3.8.16, 3.8.17, 3.8.19
- [ ] Pass
- [ ] Fail, because:

### T-61

- Set up: Voucher outside its stay dates, then with no uses left
- Do: Search
- Expect: Voucher message both times.
- Requirements: 3.8.18
- [ ] Pass
- [ ] Fail, because:

### T-62

- Set up: Deposit 30 percent, arrival in 10 days, then 39 days
- Do: Calculate parts
- Expect: Full payment in the first case. Deposit and balance in the second.
- Requirements: 3.8.20
- [ ] Pass
- [ ] Fail, because:

### T-63

- Set up: Booking with 14 and 7 day windows
- Do: Cancel preview on 26 February, 1 March and 6 March
- Expect: 1,009,140, 504,570 and 0.
- Requirements: 3.8.21, 3.8.22
- [ ] Pass
- [ ] Fail, because:

### T-134

- Set up: Season over 1 week and 1 date price
- Do: Open the grid on a computer and on a phone
- Expect: Letters B, S and D show. 31 days and 14 days.
- Requirements: 6.4.1, 6.4.2, 6.4.3
- [ ] Pass
- [ ] Fail, because:

### T-135

- Set up: 3 rooms
- Do: Set the price for Fridays in April, then try a past night
- Expect: Only Fridays change and other limits stay. The past request fails and changes nothing.
- Requirements: 6.4.4, 6.4.5, 6.4.6, 6.4.7, 6.4.8
- [ ] Pass
- [ ] Fail, because:

### T-136

- Set up: 2 seasons on one night with equal priority
- Do: Price the night, then copy the year with 10 percent
- Expect: The later season gives the price. The next year has both seasons at 10 percent more.
- Requirements: 6.4.9, 6.4.10, 6.4.11, 6.4.12
- [ ] Pass
- [ ] Fail, because:

### T-137

- Set up: Saturday +10 percent, no arrival on Sunday
- Do: Search with arrival on Sunday
- Expect: The night price rises and the arrival is refused.
- Requirements: 6.4.13
- [ ] Pass
- [ ] Fail, because:

### T-139

- Set up: A rate plan with 250 percent
- Do: Save it, then save 200 percent with a 2 night minimum
- Expect: First fails. Second saves.
- Requirements: 6.6.1, 6.6.2, 6.6.3
- [ ] Pass
- [ ] Fail, because:

### T-140

- Set up: Template flexible
- Do: Add 2 steps for 7 days, then a 3 day step with 80 percent
- Expect: Both fail. The sample sentence shows calendar dates.
- Requirements: 6.6.4, 6.6.5, 6.6.6, 6.6.7, 6.6.8
- [ ] Pass
- [ ] Fail, because:

### T-141

- Set up: House rules version 3
- Do: Save new text
- Expect: Version 4 exists. Earlier check-ins keep version 3.
- Requirements: 6.6.9
- [ ] Pass
- [ ] Fail, because:

### T-142

- Set up: Marketing user
- Do: Add an 85 percent voucher, then a 15 percent voucher, use it once and change its code
- Expect: 85 fails. 15 saves. The code change fails.
- Requirements: 6.7.1, 6.7.2, 6.7.3, 6.7.4, 6.7.5, 6.7.6
- [ ] Pass
- [ ] Fail, because:

### T-143

- Set up: A room form and a weekday form
- Do: Save a price of 5,000, then change Saturday to +10 percent
- Expect: The form keeps the values and shows the message. The sample night shows the new Saturday price.
- Requirements: 6.4.14
- [ ] Pass
- [ ] Fail, because:

### T-145

- Set up: Date prices on 10 nights
- Do: Remove them, then try 367 nights
- Expect: The form shows the count first. The base prices return. 367 nights fail.
- Requirements: 6.4.15, 6.4.16, 6.4.17
- [ ] Pass
- [ ] Fail, because:

### T-146

- Set up: 2 users with the same grid
- Do: The first saves a price, then the second saves
- Expect: The second change fails and names the first changed night.
- Requirements: 6.4.18
- [ ] Pass
- [ ] Fail, because:

### T-147

- Set up: A season form
- Do: Save a last night before the first, priority 1,001 and a price of 0, then copy to a year with the same names
- Expect: The first 2 fail. The price 0 uses the base price. The copy changes nothing.
- Requirements: 6.4.19, 6.4.20, 6.4.21, 6.4.22
- [ ] Pass
- [ ] Fail, because:

### T-149

- Set up: A used rate plan and a voucher SUMMER10
- Do: Switch off the plan, type summer10 in the search, then stop the voucher and search again
- Expect: The old booking keeps its price. The code works in small letters, then gives no discount.
- Requirements: 6.6.10, 6.7.7, 6.7.8
- [ ] Pass
- [ ] Fail, because:

### T-150

- Set up: 50 rooms and 1 year of prices
- Do: Load the grid, then change 10 rooms and 90 nights
- Expect: Targets met.
- Requirements: 6.11.1, 6.11.2
- [ ] Pass
- [ ] Fail, because:
