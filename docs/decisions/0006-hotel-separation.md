# 0006 How the database keeps businesses apart

Date: 2026-12-26. Asked by: Enos approved step A.2 of the Section A plan.

## Decision

- Each section adds its own tables. Step A.2 makes only `accounts` and `properties`.
  This replaces the line in `docs/build/README.md` that loads the whole base schema at the start.
  The names follow handover document 02, so later files can add columns.
- The programs use the database user `rezervate_app`. The row rules apply to it. The server does not start
  with a user that can pass them.
- A separate user, `rezervate_migrator`, changes the tables.
- A reference between two tables with hotel data includes `account_id`, because a foreign key check
  does not apply row rules.
- `accounts` has a row rule too. To find a business from a web address, the server can read
  only the 1 row with that address.
- Database changes are plain SQL files. The tool of `packages/db` records each file and refuses an edited one.
  Drizzle describes the same tables for queries, and a test compares both.

## Later work

- A staff request must compare the business of the session with the business of the web address (step B).
- The server code must not use `globalThis.fetch` or `node:http` inside a transaction. The guard covers
  `fetch` and the lint rule covers the imports.
- The base schema of handover document 02 has payment columns for 1 gateway. Each business chooses its
  own gateway, so build file 08 makes these columns.
- A signed link and a connection key also name a business (24.2.2). They come with the features that make them.
