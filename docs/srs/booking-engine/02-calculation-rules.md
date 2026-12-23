# Calculation rules

Every price, payment and refund in the booking engine comes from these rules. Web pages, chat and staff screens call the same code in `packages/domain`. A web page never calculates money.

## C-1 Numbers, dates and rounding

| Rule | Definition |
| --- | --- |
| C-1.1 | Money is a whole number of rupiah in a 64-bit integer. No floating point number is used at any step |
| C-1.2 | round(x) means round half up to 1 rupiah. 2.5 gives 3. For negative values, round the size and keep the sign |
| C-1.3 | A stay is from check_in up to and not including check_out. nights = check_out minus check_in in days |
| C-1.4 | "today" is the calendar date now in the hotel time zone (properties, then accounts.timezone). It is not the night closing date |
| C-1.5 | Night price rounding uses accounts.rounding_step_idr (default 1,000) and rounding_mode: nearest (half up), up, down or none |
| C-1.6 | Only night prices are rounded to the step. Service charge, tax, discount and deposit use round(x) |

## C-2 Price of one night

Inputs for one room, one rate plan and one night date d. Apply the steps in order.

| Step | Value | Source |
| --- | --- | --- |
| 1 | r0 = override price for d, if set | date_overrides.nightly_rate_idr |
| 1 | else price of the covering season with the highest priority, then the highest id, that has a price for this room | seasons, season_rates |
| 1 | else base price of the room | units.base_rate_idr |
| 2 | r1 = r0 changed by the weekday rule of d: percent adds round(r0 x value / 100), fixed_idr adds value | weekday_rules |
| 3 | r2 = r1 changed by the rate plan in the same way | rate_plans.derivation_type and derivation_value |
| 4 | r3 = r2, not below 0, rounded to the step | accounts |
| 5 | night price = r3, not below floor_rate_idr and not above ceiling_rate_idr, when set | units |

A season covers d when start_date <= d <= end_date. Weekday is 1 for Monday to 7 for Sunday. A season row without a price for this room is skipped.

### Worked example E-1

Base 1,000,000. Saturday rule +10 percent. Rate plan "Breakfast" +250,000. Rounding 1,000 nearest.

| Case | r0 | r1 | r2 | Night price |
| --- | --- | --- | --- | --- |
| Thursday, no season | 1,000,000 | 1,000,000 | 1,250,000 | 1,250,000 |
| Saturday, no season | 1,000,000 | 1,100,000 | 1,350,000 | 1,350,000 |
| Saturday in high season 1,400,000 | 1,400,000 | 1,540,000 | 1,790,000 | 1,790,000 |
| Saturday with override 999,500 | 999,500 | 1,099,450 | 1,349,450 | 1,349,000 |
| Saturday, high season, ceiling 1,700,000 | 1,400,000 | 1,540,000 | 1,790,000 | 1,700,000 |

## C-3 Can the stay be sold

Check in this order. Stop at the first failure and return its reason code. A room and rate plan pair that fails is not offered.

| Order | Condition to sell | Reason code if false |
| --- | --- | --- |
| 1 | check_in >= today and check_in <= today + 540 days | DATE_OUT_OF_RANGE |
| 2 | 1 <= nights <= 90 | STAY_TOO_LONG |
| 3 | Room, room type and hotel are active, and the room is bookable online | NOT_SOLD_ONLINE |
| 4 | Rate plan is active, public, linked to the room, and today is within display_from and display_until | PLAN_NOT_AVAILABLE |
| 5 | today is within booking_from and booking_until | PLAN_NOT_AVAILABLE |
| 6 | Every night is within stay_from and stay_until | PLAN_NOT_AVAILABLE |
| 7 | check_in minus today >= advance_purchase_min_days | BOOK_EARLIER |
| 8 | No night has stop_sell | CLOSED_DATES |
| 9 | check_in date is not closed_to_arrival and its weekday has arrival_allowed | NO_ARRIVAL |
| 10 | check_out date is not closed_to_departure | NO_DEPARTURE |
| 11 | nights >= the largest of: rate plan min_nights, arrival date minimum | MIN_NIGHTS |
| 12 | nights <= rate plan max_nights, when set | MAX_NIGHTS |
| 13 | Every night is free (rule C-9) | NO_ROOMS |

