---
paths:
  - "packages/db/**"
---

# Database

- Money columns are `BIGINT` whole Rupiah.
- Time columns are `TIMESTAMPTZ` in UTC. Night columns are `DATE`.
- Each tenant table has `account_id`, forced row level security and an index that starts with `account_id`.
- Set the business for each transaction through the tenant wrapper. Do not query tenant tables without it.
- Change tables only with a new migration file. Never edit a migration that already ran.
- Do not change or delete posted folio lines. Add a reversal line.
- Keep a transaction with locks short. Make no outside calls inside it.
