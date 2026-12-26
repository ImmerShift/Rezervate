# 18 Cart recovery and booking path records

Release 1, build file 18 of 24.

## Before you start

| Item | Content |
|---|---|
| Read first | This file and `docs/build/CHECKLIST.md`. |
| Read for screens and messages | `docs/build/reference/section-03.md` |
| Read for tables | `docs/build/reference/section-03-data.md` |
| Read for requests | `docs/build/reference/section-03-requests.md` |
| Do not read | `docs/srs/rezervate-hotels/srs.html`, other build files and other reference files. |
| Make | Code and tests for the requirements of this file. |
| Done when | A person runs the test script and writes `docs/build/checks/18-cart-recovery.md` with `pass` on line 1. |

## 3.6 Cart recovery

Cart recovery helps a guest who left before payment to return to the same cart.

- **3.6.1** The browser must keep the cart (rooms, dates, guests, extras and voucher code) for 7 days. (Open item A-02)
- **3.6.2** The saved cart must not contain the name, email address or phone number of the guest.
- **3.6.3** When the guest returns, the system must calculate the price of the saved cart again and show the current price.
- **3.6.4** The guest must be able to remove the saved cart.
- **3.6.5** The cart page must let the guest ask for an email with a link to the cart. (Open item A-04)
- **3.6.6** The system must send one email for each request, and it must not add the address to a list for offers.
- **3.6.7** A cart link must end after 7 days, and the system must then delete the saved email address.
- **3.6.8** When a room hold expires, the system must send one email with a link to book again. (Open item A-05)
- **3.6.9** The system must not send an email to a guest who did not ask for it and did not press Pay.

Screen or flow: Saved cart on a computer and on a phone

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Saved cart box | Shown when the browser has a saved cart. | 3.6.1 |
| 2 | Current price | Calculated when the page opens. | 3.6.3 |
| 3 | Continue button | Opens the cart. | 3.6.1 |
| 4 | Remove button | Deletes the saved cart from the browser. | 3.6.4 |
| 5 | Time limit | The saved cart ends after 7 days. | 3.6.1 |

Screen or flow: Cart link by email on a computer and on a phone

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Email me this cart | Link on the cart page and the review page. | 3.6.5 |
| 2 | Email | Required for this function only. | 3.6.6 |
| 3 | Send link button | Sends one email. | 3.6.6 |
| 4 | Privacy text | Says what the system does with the address. | 3.6.7 |
| 5 | Result | Shows part of the address. | 3.5.25 |

## 3.7 Booking path records

The records show the step where guests leave.

- **3.7.1** The system must record these steps of each visit: search, results, cart, details, review, Pay pressed and paid. (Open item A-06)
- **3.7.2** The server must record the step "paid", because the guest can close the page before the payment message arrives.
- **3.7.3** A step record must not contain a name, email address, phone number or IP address.
- **3.7.4** A visit is one browser tab. The browser must make a random visit code for each visit.
- **3.7.5** The report must show, for each step, the number of visits that reached it and the number that stopped there.
- **3.7.6** The owner must be able to filter the report by date range, by device (computer or phone) and by source.
- **3.7.7** Only the owner and the manager must be able to open the report.

Screen or flow: Report of the steps where guests leave

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Title | Name of the report. | 3.7.7 |
| 2 | Date range | Visits that started in this range. | 3.7.6 |
| 3 | Device and source | Computer, phone or all, and the source of the visit. | 3.7.6 |
| 4 | Reached | Number of visits that reached the step. | 3.7.5 |
| 5 | Stopped | Part of those visits that stopped at the step. | 3.7.5 |
| 6 | Advice line | Names the step with the largest loss. | 3.7.5 |

## 3.12 Speed and security

- **3.12.1** 95 of 100 searches must answer in less than 300 ms with 150 rooms, 12 months of rates, 2,000 bookings and 20 searches each second.
- **3.12.2** One search must use at most 8 database queries.
- **3.12.3** 95 of 100 Pay requests must answer in less than 1 second, without the time of the payment gateway.
- **3.12.4** Booking pages must show their main content in less than 2 seconds on a 4G phone.
- **3.12.5** A guest must be able to complete a booking with a keyboard only, and the pages must pass WCAG 2.2 level AA.
- **3.12.6** The system must limit requests from one address: 60 searches, 10 booking requests and 10 payment requests each minute.
- **3.12.7** Logs must not contain passwords, codes, message texts, card data or private link tokens.
- **3.12.8** The application database user must not be able to bypass row level security.

## Test script

A second person runs each test by hand and marks the result. The next build file starts when all tests pass.

### T-50

- Set up: Cart saved 3 days ago, price changed
- Do: Open the site, then remove the cart
- Expect: New price shows. Browser storage has no name, email or phone. The browser removes the cart.
- Requirements: 3.6.1, 3.6.2, 3.6.3, 3.6.4
- [ ] Pass
- [ ] Fail, because:

### T-51

- Set up: Cart
- Do: Ask for a link, then open it after 8 days
- Expect: One M19, no offer consent, and the link is not valid after 7 days.
- Requirements: 3.6.5, 3.6.6, 3.6.7
- [ ] Pass
- [ ] Fail, because:

### T-52

- Set up: A hold that expires, and a guest who only typed an email
- Do: Wait 45 minutes
- Expect: M18 goes to the first guest only.
- Requirements: 3.6.8, 3.6.9
- [ ] Pass
- [ ] Fail, because:

### T-53

- Set up: A visit that pays and one that stops at the cart
- Do: Read the step rows
- Expect: Correct steps for each visit code, with "paid" from the server and no personal data.
- Requirements: 3.7.1, 3.7.2, 3.7.3, 3.7.4
- [ ] Pass
- [ ] Fail, because:

### T-54

- Set up: 10 test visits, 6 stop at details
- Do: Owner opens the report, then front desk opens it
- Expect: 6 visits stopped at details. Front desk gets 403.
- Requirements: 3.7.5, 3.7.6, 3.7.7
- [ ] Pass
- [ ] Fail, because:

### T-64

- Set up: Load test with a fake payment gateway
- Do: Run the load
- Expect: Targets are met.
- Requirements: 3.12.1, 3.12.2, 3.12.3
- [ ] Pass
- [ ] Fail, because:

### T-65

- Set up: Release build
- Do: Run the page speed and access tests, then book with a keyboard
- Expect: All pass.
- Requirements: 3.12.4, 3.12.5
- [ ] Pass
- [ ] Fail, because:

### T-66

- Set up: Release build
- Do: Send 11 booking requests in one minute, read logs and database roles
- Expect: The system refuses the 11th request. Logs and roles meet the rules.
- Requirements: 3.12.6, 3.12.7, 3.12.8
- [ ] Pass
- [ ] Fail, because:
