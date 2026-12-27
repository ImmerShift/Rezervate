# Test Section C by hand

For the person who tests. It takes about 60 minutes, plus the setup.
Section C is hotel setup (build file 03).

## Before you start

1. Follow all of [setup.md](../setup.md). Use the branch of Section C until it is merged:
   `git checkout claude/section-c-setup`, then `pnpm install`.
2. Run `pnpm services` and `pnpm db:migrate`.
3. Make a test hotel: `pnpm db:create-hotel melati "Melati Villas" "Made" made@example.test`.
   Keep the temporary password that it prints.
4. Run `pnpm dev`. Open `http://melati.localhost:3000/admin` in Chrome, Edge or Firefox.

Mark each test `pass` or `fail`. For a fail, write what you did and what you saw.

## Test 1. Automatic checks

Run `pnpm check`, then `pnpm build`.

Expect: both end with no error. The test list says `fail 0` and `skipped 0`.

## Test 2. First sign in and the setup list

1. Sign in with the temporary password. Set up the second code. Choose a new password.
2. Open "Setup". Expect: 8 steps. "Second sign-in code" is done. A card shows the data terms as "To do".
3. Expect: "Open online booking" is off. Rooms, rates, cancel rule, house rules and payment keys say that
   their screens are not built yet.
4. Open `http://melati.localhost:3000`. Expect: the hotel does not take online bookings.

## Test 3. Data processing terms (24.1)

1. Press "Open the terms". Read them and the list of companies.
2. Tick the box and press "Accept the terms". Expect: the message, and your name in "Acceptances".
3. Expect: the notice at the top of the other pages is gone.

## Test 4. Hotel details (T-154, T-155, T-168)

1. Open "Settings". Fill the address, WhatsApp number and email. Save.
2. Set "Departure until" to 16:00 and save. Expect: it fails and your typed values stay.
3. Open the hotel page again. Expect: the address and your contact show.
4. Add a second hotel. Expect: a hotel list shows at the top. Change the hotel. Expect: its own values.

## Test 5. Tax and money (T-156, T-157, T-158)

1. Type 31 percent. Expect: it fails.
2. Set 10 and 10, added, with tax on the service charge. Expect: a sample total of Rp 1,210,000.
3. Select AUD. The worker reads the rates, so wait 1 minute. Set a fixed rate and remove it.

## Test 6. Look (T-161, T-170)

1. Upload an SVG logo. Expect: it fails. Upload a PNG.
2. Pick a light yellow. Expect: a warning. The preview changes before you save.
3. Save. Open the hotel page. Expect: the new color, font and logo.
4. Type your own website under "Take the look from your website". Expect: colors, fonts and a logo, or a
   clear message. Guests see nothing new until you save.

## Test 7. Web address and booking numbers (T-161, T-162)

1. Type `A1` as the start of booking numbers. Expect: it fails. Type `MLT`.
2. Type a web address that you do not own. Expect: "The record does not point to us yet."
   A test of a real address needs a live server.

## Test 8. Guest texts and data times (T-163, T-164)

1. Open "Texts and data". Type 400 days and 6 months. Expect: both fail.
2. Write 1 line as booking terms and save. Open "See the page". Expect: your line.
3. Make the field empty and save. Expect: the standard text.
4. Expect: each guest page links to the terms, refund policy, privacy notice and contact.

## Not tested by hand

Online booking cannot open before build files 04 to 08 add rooms, rates, rules and payment keys.
The automatic tests open and close a hotel in the database.
