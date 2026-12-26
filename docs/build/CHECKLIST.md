# Rules for the AI builder

Read this file before each build file. These rules apply to all code.

## Before you write code

- Read the build file and the reference files that it names.
- Build only the requirements in the build file. If a requirement is not clear, ask. Do not invent an answer.
- For price, availability, payment, refund, hotel separation and sign in, write the automatic tests first.

## Tests

- Each price, availability, payment and refund rule has a unit test.
- After each release, a smoke test opens the search page, gets a price and signs in to a test hotel.
- Each corrected fault gets a regression test. The test fails without the correction.
- An automatic test calls each staff request with each role and without a sign in.
- An automatic test tries to read a second hotel through each request, and gets no data.

## Code and release

- No key or password goes in the code or the repository.
- The build examines each outside code library for known faults. It stops on a high or critical fault.
- If a key or password leaks, replace it on the same day. Record the leak and the action.
- A cache must never give an old price or an old free room after a saved change.
- Keep the README current: how to start, test, release and go back to the previous version.

## Before the second person says yes

- All automatic tests pass.
- Try the new screens on 1 computer and 1 phone.
- Try 1 booking on a phone with a slow 4G setting.
- A second person approves each change to price, availability, payment, refund, hotel separation or sign in.
- Run the test script of the build file.

## Screen rules for each screen (section 34.4)

- If data takes more than 0.3 seconds, the screen must show a wait sign in its place.
- While a save runs, its button must show this and must not send a second time.
- After 10 seconds without an answer, the screen must say so and show a "Try again" button.
- If data does not load, the screen must show a message and "Try again", and no old amounts.
- A list without rows must say that it has no rows and show the next action.
- A wrong address must show a page that says so and links to the start page.
- A system fault must show the request number and a way to try again.
- Each guest page must work on a screen 320 pixels wide without a scroll to the side.
- Each staff screen must work on a screen 360 pixels wide. A wide table must scroll inside its box.
- The system must work on the 2 newest versions of Chrome, Safari, Edge and Firefox.
- Each staff screen must pass WCAG 2.2 level AA.
- A staff member must be able to use the new booking and calendar screens with a keyboard alone.
- Each screen, message, email and PDF must take its words from translation files, not from the code.
- Each guest screen and staff screen must be complete in English and Indonesian.
- Each user must be able to select the language of their screens, and the system must keep the choice.
- The team must be able to add a language with a new translation file and no other code change.
- A word with no translation must show in English.
- A staff screen must open in English, the primary language, until the user selects a different language.
