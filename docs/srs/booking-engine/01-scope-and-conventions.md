# SRS Volume 1: Booking engine

This volume says how to build the booking engine of Rezervate Hotels (release stage 1). A developer or an AI must be able to build from it without making a product decision. When something is not here, stop and ask. Then add the answer to this volume.

## 1.1 What is in this volume

| In | Screens |
| --- | --- |
| Guest search, room choice, cart and checkout | G01 to G08 |
| My booking, online check-in, guest sign in | G09, G10, G15 |
| Staff sign in, booking list and booking detail | S01, S04, S05 |
| Rooms, rates, availability, rate plans, rules, vouchers and extras | S13 to S16 |
| Setup, settings, staff and refunds | S29, S30, S31, S33 |

## 1.2 What is not in this volume

| Not here | Where it will be |
| --- | --- |
| Room calendar, desk bookings, check-in and check-out, split bills, cash shifts, night closing, housekeeping, tasks | Volume 2, front desk |
| Changing dates or rooms of an existing booking | Volume 2. In stage 1 the guest sends a request and staff cancel and book again |
| Channex, calendar links, the calendar recheck before payment (HLD-12, HLD-13) | Volume 3, booking sites |
| Chat, AI, inbox, automations | Volume 4 |
| Import, villa owners, groups, offers, guest guide, tips, reviews, reports, platform admin | Volumes 5 to 7 |

## 1.3 Words used

| Word | Meaning |
| --- | --- |
| Business | The paying company. Table accounts. All data belongs to one business |
| Hotel | One property of a business. Table properties |
| Room | One physical room or villa. Table units |
| Room type | Rooms sold as one product. Table unit_types. "single" sells each room by name. "pooled" sells any room of the type |
| Cart | The rooms a guest has chosen and not yet held. It lives in the guest's browser |
| Hold | A booking that keeps room nights for a short time before payment |
| Booking | A record in reservations |
| Rate plan | A named price option, such as "Breakfast included" |
| Cancel rule | The refund, deposit and balance terms. Table policies |
| Room night | One room on one date. Table unit_nights |

## 1.4 System context

```mermaid
flowchart LR
  Guest[Guest browser] --> Web[apps/web]
  Staff[Staff browser] --> Web
  Web --> API[apps/api]
  API --> DB[(PostgreSQL)]
  API --> Cache[(Redis)]
  Worker[apps/worker] --> DB
  Worker --> Cache
  API --> DOKU[DOKU payments]
  DOKU -- signed message --> API
  Worker --> Mail[Email sender]
  API --> Google[Google sign in]
  API --> Bot[Turnstile bot check]
  API --> Files[(File storage R2)]
  Worker --> FX[Exchange rate feed]
```

In words: browsers talk only to the web app and the API. Only the API and the worker touch the database. Card data goes only to DOKU.

## 1.5 Rules for every API call

| Topic | Rule |
| --- | --- |
| Base path | /api/v1. Guest calls start with /public, staff calls with /admin, DOKU calls with /webhooks |
| Format | JSON in UTF-8. Field names use snake_case. Unknown request fields are refused with VALIDATION_FAILED |
| Which business | From the Host header: a custom domain, or {slug}.rezervate.com. An unknown host gets 404 NOT_FOUND before any tenant data is read |
| Database scope | Every request runs in a transaction that sets app.current_account_id first |
| Money | Integer rupiah in fields that end in _idr |
| Dates | "2027-02-12". Times of day "15:00". Moments "2027-02-12T07:00:00Z" in UTC |
| Phone | E.164, such as +628123456789 |
| Language | Header Accept-Language or the field locale. Stage 1 values: en, id. Unknown values use en |
| Errors | {"error": {"code": "PRICE_CHANGED", "message": "...", "fields": {"email": "EMAIL_INVALID"}, "details": {}, "request_id": "..."}} |
| Request ID | Every response has header X-Request-Id. Logs carry the same value |
| Paging | Query page (from 1) and per_page (default 25, at most 100). Response has items, page, per_page, total |
| Repeat safety | POST calls marked "Idempotency-Key" need that header with a random UUID. The same key and body within 24 hours returns the first answer. The same key with another body returns IDEMPOTENCY_CONFLICT |
| Staff session | Cookie rzv_staff: HttpOnly, Secure, SameSite=Lax. Ends after 12 hours without use and after 7 days in all |
| Guest session | Cookie rzv_guest: the same flags. Ends after 30 days without use |
| Private booking link | /booking/{token}. The token is made from the booking (decision V1-10). Only its SHA-256 hash is stored. Valid until 90 days after check-out |
| Change protection | Staff and signed-in guest POST, PUT, PATCH and DELETE calls need header X-CSRF-Token. Sign in also sets a cookie rzv_csrf that the page can read and copy into the header |
| Active hotel | Staff requests act on the hotel chosen in the session. Guest requests name the hotel with the field hotel (its slug) when the business has 2 or more hotels |
| Rate limits | Counted in Redis. Over the limit returns 429 RATE_LIMITED with header Retry-After |
| Caching | Public search is cached 20 seconds. All other API answers send Cache-Control: no-store |

