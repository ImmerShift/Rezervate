# Rezervate

Rezervate is software for hospitality and wellness businesses that take reservations.
Each business uses it under its own brand.
It takes bookings and payments, runs daily operations, answers guest messages and keeps guest data.
AI helps with parts of this work.

The first product is **Rezervate Hotels**.
Modules for other business types come later, on the same shared core.

## Status

Planning. The repository has the project structure only. It has no product features yet.

## Where to find things

| Folder | Content |
|---|---|
| `docs/` | Product requirements, system requirements, decisions and the first handover documents |
| `apps/` | Programs that run: website, server and background worker |
| `packages/` | Code that the programs share |
| `infra/` | Files to run the database and other services |
| `.claude/` | Rules, skills and helper agents for Claude Code |

Start with [docs/README.md](docs/README.md). To set up a computer, read [docs/setup.md](docs/setup.md).

## Commands

```bash
pnpm install     # get the tools
pnpm check       # run all checks
```
