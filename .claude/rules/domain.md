---
paths:
  - "packages/domain/**"
---

# Booking and money rules

- Pure functions only. No network, no database, no clock reads. Pass the time in.
- Money is a whole number of Rupiah.
- A stay is `[check_in, check_out)`. The check-out night is free for the next guest.
- Stay dates are dates without time, in the time zone of the property.
- Each rule has its ID from the requirements in a comment and in a test name.
