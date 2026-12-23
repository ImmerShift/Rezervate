# Flows and states

## 3.1 Booking states

```mermaid
stateDiagram-v2
  [*] --> hold: guest selects Pay
  [*] --> confirmed: pay at hotel
  hold --> confirmed: payment received
  hold --> expired: hold time ends
  hold --> cancelled: guest or staff cancel before payment
  expired --> confirmed: late payment, rooms free
  expired --> paid_needs_rebooking: late payment, room taken
  paid_needs_rebooking --> confirmed: staff give a free room
  paid_needs_rebooking --> cancelled: staff refund
  confirmed --> cancelled: staff cancel
  confirmed --> checked_in: Volume 2
```

| From | Event | To | Data changes in one transaction |
| --- | --- | --- | --- |
| none | Hold | hold | Insert reservations, reservation_items, reservation_addons, payment_schedules, unit_nights (kind hold). Voucher uses_count plus 1 |
| none | Pay at hotel | confirmed | The same inserts with kind confirmed, plus bill lines. confirmed_at = now |
| hold | Payment matches | confirmed | unit_nights kind confirmed. Bill lines, receipt number, schedule paid |
| hold | Time ends | expired | Delete the booking's unit_nights. Voucher uses_count minus 1. Open payments become expired |
| hold | Cancel | cancelled | As for expired, with cancelled_at and cancel_reason |
| expired | Late payment, all rooms free | confirmed | Insert unit_nights again, voucher uses_count plus 1 unless it is at its limit, then as payment matches |
| expired | Late payment, a night taken | paid_needs_rebooking | Payment bill line and receipt only. Staff alert paid_needs_rebooking. Email M08 |
| paid_needs_rebooking | Staff assign a free room | confirmed | New unit_nights, room lines updated, bill charge lines |
| paid_needs_rebooking | Staff refund | cancelled | Refund row, status pending |
| confirmed | Staff cancel | cancelled | Delete unit_nights of dates from today on. Refund row when the amount is above 0. Bill lines that reverse unpaid charges |

No other change is allowed. A forbidden change returns STATE_NOT_ALLOWED.

## 3.2 Other states

| Item | States | Rules |
| --- | --- | --- |
| reservations.payment_status | unpaid, deposit_paid, paid_in_full, refund_pending, refunded | Set by the system from the bill: paid = 0 is unpaid. 0 < paid < total is deposit_paid. paid >= total is paid_in_full. An open refund is refund_pending. All approved refunds processed is refunded |
| payments.status | pending, paid, expired, failed, superseded | pending to paid, expired, failed or superseded. A late paid message may move expired, superseded or failed to paid |
| payment_schedules.status | pending, paid, cancelled, waived | pending to paid, cancelled or waived |
| refunds.status | pending, approved, processed, rejected | pending to approved or rejected. approved to processed |
| booking_requests.status | open, done, declined | open to done or declined |

## 3.3 Flow: search to payment

```mermaid
sequenceDiagram
  participant G as Guest
  participant W as Web
  participant A as API
  participant D as Database
  participant K as DOKU
  G->>W: dates and guests
  W->>A: A02 search
  A->>D: read rooms, rates, room nights
  A-->>W: offers with totals
  G->>W: choose rooms, give details
  W->>A: A04 quote
  A-->>W: price lines and payment parts
  G->>W: Accept and pay
  W->>A: A05 hold (Idempotency-Key)
  A->>D: transaction: lock voucher, insert hold and room nights
  A->>K: create payment link (no transaction open)
  A-->>W: booking number, payment URL, hold end
  W->>K: guest pays
  K->>A: H01 payment message
  A->>D: transaction: confirm, bill, receipt
  W->>A: A06 status, every 3 seconds
  A-->>W: confirmed
```

### Steps of the hold (A05)

