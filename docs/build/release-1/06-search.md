# 06 Search and room results

Release 1, build file 6 of 24.

## Before you start

| Item | Content |
|---|---|
| Read first | This file and `docs/build/CHECKLIST.md`. |
| Read for screens and messages | `docs/build/reference/section-03.md` |
| Read for tables | `docs/build/reference/section-03-data.md` |
| Read for requests | `docs/build/reference/section-03-requests.md` |
| Do not read | `docs/srs/rezervate-hotels/srs.html`, other build files and other reference files. |
| Make | Code and tests for the requirements of this file. |
| Done when | A person runs the test script and writes `docs/build/checks/06-search.md` with `pass` on line 1. |

## 3.1 Search

This section covers the search page and the date selector. The search reserves no room.

- **3.1.1** Each booking page must show the hotel name, logo, color and WhatsApp number.
- **3.1.2** Booking pages must not show the Rezervate name.
- **3.1.3** The search page must have fields for arrival date, departure date, adults, the age of each child, number of rooms and voucher code.
- **3.1.4** If the arrival date or the departure date is empty, the system must show this message below the date fields: "Select an arrival date and a departure date."
- **3.1.5** The date selector must not let the guest select a date that is closed for sale or has no available room.
- **3.1.6** If the arrival date has a minimum stay, the date selector must show the number of nights before the guest selects a departure date.
- **3.1.7** A stay must include each night from the arrival date to the night before the departure date.
- **3.1.8** The system must accept arrival dates from today to 540 days ahead, in hotel time, and stays of 1 to 90 nights.
- **3.1.9** The system must keep the dates, guests and voucher code after a page reload and on each later page.
- **3.1.10** The guest must be able to change between the languages of the hotel without loss of the cart or of the typed values.
- **3.1.11** If the guest selects a currency other than rupiah, the system must show estimated prices. It must also say that payment is in rupiah.
- **3.1.12** A screen narrower than 768 pixels must load the 400 pixel copy of each photo, and a wider screen must load the 800 pixel copy.
- **3.1.13** The date selector must show, below each date that the guest can select, the lowest price of that night.
- **3.1.14** That price must come from the same price rules as the search results (3.8).
- **3.1.15** If the prices do not load, the guest must still be able to select dates.

Screen or flow: Search page on a computer and on a phone

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Hotel name and logo | Brand of the hotel. | 3.1.1 |
| 2 | Language control | Changes between the languages of the hotel. | 3.1.10 |
| 3 | Currency control | Changes the currency of the estimates. | 3.1.11 |
| 4 | Hotel photo | One photo that the hotel selected. | 3.1.12 |
| 5 | Arrival date | Opens the date selector. | 3.1.5 |
| 6 | Departure date | Opens the date selector. | 3.1.7 |
| 7 | Guests | Adults, the age of each child and the number of rooms. | 3.1.3 |
| 8 | Voucher code | Optional. | 3.1.3 |
| 9 | Show rooms button | Opens the results. | 3.1.4 |
| 10 | Address and WhatsApp | Contact data of the hotel. | 3.1.1 |

Screen or flow: Date selector on a computer and on a phone

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Month and arrows | A computer shows two months, and a phone shows one month. | 3.1.5 |
| 2 | Available date | The guest can select it. | 3.1.5 |
| 3 | Closed date | Shown with a line through it. A press has no effect. | 3.1.5 |
| 4 | Arrival date | Set by the first press. | 3.1.7 |
| 5 | Departure date | Set by the second press. | 3.1.7 |
| 6 | Minimum stay | Shown for the selected arrival date. | 3.1.6 |
| 7 | Summary | Both dates and the number of nights. | 3.1.7 |
| 8 | Done button | Closes the selector and fills the two fields. | 3.1.9 |

## 3.2 Room results and room details

- **3.2.1** The results page must show one card for each room type that is available for all nights and can take the guests.
- **3.2.2** A room that does not belong to a room type with several rooms must have its own card.
- **3.2.3** The results page must show the cards in the order of total price, with the lowest price first.
- **3.2.4** Each card and each rate must show the total for the whole stay, with extra guest fees, cleaning fees, service charge and tax.
- **3.2.5** A later page must not add a cost that the card did not include, unless the guest selects an extra or a different rate.
- **3.2.6** Each card must show the total divided by the number of nights.
- **3.2.7** If the voucher code is valid, each card must show the price with the voucher and the price without it.
- **3.2.8** If the voucher code is not valid, the system must show the normal price and this message: "This voucher code is not valid for this stay. Use a different code or continue without it."
- **3.2.9** If 1, 2 or 3 rooms of a type are available, the card must show the number that is available. If more than 3 are available, the card must show no number.
- **3.2.10** Each card and each rate with a full refund period must show the last date for a full refund.
- **3.2.11** If no room is available, the page must show the reason, up to 4 other date pairs within 7 days and a WhatsApp button.
- **3.2.12** The system must record each search without a name, email address or phone number.
- **3.2.13** The room page must show the "Before you book" text of the hotel above the rates.
- **3.2.14** The room page must show each rate with its meals, total, amount due today and last date for a full refund.

