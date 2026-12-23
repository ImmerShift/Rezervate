---
paths:
  - "**/*.{ts,tsx}"
---

# Code style

- TypeScript strict mode. Do not use `any`. Do not silence the compiler with `@ts-ignore`.
- File names use `kebab-case`. React component names use `PascalCase`.
- Database names use `snake_case`.
- Group code by feature, then by type.
- A package exports only through `src/index.ts`.
- Write a comment to explain why. The code shows what.
- Add a new library only when a person agrees. Say what it costs in size and upkeep.
