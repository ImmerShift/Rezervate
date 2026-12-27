# Test Section B by hand

For the person who tests. It takes about 80 minutes, plus the setup.
Section B is staff accounts and sign in (build file 02).

## Before you start

1. Follow all of [setup.md](../setup.md). Use the branch of Section B until it is merged:
   `git checkout claude/section-b-sign-in`, then `pnpm install`.
2. Make sure that `.env` has `ENCRYPTION_KEYS` and `MAIL_OUTBOX=.outbox`.
3. Run `pnpm services`, `pnpm db:migrate` and `pnpm db:sample`. Keep the password that it prints.
4. Run `pnpm dev`.
5. Each email is a new file in `apps/api/.outbox`. No email leaves your computer.
6. Get a code app on your phone, for example Google Authenticator.

The hotel address is `http://sample.localhost:3000/admin`. Use Chrome, Edge or Firefox.
The accounts are `made@example.test` (owner), `wayan@example.test` (front desk) and `putu@example.test` (accountant).

Mark each test `pass` or `fail`. For a fail, write what you did and what you saw.

## Test 1. Automatic checks

Run `pnpm check`, then `pnpm build`.

Expect: both end with no error. The test list says `fail 0` and `skipped 0`.
These tests cover the time limits: a link of 72 hours and of 60 minutes, an email code of 10 minutes, and
a session of 12 hours without use (T-457, T-459). A test of 7 days by hand is not necessary.

## Test 2. Sign in and the second code (T-458, T-464)

1. Open the hotel address. Expect: the sign in page.
2. Type a wrong password for Wayan. Then type an unknown email. Expect: the same message both times.
3. Press "Show". Expect: you see the password. Paste a password. Expect: it works.
4. Sign in as Wayan. Expect: the Alerts page. The menu has no "Vouchers", "Settings" or "Staff".
5. Press F12, open the console and type `document.cookie`. Expect: an empty text.
6. Sign out. Press the back button of the browser. Expect: no name and no data of the hotel.
7. Sign in as Made. Expect: "Set up a second code". Press "Use a code app".
8. Add the key to your code app. Type the 6 digits and press "Turn on". Expect: the Alerts page.
   A new file in `.outbox` says that the second code was turned on.
9. Sign out. Sign in as Made again and type a code from the app. Sign out at once, sign in again and type
   the same code. Expect: "That code is not right."
10. Sign in as Putu. Press "Get codes by email". Type the code from the newest file. Expect: you are inside.
11. Sign out and wait 1 minute. Sign in as Putu again. Type a wrong code 5 times, then the right code.
    Expect: "Too many tries. Wait 15 minutes."

## Test 3. Invite a person (T-457, T-462)

1. Sign in as Made and open "Staff".
2. Press "Invite a person". Invite `kadek@example.test` as front desk.
   Expect: the list shows Kadek as "Invited".
3. Invite the same email again. Expect: "An account already uses this email or phone number."
4. Open Kadek in the list. Press "Send the invitation again".
5. Open the link of the first invitation file. Type a password and save. Expect: "This link does not work."
6. Open the link of the newest file. Type `password1234`. Expect: the password is refused.
7. Type a password of your own with 12 characters or more. Expect: "Your password is saved."
8. Open the same link again and save a password. Expect: "This link does not work."
9. Sign in as Kadek in a private window. In the window of Made, load "Staff" again.
   Expect: Kadek is "Active".

## Test 4. A forgotten password (T-460, T-463)

1. Sign in as Wayan in 2 different browsers.
2. In a private window, open the sign in page and press "I forgot my password". Type Wayan's email.
   Do it 2 times in 10 seconds. Then type an unknown email.
   Expect: the same answer each time, and only 1 new file in `.outbox`.
3. Open the link in the file and set a new password. Expect: a second file says that the password changed.
4. Load a page in the 2 browsers. Expect: both ask you to sign in.
5. Open the link again and save. Expect: "This link does not work."

## Test 5. Change accounts (T-461, T-465)

1. Made is signed in on "Staff". Open Made. Expect: no "Switch off" button, and the role is locked.
2. Keep Wayan signed in on a different browser. Change Wayan to manager.
   Expect: Wayan must sign in again, and then must set up a second code.
3. Switch Kadek off. Expect: Kadek is signed out and cannot sign in. Switch Kadek on. Expect: Kadek can sign in.
4. Open Putu and press "Remove the second code". Expect: the next sign in of Putu sets it up again.
5. Open "My account". Change your name and your language. Expect: the words change to Indonesian.
   Note each Indonesian word that sounds wrong. Change it back.
6. Change your password with a wrong current password. Expect: it is refused.
7. Change it with the right one. Expect: you stay signed in, and your other browsers must sign in again.

## Test 6. Keyboard, phone and speed (T-466)

1. Do steps 1 to 4 of test 3 with only the keyboard (Tab, Shift+Tab, Enter, Esc), with a new email.
2. Make the window narrow, or use the phone view of the browser (F12) at 360 wide.
   Open the sign in page, "Staff" and "My account". Expect: no page scrolls to the side.
3. Sign in 10 times. Expect: each time takes less than 2 seconds.

## Test 7. Photos, job titles and phone numbers

These items are not yet in the SRS. The founder asked for them on 2026-12-27.

1. Sign in as Made. Open "My account". Choose a photo. Expect: the photo shows at the menu too.
2. Type a job title and save. Add your phone number with your password.
3. Sign out. Sign in with the phone number. Expect: you are inside.
4. Open "Staff". Open Wayan, add a photo and a job title. Expect: the list shows both.
5. Invite "Kadek Two" as housekeeping with a phone number and no email.
   Expect: a temporary password that shows 1 time.
6. In a private window, sign in with that phone number and password.
   Expect: "Choose your own password". No other page opens before that.
7. Make Wayan a manager. Sign in as Wayan and open "Staff".
   Expect: no owner and no other manager in the list, and no role or switch buttons.
8. In "My account", add a new email address. Expect: the address changes only after you type the code
   from the newest file in `.outbox`.

## Test 8. A locked out owner

1. As Made, invite `it@example.test` as "IT support". Open the link in the file and set a password.
2. Sign in as that person and set up a second code. Expect: the page "Help an owner", and no other pages.
3. Press "Send a password link". Expect: the answer shows no link. The newest file goes to Made.
4. Press "Remove the second code". Expect: Made is signed out, and a file tells Made.
5. For the Rezervate team step, run
   `pnpm db:recover-owner sample made@example.test "Test by hand" "Your name"`.
   Expect: a temporary password. Made signs in with it, chooses an own one and sets up the second code.

## Not in this test

| Requirement | Test | Why |
|---|---|---|
| 26.1.5 | T-456 | No bookings or rooms exist yet. Build files 04 and later add them. |
| 26.1.6 | T-455 | The cleaning pages do not exist yet. A housekeeping user sees no pages. |
| 26.5.9 | T-465 | Test 8 tries the command. The rule for the proof of the owner is not written yet (open item A-93). |

## Write the result

Make the file `docs/build/checks/02-accounts.md`. Only the person who ran the tests writes `pass`.

```text
pass
2027-01-05, <your name>. Windows 11, Chrome.
Not tested: 26.1.5, 26.1.6.
```

For a fail, line 1 is `fail: <the reason>`.
