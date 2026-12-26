# Database changes

Each file changes the database 1 time. `pnpm db:migrate` runs the new files in the order of their names.

Rules:

- Never edit a file that already ran. Add a new file. The tool refuses an edited file.
- A change must work with the previous code and the new code (25.3.3). Add first. Remove in a later release.
- A table with hotel data has `account_id`, forced row level security and a policy.
- A reference between 2 tables with hotel data includes `account_id`.
- Give `rezervate_app` only the rights that the code needs. Never give `TRUNCATE`.

The test `packages/db/src/separation.test.ts` fails when a new table breaks a rule that it can check.
