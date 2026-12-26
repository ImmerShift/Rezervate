# 24 Screen rules, languages, help and go live

Release 1, build file 24 of 24.

## Before you start

| Item | Content |
|---|---|
| Read first | This file and `docs/build/CHECKLIST.md`. |
| Read for screens and messages | `docs/build/reference/section-34.md` |
| Do not read | `docs/srs/rezervate-hotels/srs.html`, other build files and other reference files. |
| Make | Code and tests for the requirements of this file. |
| Done when | A person runs the test script and writes `docs/build/checks/24-go-live.md` with `pass` on line 1. |

## 34.4 Screen rules

These rules apply to each screen of each section.

- **34.4.1** If data takes more than 0.3 seconds, the screen must show a wait sign in its place.
- **34.4.2** While a save runs, its button must show this and must not send a second time.
- **34.4.3** After 10 seconds without an answer, the screen must say so and show a "Try again" button.
- **34.4.4** If data does not load, the screen must show a message and "Try again", and no old amounts.
- **34.4.5** A list without rows must say that it has no rows and show the next action.
- **34.4.6** A wrong address must show a page that says so and links to the start page.
- **34.4.7** A system fault must show the request number and a way to try again.
- **34.4.8** Each guest page must work on a screen 320 pixels wide without a scroll to the side.
- **34.4.9** Each staff screen must work on a screen 360 pixels wide. A wide table must scroll inside its box.
- **34.4.10** The system must work on the 2 newest versions of Chrome, Safari, Edge and Firefox. (Open item A-126)
- **34.4.11** Each staff screen must pass WCAG 2.2 level AA.
- **34.4.12** A staff member must be able to use the new booking and calendar screens with a keyboard alone.
- **34.4.13** Each screen, message, email and PDF must take its words from translation files, not from the code.
- **34.4.14** Each guest screen and staff screen must be complete in English and Indonesian.
- **34.4.15** Each user must be able to select the language of their screens, and the system must keep the choice.
- **34.4.16** The team must be able to add a language with a new translation file and no other code change.
- **34.4.17** A word with no translation must show in English.
- **34.4.18** A staff screen must open in English, the primary language, until the user selects a different language.

## 34.6 Help for hotel staff

- **34.6.1** Each staff screen must have a "Help" link with the address support@rezervate.com and a ticket form.
- **34.6.2** The ticket form must send a subject and a message of 3 to 3,000 characters to Rezervate support.
- **34.6.3** A ticket must hold the hotel, user, screen address and time, without guest data.
- **34.6.4** The system must email the user a copy of the ticket with its number.
- **34.6.5** If the ticket cannot go, the screen must keep the typed text and show the support email address.

#### `help_tickets`

| Column | Type | Empty permitted | Default | Database rule | Meaning |
|---|---|---|---|---|---|
| `id` | BIGINT | no | automatic number | primary key | Number of the ticket. |
| `account_id` | BIGINT | no |  | points to accounts | Business. |
| `property_id` | BIGINT | yes |  | points to properties | Hotel. |
| `user_id` | BIGINT | no |  | points to users | User who sent it. |
| `subject` | VARCHAR(120) | no |  |  | Subject. |
| `message` | VARCHAR(3000) | no |  |  | Text of the user. |
| `screen` | VARCHAR(200) | no |  |  | Screen address without its secret part. |
| `created_at` | TIMESTAMPTZ | no | NOW() |  | Time. |
| `sent_at` | TIMESTAMPTZ | yes |  |  | Time when it reached support. Empty if not sent. |

#### B138 `POST /admin/help/tickets`

Sends a ticket to Rezervate support. Access: Staff: every role. Limit: 5 each hour.

| Input | Where | Type | Required | Rule |
|---|---|---|---|---|
| `subject` | body | string | Y | 3 to 120 characters. |
| `message` | body | string | Y | 3 to 3,000 characters. |
| `screen` | body | string | Y | Address of the screen, without its secret part. |

| Output | Type | Meaning |
|---|---|---|
| `number` | string | Number of the ticket. |

- Errors: UNAUTHENTICATED, VALIDATION_FAILED, TOO_MANY_ATTEMPTS

- Reads: users, properties

- Writes: help_tickets, message_logs

- Rules 34.6.2 to 34.6.5.

## Test script

A second person runs each test by hand and marks the result. The next build file starts when all tests pass.

### T-525

- Set up: A slow request and then a failed request
- Do: Open the booking list and press Save 2 times
- Expect: A wait sign, then a message with "Try again". 1 save. An empty list names the next action.
- Requirements: 34.4.1, 34.4.2, 34.4.3, 34.4.4, 34.4.5
- [ ] Pass
- [ ] Fail, because:

### T-526

- Set up: A wrong address and a forced fault
- Do: Open both
- Expect: Each page gives its message and a way on.
- Requirements: 34.4.6, 34.4.7
- [ ] Pass
- [ ] Fail, because:

### T-527

- Set up: Phones 320 and 360 pixels wide and 4 browsers
- Do: Complete a guest booking and a staff booking
- Expect: Both work without a scroll to the side.
- Requirements: 34.4.8, 34.4.9, 34.4.10
- [ ] Pass
- [ ] Fail, because:

### T-528

- Set up: Release build
- Do: Run an accessibility tool, then use a keyboard alone
- Expect: No level AA faults. New booking and calendar work.
- Requirements: 34.4.11, 34.4.12
- [ ] Pass
- [ ] Fail, because:

### T-529

- Set up: A release build and a new translation file with 1 missing word
- Do: Sign in as a new user. Complete a guest booking and a staff booking in Indonesian, sign in again, then add the file and select it
- Expect: The new user sees English first. No English words show in Indonesian. The choice stays. The new language shows, with English for the missing word.
- Requirements: 34.4.13, 34.4.14, 34.4.15, 34.4.16, 34.4.17, 34.4.18
- [ ] Pass
- [ ] Fail, because:

### T-530

- Set up: A front desk user, then the mail service switched off
- Do: Send a ticket, then send 1 more while the service is off
- Expect: The first reaches support and the user gets a copy. The second keeps the text and shows the address.
- Requirements: 34.6.1, 34.6.2, 34.6.3, 34.6.4, 34.6.5
- [ ] Pass
- [ ] Fail, because:
