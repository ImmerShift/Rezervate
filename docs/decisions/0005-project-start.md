# 0005 Tools for the first code

Date: 2026-12-26. Asked by: Enos approved step A.1 of the Section A plan.

## Decision

- Node.js 24 runs the TypeScript files of the server and the worker directly. No build tool is needed for them.
- Tests use the test runner of Node.js. No test library is added.
- Biome checks the style and the format. It is 1 tool for development only. It does not go to the server.
- Libraries that the programs use: Fastify, Next.js, React, BullMQ, `pg`, `ioredis` and Zod.
  The handover architecture names the frameworks. `pg` and `ioredis` connect to PostgreSQL and Redis.
- Each version is fixed to 1 number. An update is a change of its own.
- TypeScript stays at 5.9, as `AGENTS.md` says, although a newer major version exists.

## Not decided

- The health address has no request limit yet (W01 asks for 60 each minute). It comes with the web protection
  of build file 20.
