# 11 Quality, safety and operation

## 11.1 Speed and capacity

| ID | Target | How to measure |
| --- | --- | --- |
| Q-01 | 95 of 100 searches (A02) answer in under 300 ms, cold cache | Load test: 150 rooms, 12 months of rates, 2,000 bookings, 20 searches each second for 5 minutes |
| Q-02 | A02 uses at most 8 database queries | Test counts queries with 5 rooms and with 150 rooms |
| Q-03 | 95 of 100 A05 requests answer in under 1 s, without the DOKU time | Load test with a fake DOKU |
| Q-04 | 95 of 100 staff requests answer in under 1 s | 100 rooms of sample data |
| Q-05 | Guest pages show main content in under 2 s on a 4G phone. Layout shift score under 0.1 | Lighthouse mobile, in CI |
| Q-06 | 50 buyers at the same moment for 1 room give 1 booking and 49 ROOM_TAKEN or NO_ROOMS | Test on real PostgreSQL |

## 11.2 Security

| Item | Rule |
| --- | --- |
| Passwords | Argon2id, memory 19 MiB, 2 passes, 1 lane |
| Encryption of secrets and ID numbers | AES-256-GCM. Key from the environment. Each value stores a key version, so the key can change |
| Cookies | HttpOnly, Secure, SameSite=Lax |
| CSRF | Staff and signed-in guest writes need the X-CSRF-Token header |
| Headers | Content-Security-Policy with a new script nonce on each page, Strict-Transport-Security, X-Content-Type-Options nosniff, Referrer-Policy strict-origin-when-cross-origin, no-referrer on private link pages, frame-ancestors none |
| Allowed outside scripts | Turnstile, Google sign in, Google Analytics after consent |
| Data separation | Forced row level security on every table with account_id. The app database user has no BYPASSRLS. access_tokens has no account filter and holds only hashes |
| Files | Type checked from the content. Images decoded and encoded again. ID photos, signatures and registration cards are private and served by links that live 5 minutes |
| Logs | No passwords, codes, tokens, ID numbers, message bodies or payment keys. Private link tokens are cut from URL logs |
| Outside requests | Only the hosts in 11.4. Private network addresses are refused |
| Card data | Never received or stored |

## 11.3 Running the service

| Item | Rule |
| --- | --- |
| Availability | 99.5% each month, with a status page |
| Backup | Continuous from the first live booking, at most 15 minutes of loss. 30 daily and 12 monthly copies, encrypted, on another provider |
| Restore | Full restore on a new server within 2 hours. Tested each week |
| Release | At most 1 minute of stop time. The previous version can be started again. Database changes keep the previous version working |
| Alerts to our team | Error rate, slow requests, disk above 80%, failed job, failed backup, DOKU calls failing 3 times in a row |
| Test system | Separate, invented data only, DOKU sandbox |
| Browsers | Last 2 versions of Chrome, Safari, Edge, Firefox. Screens from 360 px wide |
| Access standard | WCAG 2.2 AA. Targets at least 44 by 44 px. All steps work with a keyboard. Errors are read by screen readers. Color is never the only sign |
| Languages | All page and message texts come from packages/i18n. No text written in components |

Settings from the environment: DATABASE_URL, REDIS_URL, APP_ENCRYPTION_KEY, LINK_SIGNING_KEY, R2_ACCOUNT_ID, R2_ACCESS_KEY, R2_SECRET_KEY, R2_PUBLIC_BUCKET, R2_PRIVATE_BUCKET, TURNSTILE_SECRET, TURNSTILE_SITE_KEY, GOOGLE_CLIENT_ID, MAIL_API_KEY, MAIL_FROM, PLATFORM_DOMAIN, ERROR_REPORT_DSN. The service refuses to start when one is missing.

## 11.4 Outside services that receive data

| Service | Gets | Country |
| --- | --- | --- |
| Server provider | All data | Singapore |
| Cloudflare R2 and Turnstile | Files, visitor address for the security check | Global network |
| DOKU | Name, email, phone, amount | Indonesia |
| Mail service (not chosen) | Name, email, message text | Depends on the choice |
| Google sign in and Analytics | Sign in data. Page events only after consent | Global |
| open.er-api.com | No personal data | Outside Indonesia |
