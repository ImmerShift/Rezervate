# Rezervate

Rezervate is software for hospitality and wellness businesses that take reservations.
Each business uses it under its own brand.
It takes bookings and payments, runs daily operations, answers guest messages and keeps guest data.
AI helps with parts of this work.

The first product is **Rezervate Hotels**.
Modules for other business types come later, on the same shared core.

## Status

We build Section A, the foundation. Steps A.1 to A.4 are in the code: a website, a server and a background worker that start,
a database that keeps each business apart, encrypted fields, and the parts of the screens.
The look of the screens waits for approval, and a person has not yet run the [hand test](docs/testing/section-a.md).
The product has no booking features yet.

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
pnpm install     # get the tools and libraries
pnpm services    # start the database and the queue (needs Docker)
pnpm db:migrate  # make or update the tables
pnpm dev         # start the website, the server and the worker
pnpm check       # run all checks (needs the database and the queue)
pnpm build       # build the website
```