The arrival date minimum is the first value found: date_overrides.min_nights for check_in, then season_rates.min_nights of the season that priced check_in, then units.default_min_nights.

When rule 11 fails only because of the rate plan, and the missing nights are 7 or fewer, the search returns the plan as a "stay longer" offer with the number of missing nights.

## C-4 Guests per room

Inputs: adults A, child ages, K chosen rooms in cart order, free age limit F (accounts.settings.free_child_max_age, default 5).

1. A child is free when age < F. Other children are counted children.
2. Fail with TOO_FEW_ADULTS when A < K.
3. Fail with TOO_MANY_GUESTS when A plus counted children is more than the sum of max_guests.
4. Put 1 adult in each room.
5. Order the guests who are left: adults first, then counted children from oldest to youngest.
6. Place each in the first room, in cart order, that holds fewer than guests_included.
7. When all rooms hold guests_included, place each in the first room that holds fewer than max_guests.
8. Put all free children on room 1. They do not count toward guests_included or max_guests.
9. Extra guests of a room = the larger of 0 and (guests placed, not counting free children) minus guests_included.

### Worked example E-2

2 rooms, each includes 2 guests and holds 3. Guests: 3 adults and children aged 12, 8 and 3. F = 5.

| Room | Guests placed | Extra guests |
| --- | --- | --- |
| 1 | adult, adult, child aged 8, plus the free child aged 3 | 1 |
| 2 | adult, child aged 12 | 0 |

Placement order: one adult in room 1 and one in room 2. The third adult goes to room 1 (below 2). The child aged 12 goes to room 2 (room 1 now holds 2). Both rooms now hold 2, so the child aged 8 goes to room 1 as an extra guest.

## C-5 Booking total

| Step | Amount |
| --- | --- |
| 1 | accommodation = sum of night prices of all rooms |
| 2 | extra guest fee = for each room, extra guests x extra_guest_fee_idr x nights |
| 3 | cleaning = sum of cleaning_fee_idr, once for each room |
| 4 | subtotal = accommodation + extra guest fee + cleaning |
| 5 | discount from the voucher, on the subtotal only (C-6) |
| 6 | extras = sum of price x quantity x factor. factor is 1 for per_stay, nights for per_night, and number of guests for per_guest (adults plus counted children) |
| 7 | base = subtotal minus discount plus extras |
| 8 | service charge and tax from base (C-7) |

## C-6 Voucher

A code works only when all are true: it exists for this business (compared without letter case), is active, today is within valid_from and valid_until, every night is within stay_from and stay_until, nights >= min_nights, uses_count < max_uses when set, and every room in the cart is in applicable_unit_ids when set. Otherwise return VOUCHER_INVALID with the price without the code.

percent: discount = round(subtotal x value / 100). The value is at most 80. fixed_idr: discount = value. The discount is never more than the subtotal. One code for each booking.

For each room line, the discount is split in proportion to the room subtotal (accommodation + extra guest fee + cleaning). The last room takes the rounding rest.

## C-7 Service charge and tax

S = service_charge_percent, T = tax_percent.

| tax_mode | compounds | Service charge | Tax | Total |
| --- | --- | --- | --- | --- |
| added | yes | round(base x S) | round((base + service) x T) | base + service + tax |
| added | no | round(base x S) | round(base x T) | base + service + tax |
| included | yes | round(net x S), net = round(base / ((1+S)(1+T))) | base minus net minus service | base |
| included | no | round(net x S), net = round(base / (1+S+T)) | base minus net minus service | base |

### Worked example E-3

One room, Friday and Saturday at 1,100,000 each, extra guest 1 x 150,000 x 2 nights, cleaning 200,000, voucher 10 percent, airport pickup 350,000 per stay. S = 10 percent, T = 10 percent.

| Mode | Subtotal | Discount | Base | Service | Tax | Total |
| --- | --- | --- | --- | --- | --- | --- |
| added, compounds | 2,700,000 | 270,000 | 2,780,000 | 278,000 | 305,800 | 3,363,800 |
| added, not compounding | 2,700,000 | 270,000 | 2,780,000 | 278,000 | 278,000 | 3,336,000 |
| included, compounds | 2,700,000 | 270,000 | 2,780,000 | 229,752 | 252,727 | 2,780,000 |
| included, not compounding | 2,700,000 | 270,000 | 2,780,000 | 231,667 | 231,666 | 2,780,000 |

