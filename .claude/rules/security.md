# Security

- Read secrets from environment variables. Add each new variable name to `.env.example` with no value.
- Check all input with Zod at the edge of the system.
- Check sign-in, business (`account_id`), role and property on every private request.
- Guests and staff use separate sign-in and separate cookies.
- A web address that a business types in (for example a calendar link) must pass the safe fetch check. Block private and local network addresses.
- Do not log passwords, tokens, card data or full guest details.
- Use test data in tests. Never use real guest data.