Screen or flow: Results page on a computer and on a phone

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Search summary | Dates and guests. "Change" opens the search fields. | 3.1.9 |
| 2 | Voucher result | Says if the code is valid. | 3.2.8 |
| 3 | Room photo | First photo of the room. | 3.1.12 |
| 4 | Room name and short text | Name, view and largest number of guests. | 3.2.1 |
| 5 | Rooms left | Shown for 1 to 3 rooms. | 3.2.9 |
| 6 | Total | Price of the whole stay and price for each night. | 3.2.4 |
| 7 | Price without voucher | Shown only with a valid code. | 3.2.7 |
| 8 | Full refund date | Last date for a full refund. | 3.2.10 |
| 9 | View button | Opens the room page. | 3.2.14 |
| 10 | Cart bar | Shows after the guest adds the first room. | 3.3.1 |

Screen or flow: Room page on a computer and on a phone

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Back link | Returns to the same results. | 3.1.9 |
| 2 | Photos | A phone moves through them with a swipe. | 3.1.12 |
| 3 | Room facts | Size, beds, bathrooms and largest number of guests. | 3.2.1 |
| 4 | Before you book | Hidden when the hotel wrote no text. | 3.2.13 |
| 5 | Description | Text and features from the hotel. | 3.2.13 |
| 6 | Rate row | One row for each rate. | 3.2.14 |
| 7 | Add button | Puts the room with this rate in the cart. | 3.3.1 |

## Test script

A second person runs each test by hand and marks the result. The next build file starts when all tests pass.

### T-01

- Set up: A hotel with a logo and a brand color
- Do: Open each booking page
- Expect: Each page shows the hotel brand. No page shows the word Rezervate as a name.
- Requirements: 3.1.1, 3.1.2
- [ ] Pass
- [ ] Fail, because:

### T-02

- Set up: Empty search page
- Do: Press Show rooms
- Expect: The date message shows below the date fields.
- Requirements: 3.1.3, 3.1.4
- [ ] Pass
- [ ] Fail, because:

### T-03

- Set up: All rooms sold on 19 March
- Do: Open the date selector
- Expect: 19 March has a line, and a press has no effect.
- Requirements: 3.1.5
- [ ] Pass
- [ ] Fail, because:

### T-04

- Set up: Minimum stay of 2 nights on 12 March
- Do: Press 12 March
- Expect: The minimum shows before the second press.
- Requirements: 3.1.6
- [ ] Pass
- [ ] Fail, because:

### T-05

- Set up: Arrival 12 March, departure 14 March
- Do: Search
- Expect: 2 nights: 12 and 13 March. The system refuses an arrival more than 540 days ahead.
- Requirements: 3.1.7, 3.1.8
- [ ] Pass
- [ ] Fail, because:

### T-06

- Set up: Cart with 1 room and typed details
- Do: Change language, then reload
- Expect: Cart and typed values are the same.
- Requirements: 3.1.9, 3.1.10
- [ ] Pass
- [ ] Fail, because:

### T-07

- Set up: Currency AUD selected
- Do: Open the review page
- Expect: The page says that payment is in rupiah.
- Requirements: 3.1.11
- [ ] Pass
- [ ] Fail, because:

### T-08

- Set up: Results page
- Do: Load on a phone and on a computer
- Expect: The phone loads 400 pixel photos and the computer loads 800 pixel photos.
- Requirements: 3.1.12
- [ ] Pass
- [ ] Fail, because:

### T-09

- Set up: 1 room type with 3 rooms and 1 single room, both available
- Do: Search
- Expect: 2 cards, lowest total first.
- Requirements: 3.2.1, 3.2.2, 3.2.3
- [ ] Pass
- [ ] Fail, because:

### T-10

- Set up: Example search with voucher
- Do: Follow the path to the review page
- Expect: Card shows 2,940,300 and 1,470,150 a night. No later page adds a cost that the guest did not select.
- Requirements: 3.2.4, 3.2.5, 3.2.6
- [ ] Pass
- [ ] Fail, because:

### T-11

- Set up: WELCOME10, then WRONG99
- Do: Search with each
- Expect: First shows 2,940,300 and 3,267,000. Second shows 3,267,000 and the voucher message.
- Requirements: 3.2.7, 3.2.8
- [ ] Pass
- [ ] Fail, because:

### T-12

- Set up: 2 available rooms, then 4
- Do: Search two times
- Expect: "2 rooms left", then no number.
- Requirements: 3.2.9
- [ ] Pass
- [ ] Fail, because:

### T-13

- Set up: Room with a "Before you book" text
- Do: Open the room page
- Expect: Text shows above the rates. Each rate shows meals, total, amount due today and 26 February.
- Requirements: 3.2.10, 3.2.14, 3.2.13
- [ ] Pass
- [ ] Fail, because:

### T-14

- Set up: No room available
- Do: Search
- Expect: Reason, other dates and WhatsApp button. One search record without personal data.
- Requirements: 3.2.11, 3.2.12
- [ ] Pass
- [ ] Fail, because:

### T-67

- Set up: A room at Rp 1,000,000 with 1 weekend price
- Do: Open the date selector, select that night, then stop the price request
- Expect: Each open date has a price equal to the result. Closed dates have none.
- Requirements: 3.1.13, 3.1.14
- [ ] Pass
- [ ] Fail, because:

### T-68

- Set up: The price request fails
- Do: Select 2 dates and search
- Expect: The dates open without prices and the search runs.
- Requirements: 3.1.15
- [ ] Pass
- [ ] Fail, because:
