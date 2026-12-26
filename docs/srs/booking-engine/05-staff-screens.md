# 05 Staff screens

Field ids are the API field names. Error texts are in part 10. Every screen also shows the general states of part 01.

## S00 Staff top bar and menu

Address: `every /admin page`. Who: All staff. Shared frame of all staff pages: hotel switch, menu, own account, sign out.

```
+-------------------------------------------------------------+
| [logo] [Hotel v]                  alerts (2)  [Made Owner v]|
| Bookings                                                    |
| Rooms               (page content)                          |
| Rates, Plans, Vouchers, Refunds, Setup, Settings, Staff     |
+-------------------------------------------------------------+
```

### Fields and parts

| Id | Label | Control | Needed | Start value | Rule | Errors |
| --- | --- | --- | --- | --- | --- | --- |
| menu | Menu | Links, only what the role can open |   |   | Built from permissions of B04 |   |
| name | Own name | Text in account panel | N |   |   |   |
| locale | Language | List: English, Indonesian | N | en |   |   |
| current_password | Current password | Password | N |   | Needed for a new password | LOGIN_FAILED |
| new_password | New password | Password | N |   | 12 or more characters | PASSWORD_WEAK |

### Actions

| Action | When allowed | Result | Request |
| --- | --- | --- | --- |
| Load | Any staff page opens | Show user, hotels, menu, alert count | B04 |
| Save account | Fields valid | Save | B73 |
| Sign out | Always | Go to S01 | B03 |

### States

| State | What the person sees |
| --- | --- |
| no session | Go to S01 and come back after sign in |
| forbidden page | FORBIDDEN text with a link to S04 |
| phone width | The menu is behind a button |
| no bookings role | Housekeeping sees "Your tasks arrive in a later release." |

Requirements: SAF-01, SAF-06, SAF-07, SET-01

## S01 Staff sign in

Address: `/admin/login`. Who: All staff. Sign in, set the second factor, reset a password, accept an invite.

```
+---------------------------+
| Email    [............]   |
| Password [............]   |
|              [ Sign in ]  |
| Forgot password?          |
| step 2: Code [______]     |
+---------------------------+
```

### Fields and parts

| Id | Label | Control | Needed | Start value | Rule | Errors |
| --- | --- | --- | --- | --- | --- | --- |
| email | Email | Email | Y |   |   | LOGIN_FAILED |
| password | Password | Password with Show button | Y |   |   | LOGIN_FAILED, TOO_MANY_ATTEMPTS |
| method | Code source | Radio: app, email | Y | app when set |   |   |
| code | Code | 6 boxes | Y |   |   | CODE_WRONG, CODE_EXPIRED |
| new_password | New password | Password with strength text | Y |   | 12 or more characters | PASSWORD_WEAK |
| token | Link token | From the address | Y |   |   | LINK_INVALID |

### Actions

| Action | When allowed | Result | Request |
| --- | --- | --- | --- |
| Sign in | Both fields set | Next step or S04 | B01 |
| Confirm code | 6 digits | Go to S04 | B02 |
| Set up app | First sign in of owner, manager or accountant | Show QR and secret | B07 |
| Turn on | Code typed | Go to S04 | B08 |
| Forgot password | Email typed | "If the email exists, we sent a link." | B05 |
| Save new password | Opened with a token | Go to sign in | B06 |

### States

| State | What the person sees |
| --- | --- |
| wrong login | LOGIN_FAILED text, password cleared |
| locked | TOO_MANY_ATTEMPTS text with the minutes left |
| session ended | "Please sign in again." then back to the page the user wanted |

Requirements: SAF-02, SAF-03, SAF-04, SAF-01

## S04 Bookings

Address: `/admin/bookings`. Who: Owner, manager, front desk, accountant. Find bookings and handle things that need a person.

```
+-------------------------------------------------------------+
| [Hotel v]  Bookings | Needs attention (2)       [Export]    |
| Search [.......]  Status [v]  Dates [from][to]              |
| Number     Guest      Room    In     Out    Status    Due   |
| EXV-00001  Ana E.     Deluxe  12 Mar 14 Mar Confirmed 1.86M |
|                                             < 1 2 3 >       |
+-------------------------------------------------------------+
```

### Fields and parts

| Id | Label | Control | Needed | Start value | Rule | Errors |
| --- | --- | --- | --- | --- | --- | --- |
| active_hotel_id | Hotel | List in the top bar | Y | last used | Only hotels of this user |   |
| q | Search | Text, searches 300 ms after typing | N |   | 2 or more characters |   |
| status | Status | Multi select | N | all |   |   |
| date_field | Date type | List: arrival, departure, booked on | N | arrival |   |   |
| from | From | Date | N | today |   |   |
| to | To | Date | N |   |   |   |
| note | Alert note | Text in the Done dialog | N |   |   |   |
| outcome | Answer | Radio: done, declined | Y |   |   |   |
| reply | Reply to guest | Text area | Y |   | 3 to 1000 characters | VALIDATION_FAILED |

### Actions

| Action | When allowed | Result | Request |
| --- | --- | --- | --- |
| Load list | Page opens or filter changes | Show rows | B09 |
| Open row | Always | Go to S05 |   |
| Export | from and to set, role not front desk | Download CSV | B16 |
| Change hotel | 2 or more hotels | Reload all data | B73 |
| Open Needs attention | Always | List open alerts, newest first | B18 |
| Done | An alert | Close it | B19 |
| Answer request | A guest request alert | Send the reply and close | B20 |

### States

| State | What the person sees |
| --- | --- |
| loading | Row placeholders |
| empty | "No bookings yet." with a link to S29 when not live |
| no match | "No bookings match." and Clear filters |
| offline | Banner "No connection. Trying again." |
| nothing open | "Nothing needs you now." |

The tab title shows the alert count. The list reloads alerts every 60 s.

Requirements: FDK-11, SET-01, NTF-03, NTF-13, GEN-08

## S05 Booking detail

Address: `/admin/bookings/{id}`. Who: Owner, manager, front desk, accountant. One booking with all actions.

```
+-------------------------------------------------------------+
| EXV-2027-00001  Confirmed  Deposit paid        [Actions v]  |
| Stay and rooms        | Guest            [Edit] [Mark]      |
| Price lines           | Payments      [Record payment]      |
| Refunds               | Online check-in  [Show ID data]     |
| Messages              | History                             |
+-------------------------------------------------------------+
```

### Fields and parts

| Id | Label | Control | Needed | Start value | Rule | Errors |
| --- | --- | --- | --- | --- | --- | --- |
| version | Version | Hidden | Y | from B10 |   | VERSION_CONFLICT |
| full_name | Guest name | Text in Edit | N |   |   |   |
| email | Email | Text in Edit | N |   |   |   |
| phone | Phone | Text in Edit | N |   |   |   |
| arrival_time | Arrival time | List | N |   |   |   |
| special_requests | Requests | Text area | N |   |   |   |
| reason | Cancel reason | Text in Cancel dialog | Y |   | 3 to 500 characters |   |
| request_date | Guest asked on | Date in Cancel dialog | N | today |   |   |
| refund_override_idr | Refund amount | Money, owner and manager only | N | rule result | 0 to paid | REFUND_TOO_LARGE |
| provider | Way paid | List: bank, cash, Wise, card machine | Y | bank |   |   |
| amount_idr | Amount | Money | Y | balance due |   | AMOUNT_TOO_LARGE |
| received_on | Received on | Date | Y | today |   |   |
| note | Reference | Text | N |   |   |   |
| rooms | New room | List of free rooms for each item | Y |   | Only in state paid_needs_rebooking | ROOM_TAKEN, TOO_MANY_GUESTS |
| message | Message to send | List: confirmation, payment link, check-in invite | Y |   |   |   |
| status | Guest mark | Radio in Mark dialog: none, VIP, do not book | Y | current | Owner and manager only |   |

### Actions

| Action | When allowed | Result | Request |
| --- | --- | --- | --- |
| Load | Page opens | Show all sections | B10 |
| Edit and Save | Role may edit | Save contact fields | B11 |
| Cancel booking | hold or confirmed | Dialog shows the refund first, then "Cancel booking" in red | B12 |
| Record payment | Balance above 0 and state hold, confirmed or checked_in | Add payment and receipt | B13 |
| Choose another room | paid_needs_rebooking | Confirm on the new room | B14 |
| Send message | Always | Queue the message | B15 |
| Reset private link | Owner or manager | Old link stops | B17 |
| Show ID data | Check-in done | Show data. The view is logged | B21 |
| Open file | Check-in done | Open photo, signature or card | B22 |
| Mark guest | Owner or manager | Save mark | B77 |
| Approve or record refund | A refund exists | Go to S33 |   |

### States

| State | What the person sees |
| --- | --- |
| loading | Section placeholders |
| not found | NOT_FOUND text and a link to S04 |
| changed by another user | VERSION_CONFLICT dialog with Reload |
| hold | Yellow line with the hold end time |
| paid needs room | Red banner with the two choices: another room, or Cancel with full refund |

Cancel of a paid_needs_rebooking booking refunds the full paid amount.

Requirements: FDK-12, BIL-05, BIL-10, BIL-12, HLD-28, HLD-33, HLD-30, HLD-16, GEN-07, GEN-12, SAF-07

## S13 Rooms

Address: `/admin/rooms`. Who: Owner, manager (others read). Make room types, rooms, photos and texts.

```
+-------------------------------------------------------------+
| Room types                              [+ Room type]       |
| Deluxe  pooled  4 rooms  8 photos  active          [Edit]   |
|   101, 102, 103, 104                       [+ Room]         |
| Edit panel tabs: Details | Price | Texts | Photos           |
+-------------------------------------------------------------+
```

### Fields and parts

| Id | Label | Control | Needed | Start value | Rule | Errors |
| --- | --- | --- | --- | --- | --- | --- |
| code | Code | Text | Y |   | 2 to 16 capitals or digits | CODE_IN_USE |
| name | Name | Text | Y |   |   |   |
| inventory_mode | How sold | Radio: many equal rooms, one of a kind | Y | many equal rooms |   | TYPE_IN_USE |
| short_description | Card text | Text with counter | N |   | 240 characters |   |
| description | Full text | Text area | N |   |   |   |
| before_you_book_notes | Before you book | Text area | N |   |   |   |
| translations | Indonesian texts | Text areas in a tab | N |   | Empty shows English |   |
| bedrooms | Bedrooms | Number | Y | 1 |   |   |
| bathrooms | Bathrooms | Number, half steps | Y | 1 |   |   |
| bed_setup | Beds | Text | N |   |   |   |
| size_sqm | Size m2 | Number | N |   |   |   |
| guests_included | Guests in price | Number | Y | 2 | Not above max_guests |   |
| max_guests | Most guests | Number | Y | 2 |   |   |
| base_rate_idr | Base night price | Money | Y |   |   |   |
| extra_guest_fee_idr | Extra guest fee | Money | N | 0 |   |   |
| cleaning_fee_idr | Cleaning fee | Money | N | 0 |   |   |
| default_min_nights | Minimum nights | Number | N | 1 |   |   |
| amenity_codes | Amenities | Tick list | N |   |   |   |
| room_type_id | Room type | Hidden or list in room form | Y |   |   | UNIQUE_TYPE_HAS_ROOM |
| floor | Floor | Text in room form | N |   |   |   |
| floor_rate_idr | Lowest price | Money | N |   |   |   |
| ceiling_rate_idr | Highest price | Money | N |   |   |   |
| bookable_online | Sell online | Switch | N | on |   | ROOM_IN_USE |
| version | Version | Hidden | Y |   |   | VERSION_CONFLICT |
| changes | Changed fields | From the open form | Y |   |   |   |
| file | Photo | Drop zone, many files | Y |   |   | FILE_TOO_LARGE, FILE_TYPE_NOT_ALLOWED, IMAGE_TOO_SMALL, TOO_MANY_PHOTOS |
| alt_text | Photo description | Text for each photo | Y |   | 3 to 160 characters |   |
| caption | Caption | Text | N |   |   |   |
| is_cover | Cover | Star button | N |   |   |   |
| sort_order | Order | Drag | N |   |   |   |

### Actions

| Action | When allowed | Result | Request |
| --- | --- | --- | --- |
| Load types | Page opens | Show types | B38 |
| Load rooms | A type is open | Show its rooms | B41 |
| Save new type | Form valid | Add | B39 |
| Save type | Form valid | Change | B40 |
| Save new room | Form valid | Add | B42 |
| Save room | Form valid | Change | B43 |
| Load photos | Photos tab | Show photos | B45 |
| Upload | Files chosen | Show progress for each | B44 |
| Change photo | Always | Save | B46 |
| Delete photo | Confirm dialog | Remove | B47 |

### States

| State | What the person sees |
| --- | --- |
| empty | "Add your first room type." with the button |
| saving | Button spinner, form locked |
| field error | Text under each bad field |
| read only | For front desk, accountant and marketing: no buttons |

Leaving a changed form asks "Leave without saving?".

Requirements: INV-01, INV-02, INV-03, INV-04, INV-05, INV-06, INV-07, INV-08, INV-09

## S14 Rates and availability

Address: `/admin/rates`. Who: Owner, manager (others read). Change prices, limits, seasons, weekday rules and closed dates.

```
+-------------------------------------------------------------+
| Grid | Seasons | Weekdays          < March 2027 >   [Bulk]  |
| Room      1 Mon    2 Tue    3 Wed    4 Thu    5 Fri         |
| 101       1,100    1,100    1,100    1,100    1,320 min2    |
| 102       1,100    [hold]   [booked] closed   1,320         |
| Legend: D date price, S season, B base                      |
+-------------------------------------------------------------+
```

### Fields and parts

| Id | Label | Control | Needed | Start value | Rule | Errors |
| --- | --- | --- | --- | --- | --- | --- |
| room_type_id | Room type filter | List | N | all |   |   |
| room_ids | Rooms | Multi select in dialogs | Y | selected rows |   |   |
| from | From | Date | Y | selected cell |   |   |
| to | To | Date | Y | selected cell |   |   |
| weekdays | Days of week | 7 tick boxes | N | all |   |   |
| price_idr | Price | Money | N |   |   | VALIDATION_FAILED |
| min_nights | Minimum nights | Number | N |   |   |   |
| closed_to_arrival | No arrival | Three state: keep, on, off | N | keep |   |   |
| closed_to_departure | No departure | Three state | N | keep |   |   |
| stop_sell | Stop sale | Three state | N | keep |   |   |
| note | Note | Text | N |   |   |   |
| clear | Remove overrides | Tick boxes | N |   |   |   |
| name | Season name | Text | Y |   |   |   |
| start_date | First night | Date | Y |   |   |   |
| end_date | Last night | Date | Y |   |   |   |
| priority | Priority | Number | N | 10 |   |   |
| rates | Room prices | Table in season form | Y |   |   |   |
| days | Weekday table | 7 rows: change type, value, arrival allowed | Y | none, 0, yes |   |   |
| room_id | Room to close | Hidden, from the selected row. One request for each selected room | Y |   |   |   |
| block_type | Close reason | List: owner stay, repair, closed, staff use | Y | repair |   |   |
| from_year | Copy from year | List | Y |   |   | SEASON_EXISTS |
| to_year | Copy to year | List | Y |   |   |   |
| price_change_percent | Price change | Number | N | 0 |   |   |

### Actions

| Action | When allowed | Result | Request |
| --- | --- | --- | --- |
| Load grid | Page opens or month changes | 14 days on a phone, 31 on desktop | B56 |
| Apply bulk change | Dialog valid | Show "{n} nights changed" | B57 |
| Load seasons | Seasons tab | List | B58 |
| Save season | Form valid | Add or replace | B59 |
| Delete season | Confirm dialog | Remove | B60 |
| Copy year | Form valid | Copy seasons | B74 |
| Load weekday rules | Weekdays tab | Show 7 rows | B61 |
| Save weekday rules | Always | Save | B62 |
| Close dates | Empty cells selected | Block the room | B63 |
| Open dates | A block cell | Remove the block | B64 |
| Open booking | A booked or held cell | Go to S05 |   |

### States

| State | What the person sees |
| --- | --- |
| loading | Grid placeholder |
| no rooms | Link to S13 |
| taken | ROOM_TAKEN text with the first taken date |
| read only | No dialogs for read roles. Front desk can still close and open dates |

Cell text shows the source letter and limit words. Color is never the only sign.

Requirements: RAT-01, RAT-02, RAT-03, RAT-04, INV-10, INV-11, RAT-07

## S15 Rate plans and rules

Address: `/admin/plans`. Who: Owner, manager (others read). Rate plans, cancel and deposit rules, house rules.

```
+-------------------------------------------------------------+
| Rate plans | Cancel rules | House rules          [+ Add]    |
| Flexible      base price     rule FLEX    7 rooms   [Edit]  |
| Early bird    -10 %          rule STRICT  7 rooms   [Edit]  |
+-------------------------------------------------------------+
```

### Fields and parts

| Id | Label | Control | Needed | Start value | Rule | Errors |
| --- | --- | --- | --- | --- | --- | --- |
| code | Code | Text | Y |   |   | CODE_IN_USE |
| name | Name | Text | Y |   |   |   |
| policy_id | Cancel rule | List | Y | default rule |   |   |
| derivation_type | Price change | Radio: none, percent, amount | Y | none |   |   |
| derivation_value | Value | Number | N | 0 |   |   |
| min_nights | Minimum nights | Number | N |   |   |   |
| max_nights | Maximum nights | Number | N |   |   |   |
| advance_purchase_min_days | Book ahead days | Number | N |   |   |   |
| booking_from | Booking window from | Date | N |   |   |   |
| booking_until | Booking window until | Date | N |   |   |   |
| stay_from | Stay window from | Date | N |   |   |   |
| stay_until | Stay window until | Date | N |   |   |   |
| meals_included | Meals | List | N | none |   |   |
| is_public | Show online | Switch | N | on |   |   |
| room_ids | Rooms | Tick list | Y | all |   |   |
| preset | Template | List. Fills the steps | Y | flexible |   |   |
| windows | Refund steps | Rows: days before, percent | Y | from preset | Live example text under the rows |   |
| refund_basis | Percent of | Radio: paid, total | N | paid |   |   |
| deposit_percent | Deposit percent | Number | Y | 30 |   |   |
| balance_due_days | Balance days before arrival | Number | Y | 14 |   |   |
| description | Guest text | Text area | Y | made from the steps |   |   |
| is_default | Default rule | Switch | N | off |   |   |
| content | House rules | Text area | Y |   |   |   |
| content_id | Indonesian rules | Text area | N |   |   |   |
| version | Version | Hidden | Y |   |   | VERSION_CONFLICT |
| changes | Changed fields | From the form | Y |   |   |   |

### Actions

| Action | When allowed | Result | Request |
| --- | --- | --- | --- |
| Load plans | Page opens | List | B48 |
| Add plan | Form valid | Save | B49 |
| Save plan | Form valid | Change or stop | B50 |
| Load rules | Cancel rules tab | List | B51 |
| Add rule | Form valid | Save | B52 |
| Save rule | Form valid | "Old bookings keep the old rule." | B53 |
| Load house rules | House rules tab | Show text | B54 |
| Publish house rules | Confirm dialog | New version | B55 |

### States

| State | What the person sees |
| --- | --- |
| empty | "Add a cancel rule, then a rate plan." |
| read only | No buttons |

Requirements: RAT-05, RAT-06, RAT-15, HLD-19, GEN-09

## S16 Vouchers and extras

Address: `/admin/offers`. Who: Owner, manager, marketing (front desk reads). Voucher codes and extras.

```
+-------------------------------------------------------------+
| Vouchers | Extras                                 [+ Add]   |
| WELCOME10   10 %   12 of 100 used    until 30 Jun  [Edit]   |
+-------------------------------------------------------------+
```

### Fields and parts

| Id | Label | Control | Needed | Start value | Rule | Errors |
| --- | --- | --- | --- | --- | --- | --- |
| code | Code | Text, capitals | Y |   |   | CODE_IN_USE, VOUCHER_USED |
| discount_type | Type | Radio: percent, amount | Y | percent |   |   |
| discount_value | Value | Number | Y |   |   |   |
| min_nights | Minimum nights | Number | N |   |   |   |
| valid_from | Book from | Date | N |   |   |   |
| valid_until | Book until | Date | N |   |   |   |
| stay_from | Stay from | Date | N |   |   |   |
| stay_until | Stay until | Date | N |   |   |   |
| max_uses | Use limit | Number | N | no limit |   |   |
| room_ids | Rooms | Tick list | N | all |   |   |
| is_active | Active | Switch | N | on |   |   |
| name | Extra name | Text | Y |   |   |   |
| description | Extra text | Text area | N |   |   |   |
| pricing_mode | Charged | List: each stay, each night, each guest | Y | each stay |   |   |
| price_idr | Price | Money | Y |   |   |   |
| max_quantity | Most for one booking | Number | N | 10 |   |   |
| is_public | Show online | Switch | N | on |   |   |

### Actions

| Action | When allowed | Result | Request |
| --- | --- | --- | --- |
| Load vouchers | Page opens | List | B68 |
| Save voucher | Form valid | Add or change | B69 |
| Load extras | Extras tab | List | B65 |
| Save extra | Form valid | Add or change | B66 |

### States

| State | What the person sees |
| --- | --- |
| empty | "No vouchers yet." or "No extras yet." |
| read only | No buttons |

Requirements: RAT-16, RAT-18, HLD-17

## S29 Setup steps

Address: `/admin/setup`. Who: Owner, manager. Guide a new hotel to go live.

```
+-------------------------------------------------------------+
| Set up your hotel                              5 of 8 done  |
| [x] Hotel details                               [Open S30]  |
| [ ] Payment keys tested                         [Open S30]  |
|                                              [ Go live ]    |
+-------------------------------------------------------------+
```

### Fields and parts

| Id | Label | Control | Needed | Start value | Rule | Errors |
| --- | --- | --- | --- | --- | --- | --- |
| items | Steps | Checklist |   |   | Keys: hotel, tax, rooms, rates, rules, house_rules, payment_keys, owner_second_factor |   |

### Actions

| Action | When allowed | Result | Request |
| --- | --- | --- | --- |
| Load | Page opens | Show steps | B32 |
| Open a step | Always | Go to the screen |   |
| Go live | Owner and all done | Confirm dialog, then online booking opens | B33 |

### States

| State | What the person sees |
| --- | --- |
| not ready | Go live is off with the text "Finish the open steps." |
| live | "Your booking page is live." and its address |

