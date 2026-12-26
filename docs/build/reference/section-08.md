# Section 8 Staff work on bookings and refunds: screens, messages, errors and timed jobs

Build only what the requirements of your build file need. Some rows belong to a later release.

This section covers the staff screens that find bookings, answer guest requests, cancel bookings, record money received at the hotel and record refunds. The calendar and the desk work at arrival are in sections 9 and 10.

## 8.8 Data

Later sections add 15 values to staff_alerts.kind: closed_room_booked, day_not_closed, booking_site_problem, chat_handover, low_rating, data_request_due, offer_room_taken, group_release, guest_order, guest_report, support_access_request, data_failure, web_address_failed, fault_overdue and door_code_failed.

Tables booking_requests and refunds are in 4.8.

## 8.9 Interfaces

#### Timed jobs

| Job | Frequency | Work |
|---|---|---|
| Money check | Each day at 04:00 hotel time | Makes an alert when money and room records do not agree. Examples are a payment without a bill line and a confirmed booking without night rows. |

## 8.10 Error messages

| Code | Condition | Message shown to staff | System action |
|---|---|---|---|
| STATE_NOT_ALLOWED | The booking status does not permit the action | This cannot be done for a booking in this status. | No change. |
| REFUND_TOO_LARGE | The refund is above the paid amount | The refund cannot be more than the guest paid. | No change. |
| AMOUNT_TOO_LARGE | A payment is above the balance | The amount is more than the balance. | No change. |
| ROOM_TAKEN | The new room is taken | This room is no longer available. Select a different room. | No change. |
| TOO_MANY_GUESTS | The new room is too small | These rooms are too small for all guests. | No change. |
| NO_PHONE | The booking has no phone number | This guest has no phone number. | Nothing opens. |
| IDEMPOTENCY_CONFLICT | A request key is used with different data | This request was already sent with different data. Load the page again. | No change. |

## 8.12 Tests

The example booking is EXV-2027-00001, with total 3,363,800 and paid 1,009,140.
