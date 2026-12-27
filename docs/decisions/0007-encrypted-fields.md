# 0007 Encrypted fields and private links

Date: 2026-12-26. Asked by: Enos approved step A.3 of the Section A plan.

## Decision

- Encrypted fields use AES-256-GCM with keys from the setting `ENCRYPTION_KEYS`, outside the database and the code.
- A stored value starts with `v<key number>:`. Its business, table, column and row are part of the check, so a value
  that someone copies to another place does not open. A new row takes its number before the insert.
- A column name that ends in `_enc` holds an encrypted value. A test fails when such a column is not in the
  list of the key change tool.
- A private link secret has 256 bits. The database keeps its SHA-256 value only.
- The key change runs as database administrator, because it must see each row of each business.

## Later work

- An alert goes to the log until the team messages exist (M36, Section K).
- A screen shows "The system cannot read this value." for the code `VALUE_UNREADABLE`, when such a screen exists.
