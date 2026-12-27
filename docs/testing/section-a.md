# Test Section A by hand

For the person who tests. It takes about 45 minutes, plus the setup.
Section A has no sign in and no booking screens yet. Most tests use the database and a terminal.

## Before you start

1. Follow steps 1 to 6 of [setup.md](../setup.md). Use the branch of Section A until it is merged:
   `git checkout claude/project-thread-8cwhdu`, then `pnpm install`.
2. In `.env`, fill in `APP_VERSION=test-1`.
3. Keep Docker Desktop open.

Mark each test `pass` or `fail`. For a fail, write what you did and what you saw.

## Test 1. Automatic checks

Run `pnpm check`, then `pnpm build`.

Expect: both end with no error. The test list says `fail 0` and `skipped 0`.

## Test 2. The programs start

1. Run `pnpm dev`. Leave it open and use a second terminal.
2. Open `http://127.0.0.1:3000`. Expect: the page says that the website is running.
3. Open `http://127.0.0.1:3001/health`. Expect: `"status":"ok"` and `"version":"test-1"`. (25.3.7)
4. Run `docker compose -f infra/docker-compose.dev.yml stop redis`.
5. Open the health address again. Expect: `"status":"down"` in less than 2 seconds.
6. Run `docker compose -f infra/docker-compose.dev.yml start redis`. Wait 5 seconds.
7. Open the health address again. Expect: `"status":"ok"`.
8. Run `docker stats --no-stream`. Expect: a memory limit of 512 MiB for postgres and 256 MiB for redis. (25.1.2)

## Test 3. One hotel cannot reach another hotel (T-423)

1. Open the database:
   `docker compose -f infra/docker-compose.dev.yml exec postgres psql -U rezervate -d rezervate_dev`
2. Paste these lines. They make 2 test hotels.

   ```sql
   INSERT INTO accounts (id, slug, name) VALUES (9001, 'test-hotel-a', 'Test hotel A'), (9002, 'test-hotel-b', 'Test hotel B');
   INSERT INTO properties (id, account_id, code, name, slug) VALUES (9001, 9001, 'A', 'Test hotel A', 'a'), (9002, 9002, 'B', 'Test hotel B', 'b');
   ```

3. Paste 1 line at a time. `SET ROLE` makes you the program user.

| Line | Expect |
|---|---|
| `SET ROLE rezervate_app;` | `SET` |
| `SELECT count(*) FROM properties;` | `0`. No hotel is chosen. |
| `SET app.current_account_id = '9001';` | `SET`. You are now hotel A. |
| `SELECT id, name FROM properties;` | Only Test hotel A |
| `UPDATE properties SET name = 'changed' WHERE id = 9002;` | `UPDATE 0` |
| `DELETE FROM properties WHERE id = 9002;` | Error: permission denied |
| `INSERT INTO properties (account_id, code, name, slug) VALUES (9002, 'X', 'X', 'x');` | Error: row-level security policy |
| `SET app.current_account_id = '';` | `SET`. No hotel again. |
| `SELECT count(*) FROM properties;` | `0` |
| `INSERT INTO properties (account_id, code, name, slug) VALUES (9001, 'Y', 'Y', 'y');` | Error: row-level security policy |
| `RESET ROLE;` | `RESET`. You are the administrator again. |
| `SELECT id, name FROM properties WHERE id IN (9001, 9002) ORDER BY id;` | 2 rows with their first names |

4. Remove the test hotels, then type `\q`.

   ```sql
   DELETE FROM properties WHERE id IN (9001, 9002);
   DELETE FROM accounts WHERE id IN (9001, 9002);
   ```

5. Stop `pnpm dev` with Ctrl+C. In `.env`, change `rezervate_app` in `DATABASE_URL` to `rezervate`. Run `pnpm dev`.
   Expect: the output says `The server cannot start.` Stop it, and change the line back.

No screen can do these 3 things yet, so an automatic test covers them: a changed hotel number in a request,
a file of another hotel, and a web address of another hotel. Run:

`node --env-file=.env --test packages/db/src/separation.test.ts packages/integrations/src/file-store.test.ts apps/api/src/hotel-scope.test.ts`

Expect: `fail 0`.

## Test 4. Secrets and keys (T-424 and T-434)

1. Run `git ls-files "*.env*"`. Expect: only `.env.example`.
2. Open `.env.example`. Expect: no line has a value.
3. Make a key:
   `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"`
4. In `.env`, make sure that these 2 lines have a value:

   ```text
   ENCRYPTION_KEYS=1:<the key>
   DATABASE_ADMIN_URL=postgres://rezervate:local-only@127.0.0.1:5432/rezervate_dev
   ```

5. Run `pnpm db:change-key`. Expect: `Columns read: users.totp_secret_enc.` and no error.
6. Empty `DATABASE_ADMIN_URL` in `.env` again.
7. No field holds a secret yet, so an automatic test uses 1,000 made-up values. Run:
   `node --env-file=.env --test packages/db/src/encryption.test.ts`
   Expect: `fail 0`. The list includes "continues after a stop half way" and "alerts the team".

Run test 4 again by hand when Section C stores the first payment key.

## Test 5. The look of the screens

Run `pnpm dev` and open `http://localhost:3000/review`.

1. On the computer, open each part: buttons, forms, table, pop-ups, loading and errors.
2. Press "Save changes". Expect: the button shows "Saving" and you cannot press it again.
3. Press "Show loading again" and wait 11 seconds. Expect: a wait sign, then a "Try again" button.
   Press "Try again". Expect: the wait sign comes back.
4. Open "Staff screen". Then make the window narrow, or use the phone view of the browser (F12) at 360 wide.
   Expect: a menu button opens the menu. The page does not scroll to the side.
   Select a page in the menu. Expect: the menu closes.
5. Open "Guest page" at 320 wide. Try each color. Expect: you can read all text, and nothing on the page says Rezervate.
   The browser tab still says Rezervate. Build file 19 changes it.
6. Change the language to ID. Note each Indonesian word that sounds wrong.
7. Do steps 1 to 5 in Chrome and in 1 other browser.

## Not in this test

These requirements of build file 01 move to the go-live step, because no real server exists yet:

| Requirement | Test | Subject |
|---|---|---|
| 24.3.1 | T-424 | TLS 1.2 |
| 25.1.1, 25.1.4 | T-438 | The server and its capacity |
| 25.2 | T-439 | Test and production setups |
| 25.3.1, 25.3.2, 25.3.4 to 25.3.6, 25.3.8 | T-440, T-447 | Releases, backup and return |

25.1.3 (no outside call inside a database transaction) is covered by test 1.

## Write the result

Make the file `docs/build/checks/01-foundation.md`. Only the person who ran the tests writes `pass`.

```text
pass
2027-01-05, <your name>. Windows 11, Chrome.
Moved to go live, not tested: 24.3.1, 25.1.1, 25.1.4, 25.2, 25.3.1, 25.3.2, 25.3.4 to 25.3.6, 25.3.8.
```

For a fail, line 1 is `fail: <the reason>`.
