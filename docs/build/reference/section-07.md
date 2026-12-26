# Section 7 New hotel setup: screens, messages, errors and timed jobs

Build only what the requirements of your build file need. Some rows belong to a later release.

The Rezervate team makes the business account and invites the first owner (section 22). The owner then fills in the hotel and opens online booking.

## 7.8 Interfaces

#### Timed jobs

| Job | Frequency | Work |
|---|---|---|
| Exchange rates | Each day at 05:00 in Asia/Makassar | Reads rates for rupiah. A failure keeps the earlier rate. |

#### Messages

| Message | Sent when | Receiver | Content |
|---|---|---|---|
| M13 Keys changed | The payment keys change | Each owner | Who changed the keys, the time and what to do if it was not expected. |

## 7.9 Error messages

| Code | Condition | Message shown to staff | System action |
|---|---|---|---|
| SETUP_INCOMPLETE | A setup step is open | Finish the setup list first. | Keeps the hotel closed. |
| DOMAIN_IN_USE | A different business uses the address | A different business uses this address. | No change. |
| CODE_WRONG | The second factor code is wrong | This code is not correct. | No change. |
| PAYMENT_PROVIDER_DOWN | The payment gateway does not answer the test | The payment gateway does not answer. Try again later. | Keys stay saved. |
| GATEWAY_UNKNOWN | The gateway is not on the list or is switched off | Choose a gateway of the list. | No change. |
| SUPPORT_CONTACT_MISSING | Online booking opens without a hotel email address and phone number | Add the email address and phone number first. | Booking stays closed. |

## 7.11 Tests

The example business is new, with 1 owner.