Rule for each step: hotel = name, address, phone, email, times. tax = rates saved once. rooms = one active room with a photo. rates = each online room has a price above 0 and a public plan. rules = one cancel rule. house_rules = saved. payment_keys = test passed with production keys, or no rule asks a deposit. owner_second_factor = every owner has it.

Requirements: SUP-01, SUP-02

## S30 Settings

Address: `/admin/settings`. Who: Owner (manager reads hotel). Hotel, tax, money, payment, look, web address, data periods.

```
+-------------------------------------------------------------+
| Hotel | Tax and rounding | Payment | Look | Web | Data      |
| Service charge [10] %    Tax [10] %   ( ) added ( ) included|
| Example: room 1,000,000 gives total 1,210,000      [Save]   |
+-------------------------------------------------------------+
```

### Fields and parts

| Id | Label | Control | Needed | Start value | Rule | Errors |
| --- | --- | --- | --- | --- | --- | --- |
| version | Version | Hidden | Y |   |   | VERSION_CONFLICT |
| name | Hotel name | Text | N |   |   |   |
| hotel_code | Code of a new hotel | Text in the Add hotel form | Y |   | 2 to 8 capitals or digits | CODE_IN_USE |
| property_type | Property type | List | N | villa |   |   |
| address_line | Address | Text | N |   |   |   |
| city | City | Text | N |   |   |   |
| region | Province | Text | N |   |   |   |
| country_code | Country | List | N | ID |   |   |
| postal_code | Postcode | Text | N |   |   |   |
| latitude | Latitude | Number or map pin | N |   |   |   |
| longitude | Longitude | Number or map pin | N |   |   |   |
| whatsapp | WhatsApp | Phone | N |   |   |   |
| email | Hotel email | Email | N |   |   |   |
| check_in_time | Check-in time | Time | N | 15:00 |   |   |
| check_out_time | Check-out time | Time | N | 10:00 |   |   |
| tax_percent | Tax percent | Number | N | 10 |   |   |
| service_charge_percent | Service percent | Number | N | 10 |   |   |
| tax_mode | Prices | Radio: add tax on top, prices include tax | N | on top | Example sum under the fields |   |
| tax_compounds_on_service | Tax on service charge | Switch | N | on |   |   |
| rounding_step_idr | Round to | List | N | 1000 |   |   |
| rounding_mode | Rounding | List | N | nearest |   |   |
| free_child_max_age | Free child age up to | Number | N | 5 |   |   |
| adult_from_age | Adult from age | Number | N | 12 |   |   |
| infant_below_age | Infant below age | Number | N | 2 |   |   |
| currencies | Shown currencies | Tick list | N | none |   |   |
| fixed_rate | Fixed rate | Number for each currency | N | empty |   |   |
| environment | DOKU mode | Radio: test, live | Y | test | Test mode shows a yellow banner on all pages |   |
| client_id | DOKU client ID | Text | Y |   |   |   |
| secret_key | DOKU secret | Password. Shows only the last 4 after save | Y |   |   |   |
| code | Second factor code | 6 boxes | Y |   |   | CODE_WRONG |
| logo | Logo | File | N |   | PNG, 1 MB | FILE_TOO_LARGE, FILE_TYPE_NOT_ALLOWED |
| brand_color | Color | Color picker | N | #0F766E | Warns when text contrast is below 4.5 |   |
| font | Font | List | N | Inter |   |   |
| custom_domain | Own domain | Text with DNS steps | N |   |   | DOMAIN_IN_USE |
| reference_prefix | Booking number start | Text | N |   |   |   |
| email_reply_to | Reply address | Email | N | hotel email |   |   |
| analytics_id | Analytics ID | Text | N |   |   |   |
| privacy_notice | Privacy notice | Text area | N | standard text |   |   |
| id_photo_keep_days | Keep ID data days | Number | N | 30 |   |   |
| guest_data_keep_months | Keep guest data months | Number | N | 60 |   |   |
| widget_code | Website search bar | Read only text with Copy |   |   | The 2 lines for G20 |   |

### Actions

| Action | When allowed | Result | Request |
| --- | --- | --- | --- |
| Load hotel | Page opens | Fill Hotel tab | B30 |
| Add hotel | Owner | A short form, then the new hotel is chosen | B78 |
| Save hotel | Hotel tab changed | Save | B31 |
| Load settings | Page opens | Fill other tabs | B34 |
| Save settings | Tab changed | Save | B35 |
| Save keys | Keys and code typed | Save and clear the secret field | B36 |
| Test keys | Keys saved | Show the answer | B37 |
| Load rates | Look tab | Show exchange rates and age | B75 |
| Set fixed rate | Value changed | Save | B76 |

### States

| State | What the person sees |
| --- | --- |
| saved | Toast "Saved." |
| read only | Manager sees the Hotel tab without Save |
| test mode | Yellow banner |

Requirements: SET-02, SET-03, SET-04, SET-05, SUP-03, RAT-19, RAT-10, PRV-01, PRV-04, GSS-13, SRC-23

## S31 Staff

Address: `/admin/staff`. Who: Owner. Invite, change and remove staff.

```
+-------------------------------------------------------------+
| Name     Email             Role        Last sign in  [Edit] |
|                                             [+ Invite]      |
+-------------------------------------------------------------+
```

### Fields and parts

| Id | Label | Control | Needed | Start value | Rule | Errors |
| --- | --- | --- | --- | --- | --- | --- |
| name | Name | Text | Y |   |   |   |
| email | Email | Email | Y |   |   | EMAIL_IN_USE |
| role | Role | List with a short line on each role | Y | front desk |   | LAST_OWNER |
| hotel_ids | Hotels | Tick list | N | all |   |   |
| room_ids | Rooms | Tick list | N | all |   |   |
| is_active | Active | Switch | N | on |   | LAST_OWNER |
| reset_second_factor | Reset second factor | Button with confirm | N |   |   |   |

### Actions

| Action | When allowed | Result | Request |
| --- | --- | --- | --- |
| Load | Page opens | List | B70 |
| Invite | Form valid | Send invite | B71 |
| Save | Form valid | Change | B72 |

### States

| State | What the person sees |
| --- | --- |
| only you | "Invite your team." |
| invite not used | Row shows "Invited" and Send again, which calls Invite |

Requirements: SAF-05, SAF-06, SAF-07

## S33 Refunds

Address: `/admin/refunds`. Who: Owner, manager, accountant. Approve and record refunds.

```
+-------------------------------------------------------------+
| Waiting | Approved | Done | Rejected                        |
| EXV-00001  Ana E.  paid 798,600  rule 100 %  798,600        |
|                               [Approve] [Reject]            |
+-------------------------------------------------------------+
```

### Fields and parts

| Id | Label | Control | Needed | Start value | Rule | Errors |
| --- | --- | --- | --- | --- | --- | --- |
| status | Tab | Tabs | N | pending |   |   |
| amount_idr | Amount | Money | Y | calculated |   | REFUND_TOO_LARGE |
| note | Note | Text, needed when the amount changes | N |   |   | VALIDATION_FAILED |
| reference_note | Bank reference | Text | Y |   |   |   |
| paid_on | Paid on | Date | Y | today |   |   |
| reason | Reject reason | Text | Y |   |   |   |

### Actions

| Action | When allowed | Result | Request |
| --- | --- | --- | --- |
| Load | Page opens | List | B25 |
| Approve | pending | Confirm dialog with the amount | B26 |
| Mark as paid | approved | Save reference and tell the guest | B27 |
| Reject | pending, owner or manager | Confirm dialog | B28 |

### States

| State | What the person sees |
| --- | --- |
| empty | "No refunds waiting." |
| state changed | STATE_NOT_ALLOWED text and reload |

The system records the refund. A person sends the money from the hotel bank.

Requirements: BIL-10, BIL-11, HLD-29
