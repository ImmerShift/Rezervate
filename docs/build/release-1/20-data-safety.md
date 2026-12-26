# 20 Files, web protection and data failures

Release 1, build file 20 of 24.

## Before you start

| Item | Content |
|---|---|
| Read first | This file and `docs/build/CHECKLIST.md`. |
| Read for screens and messages | `docs/build/reference/section-24.md` |
| Read for tables | `docs/build/reference/section-24-data.md` |
| Read for requests | `docs/build/reference/section-24-requests.md` |
| Do not read | `docs/srs/rezervate-hotels/srs.html`, other build files and other reference files. |
| Make | Code and tests for the requirements of this file. |
| Done when | A person runs the test script and writes `docs/build/checks/20-data-safety.md` with `pass` on line 1. |

## 24.4 Files and card data

- **24.4.1** ID photos, signatures, import files and data copies must be in storage with no public address.
- **24.4.2** A link to a private file must work for 5 minutes at most.
- **24.4.3** The server must accept an upload only when it permits the real file type and the size.
- **24.4.4** The server must remove location and camera data from each uploaded photo.
- **24.4.5** If a guest types a card number in a chat or a form, the system must hide it before it saves the text.
- **24.4.6** When the server refuses an upload, the page must give the reason and keep the other typed fields.
- **24.4.7** The server must send each stored file with its real content type, and a file that is not an image must download.
- **24.4.8** The history of section 29 must show the owner each view of an ID photo or ID number.

## 24.5 Protection of web pages and requests

- **24.5.1** Each page must send headers that limit scripts and content types and that force secure connections.
- **24.5.2** Only the booking box pages must permit a frame on a different website.
- **24.5.3** The server must refuse a change request that does not come from its own pages or a signed sender.
- **24.5.4** The server must examine each input against its rules and refuse unknown fields.
- **24.5.5** The server must examine the signature of each message from a payment gateway, the channel service, LibreDesk and Meta before it reads the content.
- **24.5.6** The server must refuse a signed message with a time that is more than 5 minutes old.
- **24.5.7** The server must connect to an address that a hotel typed only with HTTPS and only on the public internet.
- **24.5.8** In each CSV file, a cell that starts with =, +, - or @ must get a quote mark before it.
- **24.5.9** Each request must have the limit that its request table gives, and a refused request must change nothing.

## 24.6 Records of access and server logs

- **24.6.1** The system must record each view of an ID photo or ID number, and each data file that staff save, with user and time.
- **24.6.2** Server logs must not hold passwords, secrets, card numbers, ID numbers or message texts.
- **24.6.3** The system must delete server logs after 30 days. (Open item A-64)

## 24.7 How long data stays

| Data | Time | After that time | Section |
|---|---|---|---|
| Cart in the browser | 7 days | Deleted | 3 |
| Saved cart link and email address | 7 days | Deleted | 3 |
| Request keys | 24 hours | Deleted | 3 |
| Search records | 24 months | Deleted | 3 |
| ID photos and ID numbers | 30 days after departure. The hotel can set 0 to 365 days | Deleted | 5, 7 |
| Coded ID number and birth date on a guest record | Until the guest record loses its personal data | Deleted | 15 |
| Chats with no booking | 12 months | Deleted | 14 |
| Guest record with no new stay | 60 months. The hotel can set 12 to 120 months | Personal data removed | 7, 15 |
| Name and text of a Google review | 30 days | Deleted | 16 |
| Import files | 30 days | Deleted | 21 |
| Account copy file | 7 days | Deleted | 22 |
| Message records | 24 months | Deleted | 23 |
| Server logs | 30 days | Deleted | 24 |
| Backups | 30 daily and 12 monthly copies | Deleted | 25 |
| Data of a closed account | 30 days after closing | Deleted, except records that law requires | 22 |
| Copy on a front desk device | 72 hours after the last refresh | Deleted | 30 |
| History of changes | 24 months | Deleted | 29 |
| Returned or disposed lost items | 12 months | Deleted | 31 |
| Weekly summaries | 24 months | Deleted | 32 |
| Bills, payments, receipts, invoices and statements | 10 years | Deleted | 24 |

- **24.7.1** The system must delete or remove each kind of data after the time of the table.
- **24.7.2** While the account is open, the system must keep bills, payments, receipts, invoices and statements for 10 years.
- **24.7.3** The team must get an alert when a kind of data is older than its limit.
- **24.7.4** A deletion job must delete a stored file before its record. If the storage fails, the record must stay for the next run.
- **24.7.5** Each deletion job must record the number of records that it deleted or changed.
- **24.7.6** After a restore from a backup, the team must run all deletion jobs before the service opens.
- **24.7.7** Where a deleted photo was, the screen must say that the system deleted it, and must give the date.

Indonesian tax law, article 28(11) of the tax procedures law, requires 10 years for books and their records ([source](https://news.ddtc.co.id/berita/nasional/1805429/alasan-dokumen-dasar-pembukuan-wajib-disimpan-selama-10-tahun)). Deleted data stays in backups until they expire.

## 24.8 A failure of data protection

A failure is a case where a person without permission gets, changes or loses personal data. [Article 46 of UU 27/2022](https://pasal.id/peraturan/uu/uu-no-27-tahun-2022/pasal-46) requires a written notice to the guests and the data protection agency within 3 x 24 hours. The hotel sends these notices.

- **24.8.1** The team must get an alert after 20 failed sign ins on one account in 10 minutes.
- **24.8.2** The team must be able to end all sessions and to change all keys of one account.
- **24.8.3** The team must record each failure with time found, data, accounts, actions and end.
- **24.8.4** The team must tell each affected hotel owner within 24 hours after it knows of a failure (M35). (Open item A-72)
- **24.8.5** The notice to the hotel must give the data, the time, the way it happened, the actions and a contact.
- **24.8.6** The team screen must show the time that remains of the 24 hours.
- **24.8.7** A case must stay open until the team records the actions and the end.

Screen or flow: Team screen for a data failure

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Found at | Time when the team learned of it. | 24.8.3 |
| 2 | What happened | Facts in plain words. | 24.8.3 |
| 3 | Data | Kinds of data. | 24.8.5 |
| 4 | Hotels | Accounts that the failure affects. | 24.8.4 |
| 5 | Time left | Hours that remain to tell the hotels. | 24.8.6 |
| 6 | End all sessions | Signs out each user of the account. | 24.8.2 |
| 7 | Tell the hotel | Sends M35 to the owners. | 24.8.4 |
| 8 | Close the case | Works after the team records actions and end. | 24.8.7 |

## 24.9 Other companies that receive data

| Company | Data it gets | Reason |
|---|---|---|
| Payment gateway of the hotel | Name, email, phone and amount | Payment |
| Channel service | Booking data, guest name and contact | Booking sites |
| Meta (WhatsApp) | Phone number and message | Messages |
| Email service | Email address and message | Messages |
| AI model provider | Chat text, hotel knowledge and report totals | Chat answers, reply drafts and weekly summaries |
| Cloudflare | Stored files, backups and bot check data | Storage and bot check |
| Server provider | All data on its servers, encrypted where 24.3 requires | Operation |
| Google | No guest data for reviews. See the next row for measurement | Reviews |
| Google and Meta measurement | Visit and booking events, only after permission | Measurement of the hotel (27.5) |
| Lock service | Door code, room and times | Door codes (33.2) |

- **24.9.1** The system must send each company only the data of the table.
- **24.9.2** The system must not send ID photos, ID numbers or payment data to the AI model provider.
- **24.9.3** The team must use AI services only with terms that forbid training on the data.

## 24.10 Data outside Indonesia

The server is in Singapore, and some companies of 24.9 are outside Indonesia. Article 56 of UU 27/2022 permits a transfer when the other country protects the data at the same level or higher. Without that level, the hotel needs binding protection rules or the permission of the guest.

- **24.10.1** The privacy notice must name each country that receives guest data. (Open item A-65)

## 24.11 Security tests

- **24.11.1** Each build must scan the code and its packages, and a critical fault must stop the release.
- **24.11.2** A build must fail when it finds a key or password in the code.
- **24.11.3** A security company must test the system before the first hotel goes live, and then each year. (Open item A-66)
- **24.11.4** The website must give a contact address for reports of security faults.

## Test script

A second person runs each test by hand and marks the result. The next build file starts when all tests pass.

### T-425

- Set up: An ID photo, a renamed program file and a chat with a card number
- Do: Open the link after 6 minutes, upload, send
- Expect: The link ended. The upload is refused. The photo has no location. The number is hidden.
- Requirements: 24.4.1, 24.4.2, 24.4.3, 24.4.4, 24.4.5
- [ ] Pass
- [ ] Fail, because:

### T-426

- Set up: A form on a different website, a wrong signature and an old message
- Do: Send each
- Expect: All refused. Only the booking box loads in a frame.
- Requirements: 24.5.1, 24.5.2, 24.5.3, 24.5.4, 24.5.5, 24.5.6
- [ ] Pass
- [ ] Fail, because:

### T-427

- Set up: A calendar link to an internal address, a guest name "=1+1" and 100 sign ins
- Do: Save, export, send
- Expect: The link is refused. The cell has a quote mark. The limit stops the sign ins.
- Requirements: 24.5.7, 24.5.8, 24.5.9
- [ ] Pass
- [ ] Fail, because:

### T-428

- Set up: A check-in with ID and a sign in
- Do: View the ID, read the logs, run the clock 31 days
- Expect: A view record exists. Logs hold no secret or text. Old logs are deleted.
- Requirements: 24.6.1, 24.6.2, 24.6.3
- [ ] Pass
- [ ] Fail, because:

### T-429

- Set up: Records past each limit, one bill 9 years old
- Do: Run the jobs, then block one job
- Expect: All old data goes. The bill stays. The blocked job makes an alert.
- Requirements: 24.7.1, 24.7.2, 24.7.3
- [ ] Pass
- [ ] Fail, because:

### T-430

- Set up: 25 failed sign ins and a test failure
- Do: Record the failure, end sessions
- Expect: The team gets an alert. Sessions end. The hotel gets M35 with the facts.
- Requirements: 24.8.1, 24.8.2, 24.8.3, 24.8.4, 24.8.5
- [ ] Pass
- [ ] Fail, because:

### T-431

- Set up: The list of companies and a chat with an ID photo
- Do: Look at the calls sent and the contracts
- Expect: Only listed data goes. No ID or payment data goes to the AI. The notice names the countries.
- Requirements: 24.9.1, 24.9.2, 24.9.3, 24.10.1
- [ ] Pass
- [ ] Fail, because:

### T-432

- Set up: A build with a test key and a package with a critical fault
- Do: Build and open the website
- Expect: The build stops. A contact for reports shows. A test report exists before launch.
- Requirements: 24.11.1, 24.11.2, 24.11.3, 24.11.4
- [ ] Pass
- [ ] Fail, because:

### T-435

- Set up: A renamed program file and a PDF file
- Do: Upload, download, view an ID, open History
- Expect: The refusal gives the reason and keeps the fields. The PDF downloads. The view shows in History.
- Requirements: 24.4.6, 24.4.7, 24.4.8
- [ ] Pass
- [ ] Fail, because:

### T-436

- Set up: An old ID photo and a file storage that fails
- Do: Run the job, repair the storage, run again, restore a backup
- Expect: The record stays after the failure, then goes. Counts are saved. The jobs delete the restored data again. The screen gives the date.
- Requirements: 24.7.4, 24.7.5, 24.7.6, 24.7.7
- [ ] Pass
- [ ] Fail, because:

### T-437

- Set up: A recorded failure with no actions
- Do: Open the team screen after 3 hours, close the case
- Expect: 21 hours show. The close button does not work before actions and end.
- Requirements: 24.8.6, 24.8.7
- [ ] Pass
- [ ] Fail, because:
