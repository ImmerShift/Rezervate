---
paths:
  - "apps/web/**"
  - "packages/ui/**"
---

# Website

- Group files by feature in `src/features/`, for example `booking` or `calendar`.
- Routes in `src/app/` stay thin. They call a feature.
- Get colours, type and spacing from `packages/ui`. A business changes logo, accent colour and font only.
- Design for phones first. Meet WCAG 2.2 AA.
- Put screen text in `packages/i18n`. Do not write it inside components.
- Use React state first. Add a state library only with a written decision.
- Never calculate a price in the browser. Ask the server.
