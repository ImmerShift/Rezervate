# Section 34 Releases and screen rules: screens, messages, errors and timed jobs

Build only what the requirements of your build file need. Some rows belong to a later release.

This section gives the order in which the builder makes the system. It also gives rules that each screen must follow.

## 34.1 Releases

| Mark | Meaning |
|---|---|
| R1 | Release 1. The builder makes these first, so that 1 hotel can take live bookings. |
| Later | The builder makes these after Release 1. |
| Parked | The builder does not make these until the founder asks for them. |

Each requirement has 1 mark after its number. Some Release 1 requirements name a function of a later release. That part applies when the function exists. The table below counts the marks of each section.

## 34.2 Build files of Release 1

The builder takes 1 build file at a time, in this order. Each file holds its requirements, tests, requests and data. A second person runs the tests of the file before the next file starts.

## 34.5 Parts without requirements

Earlier documents of the founder name these parts. This document has no requirements for them yet.

| Part | Mark | Note |
|---|---|---|
| Staff assistant on WhatsApp that turns a voice note or photo into a task | Later | Founder document 06. |
| Staff task list with a follow-up after 15 minutes | Later | Founder document 06. |
| Builder for guest journeys | Later | Fixed automatic messages are in 23.6 and 23.8. |
| Instagram and Messenger | Later | Open item A-31. |
| Own channel manager with global distribution | Later | Channex serves until then (13). |
| Restaurant, spa and clinic modules | Later | Separate products. Rezervate Hotels comes first. |
