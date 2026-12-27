# Set up a computer

## Recommended folders (Windows)

```text
C:\Users\<you>\Enos\REZERVATE\
├── Rezervate\    copy of this repository: documents and code
├── brand\        logos and design source files (not in git)
└── archive\      original handover files, kept as they were
```

Keep other projects in their own folders.
Keep SSH keys and passwords in a password manager or in `C:\Users\<you>\.ssh`. Never keep them in a project folder.

## Steps

1. Install Git, Node.js 24, pnpm and Docker Desktop.
2. Run `git clone https://github.com/ImmerShift/Rezervate.git`.
3. In the new folder, run `pnpm install`.
4. Copy the file `.env.example` to `.env`.
5. In `.env`, fill in these 5 lines. The database values work only on your own computer.

   ```text
   DATABASE_URL=postgres://rezervate_app:local-only@127.0.0.1:5432/rezervate_dev
   DATABASE_MIGRATION_URL=postgres://rezervate_migrator:local-only@127.0.0.1:5432/rezervate_dev
   REDIS_URL=redis://127.0.0.1:6379
   ENCRYPTION_KEYS=1:<your key, see "Encryption keys" below>
   MAIL_OUTBOX=.outbox
   ```

   With `MAIL_OUTBOX`, no email leaves your computer. Each email is a file in `apps/api/.outbox`.

6. Start Docker Desktop, then run `pnpm services`.
   Then run `pnpm db:migrate`. Run it again after each update of the code.
7. Run `pnpm check`. All checks must pass.
8. Run `pnpm dev`.
9. Open `http://127.0.0.1:3000`. The page says that the website is running.
   Open `http://localhost:3000/review` to see the parts of the screens. This page does not exist in a live system.
10. Open `http://127.0.0.1:3001/health`. The answer has `"status":"ok"`.
    To make a hotel of your own, run
    `pnpm db:create-hotel <short name> "<hotel name>" "<owner name>" <owner email>`.
    To try the staff screens, run `pnpm db:sample`. It makes an example hotel and prints a password.
    Then open `http://sample.localhost:3000/admin` in Chrome, Edge or Firefox.
11. Open the `Rezervate` folder in Claude Code or your editor.

To stop, press Ctrl+C. Then run `pnpm services:stop`. The data stays on your computer.

## If a program does not start

| Message | Action |
|---|---|
| `... is missing` or `... is wrong` | Correct that line in `.env`. |
| `ECONNREFUSED ... 5432` or `6379` | Start Docker Desktop, then run `pnpm services`. |
| `password authentication failed for user "rezervate_app"` | The database is older than the database users. Run `docker compose -f infra/docker-compose.dev.yml down -v`, which deletes your local test data. Then do step 6 again. |
| Port 3000 or 3001 in use | Close the program that uses the port, or set `API_PORT` in `.env`. |

## Encryption keys

The secret of each code app is encrypted in the database. The server does not start without a key.

To make a key:

```text
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

Write it in `.env` as `ENCRYPTION_KEYS=1:<key>`. Keep a copy in a password manager.
If a key is lost, the values that use it cannot be read again.

To change the key:

1. Add the new key with a higher number: `ENCRYPTION_KEYS=1:<old key>,2:<new key>`.
2. Restart each program, so no program seals with the old key.
3. Run `pnpm db:change-key` with `DATABASE_ADMIN_URL` set to the database administrator, for this run only.
4. When the report shows 0 values for key 1 and 0 that cannot open, remove key 1 and restart the programs.
   Run the tool again just before you remove the key.
5. Keep the old key offline as long as a backup needs it. A backup from before the change uses it.

If the run stops, run it again. It continues where it stopped.
