# 02 Staff accounts and sign in

Release 1, build file 2 of 24.

## Before you start

| Item | Content |
|---|---|
| Read first | This file and `docs/build/CHECKLIST.md`. |
| Read for screens and messages | `docs/build/reference/section-26.md` |
| Read for tables | `docs/build/reference/section-26-data.md` |
| Read for requests | `docs/build/reference/section-26-requests.md` |
| Do not read | `docs/srs/rezervate-hotels/srs.html`, other build files and other reference files. |
| Make | Code and tests for the requirements of this file. |
| Done when | A person runs the test script and writes `docs/build/checks/02-accounts.md` with `pass` on line 1. |

## 26.1 Roles and permissions

- **26.1.1** Each staff account must have exactly 1 role: owner, manager, front desk, accountant, marketing or housekeeping. (Open item A-17)
- **26.1.2** The system must permit each action only to the roles that the table below shows.
- **26.1.3** The server must examine the permission of each request, also when the menu hides the action.
- **26.1.4** An owner must be able to limit a user to some hotels and rooms.
- **26.1.5** A limited user must get "not found" for records outside the limit.
- **26.1.6** A housekeeping user must see only the cleaning list, the checklists, the fault report form and the found item form.

| Action | Owner | Manager | Front desk | Accountant | Marketing | Housekeeping |
|---|---|---|---|---|---|---|
| See bookings | Yes | Yes | Yes | Yes | No | No |
| Correct guest data, cancel, answer requests, send messages again | Yes | Yes | Yes | No | No | No |
| Record money received at the hotel | Yes | Yes | Yes | Yes | No | No |
| Open online check-in data | Yes | Yes | Yes | No | No | No |
| Approve and record refunds | Yes | Yes | No | Yes | No | No |
| Reject refunds | Yes | Yes | No | No | No | No |
| Export bookings | Yes | Yes | No | Yes | No | No |
| Change rooms, prices, rate plans and rules | Yes | Yes | No | No | No | No |
| Read rooms, prices, rate plans and rules | Yes | Yes | Yes | Yes | Yes | No |
| Close and open room dates | Yes | Yes | Yes | No | No | No |
| Change extras and vouchers | Yes | Yes | No | No | Yes | No |
| Mark a guest | Yes | Yes | No | No | No | No |
| Read the hotel profile and setup list | Yes | Yes | No | No | No | No |
| Change hotel profile, settings, keys and staff accounts | Yes | No | No | No | No | No |
| Open online booking | Yes | No | No | No | No | No |
| Change own name, language and password | Yes | Yes | Yes | Yes | Yes | Yes |
| See the calendar | Yes | Yes | Yes | Yes | No | No |
| Move or change a booking, and make a booking | Yes | Yes | Yes | No | No | No |
| Check in and check out | Yes | Yes | Yes | No | No | No |
| Change a price or pass a stay rule, with a reason | Yes | Yes | No | No | No | No |
| See bills, add charges and record deposits | Yes | Yes | Yes | Yes | No | No |
| Reverse a bill line | Yes | Yes | No | Yes | No | No |
| Open and close own cash shift | Yes | Yes | Yes | Yes | No | No |
| See all cash shifts | Yes | Yes | No | Yes | No | No |
| Close the day | Yes | Yes | Yes | No | No | No |
| Lock a month | Yes | No | No | Yes | No | No |
| Download the day records | Yes | No | No | Yes | No | No |
| See and close alerts | Yes | Yes | Yes | Yes | No | No |
| See chat usage | Yes | Yes | No | No | No | No |
| Mark a room inspected or out of order | Yes | Yes | Yes | No | No | No |
| Give cleaning tasks and change checklist points | Yes | Yes | No | No | No | No |
| See the cleaning list | Yes | Yes | Yes | No | No | Yes |
| Start and finish cleaning tasks | Yes | Yes | No | No | No | Yes |
| Report a room fault | Yes | Yes | Yes | No | No | Yes |
| Add or stop a booking site connection, and change its links | Yes | Yes | No | No | No | No |
| See booking sites and resolve conflicts | Yes | Yes | Yes | No | No | No |
| Read and answer chats | Yes | Yes | Yes | No | No | No |
| Change chat knowledge and message texts | Yes | Yes | No | No | No | No |
| Send marketing messages | Yes | Yes | No | No | No | No |
| See guest records | Yes | Yes | Yes | Yes | Yes | No |
| Join guest records and save guest lists | Yes | Yes | No | No | No | No |
| Record data requests, give copies and delete guest data | Yes | Yes | No | No | No | No |
| See reviews and write reply drafts | Yes | Yes | Yes | No | Yes | No |
| Approve review replies and choose website comments | Yes | Yes | No | No | No | No |
| See reports (17.5) | Yes | Yes | Home only | Yes | 2 reports | No |
| Make offers, hold group rooms and add guest names | Yes | Yes | Yes | No | No | No |
| Record group payments and payment links | Yes | Yes | Yes | Yes | No | No |
| Manage room owners and statements | Yes | No | No | Yes | No | No |
| Change guide sections | Yes | Yes | No | No | Yes | No |
| Change services and their rules | Yes | Yes | No | No | No | No |
| Handle guest orders and problem reports | Yes | Yes | Yes | No | No | No |
| Print room QR codes | Yes | Yes | No | No | Yes | No |
| See tips | Yes | Yes | No | Yes | No | No |
| Import data and undo an import | Yes | No | No | No | No | No |
| Ask for an account copy and approve support access | Yes | No | No | No | No | No |
| Accept the data processing terms | Yes | No | No | No | No | No |
| Make booking links | Yes | Yes | Yes | No | Yes | No |
| Change the booking box, web address and measurement IDs | Yes | No | No | No | No | No |
| Make company accounts and invoices | Yes | Yes | No | Yes | No | No |
| Link bookings and move bill lines to a company account | Yes | Yes | Yes | Yes | No | No |
| Set account codes and make accounting exports | Yes | No | No | Yes | No | No |
| Read the tax report | Yes | Yes | No | Yes | No | No |
| See the History screen | Yes | Yes | No | Money only | No | No |
| See the history of one booking | Yes | Yes | Yes | No | No | No |
| Download the history list | Yes | No | No | No | No | No |
| Mark or remove a front desk device | Yes | Yes | No | No | No | No |
| Assign faults and plan repeating work | Yes | Yes | No | No | No | No |
| Record repair cost | Yes | Yes | No | Yes | No | No |
| Record found items | Yes | Yes | Yes | No | No | Yes |
| Message a guest about an item and close it | Yes | Yes | Yes | No | No | No |
| See weekly summaries and mark suggestions | Yes | Yes | No | No | No | No |
| Turn weekly summaries on or off | Yes | No | No | No | No | No |
| Save door codes | Yes | Yes | Yes | No | No | No |
| Change the lock service and connection keys | Yes | No | No | No | No | No |
| Save guest groups and use sentence filters | Yes | Yes | No | No | Yes | No |
| Set loyalty levels and automatic offers | Yes | Yes | No | No | No | No |
| Turn Google hotel search on or off | Yes | Yes | No | No | No | No |
| See and type nearby hotel prices | Yes | Yes | No | No | No | No |
| Add languages and approve hotel texts | Yes | Yes | No | No | No | No |
| Upload reviews from a file | Yes | Yes | No | No | No | No |
| Turn on own phone alerts | Yes | Yes | Yes | Yes | Yes | Yes |

