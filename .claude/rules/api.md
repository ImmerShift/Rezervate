---
paths:
  - "apps/api/**"
  - "apps/worker/**"
---

# Server and jobs

- Each route has a Zod schema for input and output.
- Errors return a stable error code from `packages/shared`.
- Verify a webhook signature on the raw body before you parse it.
- Jobs can run two times. Make each job safe to repeat.
- Retry outside calls with growing delays. Record the final failure where staff can see it.
