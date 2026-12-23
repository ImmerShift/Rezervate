# Interfaces, code layout and background jobs

## Technology

| Part | Choice | From |
| --- | --- | --- |
| Language | TypeScript on Node.js | Doc 01. See issue ISS-14 about the Node.js version |
| Web pages | Next.js with React, Tailwind CSS and shadcn/ui | Doc 01 |
| Server | Fastify 5 with Zod input checks | Doc 01. The documents call this stack PERN |
| Database | PostgreSQL 16 with pgvector, through Drizzle | Doc 01 |
| Queue and cache | Redis 7 with BullMQ | Doc 01 |
| Files and backups | Cloudflare R2 | Doc 01 |
| Hosting | One server in Singapore with 4 GB memory for the first hotels | Doc 01. See issue ISS-12 |

## Where each part lives in the code

| Folder | Holds | Blueprint parts |
| --- | --- | --- |
| apps/web | Guest pages G01 to G18 and staff screens S01 to S35 | 04, 05, 14 |
| apps/api | Server addresses and incoming messages | 06, 08, 16 |
| apps/worker | Timed and queued jobs | 16 |
| packages/db | Tables, row rules and the business-scoped transaction | 13, 15 |
| packages/domain | Price, availability, hold, bill and refund rules | 02, 03, 05, 06 |
| packages/ai | Chat model choice, tools, information search, limits | 09 |
| packages/integrations | DOKU, Channex, calendar reader, inbox, reviews, exchange rates | 06, 08, 09, 10 |
| packages/i18n | Languages, dates and money display | 04 |
| packages/ui | Shared screen components | 14 |
| packages/shared | Input checks, error codes, safe export and log cleaning | 13 |
| infra | Server and local setup files | 13 |

## Outside services

| Service | Used for | If it fails | Requirements |
| --- | --- | --- | --- |
| DOKU | Card and QRIS payments | Keep the hold and let the guest retry | HLD-24 to HLD-33 |
| Channex | Booking sites and their guest messages | Retry, then alert. Direct booking still works | CHN-05 to CHN-19 |
| Calendar links | Sites that Channex does not cover | Alert after 3 failed reads | CHN-20 to CHN-28 |
| Inbox product (LibreDesk or Chatwoot) | Staff inbox and channels | Booking still works | CHT-01 to CHT-05 |
| WhatsApp Business | Chat and messages | Use email | CHT-22 |
| Email sender | Confirmations and alerts | Retry and show failed state | NTF-12 |
| AI model providers | Chat answers, translation, reading files | Use the second provider, then staff | AI-15, AI-16 |
| Google sign in | Faster guest details | Guest types the details | SRC-16 |
| Google Places | Reviews | Keep the last reviews | REV-01 |
| Bot check (Turnstile) | Stops robot holds | Refuse the request and ask again | HLD-15 |
| Exchange rate feed | Price estimates in other money | Keep the last rate | RAT-19 |

## Server addresses

These are the planned groups. Exact request and response fields are written with the code, from the Zod input checks. All start with /api.

| Group | Who calls it | Actions | Requirements |
| --- | --- | --- | --- |
| /v1/public/search | Guest pages and chat | Free rooms and prices | SRC-01 to SRC-09 |
| /v1/public/hold | Guest pages and chat | Hold rooms and start payment | HLD-01 to HLD-23 |
| /v1/public/booking/{token} | Private link | View, pay, check in, ask to cancel | GSS-01 to GSS-13 |
| /v1/public/offers, /groups | Private link | View and accept | GRP-01 to GRP-03 |
| /v1/public/guide/{token} | Private link | Guide, orders, tips | GDE-01 to GDE-08 |
| /v1/auth | Staff and guests | Sign in, second code, reset | SAF-01 to SAF-05 |
| /v1/admin/bookings | Staff | Make, change, check in and out | FDK-08 to FDK-16 |
| /v1/admin/bills | Staff | Charges, payments, moves, refunds, closing | BIL-01 to BIL-19 |
| /v1/admin/rates, /rooms | Staff | Rooms, prices and rules | INV-01 to INV-11, RAT-01 to RAT-20 |
| /v1/admin/tasks, /housekeeping | Staff | Tasks and room state | HSK-01 to HSK-09, TSK-01 to TSK-08 |
| /v1/admin/channels | Staff | Connect, match, send, solve clashes | CHN-01 to CHN-32 |
| /v1/admin/guests, /reviews, /reports | Staff | Profiles, campaigns, reports, exports | CRM-01 to CRM-14, RPT-01 to RPT-11 |
| /v1/platform | Rezervate team | Businesses and support access | SUP-06, SUP-07 |

## Incoming messages and files

| Address | Sender | Check before use | Requirements |
| --- | --- | --- | --- |
| /api/webhooks/doku | DOKU | Signature on the raw body and time window of 300 seconds | HLD-24, HLD-25 |
| /api/webhooks/channex/{token} | Channex | Signature. Treated as a signal only | CHN-09, CHN-10 |
| /api/webhooks/libredesk | Inbox product | Signature | CHT-02, CHT-07 |
| /api/webhooks/whatsapp | Meta, if not through the inbox | Signature | CHT-02 |
| /ical/{token}.ics | Booking sites read it | Secret link, no guest names | CHN-20 |

## Background jobs

Times are hotel local time. Each job takes a lock so two runs never overlap, and works one business at a time (SAF-10).

| Job | Runs | Does | Requirements |
| --- | --- | --- | --- |
| expire-holds | Every minute | Ends unpaid holds and frees nights | HLD-32 |
| sync-ical-channels | Every 15 minutes | Reads calendar links | CHN-22 to CHN-26 |
| push-channel-ari | On change and every 5 minutes | Sends rooms and prices | CHN-05 to CHN-08 |
| pull-channel-bookings | On signal and every 5 minutes | Reads and confirms site bookings. New job | CHN-10, CHN-11 |
| sync-fx-rates | 06:00 | Updates exchange rates | RAT-19 |
| generate-housekeeping | 05:30 | Makes the cleaning list | HSK-01 |
| send-payment-reminders | 09:00 | Balance reminders | CHT-20 |
| send-pre-arrival | 10:00 | Arrival messages | CHT-14, CHT-15 |
| send-review-requests | 11:00 | Review requests | CHT-19 |
| sync-google-reviews | 04:30 | Reads Google reviews | REV-01 |
| snapshot-otb | 02:00 | Saves future booking picture | RPT-10 |
| backup-database | 03:15 and continuous | Backups | NFR-04, NFR-06 |
| verify-backup-restore | Sunday 04:00 | Tests a restore | NFR-05 |
| prune-logs | 03:45 | Deletes old records and ID photos | PRV-04, GSS-13 |
| preflight | On request | Go-live check | SUP-02 |
| anonymize-guest | On request | Removes a guest's personal data | CRM-14 |
| watch-task-slas | Every 2 minutes | Alerts for late tasks | TSK-03 |
| release-quiet-tasks | When quiet hours end | Releases held tasks | TSK-04 |
| send-checkout-preview | 19:00 | Bill preview and pay link | CHT-18 |
| expire-human-takeovers | Every 5 minutes | Gives chats back to the AI | CHT-07 |
| ai-rag-ingest | Queue | Reads hotel information files | AI-09 |
| ai-post-turn-events | Queue | Counts AI use and sources | AI-16, SRC-23 |
| run-automation-studio | On event and every 2 minutes | Timed guest messages | CHT-21, CHT-23 |
| whatsapp-broadcast-sender | Queue | Sends campaigns | CRM-10 |
| migrate-old-system | At go-live | Moves data from the first hotel's old system | IMP-05 |