## 26.2 Invite a person

- **26.2.1** Only an owner must be able to invite a person, with name, email, role, hotels and rooms.
- **26.2.2** The invitation link must work for 72 hours and let the person set a password.
- **26.2.3** An email address must belong to only 1 staff account in a business.
- **26.2.4** A password must have 12 to 200 characters and must not be a common password.
- **26.2.5** The system must store each password only as an Argon2id hash value.
- **26.2.6** An invitation link and a password link must work one time only.
- **26.2.7** A link that a person used, or that ended, must show a message and no account data.
- **26.2.8** The staff list must show Invited until the person sets a password.
- **26.2.9** An owner must be able to send an invitation again. The new link must end the earlier link.
- **26.2.10** A switch off must end the sessions and links of that account. An owner must be able to switch it on again.

Screen or flow: Staff accounts

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Invite button | Opens the form. | 26.2.1 |
| 2 | Staff list | Name, email, role and last sign in. | 26.1.1 |
| 3 | Role column | One role for each person. | 26.1.1 |
| 4 | Email | Used one time in a business. | 26.2.3 |
| 5 | Role list | Each role with a short description. | 26.1.2 |
| 6 | Hotels and rooms | Limits of the account. | 26.1.4 |
| 7 | Send button | Sends the invitation. | 26.2.2 |