## C-8 Payment parts

deposit_percent and balance_due_days come from the cancel rule (policies) of the chosen rate plan.

| Condition | Parts |
| --- | --- |
| deposit_percent = 0 and guest does not choose to pay all | One part "Pay at hotel", the total, due on check_in. No online payment |
| Guest chooses to pay all, or deposit_percent = 100, or check_in minus balance_due_days <= today | One part "Full payment", the total, due today |
| Otherwise | "Deposit" = round(total x percent), due today. "Balance" = total minus deposit, due check_in minus balance_due_days |

All rooms in one booking must use the same cancel rule. A cart with two different rules returns POLICY_MISMATCH. The stage 1 product makes 1 or 2 parts. The database allows 3 for later use.

### Worked example E-4

Total 2,662,000, deposit 30 percent, balance 14 days before arrival, today 1 Feb 2027.

| Case | Parts |
| --- | --- |
| Arrival 20 Mar 2027 | Deposit 798,600 due 01 Feb 2027; Balance 1,863,400 due 06 Mar 2027 |
| Arrival 10 Feb 2027 | Full payment 2,662,000 due 01 Feb 2027 |
| Arrival 20 Mar, guest pays all | Full payment 2,662,000 due 01 Feb 2027 |
| Arrival 20 Mar, rule with 0 percent | Pay at hotel 2,662,000 due 20 Mar 2027 |

## C-9 Is a room free

A night of a room is taken when unit_nights has a row for it that is not an ended hold (kind is not hold, or hold_expires_at > now).

For a single room: every night of the stay must be free.

For a room type with many rooms (pooled), find one room for the whole stay:

1. Take the active, online rooms of the type, ordered by room number then id.
2. If a room is free for every night, choose the first one.
3. Else, for each room in the same order: list the bookings on it that block the stay. Skip the room if any blocker is a block, or has a confirmed room number (room_assigned_at is set).
4. For each movable blocker, find the first other room that is free for all nights of that blocker. A room already used as a target must also be free of earlier moves.
5. If every blocker has a new room, move them and choose this room. Else try the next room.
6. If no room works, the type is full. Moves are one step only. A moved booking never causes another move.

The number of rooms left shown to guests is the number of times steps 1 to 6 succeed in a row, on a copy of the data, up to 4. Show "Only n rooms left" when n is 1, 2 or 3.

## C-10 Time limits

| Item | Value |
| --- | --- |
| Web hold | 45 minutes from creation |
| DOKU payment link | The smaller of 30 minutes and the time left on the hold. Not created when less than 2 minutes are left |
| Payment link for a balance | 24 hours |
| Payment retry | Up to 5 links for one part, numbered -R2 to -R5 |
| Unpaid web holds for one email | 2 at the same time |
| Search result cache | 20 seconds, dropped at once on any change |

## C-11 Refund on cancel

Use the rule copy saved with the booking (policy_snapshot), never the current rule. windows is a list of {days_before, refund_percent}.

1. days_left = check_in minus today, in days.
2. Sort windows by days_before, largest first. Take the first window where days_left >= days_before. If none, percent = 0.
3. percent_of_paid: amount = round(net paid x percent). percent_of_total: amount = round(total x percent).
4. amount is at least 0 and at most net paid (payments minus refunds).
5. "Free cancellation until" is check_in minus days_before of the 100 percent window, at 23:59 hotel time. No 100 percent window, or a date in the past, means no free cancel text.

### Worked example E-5

Total 2,662,000, paid 798,600. Windows: 14 days 100 percent, 7 days 50 percent, 0 days 0 percent. Arrival 20 Mar 2027.

| Cancel on | days_left | Percent | Of paid | Of total |
| --- | --- | --- | --- | --- |
| 06 Mar | 14 | 100% | 798,600 | 798,600 |
| 07 Mar | 13 | 50% | 399,300 | 798,600 |
| 13 Mar | 7 | 50% | 399,300 | 798,600 |
| 14 Mar | 6 | 0% | 0 | 0 |

## C-12 Other money display

Shown amount in currency X = rupiah amount x rate, where rate = manual_override_rate or else rate for IDR to X. Show 0 decimals for JPY, KRW and VND and 2 for others. Always add "Approx." and "Charged in IDR (Rp n)". If no rate exists or fetched_at is older than 7 days, show rupiah only.
