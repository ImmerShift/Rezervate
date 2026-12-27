# Test Section D by hand

For the person who tests. It takes about 75 minutes, plus the setup.
Section D is rooms and prices (build files 04 and 05).

## Before you start

1. Follow all of [setup.md](../setup.md). Use the branch of Section D until it is merged:
   `git checkout claude/section-d-rooms`, then `pnpm install`.
2. Run `pnpm services` and `pnpm db:migrate`.
3. Make a test hotel: `pnpm db:create-hotel melati "Melati Villas" "Made" made@example.test`.
   Keep the temporary password that it prints.
4. Run `pnpm dev`. Open `http://melati.localhost:3000/admin`. Sign in and set up the second code.
5. Prepare 2 photos that are 1600 pixels wide or more, and 1 small photo.

Do the tests on a computer, then do tests 2, 4 and 6 on a phone.
Mark each test `pass` or `fail`. For a fail, write what you did and what you saw.

## Test 1. Automatic checks

Run `pnpm check`, then `pnpm build`.

Expect: both end with no error. The test list says `fail 0` and `skipped 0`.

## Test 2. Rooms (T-129, T-134)

1. Open "Rooms". Add a type: code VILLA, name Whole Villa, one of a kind, 6 guests in the price,
   8 guests at most, Rp 3.500.000 a night.
2. Add its room. Expect: a second room in this type fails.
3. Add a type with many rooms, code GARDEN, and the rooms G1 and G2.
4. Type a used code. Expect: it fails and your typed values stay.
5. Change a field and close the panel. Expect: "Leave without saving?".

## Test 3. Villa with rooms inside, and closed dates (T-151, T-152)

1. Edit the villa. Tick G1 and G2 under the rooms inside. Save.
2. Close G1 for 3 nights next month.
3. Try to close the villa for 1 of those nights. Expect: it fails and names the date.
4. Open G1 again. Close the villa. Expect: G1 and G2 cannot be closed for those nights.

## Test 4. Photos (T-133, T-144)

1. Open "Photos" of the villa. Add the 2 large photos and the small one, each with a description.
2. Expect: 2 photos save. The small one is refused.
3. Make the second photo the cover. Remove the other one.
4. Open the file window and cancel it. Expect: the panel stays open.

## Test 5. Prices (T-135 to T-137, T-143)

1. Open "Rates". Expect: the calendar shows Rp 3.500.000 for the villa.
2. "Change prices": set Friday and Saturday to Rp 4.200.000 for 3 weeks. Expect: only those days change.
3. Add a season "High season" for July and August. Type 5.000.000 for the villa and 0 for the other rooms.
   Expect: in July the villa shows 5.000.000 and the other rooms keep their price.
4. Copy the seasons to the next year with 10 percent. Expect: 5.500.000 there.
5. In "Weekdays", raise Saturday by 10 percent. Expect: the sample price shows it.
6. Open the same season in 2 browser tabs. Save the first, then the second. Expect: the second is refused.

## Test 6. Cancel rules, rate plans and house rules (T-139 to T-141)

1. Open "Rate plans", tab "Cancel rules". Add a rule from "Moderate". Read the example dates.
2. Type 2 steps with the same number of days. Expect: it fails.
3. Add a rate plan with -10 percent for the villa. Then type 250 percent. Expect: it fails.
4. Save the house rules 2 times. Expect: version 2.
5. Open "Setup". Expect: rooms, rates, cancel rule and house rules are done.

## Test 7. Vouchers and extras (T-142, T-149)

1. Open "Vouchers". Add a voucher with 85 percent. Expect: it fails. Save it with 15 percent.
2. Add the same code in small letters. Expect: "This code is already used.".
3. Add an extra "Airport pickup" for each stay.

## Test 8. Roles

1. Add a front desk user and sign in as that user.
2. Expect: "Rooms", "Rates", "Rate plans" and "Vouchers" open. Prices and rules cannot be changed.
   Dates can be closed.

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
