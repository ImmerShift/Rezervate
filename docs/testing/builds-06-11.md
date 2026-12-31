# Test builds 06 to 11 by hand

For the person who tests. Allow about 2 hours, plus the setup.
Builds 06 to 11 are search, room hold, payment, bills, messages and the guest page.

The full test cases are the "Test script" parts of [the build files](../build/release-1/).
This page says which cases to run now, and adds checks for problems that are now fixed.

## Before you start

1. Follow all of [setup.md](../setup.md). Use the branch with the fixes until it is merged:
   `git checkout claude/project-thread-x0bum8`, then `pnpm install`.
2. Run `pnpm services` and `pnpm db:migrate`.
3. Make a test hotel: `pnpm db:create-hotel melati "Melati Villas" "Made" made@example.test`.
   Keep the temporary password that it prints.
4. Run `pnpm dev`. Open `http://melati.localhost:3000/admin`. Sign in and set up the second code.
5. Do tests 2, 5 and 7 of [Section D](section-d.md) to make rooms, prices and an extra.
6. Add a cancel rule and a rate plan that ask for no deposit (0 percent). Then guests pay at the hotel.
7. Add 1 photo to each room. Finish each step on "Setup".
8. On "Setup", turn on online booking. Copy the booking address.

No email leaves your computer. Each email is a file in `apps/api/.outbox`.

Do each test on a phone size screen first. Mark each test `pass` or `fail`.
For a fail, write what you did and what you saw.

## Test 1. Automatic checks

Run `pnpm check`, then `pnpm build`.

Expect: both end with no error. The test list says `fail 0` and `skipped 0`.

## Test 2. Search and cart

Run these cases from build files 06 and 07:
T-01, T-02, T-05, T-09, T-12, T-14, T-18, T-20 and T-21.

## Test 3. Book and pay at the hotel (T-32)

1. Book a room for 2 nights. Select "Confirm booking".
2. Expect: the booking page shows the booking number and the balance.
3. Open `apps/api/.outbox`. Expect: 1 confirmation email to the guest.
4. Expect: 1 notice email to the owner.

## Test 4. Last room

1. Open the same 1 room for the same dates in 2 browsers. Go to the last page in both.
2. Confirm in the first browser, then in the second.
3. Expect: the second says that the room is not available. The first booking stays.

## Test 5. Bill

1. As staff, open "Bookings", then the booking of test 3, then "Open bill".
2. Open the same bill in 2 browser tabs. Expect: the room charge shows 1 time.
3. Add a charge of Rp 50.000. Move it to part B.
4. Try to move the first line of that charge again. Expect: it is not possible.
5. Look at parts A, B and C. Expect: the service charge and tax of that charge moved with it.
6. Open the booking page of the guest. Expect: the charge shows 1 time, with the date you added it.
7. As owner, reverse that charge. Expect: its service charge and tax are reversed too.

## Test 6. Guest sign in

1. Open `/booking/sign-in` on the booking address. Ask for a code with the email of test 3.
2. Read the code in `apps/api/.outbox`. Type it. Expect: the list shows the booking.
3. Sign out. Ask for a code 2 times in 1 minute. Expect: the second time, no new email arrives.

## Test 7. Booking page with no payment gateway

1. Open the booking page from the confirmation email.
2. Expect: the page opens in a few seconds. It does not stay on "loading".
3. Expect: there is no Pay button.

## Test 8. Cancel request and change request (T-82, T-84)

Run T-82 and T-84 from build file 11.

## Tests that wait

T-36 to T-49, T-74 to T-76, T-159 and T-172 need a test account of a payment gateway.
The gateway must also reach the computer from the internet. Run them on the test server.
The automatic tests cover the payment messages.

WhatsApp messages do not work yet. No message service is connected.

## Problems that are known

Do not report these again.

- A change of bill part does not move the service charge and tax of the room charges of the booking.
- The settings for messages M02, M15, M16, M25 and M27 change nothing.
- The confirmation email of a pay at hotel booking says "Paid: Rp 0".

## Test 9. Same email, other name

1. Book with the email of test 3, but type a different name and number.
2. As staff, open "Bookings". Expect: the booking of test 3 keeps its own name.

## Result

| Test | Result | Note |
|---|---|---|
| 1 | | |
| 2 | | |
| 3 | | |
| 4 | | |
| 5 | | |
| 6 | | |
| 7 | | |
| 8 | | |
| 9 | | |
