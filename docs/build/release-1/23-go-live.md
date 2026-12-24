# 23 Screen rules and go live

Release 1, build file 23 of 23. Give the AI this file, `../CHECKLIST.md` and `../reference/section-34.md`.

## 34.4 Screen rules

These rules apply to each screen of each section.

- **34.4.1** If data takes more than 0.3 seconds, the screen must show a wait sign in its place.
- **34.4.2** While a save runs, its button must show this and must not send a second time.
- **34.4.3** After 10 seconds without an answer, the screen must say so and show a "Try again" button.
- **34.4.4** If data does not load, the screen must show a message and "Try again", and no old amounts.
- **34.4.5** A list without rows must say that it has no rows and show the next action.
- **34.4.6** A wrong address must show a page that says so and links to the start page.
- **34.4.7** A system fault must show the request number and a way to try again.
- **34.4.8** Each guest page must work on a screen 320 pixels wide without a scroll to the side.
- **34.4.9** Each staff screen must work on a screen 360 pixels wide. A wide table must scroll inside its box.
- **34.4.10** The system must work on the 2 newest versions of Chrome, Safari, Edge and Firefox. (Open item A-126)
- **34.4.11** Each staff screen must pass WCAG 2.2 level AA.
- **34.4.12** A staff member must be able to use the new booking and calendar screens with a keyboard alone.

## Test script

A second person runs each test by hand and marks the result. The next build file starts when all tests pass.

### T-523

- Set up: A slow request and then a failed request
- Do: Open the booking list and press Save 2 times
- Expect: A wait sign, then a message with "Try again". 1 save. An empty list names the next action.
- Requirements: 34.4.1, 34.4.2, 34.4.3, 34.4.4, 34.4.5
- [ ] Pass
- [ ] Fail, because:

### T-524

- Set up: A wrong address and a forced fault
- Do: Open both
- Expect: Each page gives its message and a way on.
- Requirements: 34.4.6, 34.4.7
- [ ] Pass
- [ ] Fail, because:

### T-525

- Set up: Phones 320 and 360 pixels wide and 4 browsers
- Do: Complete a guest booking and a staff booking
- Expect: Both work without a scroll to the side.
- Requirements: 34.4.8, 34.4.9, 34.4.10
- [ ] Pass
- [ ] Fail, because:

### T-526

- Set up: Release build
- Do: Run an accessibility tool, then use a keyboard alone
- Expect: No level AA faults. New booking and calendar work.
- Requirements: 34.4.11, 34.4.12
- [ ] Pass
- [ ] Fail, because:
