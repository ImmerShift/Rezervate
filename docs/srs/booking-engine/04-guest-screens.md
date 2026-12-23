# 04 Guest screens

Field ids are the API field names. Error texts are in part 10. Every screen also shows the general states of part 01.

## G01 Search

Address: `/`. Who: Guest. First page. The guest picks dates and guests.

```
+--------------------------------------------------+
| [logo] Hotel name              [EN|ID] [IDR v]   |
|                 hotel photo                      |
| [Check-in] [Check-out] [Guests v] [Voucher]      |
|                        [ Check availability ]    |
| Address line            WhatsApp link            |
| [analytics consent bar: Accept | Refuse]         |
+--------------------------------------------------+
```

### Fields and parts

| Id | Label | Control | Needed | Start value | Rule | Errors |
| --- | --- | --- | --- | --- | --- | --- |
| check_in | Check-in | Date picker, two months on desktop, one on phone | Y | empty | Blocks past days, closed arrival days and sold out days from A18 | DATE_OUT_OF_RANGE |
| check_out | Check-out | Same picker | Y | empty | After check_in. Blocks days where departure is closed | STAY_TOO_LONG |
| adults | Adults | Stepper in a Guests popover | Y | 2 | 1 to 30 | TOO_FEW_ADULTS |
| child_ages | Children and their ages | Stepper, then one age list 0 to 17 for each child | N | none | Each child needs an age before search |   |
| rooms | Rooms | Stepper in the same popover | N | 1 | 1 to 9 |   |
| voucher_code | Voucher code | Text | N | empty | Saved in capitals. Checked on G02 |   |
| locale | Language | Switch | N | browser language if en or id, else en | Keeps the cart |   |
| display_currency | Currency | List of enabled currencies | N | IDR | Other currencies are estimates |   |

### Actions

| Action | When allowed | Result | Request |
| --- | --- | --- | --- |
| Load hotel | Page opens | Show hotel name, look and limits | A01 |
| Check availability | check_in and check_out set | Go to G02 with the values in the address bar | A02 |
| Open date picker | Always | Show blocked days | A18 |
| Accept or Refuse analytics | analytics_id set and no choice yet | Save the choice in a cookie for 6 months. Load analytics only after Accept |   |
| WhatsApp link | hotel.whatsapp set | Open wa.me with the hotel number |   |

### States

| State | What the person sees |
| --- | --- |
| loading | Grey placeholders for header and search bar |
| not live | Text "Online booking opens soon." and the hotel contacts. No search bar |
| missing date | Text under the field: "Choose your dates." |
| error | Text "We could not load this page." and a Try again button |
| unknown host | Page "Not found" |
| several hotels | A list of the business hotels. Choosing one adds ?hotel={slug} to every page |

Data from A01. Source tags from the address (utm_source, utm_medium, utm_campaign) and the referrer are kept in the browser until booking.

Requirements: SRC-21, SRC-01, SRC-02, SRC-09, SRC-19, SRC-20, SRC-23, RAT-09, SET-02, SET-05, GEN-02, GEN-04, PRV-01

## G02 Results

Address: `/search`. Who: Guest. Free rooms with total prices.

```
+--------------------------------------------------+
| [search bar, filled]                             |
| 2 nights, 12 March 2027 to 14 March 2027         |
| +----------+  Deluxe            Only 2 rooms left|
| |  photo   |  Garden view. Up to 3 guests        |
| +----------+  Rp 1,331,000 per night             |
|               Rp 2,662,000 total, taxes included |
|               Free cancel until 26 Feb   [View]  |
+--------------------------------------------------+
| Cart bar: 1 room, Rp 2,662,000        [Continue] |
+--------------------------------------------------+
```

### Fields and parts

| Id | Label | Control | Needed | Start value | Rule | Errors |
| --- | --- | --- | --- | --- | --- | --- |
| offers | Room cards | List, cheapest first |   |   | Card shows photo, name, short text, size, most guests, per_night_idr, from_total_idr, first free cancel date |   |
| rooms_left | Rooms left | Badge |   |   | Shows "Only {n} rooms left" for 1 to 3. Hidden for 4 or more |   |
| longer_stay | Longer stay note | Line on the card |   |   | "Add {n} nights for {plan}", only when n is 7 or less |   |
| voucher | Voucher result | Line above the list |   |   | "Voucher applied", or the VOUCHER_INVALID text when voucher.valid is false. Prices stay shown without it |   |

### Actions

| Action | When allowed | Result | Request |
| --- | --- | --- | --- |
| View | Always | Go to G03 for this offer | A03 |
| Change search | Always | Search again in place | A02 |
| Choose another date | Nothing free | Set the suggested dates and search | A02 |
| Ask us | Nothing free and hotel.whatsapp set | Open WhatsApp with the dates in the message |   |
| Continue | Cart has a room | Go to G04 | A04 |

### States

| State | What the person sees |
| --- | --- |
| loading | 3 placeholder cards |
| nothing free | Text for the reason code, up to 4 other date pairs, the Ask us button |
| error | "We could not search. Please try again." and a Try again button |
| rate limited | RATE_LIMITED text, button off for the Retry-After time |

Prices show in IDR. With another currency each price also shows "about {amount}" and the page footer shows "Charged in IDR".

Requirements: SRC-05, SRC-06, SRC-03, SRC-04, SRC-07, SRC-08, SRC-10, RAT-08, HLD-23, HLD-10

## G03 Room detail

Address: `/room/{offer_id}`. Who: Guest. Show one room and its rates.

```
+--------------------------------------------------+
| < Back to results                                |
| [ photo gallery, swipe or arrows ]               |
| Deluxe   32 m2   1 king bed   1 bath   3 guests  |
| Before you book: stairs to the second floor      |
| Description ...            Amenities ...         |
| Rate: Flexible   Rp 2,662,000   Pay now 798,600  |
|       Free cancel until 26 Feb, 23:59   [Add]    |
+--------------------------------------------------+
```

### Fields and parts

| Id | Label | Control | Needed | Start value | Rule | Errors |
| --- | --- | --- | --- | --- | --- | --- |
| photos | Photos | Gallery |   |   | Uses alt_text. First is the cover. No photo shows a plain placeholder |   |
| before_you_book_notes | Before you book | Yellow box above the rates |   |   | Hidden when empty |   |
| rate_plan_id | Rate | One row for each plan with price, meals, deposit, cancel text | Y | cheapest |   |   |

### Actions

| Action | When allowed | Result | Request |
| --- | --- | --- | --- |
| Add | Plan free for the dates | Add offer and plan to the cart, show the cart bar | A04 |
| Change dates | Always | Open the date picker and load again | A03 |
| Back to results | Always | Go to G02 with the same search |   |

### States

| State | What the person sees |
| --- | --- |
| loading | Placeholder gallery and text |
| not available | unavailable_reason text and a Change dates button |
| not found | "This room is not sold online." and a link to G02 |

With no dates the page shows "Choose dates to see prices".

Requirements: INV-05, INV-07, INV-08, SRC-10, HLD-19

## G04 Cart

Address: `/cart`. Who: Guest. Check rooms, guests and extras.

```
+--------------------------------------------------+
| Step 1 Choose  >  2 Details  >  3 Pay            |
| Room 1: Deluxe, Flexible        2 adults  [x]    |
|   1 extra guest  Rp 300,000 a night              |
| Extras:  Airport pickup  [ - 0 + ]               |
| Voucher: [WELCOME10] [Apply]                     |
| Total Rp ...   (price lines open)    [Continue]  |
+--------------------------------------------------+
```

### Fields and parts

| Id | Label | Control | Needed | Start value | Rule | Errors |
| --- | --- | --- | --- | --- | --- | --- |
| rooms | Rooms in the cart | List | Y |   | 1 to 9. Each shows name, plan, adults, children, extra guest fee |   |
| offer_id | Room | Hidden value of a cart line | Y |   |   |   |
| rate_plan_id | Rate | Hidden value of a cart line | Y |   |   | PLAN_NOT_AVAILABLE, POLICY_MISMATCH |
| extras | Extras | Stepper for each extra | N | 0 | Up to max_quantity | EXTRA_INVALID |
| voucher_code | Voucher | Text and Apply button | N | from search | When voucher.valid is false, show the VOUCHER_INVALID text |   |
| adults | Adults | Stepper | Y | from search |   | TOO_MANY_GUESTS, TOO_FEW_ADULTS |
| child_ages | Children ages | Lists | N | from search |   |   |

### Actions

| Action | When allowed | Result | Request |
| --- | --- | --- | --- |
| Remove | Always | Remove the line and price again | A04 |
| Change extras, guests or voucher | Always | Price again after 400 ms | A04 |
| Add another room | Fewer than 9 rooms | Go to G02 |   |
| Continue | Quote is good | Go to G05 |   |
| Load extras | Page opens | Show the extras list | B67 |

### States

| State | What the person sees |
| --- | --- |
| empty | "Your cart is empty." and a Search button |
| pricing | Total shows a spinner and Continue is off |
| price error | The error text on the line named by room_index. Continue is off |
| voucher refused | VOUCHER_INVALID text under the field, price without the voucher |

The cart lives in the browser (localStorage) with the search. It survives reload and language change. It is dropped after 24 hours or when check_in is past.

Requirements: SRC-11, SRC-12, SRC-13, SRC-14, RAT-11, RAT-12, RAT-13, RAT-18, RAT-17

## G05 Guest details

Address: `/details`. Who: Guest. Who is booking.

```
+--------------------------------------------------+
| Step 2 of 3            [ Sign in with Google ]   |
| Full name     [..........]                       |
| Email         [..........]                       |
| WhatsApp      [+62 v][..........]                |
| Country       [ v ]        Arrival time [ v ]    |
| Requests      [..........]                       |
| [ ] Send me offers from this hotel               |
| Privacy notice                       [Continue]  |
+--------------------------------------------------+
```

### Fields and parts

| Id | Label | Control | Needed | Start value | Rule | Errors |
| --- | --- | --- | --- | --- | --- | --- |
| full_name | Full name | Text, autocomplete name | Y | empty | 2 to 160 characters | VALIDATION_FAILED |
| email | Email | Email | Y | empty | Valid address. Lower case on save. Shows "Did you mean gmail.com?" for common typos | VALIDATION_FAILED |
| phone | WhatsApp number | Country code list and number | Y | code from country | Sent as E.164 | VALIDATION_FAILED |
| country_code | Country | Searchable list | N | from browser |   |   |
| arrival_time | Arrival time | List in 30 minute steps | N | empty |   |   |
| special_requests | Special requests | Text area with counter | N | empty | At most 1000 characters |   |
| marketing_opt_in | Offers | Checkbox | N | not ticked |   |   |
| id_token | Google sign in | Google button | N |   | Fills name and email | LOGIN_FAILED |

### Actions

| Action | When allowed | Result | Request |
| --- | --- | --- | --- |
| Sign in with Google | Always | Fill the two fields | A14 |
| Privacy notice | Always | Open the hotel privacy text in a panel |   |
| Continue | Required fields valid | Go to G06 |   |

### States

| State | What the person sees |
| --- | --- |
| field error | Red text under the field, focus on the first bad field |
| empty cart | Go to G04 |

Values are kept in the browser tab (sessionStorage) so a failed check or Back loses nothing.

Requirements: SRC-15, SRC-16, SRC-17, SRC-18, PRV-01, PRV-02

## G06 Payment summary

Address: `/pay`. Who: Guest. Show every price line and take consent.

```
+--------------------------------------------------+
| Step 3 of 3                                      |
| Rooms 2,200,000   Discount 0   Extras 0          |
| Service 220,000   Tax 242,000                    |
| TOTAL  Rp 2,662,000                              |
| Now     798,600        Balance 1,863,400 26 Feb  |
| ( ) Pay deposit   ( ) Pay everything             |
| Cancel rule: ...                                 |
| [ ] I accept the terms and the cancel rule       |
| [security check]            [ Accept and pay ]   |
+--------------------------------------------------+
```

### Fields and parts

| Id | Label | Control | Needed | Start value | Rule | Errors |
| --- | --- | --- | --- | --- | --- | --- |
| price | Price lines | Table from A04 |   |   | Included mode shows "Includes service and tax of Rp ..." |   |
| pay_full | Payment choice | Radio | N | deposit | Hidden when deposit_percent is 0 or 100, or when everything is due now |   |
| accept_terms | Accept | Checkbox | Y | not ticked | Must be ticked | VALIDATION_FAILED |
| turnstile_token | Security check | Turnstile widget | Y |   |   | BOT_CHECK_FAILED |
| expected_total_idr | Total seen | Hidden | Y | total_idr |   | PRICE_CHANGED |
| check_in | Arrival | Hidden from the cart | Y |   |   |   |
| rooms | Rooms and rates | Hidden from the cart, with extras and voucher_code | Y |   |   |   |
| adults | Adults and child ages | Hidden from the cart | Y |   |   |   |
| full_name | Booker name | Hidden from G05, with country_code, arrival_time, special_requests and marketing_opt_in | Y |   |   |   |
| email | Booker email | Hidden from G05 | Y |   |   |   |
| phone | Booker phone | Hidden from G05 | Y |   |   |   |
| check_out | Departure | Hidden from the cart | Y |   |   |   |
| source_tags | Source tags | Hidden | N |   |   |   |

### Actions

| Action | When allowed | Result | Request |
| --- | --- | --- | --- |
| Accept and pay | accept_terms ticked and check done | Button shows a spinner and cannot be pressed twice. Sends one Idempotency-Key. Deposit above 0: go to payment_url. Pay at hotel: go to G08 | A05 |
| Change payment choice | Choice shown | Price again | A04 |

### States

| State | What the person sees |
| --- | --- |
| price changed | Banner "The price changed. Check the new total." New lines from details.quote. The tick is cleared |
| room taken | ROOM_TAKEN text and a button to G02 |
| held but no payment page | PAYMENT_PROVIDER_DOWN text and a button "Try payment again" that calls A07 with the booking token |
| blocked guest | BOOKING_NOT_ALLOWED text with hotel contacts |
| too many holds | TOO_MANY_HOLDS text |

The button text is "Confirm booking" for pay at hotel.

Requirements: HLD-01, HLD-15, HLD-18, HLD-20, HLD-21, HLD-22, HLD-14, HLD-16, RAT-14, SRC-14

## G07 DOKU payment page

Address: `DOKU address`. Who: Guest. Card and QRIS payment. DOKU runs and draws this page.

```
+--------------------------------------------------+
| (provider page)  amount, QRIS, card, timer       |
+--------------------------------------------------+
```

### Fields and parts

| Id | Label | Control | Needed | Start value | Rule | Errors |
| --- | --- | --- | --- | --- | --- | --- |
| handover | Data sent to DOKU | Not a field |   |   | P01: invoice number, amount, link life, name, email, phone |   |

### Actions

| Action | When allowed | Result | Request |
| --- | --- | --- | --- |
| Pay | DOKU | DOKU sends H01 to us and returns the guest to G08 |   |

### States

| State | What the person sees |
| --- | --- |
| closed by guest | The hold stays. The email M02 brings the guest back to G09 |
| link ended | DOKU shows its own message. G09 offers a new link while the hold lasts |

The system never sees or stores card data.

Requirements: SAF-15, HLD-06, HLD-07

## G08 Result

Address: `/booking/{token}/result`. Who: Guest with private link. Say what happened.

```
+--------------------------------------------------+
|        (icon)  Booking confirmed                 |
| Booking number EXV-2027-00001                    |
| We sent an email to a***@example.com             |
|                              [ Open my booking ] |
+--------------------------------------------------+
```

### Fields and parts

| Id | Label | Control | Needed | Start value | Rule | Errors |
| --- | --- | --- | --- | --- | --- | --- |
| status | Result | Title and icon |   |   | confirmed, "Waiting for payment" with a countdown, "Payment not done", "Paid, the hotel will contact you", or "Booking cancelled" |   |

### Actions

| Action | When allowed | Result | Request |
| --- | --- | --- | --- |
| Load result | Page opens. While status is hold, again every 3 s for 2 minutes, then every 15 s | Update the page | A06 |
| Try payment again | status hold and payment not paid | Open a new payment page | A07 |
| Open my booking | Always | Go to G09 |   |
| Send purchase event | Confirmed, analytics accepted, not sent before | Send purchase with total and booking number |   |

### States

| State | What the person sees |
| --- | --- |
| loading | Spinner "Checking your payment" |
| hold ended | "The hold ended. No money was taken." and Book again. If money arrives later, G08 shows the paid states |
| link invalid | LINK_INVALID text |

Requirements: HLD-28, GSS-01

## G09 My booking

Address: `/booking/{token}`. Who: Guest with private link. See the stay, pay, cancel and check in.

```
+--------------------------------------------------+
| EXV-2027-00001                      Confirmed    |
| 12 to 14 March 2027, Deluxe, 2 adults            |
| Total 2,662,000  Paid 798,600  Due 1,863,400     |
|                              [ Pay balance ]     |
| Payments and receipts   INV-2027-00001 [PDF]     |
| Cancel rule ...                                  |
| [ Online check-in ]   [ Ask to cancel/change ]   |
+--------------------------------------------------+
```

### Fields and parts

| Id | Label | Control | Needed | Start value | Rule | Errors |
| --- | --- | --- | --- | --- | --- | --- |
| booking | Stay, rooms, extras, money | Read only |   |   | From A06 |   |
| pay_all | Pay everything open | Checkbox, shown with 2 or more open parts | N | not ticked |   |   |
| type | Request type | Radio in the request panel: Cancel, Change | Y |   |   |   |
| message | Message | Text area in the request panel | Y |   | 3 to 1000 characters | VALIDATION_FAILED |

### Actions

| Action | When allowed | Result | Request |
| --- | --- | --- | --- |
| Load | Page opens | Show the booking | A06 |
| Pay balance or Pay now | An open part and state hold or confirmed | Open the payment page | A07 |
| Download receipt | A receipt exists | Download the PDF | A08 |
| Ask to cancel or change | state hold or confirmed and check_in after today | Open the panel with the refund preview | A09 |
| Send request | Fields valid | Show "The hotel will answer by email", or "Cancelled" for an unpaid hold | A10 |
| Online check-in | checkin.open | Go to G10 | A19 |

### States

| State | What the person sees |
| --- | --- |
| loading | Placeholder |
| hold | Countdown to hold_expires_at |
| request open | "You asked to {type} on {date}. The hotel will answer." |
| cancelled | Banner and refund state |
| link invalid | LINK_INVALID text and a link to G15 |

The page sends no referrer to other sites and is not listed by search engines (noindex).

Requirements: GSS-01, GSS-03, GSS-04, GSS-05, HLD-23

## G10 Online check-in

Address: `/booking/{token}/checkin`. Who: Guest with private link. Send ID data and sign the house rules before arrival.

```
+--------------------------------------------------+
| Guest 1: Full name, Nationality, Birth date      |
|          ID type, ID number, [ID photo]          |
| Guest 2: ...                                     |
| Arrival time [v]   Flight [......]               |
| House rules (scroll box)   [ ] I accept          |
| Signature [            ]  [Clear]                |
| Name of signer [......]                 [Send]   |
+--------------------------------------------------+
```

### Fields and parts

| Id | Label | Control | Needed | Start value | Rule | Errors |
| --- | --- | --- | --- | --- | --- | --- |
| guests | Guest blocks | One block for each adult | Y | first block has the booker name |   |   |
| full_name | Full name | Text | Y |   | As on the ID, 2 to 160 characters | VALIDATION_FAILED |
| nationality | Nationality | Searchable list | Y |   |   |   |
| birth_date | Birth date | Three lists: day, month, year | Y |   | In the past |   |
| id_type | ID type | List: passport, KTP, KITAS | Y | passport | KTP only for Indonesian nationality |   |
| id_number | ID number | Text | Y |   | 5 to 32 letters or digits, KTP 16 digits | VALIDATION_FAILED |
| id_photo | ID photo | File or camera | N |   | Preview before send, at most 8 MB | FILE_TOO_LARGE, FILE_TYPE_NOT_ALLOWED |
| arrival_time | Arrival time | List | N | from booking |   |   |
| flight_number | Flight number | Text | N |   |   |   |
| accept_house_rules | Accept house rules | Checkbox | Y | not ticked |   |   |
| house_rules_version | Rules version | Hidden | Y |   |   |   |
| signature | Signature | Canvas with Clear | Y |   | A typed name is not a signature | SIGNATURE_EMPTY |
| signer_name | Name of signer | Text | Y | booker name |   |   |

### Actions

| Action | When allowed | Result | Request |
| --- | --- | --- | --- |
| Load | Page opens | Show rules and guest count | A19 |
| Send | Required fields valid | Show "Check-in sent" and a Back to booking link | A11 |

### States

| State | What the person sees |
| --- | --- |
| not open | CHECKIN_NOT_OPEN text with the opening date |
| done | "Check-in sent on {date}." and a button to send again before arrival |
| sending | Progress bar, button off |

Requirements: GSS-08, GSS-09, GSS-10, GSS-11, PRV-02

## G15 Guest sign in and bookings

Address: `/account`. Who: Guest. Find bookings with an email code.

```
+--------------------------------------------------+
| Email [..........]  [security check] [Send code] |
| Code  [ _ _ _ _ _ _ ]              [Sign in]     |
| [ Continue with Google ]                         |
| --- after sign in ---                            |
| EXV-2027-00001  12 Mar 2027  Confirmed   [Open]  |
+--------------------------------------------------+
```

### Fields and parts

| Id | Label | Control | Needed | Start value | Rule | Errors |
| --- | --- | --- | --- | --- | --- | --- |
| email | Email | Email | Y | empty |   | VALIDATION_FAILED |
| turnstile_token | Security check | Widget | Y |   |   | BOT_CHECK_FAILED |
| code | Code | 6 boxes, one-time-code autocomplete | Y |   |   | CODE_WRONG, CODE_EXPIRED, TOO_MANY_ATTEMPTS |
| id_token | Google | Button | N |   |   | LOGIN_FAILED |

### Actions

| Action | When allowed | Result | Request |
| --- | --- | --- | --- |
| Send code | Email valid | Show the code boxes, allow resend after 60 s | A12 |
| Sign in | 6 digits | Show the bookings | A13 |
| Continue with Google | Always | Show the bookings | A14 |
| Load bookings | Signed in | List newest first | A16 |
| Open | A booking | Go to G09 |   |
| Sign out | Signed in | Show the sign in form | A15 |

### States

| State | What the person sees |
| --- | --- |
| no bookings | "No bookings for this email yet." |
| signed out by time | Sign in form |

Requirements: GSS-02, SAF-01

## G20 Search widget on the hotel website

Address: `/widget/search.js`. Who: Guest. A small search bar that the hotel places on its own site.

```
+--------------------------------------------------+
| [Check-in] [Check-out] [Guests] [Check availability] |
+--------------------------------------------------+
```

### Fields and parts

| Id | Label | Control | Needed | Start value | Rule | Errors |
| --- | --- | --- | --- | --- | --- | --- |
| check_in | Check-in | Date field | Y |   |   |   |
| check_out | Check-out | Date field | Y |   |   |   |
| adults | Adults | List | Y | 2 |   |   |

### Actions

| Action | When allowed | Result | Request |
| --- | --- | --- | --- |
| Check availability | Dates set | Open G02 on the booking address in the same tab, with the values and utm_source=website |   |

### States

| State | What the person sees |
| --- | --- |
| script blocked | The hotel page shows the plain link "Book now" that sits inside the widget element |

The hotel copies 2 lines from S30: an element with id rzv-search and a script tag. The script draws the form in a shadow root and calls no API.

Requirements: SRC-22
