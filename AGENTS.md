# Rules for every AI coding tool

This file is for Claude Code and for other AI tools. People can read it too.

## Product

- Rezervate is software for hospitality and wellness businesses that take reservations. It is white label.
- It is software with AI features. Do not call it an "AI platform" or an "AI operating system".
- It is not only for hotels or villas. The first product is Rezervate Hotels. Work on Rezervate Hotels only, unless a person asks for a different module.
- Each business sees only its own data. Businesses of one owner can share data only when the owner links them.

## Stack

pnpm and Turborepo. TypeScript 5 in strict mode. Node.js 24.
Next.js (App Router) for the website. Fastify, Drizzle and Zod for the server.
PostgreSQL 16, Redis 7 and BullMQ.

Do not add a different framework without a written decision in `docs/decisions/`.

## Where to go

Open only what your task needs.

| Task | Read first |
|---|---|
| Build the next step of Release 1 | `docs/build/README.md` |
| See how the parts connect | `docs/diagrams/README.md` |
| Check one requirement | `docs/srs/rezervate-hotels/srs.html`, search the number |
| Change the database | `.claude/skills/db-change/SKILL.md` |
| Add a feature | `.claude/skills/add-feature/SKILL.md` |
| Learn why a choice was made | `docs/decisions/` |

## Layout

| Path | Content |
|---|---|
| `apps/web` | Booking site, guest pages and staff dashboard |
| `apps/api` | Server, sign-in and incoming webhooks |
| `apps/worker` | Background jobs and timed jobs |
| `packages/domain` | Rules for money, availability and bookings. No network and no database code |
| `packages/db` | Tables, migrations and tenant-safe database access |
| `packages/integrations` | Outside services: payments, channel manager, messages |
| `packages/ai` | AI calls, limits and tools |
| `packages/i18n` | Translations, dates and currency format |
| `packages/ui` | Shared design parts |
| `packages/shared` | Types, checks and error codes |

## Rules that must not break

1. Money is a whole number of Rupiah. Never use decimal numbers for money.
2. Every tenant table has `account_id` and forced row level security.
3. AI never calculates a price and never changes availability directly. It calls a checked function.
4. Do not call an outside service while a database transaction is open.
5. Check the signature of a webhook before you read its content.
6. Never put passwords, keys or guest data in the repository or in logs.

## How to work

- Read the requirement in `docs/` before you write code. Put its ID in the commit message.
- Build 1 build file at a time. Follow its "Before you start" table and `docs/build/CHECKLIST.md`.
- Never write `pass` in `docs/build/checks/`. The person who runs the tests writes it.
- Write a test with each change to money, availability or access.
- If a change alters a drawn flow or table, edit `docs/diagrams/src/` and run `pnpm diagrams`.
- Run `pnpm check` before you finish.
- Keep changes small. Open one pull request for one purpose.
- Do not edit `docs/handover/`. Those files are the original documents.

## Writing

Use simple English. See `.claude/rules/writing.md`.
