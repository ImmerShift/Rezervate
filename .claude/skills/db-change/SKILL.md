---
name: db-change
description: Use when a table, column, index or database rule must change.
---

# Change the database

1. Read the table in the requirements.
2. Write a new migration. Do not edit an old one.
3. For a tenant table, add `account_id`, forced row level security, a policy and an index.
4. Say how existing data stays correct, and how to undo the change.
5. Test on a real PostgreSQL, including access by a different business.
6. Ask a person to review changes to money, availability or access.
