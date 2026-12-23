---
name: add-feature
description: Use when adding or changing a product feature, to go from requirement to tested code.
---

# Add a feature

1. Find the requirement ID in `docs/product/` or `docs/srs/`. If there is none, ask before you write code.
2. Write down the screens, data, permissions and error cases. Ask about each gap.
3. Put rules in `packages/domain` and write their tests first.
4. Add tables in `packages/db` (use `/db-change`).
5. Add the route in `apps/api`, with Zod input and output.
6. Add the screen in `apps/web/src/features/`.
7. Run `/check`.