Screen or flow: Account of one staff member

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Name and role | One of the 6 roles. | 26.1.1 |
| 2 | Hotels and rooms | Limits of the account. | 26.1.4 |
| 3 | Reset the second code | Removes it. The next sign in sets it up. | 26.5.5 |
| 4 | Send invitation again | Works while the account shows Invited. | 26.2.9 |
| 5 | Switch off | Ends sessions and links. | 26.2.10 |
| 6 | Session note | Says that a change ends sessions. | 26.5.3 |
| 7 | Owner note | Shown when no other active owner exists. | 26.5.4 |

## 26.3 Sign in

- **26.3.1** Staff must sign in with email and password.
- **26.3.2** A wrong email and a wrong password must give the same answer in the same time.
- **26.3.3** Owner, manager and accountant users must also enter a second code from an app or an email.
- **26.3.4** An app code must work only one time.
- **26.3.5** An email code must work for 10 minutes.
- **26.3.6** After 5 wrong tries, the system must refuse more tries for 15 minutes.
- **26.3.7** A user who needs a second code must set it up before the first session starts.
- **26.3.8** An email code must end after 5 wrong tries.
- **26.3.9** The system must send at most 1 code email or password email to an address in 60 seconds.
- **26.3.10** The request for a password link must give the same answer for a known and an unknown email address.
- **26.3.11** Each password field must have a button that shows the text.
- **26.3.12** Password fields and code fields must permit paste and password managers.
- **26.3.13** A staff member must be able to set a new password with an email link that works for 60 minutes and one time.
- **26.3.14** A password reset must end all sessions of that user.

Screen or flow: Staff sign in, two steps

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Email | Address of the account. | 26.3.1 |
| 2 | Password | Hidden, with a button to show it. | 26.3.1 |
| 3 | Sign in button | One answer for a wrong email or password. | 26.3.2 |
| 4 | Forgot password | Sends the reset link. | 26.3.13 |
| 5 | Code source | App or email. | 26.3.3 |
| 6 | Code boxes | 6 digits. | 26.3.4 |
| 7 | Confirm button | Ends the sign in. | 26.3.3 |

Screen or flow: Set up of the second code

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Picture | A code app reads it. | 26.3.7 |
| 2 | Key | For typing by hand. | 26.3.7 |
| 3 | Code boxes | First code from the app. | 26.3.4 |
| 4 | Turn on | Ends the set up. | 26.3.7 |
| 5 | Email codes | The other way to get codes. | 26.3.3 |

## 26.4 Sessions

- **26.4.1** A staff session must end after 12 hours without use.
- **26.4.2** A staff session must end after 7 days, also when the user is active.
- **26.4.3** The session must be in a cookie that scripts cannot read, that goes only over HTTPS and that other websites cannot send.
- **26.4.4** The database must hold only the SHA-256 value of a session cookie.
- **26.4.5** When a session ends during work, the system must ask the person to sign in and then open the same page.
- **26.4.6** After a session ends, the screen must show no data of the account.

## 26.5 Changes of an account

- **26.5.1** Staff must be able to change their own name, language, password and active hotel.
- **26.5.2** A new password must end the other sessions of that user.
- **26.5.3** A change of role, or a switched off account, must end all sessions of that user at once.
- **26.5.4** A business must always have at least 1 active owner.
- **26.5.5** An owner must be able to reset the second factor of a user.
- **26.5.6** The system must record each sign in and each change of a staff account.
- **26.5.7** When a new role needs a second code, the next sign in must set it up.
- **26.5.8** The system must send the person an email after a change of the password or the second code (M46). (Open item A-95)
- **26.5.9** If the only owner cannot sign in, the team must record proof of identity before it changes the account. (Open item A-93)

Screen or flow: Own account

| No. | Element | Behavior | Requirement |
|---|---|---|---|
| 1 | Name | 2 to 120 characters. | 26.5.1 |
| 2 | Language | English or Indonesian. | 26.5.1 |
| 3 | Active hotel | Hotels inside the limit of the user. | 26.5.1 |
| 4 | New password | Needs the current password. | 26.5.2 |
| 5 | Change second code | App or email. | 26.3.7 |
| 6 | Save | Writes the changes and the history. | 26.5.6 |
| 7 | Result | Says what changed. | 26.5.8 |

## 26.6 Speed and security

- **26.6.1** 95 of 100 sign ins must answer in less than 2 seconds. (Open item A-71)
- **26.6.2** A person must be able to sign in and manage staff accounts with only a keyboard.

## Test script

A second person runs each test by hand and marks the result. The next build file starts when all tests pass.

### T-452

- Set up: One user for each role
- Do: Send each staff request directly
- Expect: Each role gets only its actions. Housekeeping sees only the cleaning list.
- Requirements: 26.1.1, 26.1.2, 26.1.3, 26.1.6
- [ ] Pass
- [ ] Fail, because:

### T-453

- Set up: Wayan limited to 1 hotel
- Do: Open a booking of a second hotel
- Expect: "Not found".
- Requirements: 26.1.4, 26.1.5
- [ ] Pass
- [ ] Fail, because:

### T-454

- Set up: Owner invites Kadek
- Do: Use the link after 73 hours, then invite the same email, then set "password1234"
- Expect: Link fails, email fails, password fails. The database holds a hash only.
- Requirements: 26.2.1, 26.2.2, 26.2.3, 26.2.4, 26.2.5
- [ ] Pass
- [ ] Fail, because:

### T-455

- Set up: Made with an app code
- Do: Wrong email, wrong password, reuse a code, then 5 wrong tries
- Expect: Same answer for both. The reused code fails. The sixth try is refused.
- Requirements: 26.3.1, 26.3.2, 26.3.3, 26.3.4, 26.3.5, 26.3.6
- [ ] Pass
- [ ] Fail, because:

### T-456

- Set up: Signed in user
- Do: Run the clock 13 hours, then use a session daily for 8 days
- Expect: Both end.
- Requirements: 26.4.1, 26.4.2
- [ ] Pass
- [ ] Fail, because:

### T-457

- Set up: 2 open sessions
- Do: Reset the password and use the link again
- Expect: Both sessions end. The second use fails.
- Requirements: 26.3.13, 26.3.14
- [ ] Pass
- [ ] Fail, because:

### T-458

- Set up: Made is the only owner
- Do: Change own password, switch off Wayan, switch off Made, reset the code of Putu
- Expect: Sessions end as described. Made stays active. Each change is recorded.
- Requirements: 26.5.1, 26.5.2, 26.5.3, 26.5.4, 26.5.5, 26.5.6
- [ ] Pass
- [ ] Fail, because:

### T-459

- Set up: An invitation to Kadek
- Do: Send it again, use the old link, use the new link two times, switch Kadek off and on
- Expect: The old link and the second use fail and show no data. The list shows Invited, then Active.
- Requirements: 26.2.6, 26.2.7, 26.2.8, 26.2.9, 26.2.10
- [ ] Pass
- [ ] Fail, because:

### T-460

- Set up: A new accountant
- Do: Sign in, type 5 wrong email codes, ask for 2 links in 10 seconds, ask for an unknown address
- Expect: The second code is set up first. The code ends. 1 email goes. Both answers are the same. Paste and Show work.
- Requirements: 26.3.7, 26.3.8, 26.3.9, 26.3.10, 26.3.11, 26.3.12
- [ ] Pass
- [ ] Fail, because:

### T-461

- Set up: A session on the calendar
- Do: Read the cookie with a script, read the database, end the session, sign in
- Expect: The script reads nothing. The database has no cookie value. No data shows after the end. The calendar opens again.
- Requirements: 26.4.3, 26.4.4, 26.4.5, 26.4.6
- [ ] Pass
- [ ] Fail, because:

### T-462

- Set up: Wayan becomes manager and the only owner loses the app and the email
- Do: Sign in, change a password, ask the team
- Expect: The code set up shows. M46 arrives. The team records proof before it changes the account.
- Requirements: 26.5.7, 26.5.8, 26.5.9
- [ ] Pass
- [ ] Fail, because:

### T-463

- Set up: 100 sign ins
- Do: Sign in and invite with a keyboard only
- Expect: The time target passes. All steps work.
- Requirements: 26.6.1, 26.6.2
- [ ] Pass
- [ ] Fail, because:
