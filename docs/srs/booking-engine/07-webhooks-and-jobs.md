# 07 Payment messages and background jobs

## 07.1 Payment provider calls

The system makes two calls to DOKU. It makes them outside database transactions, with a 10 second limit.

| ID | Call | When | Sends | Keeps from the reply |
| --- | --- | --- | --- | --- |
| P01 | Create a checkout page | A05, A07 | Invoice number, amount in rupiah, link life in minutes, guest name, email, phone, return address `/booking/{token}/result`, notify address of this business | Page address, end time |
| P02 | Ask the status of one invoice | Job J02, B37 | Invoice number | Status, amount, DOKU transaction number |

Each call uses the business's own keys and its `doku_environment`. Request signing follows the DOKU document for the chosen product. The builder must check the current DOKU document and record its version in `packages/integrations/doku/README.md`. This volume does not fix DOKU field names.

## H01 POST /api/v1/webhooks/doku/{business_token}

`business_token` is 32 random bytes made for each business. It selects the business before any database row is read. It is HMAC-SHA256 of "webhook" and the business with LINK_SIGNING_KEY, so the system can build the address again. Its SHA-256 is kept in `access_tokens`.

| Step | Check | Reply when it fails |
| --- | --- | --- |
| 1 | The token matches one business | 404 |
| 2 | The body is at most 64 KB | 413 |
| 3 | Required signature headers exist | 401 |
| 4 | The signature over the raw body matches | 401, write a security log line |
| 5 | The request time is within 300 seconds of now | 401 |
| 6 | The body is valid and has invoice number, amount and status | 400 |
| 7 | A payment with this invoice number exists for this business | 200, create alert kind `unknown_payment` |

After step 7:

| Message status | Payment state now | Action |
| --- | --- | --- |
| Success | pending, superseded, expired or failed | Run "mark paid" (below) |
| Success | paid | Do nothing |
| Failed or expired | pending | Set failed or expired |
| Failed or expired | any other | Do nothing |

The reply is `200` with `{"ok":true}` within 5 seconds. A server fault gives `500`, so DOKU sends the message again.

### Mark paid (one database transaction)

H01, J02 and B13 use this same code.

1. Lock the payment row, then the booking row.
2. If the payment is already paid, stop.
3. If the amount differs from the payment amount: keep the payment pending, store the raw message, create alert `amount_mismatch`, queue M09. Stop.
4. Set the payment to paid with the paid time and the DOKU transaction number.
5. Mark the payment part paid, unless the booking is cancelled or no_show.
6. Then act on the booking state:

| Booking state | Action |
| --- | --- |
| hold, not ended | Set confirmed. Change the night rows to confirmed. Write the bill lines. |
| hold ended or expired | Try to take all nights again. If all are free, set confirmed as above and count the voucher use again. When the voucher is now at its limit, keep the discount and do not count it. If one is taken, set paid_needs_rebooking and create alert `paid_needs_rebooking`, queue M08. |
| confirmed or checked_in | Keep the state. |
| cancelled or no_show | Keep the state. Add a payment line and a pending refund for this amount. Create alert `late_payment`. |

7. Add the payment line with the next receipt number.
8. Set payment_status: `deposit_paid` when less than the total is paid, else `paid_in_full`.
9. Write the activity log line. Queue M01 and M17 (first confirmation) or M03 (later payment).

Bill lines on first confirmation: one accommodation line for each room, one line for extra guest fees, one for cleaning, one for each extra, one discount line (negative), one service charge line, one tax line. Their sum equals the booking total.

Signs on the bill: charges are positive, discounts and payments are negative, refunds are positive. `paid_idr` is minus the sum of the payment and refund lines. `due_idr` is total_idr minus paid_idr, and 0 for a cancelled or expired booking.

## 07.2 Background jobs

Every job takes one business at a time and selects it in the database before it reads. A job can run twice with no extra effect. A failed job retries after 30 s, 2 min, 10 min, 1 h and 6 h. Then it goes to the failed list and alerts our team.

| ID | Job | Runs | Reads | Writes | Rule |
| --- | --- | --- | --- | --- | --- |
| J01 | End holds | Every 60 s | reservations in hold with hold_expires_at in the past | reservations, reservation_items, unit_nights, payment_schedules, payments, promo_codes | Lock each booking. Skip it when a payment became paid. Set expired, delete its night rows, give back the voucher use, set open links to expired. |
| J02 | Ask DOKU | 5 min after a link ends, again after 30 min and 6 h | payments pending with provider doku | payments | Call P02. Paid: run mark paid. Not paid: set expired. |
| J03 | Balance reminder | Each hour. Sends at 09:00 hotel time | payment_schedules pending with due_date in 3 days, or today | message_logs, payment_schedules | Send M15 with the private link. Set reminded_3d_at or reminded_due_at. Skip when already set. A cancelled booking gets none. |
| J04 | Overdue balance | Each day 10:00 hotel time | payment_schedules pending with due_date before today, booking confirmed | staff_alerts | One alert `balance_overdue` for each part. The system never cancels by itself. |
| J05 | Send messages | On queue | message_logs queued | message_logs | Send by email. Status sent or failed. A hard bounce is not retried. |
| J06 | Registration card | After A11 | online_checkins, stay_guests, house_rules | online_checkins | Make the PDF, store it in private storage, set reg_card_pdf_r2_key. |
| J08 | Delete old personal data | Each day 03:00 hotel time | online_checkins, stay_guests, guests, search_logs, idempotency_keys, auth_verification_tokens, guest_sessions, user_sessions | the same | Delete ID photos and ID numbers id_photo_keep_days after check-out. Hide guest personal fields guest_data_keep_months after the last stay. Keep money records. Delete search logs after 24 months, idempotency keys after 24 hours, ended codes and sessions after 7 days. |
| J09 | Exchange rates | Each day 05:00 Asia/Makassar | accounts | fx_rates | Read open.er-api.com for base IDR. A failure keeps the old rate. A rate older than 72 hours hides that currency. |
| J10 | Check-in invite | Each day 09:00 hotel time | confirmed bookings 3 days before check_in without check-in | message_logs | Send M16 once. |
| J11 | Money check | Each day 04:00 hotel time | reservations, payments, folio_lines, unit_nights | staff_alerts | Report: paid payment without a line, lines that do not sum to the total, confirmed booking without night rows, night row of an ended booking. |
| J12 | Payment nudge | Every 60 s | reservations in hold for more than 3 minutes with a payment pending | message_logs | Send M02 once for each booking. |

## 07.3 Platform command

`pnpm tenant:create --slug example --name "Example Villas" --owner-email owner@example.com --timezone Asia/Makassar`

Only our team runs it, on the server. It creates `accounts`, one `properties` row, the webhook token and one owner invite (M14). It prints the business web address.
