# 0001 Project structure

Date: 2026-12-23. Agreed by: Enos (structure approved, improvements allowed).

## Decision

- One repository holds documents and code.
- Folders follow section 2 of the handover architecture document (`handover/01-...`): three apps and seven packages.
- One website app serves booking pages and the staff dashboard. This uses less server memory than two apps.
- `AGENTS.md` holds shared rules, so Claude Code and other AI tools read the same text. `CLAUDE.md` imports it.
- Three helper agents: code review, security and testing. More agents would be hard to keep current.
- Repeated steps are skills. Claude Code now treats custom commands as skills, so there is no `commands/` folder.
- Website code is grouped by feature. No Redux at the start.
- No `.mcp.json` yet, because the team has no shared tool connection to store.

## Open

- Node.js 22 stops getting security updates on 30 April 2027, close to the planned first hotel launch. Node.js 24 is supported until April 2028 and Node.js 26 until April 2029. The version stays at 22 until Enos decides.
