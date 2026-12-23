# 13 Gap check and unfinished work

## 13.1 Automatic gap check

The script build.py checks that: each screen action calls a real request; each request has a caller; each required input has a field; each error and email is written and used; each table in use is described; each column has a meaning; each requirement in scope has a test.

Result: 0 gaps found.

| Item | Count |
| --- | --- |
| screens | 24 |
| requests | 93 |
| tables | 43 |
| columns | 613 |
| errors | 58 |
| emails | 17 |
| requirements | 157 |
| requirement tests | 157 |
| request tests | 806 |
| screen tests | 200 |

The check proves that the parts fit each other. It cannot prove that a rule is the right business choice.

## 13.2 Not finished

| Item | What is missing | Who or when |
| --- | --- | --- |
| Other volumes | Front desk, bills, booking sites, chat, guest data, reports and guide are only requirement lists in the first PRD and SRS | Volumes 2 to 7, one at a time |
| Indonesian texts | Screen labels, error texts and emails are written in English only | Before stage 1 ends |
| Visual design | The layouts show order and content. Colors, spacing and components are not drawn | A design step before the guest pages are built |
| DOKU details | Field names and request signing come from the current DOKU document. No DOKU test account was used | Builder, with sandbox keys |
| Legal texts | Privacy notice, booking terms, data periods and the Indonesian data protection rules need legal advice | Founder and a lawyer |
| Mail service | No mail provider is chosen | Founder |
| Proof in code | No product code exists. The new SQL was run on an empty PostgreSQL 16 with the earlier schema (vector parts left out, the extension was not installed). Speed targets and rules are not yet tested on a running system | Stage 1 |
| Founder approval | Decisions V1-01 to V1-18 in part 01 are proposals | Founder |

## 13.3 Requirements left to a later volume

| ID | Where |
| --- | --- |
| RAT-20 | Price suggestions (V1-12) |
| GSS-06 | Volume 2, date changes |
| GSS-07 | Volume 2, date changes |
| GSS-12 | Volume 2, needs check-out |
| HLD-12 | Volume 3, booking sites |
| HLD-13 | Volume 3, booking sites |
| HLD-31 | Guest and hotel messages are here (M01, M17). Room counts to booking sites are Volume 3 |