1. Check the bot token, the rate limit and the Idempotency-Key.
2. Validate every field. Return all field errors together.
3. Find the guest by email and phone. If marked do_not_book, return BOOKING_NOT_ALLOWED.
4. Begin a transaction. Take an advisory lock on (business, lower(email)).
5. Count unpaid web holds for the email with hold_expires_at > now. If 2 or more, return TOO_MANY_HOLDS.
6. Delete ended hold rows for the wanted rooms and dates. Set their bookings to expired.
7. Lock the voucher row for update, if a code is given.
8. Calculate the price with rules C-2 to C-8. If the total differs from expected_total_idr, roll back and return PRICE_CHANGED with the new quote.
9. Choose rooms with rule C-9.
10. Insert the guest or update name, phone and country. Never change marketing consent from true to false here.
11. Insert the booking, room lines, extras, payment parts and room nights. Give the next booking number.
12. If a room night already exists (unique violation), for pooled types try the next room. If none, roll back and return ROOM_TAKEN.
13. Commit.
14. For pay at hotel: send M01 and return the confirmed booking.
15. Else call DOKU outside any transaction, with a 10 second limit. Save the payment row. If DOKU fails, keep the hold and return PAYMENT_PROVIDER_DOWN with the booking token, so the guest can retry with A07.

### What can go wrong

| Failure | System does | Guest sees |
| --- | --- | --- |
| Room taken between quote and hold | Roll back | ROOM_TAKEN and other free rooms (G02) |
| Price changed | Roll back | New price and "Accept new price" |
| Voucher used up in the same second | Roll back | VOUCHER_INVALID |
| DOKU does not answer | Keep the hold | "We cannot open the payment page" and Try again |
| Guest closes the tab | Hold ends after 45 minutes | M02 has the link to finish payment |
| Server stops after step 13 | The hold exists. The same Idempotency-Key returns it and creates the missing payment link | The same result as a normal reply |
| Payment message never arrives | The job J02 asks DOKU for the status 5 minutes after the link ends | Confirmed or expired |

## 3.4 Flow: payment message

1. Find the business from the token in the address. Unknown token: 404.
2. Check the signature on the raw body and the time (at most 300 seconds old or ahead). Fail: 401 and no change.
3. Find the payment by invoice number. Unknown: answer 200, write an activity log entry, alert.
4. Begin a transaction. Lock the booking row for update.
5. If the payment is already paid, answer 200 and change nothing.
6. If the status is not SUCCESS, set the payment to failed or expired and keep the hold.
7. If the amount differs from the payment row, do not mark it paid. Log it and send M09.
8. Else follow the table in 3.1 for the booking state. For cancelled or no_show: record the money, add a pending refund and keep the booking closed.
9. Commit. Then queue M01 or M08 and the cache version change.
10. Answer 200 within 5 seconds. On a database error answer 500, so DOKU sends it again.

## 3.5 Flow: cancel

1. Guest opens the booking (G09) and selects "Ask to cancel or change".
2. A09 returns the refund amount by rule C-11.
3. The guest gives a reason and confirms. A10 stores a request. The booking does not change. An unpaid hold is cancelled at once instead.
4. Staff get M07 and see the request on S04 and S05.
5. Staff select "Cancel booking" (B12). The system calculates the refund again from the cancel date of the guest's request.
6. The booking becomes cancelled. Rooms are free. A pending refund appears on S33. The guest gets M04.
7. An owner, manager or accountant approves the refund (B26), pays it outside the system, then records the bank reference (B27). The guest gets M05.

A hold that is not paid can be cancelled by the guest at once, with no request.

## 3.6 Flow: see past bookings

1. The guest signs in on G15 with email and one-time code, or with Google.
2. A verified email shows all bookings of that business with the same email.
3. A booking made with another email is added only after the guest proves that email with a code.

## 3.7 Flow: online check-in

1. The guest opens G10 from the private link. It opens only for confirmed bookings, from 30 days before arrival.
2. The guest fills each adult guest's identity data, accepts the house rules and signs.
3. A11 stores the data and encrypts the ID numbers. A job makes the registration card PDF.
4. Staff see "Check-in done" on S05.

## 3.8 Flow: a new hotel starts selling

1. The owner signs in and sets a second sign-in step (S01).
2. S29 lists the steps: hotel details, room types, rooms, photos, cancel rule, rate plan, prices, house rules, tax, DOKU keys, test payment, web address.
3. Each step links to its screen and shows done or not done.
4. "Go live" runs the checks of B33. When all pass, the booking pages accept bookings.
5. Before go live, the pages show "Online booking opens soon" to the public and work for signed-in staff as a preview.
