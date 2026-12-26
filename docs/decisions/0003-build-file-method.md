# 0003 Small steps with a written result

Date: 2026-12-26. Asked by: Enos, who wanted the useful parts of github.com/RinDig/icm-architect (MIT license).

## Decision

- Each build file says what to read, what not to read, what to make and when it is done.
- The result of each test script is a file in `docs/build/checks/`. The next step is the first file with no `pass`.
- `AGENTS.md` sends each task to 1 place. `GEMINI.md` imports it, so Gemini CLI reads the same rules.
- `pnpm check` fails when a document points to a file that does not exist.
- Reference files are split into tables, requests and the rest.

No code or text of that repository is copied here.

## Reason

An AI tool that reads less gives better results. A written result lets a new session continue without the chat history.