## 1.6 Rules for every screen

| Topic | Rule |
| --- | --- |
| Width | From 360 pixels. One column below 768 pixels. Two columns from 1024 pixels |
| Targets | Buttons, links and day cells are at least 44 x 44 pixels |
| Keyboard | Every action works with a keyboard. Focus is visible. A dialog keeps focus inside and gives it back when closed |
| Loading | Show a skeleton of the content after 200 milliseconds. A button that sends data shows a spinner and cannot be pressed twice |
| Field errors | Show under the field, in words, when the field loses focus and on send. Move focus to the first wrong field. Announce it to screen readers |
| Page errors | If the server fails, show "Something went wrong. Please try again." with a "Try again" button and the request ID. Keep what the user typed |
| No network | Show "You are offline. Check your connection." and keep the data on the page |
| Money | "Rp 2,662,000" in English and "Rp 2.662.000" in Indonesian. Dates "12 March 2027", short form "12 Mar". Times "15:00 WITA" |
| Texts | All words come from packages/i18n. The texts in this volume are the English values |

## 1.7 Decisions set in this volume

The original documents did not settle these. They are Claude's choices, so the founder can change any of them.

| ID | Choice |
| --- | --- |
| V1-01 | Search up to 540 days ahead. A stay is 1 to 90 nights. A cart holds 1 to 9 rooms and 1 to 30 adults |
| V1-02 | A guest never needs an account. An account only shows past bookings |
| V1-03 | All rooms in one booking use the same cancel rule |
| V1-04 | "Free cancellation until" ends at 23:59 hotel time on that date |
| V1-05 | deposit_percent 0 in a cancel rule means pay at hotel |
| V1-06 | A price change after the guest saw it stops the booking until the guest accepts the new price |
| V1-07 | Staff passwords need 12 characters |
| V1-08 | Cancel and change requests are kept in a new table, booking_requests |
| V1-09 | Each business has its own DOKU message address, so the system knows the business before it reads the message |
| V1-10 | The private link token is HMAC-SHA256 of the business, booking and link_version with LINK_SIGNING_KEY. The system can put the same link in later emails. Staff can raise link_version to stop it |
| V1-11 | Front desk can close and open room dates, because that is a calendar action |
| V1-12 | Price suggestions (RAT-20) are not in this volume |
| V1-13 | A guest signs in with an email code or Google. There is no guest password and no phone code |
| V1-14 | Records that two people can edit carry a row_version number |
| V1-15 | A room holds a copy of its type's sizes, limits and fees. A change of the type updates its rooms |
| V1-16 | Until chat exists, the "Ask us" button opens WhatsApp |
| V1-17 | Until tasks exist, things that need a person are staff alerts on S04 |
| V1-18 | A business with 2 or more hotels shows a hotel list first. The address ?hotel={slug} opens one hotel. One booking holds rooms of one hotel |

## 1.8 Where the usual SRS content is

This volume follows the content list of ISO/IEC/IEEE 29148 as a checklist. It is not a certified audit.

| Content | Part |
| --- | --- |
| Purpose, scope, words, context | 01 |
| Functions and business rules | 02, 03 |
| User interfaces | 04, 05 |
| Software interfaces | 06, 07 |
| Data | 08 |
| Access and security | 09, 11 |
| Messages | 10 |
| Quality: speed, safety, uptime | 11 |
| Verification | 12 |
| Gaps and open items | 13 |
