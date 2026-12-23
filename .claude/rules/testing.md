---
paths:
  - "apps/**"
  - "packages/**"
---

# Testing

- Test money, availability, tax, refunds and access rules for each change.
- Test database rules against a real PostgreSQL. Do not use SQLite or a fake database for them.
- Test two bookings of the same room at the same time.
- Test that one business cannot read the data of a different business.
- A test name says the behaviour, for example `rejects a second booking for the same night`.
- Never skip or delete a failing test to make checks pass.
