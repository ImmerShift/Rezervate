# 01 Code base, environments and hotel separation

Release 1, build file 1 of 24.

## Before you start

| Item | Content |
|---|---|
| Read first | This file and `docs/build/CHECKLIST.md`. |
| Read for screens and messages | `docs/build/reference/section-24.md`, `docs/build/reference/section-25.md` |
| Read for tables | `docs/build/reference/section-24-data.md`, `docs/build/reference/section-25-data.md` |
| Read for requests | `docs/build/reference/section-24-requests.md`, `docs/build/reference/section-25-requests.md` |
| Do not read | `docs/srs/rezervate-hotels/srs.html`, other build files and other reference files. |
| Make | Code and tests for the requirements of this file. |
| Done when | A person runs the test script and writes `docs/build/checks/01-foundation.md` with `pass` on line 1. |

## 24.2 Separation of hotels

- **24.2.1** Each table with hotel data must have the column account_id with forced row level security.
- **24.2.2** The server must find the hotel of a request from the web address, a signed link or a connection key, never from a typed value.
- **24.2.3** A database query without a hotel must return no rows and must write nothing.
- **24.2.4** An automated test must try to read and change data of a second hotel in each table with hotel data.
- **24.2.5** The server must compare the hotel of each stored file with the hotel of the user before it gives the file.

## 24.3 Encryption and secrets

- **24.3.1** Each connection between browsers, the server and other companies must use TLS 1.2 or higher.
- **24.3.2** The database must hold ID numbers, payment keys, service keys, door codes, Wi-Fi passwords, safe instructions and second code keys only in encrypted form.
- **24.3.3** Encryption keys must be outside the database and outside the code.
- **24.3.4** The team must be able to change an encryption key without loss of data.
- **24.3.5** The database must hold only hashes of private link secrets, except offer links and room QR codes.
- **24.3.6** Each private link secret must have at least 128 bits from a secure random or keyed source.
- **24.3.7** Each encrypted value must record the key that made it.
- **24.3.8** A change to a new key must continue after a stop, and the old key must stay until no value uses it.
- **24.3.9** When the system cannot open an encrypted value, the screen must say this, and the team must get an alert.

## 25.1 Parts of the system

| Part | Work |
|---|---|
| Front proxy | Receives web traffic and makes certificates |
| Web | Guest pages and staff screens |
| API | All requests and business rules |
| Worker | Timed jobs and queued work |
| Database | All hotel data, PostgreSQL 16 |
| Queue and cache | Waiting jobs and short-time data, Redis |
| Chat desk | LibreDesk without changes to its code |
| File storage | Photos, documents and backups, Cloudflare R2 |

- **25.1.1** At the start, all parts except file storage must run on 1 server in Singapore with 4 GB of memory and 2 processor cores.
- **25.1.2** Each part must have a memory limit, so that one part cannot stop the other parts.
- **25.1.3** The system must not call another company while a database transaction is open.
- **25.1.4** When memory use stays above 75 percent for 15 minutes, or there are more than 15 hotels, the team must add capacity.

## 25.2 Environments

| Environment | Use | Data |
|---|---|---|
| Development | Work of the builders | Made-up data |
| Test | Tests before a release | Made-up data |
| Production | Hotels and guests | Real data |

- **25.2.1** Real guest data must not go to development or test.
- **25.2.2** Development and test must use the test mode of each payment gateway and of the channel service.
- **25.2.3** Test and production must use the same versions of all software parts.

## 25.3 Releases

- **25.3.1** Each release must come from the main branch through an automatic build.
- **25.3.2** A release must stop when a test fails.
- **25.3.3** Each database change must work with the previous version and the new version of the code.
- **25.3.4** The system must make a backup before a release that changes the database.
- **25.3.5** A release must not stop bookings for more than 1 minute.
- **25.3.6** The team must be able to return to the previous version in 5 minutes.
- **25.3.7** The health address must show the running version.
- **25.3.8** Each release must record the person, the time, the version and the result.

## Test script

A second person runs each test by hand and marks the result. The next build file starts when all tests pass.

### T-423

- Set up: Staff of hotel A
- Do: Read rows and files of hotel B, change the hotel number in a request, query without a hotel
- Expect: Every try returns nothing or refuses. The automated test covers each table.
- Requirements: 24.2.1, 24.2.2, 24.2.3, 24.2.4, 24.2.5
- [ ] Pass
- [ ] Fail, because:

### T-424

- Set up: A database dump and the code
- Do: Search for secrets, connect with TLS 1.1, change a key
- Expect: No readable secret or key. The old connection is refused. All values open after the change.
- Requirements: 24.3.1, 24.3.2, 24.3.3, 24.3.4, 24.3.5, 24.3.6
- [ ] Pass
- [ ] Fail, because:

### T-434

- Set up: 1,000 encrypted values
- Do: Add a key, stop the job half way, start it, then remove a key that is in use
- Expect: The job finishes. The old key stays while values use it. A value with no key shows the error and alerts the team.
- Requirements: 24.3.7, 24.3.8, 24.3.9
- [ ] Pass
- [ ] Fail, because:

### T-438

- Set up: The first server
- Do: Look at the set limits, stop the chat desk, watch a payment call
- Expect: Each part has a limit. Other parts work. No call runs in a transaction. Memory rule is set.
- Requirements: 25.1.1, 25.1.2, 25.1.3, 25.1.4
- [ ] Pass
- [ ] Fail, because:

### T-439

- Set up: Test and production setups
- Do: Compare them
- Expect: Test data is made up, uses test modes and the same versions.
- Requirements: 25.2.1, 25.2.2, 25.2.3
- [ ] Pass
- [ ] Fail, because:

### T-440

- Set up: A release with a database change and one with a failing test
- Do: Release both, then go back
- Expect: The failing one stops. A backup exists. Bookings stop less than 1 minute. The return takes under 5 minutes.
- Requirements: 25.3.1, 25.3.2, 25.3.3, 25.3.4, 25.3.5, 25.3.6, 25.3.7
- [ ] Pass
- [ ] Fail, because:

### T-447

- Set up: A release and a server clock set 40 seconds wrong
- Do: Release, call the health address, wait
- Expect: The release has a record. The answer comes within 2 seconds with each part. An alert arrives.
- Requirements: 25.3.8
- [ ] Pass
- [ ] Fail, because:
