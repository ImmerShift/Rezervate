# 10 Messages and error texts

Volume 1 sends email only. Texts are in English. Words in braces are filled by the system.

## 10.1 Emails

### M01 booking_confirmed

To: Guest. When: Booking becomes confirmed.

Subject: Booking confirmed: {reference} at {hotel_name}

```
Hello {guest_name},
Your booking is confirmed.
Booking number: {reference}
Arrive: {check_in}, from {check_in_time}
Leave: {check_out}, until {check_out_time}
Rooms: {rooms}
Total: {total}
Paid: {paid}
Still to pay: {due} {due_date_line}
Cancel rule: {cancel_rule}
See your booking: {booking_link}
{hotel_name}, {hotel_address}, {hotel_whatsapp}
```

### M02 hold_payment_link

To: Guest. When: Hold made and payment not done after 3 minutes, or staff send it.

Subject: Finish your booking at {hotel_name}

```
Hello {guest_name},
We hold your room until {hold_until}.
Amount to pay now: {pay_now}
Pay here: {booking_link}
```

### M03 payment_received

To: Guest. When: A later payment is paid.

Subject: Payment received for {reference}

```
Hello {guest_name},
We received {amount}.
Receipt number: {receipt_number}
Still to pay: {due}
See your booking: {booking_link}
```

### M04 booking_cancelled

To: Guest and hotel. When: Staff cancel, or guest cancels a hold.

Subject: Booking {reference} is cancelled

```
Hello {guest_name},
Booking {reference} for {check_in} to {check_out} is cancelled.
Refund due: {refund}
We send a second message when the refund is paid.
```

### M05 refund_paid

To: Guest. When: B27.

Subject: Refund sent for {reference}

```
Hello {guest_name},
We sent {amount} on {paid_on}.
Bank reference: {reference_note}
Your bank can take some days to show it.
```

### M06 request_answer

To: Guest. When: B20.

Subject: Your request for {reference}

```
Hello {guest_name},
{reply}
See your booking: {booking_link}
```

### M07 staff_guest_request

To: Owner, manager, front desk. When: A10.

Subject: {guest_name} asks to {request_type}: {reference}

```
Message: {message}
Stay: {check_in} to {check_out}
Refund today would be {refund}.
Open: {staff_link}
```

### M08 staff_needs_rebooking

To: Owner, manager. When: Paid booking lost its room.

Subject: URGENT: paid booking needs a room: {reference}

```
{guest_name} paid {amount} after the hold ended. The room is taken.
Open and choose another room or refund: {staff_link}
```

### M09 staff_amount_mismatch

To: Owner, manager, accountant. When: Paid amount differs.

Subject: Payment does not match: {reference}

```
Expected {expected}. Received {received}.
The booking is not confirmed. Open: {staff_link}
```

### M10 guest_code

To: Guest. When: A12.

Subject: Your code: {code}

```
Your sign-in code is {code}. It works for 10 minutes. If you did not ask for it, ignore this message.
```

### M11 staff_code

To: Staff. When: B02.

Subject: Your code: {code}

```
Your sign-in code is {code}. It works for 10 minutes.
```

### M12 staff_password_reset

To: Staff. When: B05.

Subject: Set a new password

```
Set a new password here: {reset_link}
The link works for 60 minutes. If you did not ask for it, ignore this message.
```

### M13 staff_keys_changed

To: All owners. When: B36.

Subject: Payment keys changed

```
{user_name} changed the payment keys on {time}. If this is wrong, sign in and change them again, then change your password.
```

### M14 staff_invite

To: New staff. When: B71.

Subject: You are invited to {business_name}

```
{inviter_name} added you as {role}.
Set your password: {reset_link}
The link works for 72 hours.
```

### M15 balance_reminder

To: Guest. When: J03.

Subject: Payment due {due_date} for {reference}

```
Hello {guest_name},
{amount} is due on {due_date}.
Pay here: {booking_link}
```

### M16 checkin_invite

To: Guest. When: J10 or staff send it.

Subject: Check in online for {hotel_name}

```
Hello {guest_name},
You arrive on {check_in}. Fill in your details now to save time at the desk: {checkin_link}
```

### M17 staff_new_booking

To: Owner, manager, front desk. When: Booking becomes confirmed.

Subject: New booking {reference}: {check_in}, {nights} nights

```
{guest_name}, {rooms}
Total {total}, paid {paid}.
Open: {staff_link}
```

## 10.2 Error codes

| Code | HTTP | Text shown | When |
| --- | --- | --- | --- |
| VALIDATION_FAILED | 422 | Check the marked fields. | A field breaks its rule, or an unknown field is sent. fields lists each one |
| NOT_FOUND | 404 | We could not find that. | No record for this business, or not visible to this role |
| UNAUTHENTICATED | 401 | Please sign in. | No session, or it ended |
| FORBIDDEN | 403 | Your role cannot do this. | Signed in but the role or hotel limit refuses |
| CSRF_FAILED | 403 | Please reload the page and try again. | Missing or wrong X-CSRF-Token |
| RATE_LIMITED | 429 | Too many tries. Wait a minute. | Above the limit of the endpoint. Retry-After is set |
| INTERNAL_ERROR | 500 | Something went wrong on our side. Please try again. | Any fault not listed. request_id is shown |
| VERSION_CONFLICT | 409 | Someone else changed this. Reload and try again. | version differs from the stored one |
| IDEMPOTENCY_CONFLICT | 409 | This request was already sent with different data. | Same Idempotency-Key, different body, or the first is still running |
| DATE_OUT_OF_RANGE | 422 | Choose dates from today up to 18 months ahead. | check_in in the past, more than 540 days ahead, or check_out not after check_in |
| STAY_TOO_LONG | 422 | Online booking takes up to 90 nights. Contact us for longer. | More than 90 nights |
| NOT_SOLD_ONLINE | 409 | This room is not sold online. | Room or type inactive or not bookable online |
| PLAN_NOT_AVAILABLE | 409 | This rate is not available for these dates. | Plan inactive, not public, not linked, or outside booking or stay window |
| BOOK_EARLIER | 409 | This rate needs booking at least {days} days ahead. | Advance purchase rule |
| CLOSED_DATES | 409 | Some of these nights are closed. | stop_sell on a night |
| NO_ARRIVAL | 409 | You cannot arrive on {date}. | closed_to_arrival or weekday arrival not allowed |
| NO_DEPARTURE | 409 | You cannot leave on {date}. | closed_to_departure |
| MIN_NIGHTS | 409 | Stay at least {nights} nights for these dates. | Below the minimum |
| MAX_NIGHTS | 409 | This rate allows at most {nights} nights. | Above the plan maximum |
| NO_ROOMS | 409 | No room is free for all of these nights. | Rule C-9 finds no room |
| TOO_FEW_ADULTS | 422 | Each room needs at least one adult. | adults below the number of rooms |
| TOO_MANY_GUESTS | 409 | These rooms cannot take that many guests. Add a room. | Rule C-4 cannot place all guests |
| POLICY_MISMATCH | 409 | These rates have different cancel rules. Book them separately. | Decision V1-03 |
| EXTRA_INVALID | 422 | One of the extras is not available. | Inactive, not public, or quantity above max |
| VOUCHER_INVALID | 409 | This voucher does not work for this stay. | Rule C-6 refuses it |
| PRICE_CHANGED | 409 | The price changed. Check the new total. | expected_total_idr differs. details.quote holds the new quote |
| ROOM_TAKEN | 409 | Another guest just took this room. | A night row already exists |
| BOOKING_NOT_ALLOWED | 409 | We cannot take this booking online. Please contact the hotel. | Guest marked do not book |
| TOO_MANY_HOLDS | 429 | You already have 2 unpaid bookings. Pay or cancel one. | Hold limit |
| BOT_CHECK_FAILED | 403 | The security check failed. Please try again. | Turnstile refuses |
| PAYMENT_PROVIDER_DOWN | 502 | The payment page is not available now. Your room is held. Try again. | DOKU error or timeout |
| HOLD_ENDED | 409 | The hold ended. Please book again. | Retry after hold_expires_at, or under 2 minutes left |
| PAYMENT_NOT_DUE | 409 | There is nothing to pay. | No open payment part |
| LINK_INVALID | 404 | This link no longer works. Ask the hotel for a new one. | Wrong, reset or older than 90 days after check-out |
| STATE_NOT_ALLOWED | 409 | This cannot be done for a booking in this state. | The state table refuses the change |
| CHECKIN_NOT_OPEN | 409 | Online check-in is not open for this booking. | Not confirmed, earlier than 30 days before, or after check_out |
| SIGNATURE_EMPTY | 422 | Please sign in the box. | Signature image has no strokes |
| FILE_TOO_LARGE | 413 | The file is too large. The limit is {limit}. | Above the size limit |
| FILE_TYPE_NOT_ALLOWED | 415 | This file type is not allowed. | Content is not an allowed image type |
| IMAGE_TOO_SMALL | 422 | The photo must be at least 1600 pixels wide. | Photo upload |
| TOO_MANY_PHOTOS | 409 | 30 photos is the limit. Remove one first. | Photo upload |
| CODE_WRONG | 401 | That code is not right. | Sign in or second factor code |
| CODE_EXPIRED | 401 | That code has ended. Ask for a new one. | Older than 10 minutes |
| TOO_MANY_ATTEMPTS | 429 | Too many tries. Wait 15 minutes or ask for a new code. | 5 wrong tries |
| LOGIN_FAILED | 401 | The email or password is not right. | Sign in |
| PASSWORD_WEAK | 422 | Use at least 12 characters that are not a common password. | New password |
| AMOUNT_TOO_LARGE | 422 | The amount is more than the balance. | Manual payment |
| REFUND_TOO_LARGE | 422 | The refund cannot be more than the guest paid. | Cancel or approve |
| CODE_IN_USE | 409 | This code is already used. | Duplicate code |
| TYPE_IN_USE | 409 | This room type has future bookings. | Change of mode or switch off |
| ROOM_IN_USE | 409 | This room is booked or blocked from {date}. | Switch off |
| UNIQUE_TYPE_HAS_ROOM | 409 | A single room type can hold one room. | Second room for a unique type |
| DOMAIN_IN_USE | 409 | Another business uses this address. | Custom domain |
| EMAIL_IN_USE | 409 | A staff member has this email. | Invite |
| LAST_OWNER | 409 | The business needs one active owner. | Change or switch off |
| SETUP_INCOMPLETE | 409 | Finish the setup list first. | Go live |
| VOUCHER_USED | 409 | A used voucher keeps its code and discount. | Change after first use |
| SEASON_EXISTS | 409 | That year already has these seasons. | Copy seasons |
