# Rezervate Hotels SRS, Volume 1: Booking engine

Version 0.9 for review, 23 December 2026. It covers what stage 1 builds: guest booking, payment, and the staff pages needed to set up a hotel and handle its bookings.

## Parts

| Part | Content | Read it for |
| --- | --- | --- |
| 01 | Scope, words, system rules, decisions | What is in and out |
| 02 | Price, stay, availability, hold and refund rules with worked sums | How every number is made |
| 03 | State changes, step by step flows, failure paths | What happens and when |
| 04 | Guest screens | Layout, fields, errors, states |
| 05 | Staff screens | The same for hotel staff |
| 06 | Requests (API) | Inputs, replies, errors, examples |
| 07 | Payment messages and background jobs | Work that no person starts |
| 08 | Data dictionary and new SQL | Every table and column |
| 09 | Permissions | Which role can do what |
| 10 | Emails and error texts | Exact words |
| 11 | Speed, security, running the service | Targets |
| 12 | Test cases | How we know it works |
| 13 | Gap check and unfinished work | What is still missing |

## Size

24 screens, 92 requests, 43 database tables with 613 columns, 58 error codes, 17 emails, 157 requirements with a test each.

## Status

The cross-reference check in part 13 finds 0 gaps. Part 13 also lists what is not finished. Nothing is built or tested in code yet. The other modules (front desk, booking sites, chat and later ones) still need their own volumes at this depth.

The founder has not yet approved this volume or the decisions V1-01 to V1-18 in part 01.
