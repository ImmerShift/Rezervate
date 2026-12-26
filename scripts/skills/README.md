# Outside skills

Claude Code can use the skills from two outside collections in this repository.

| Collection | Source | Skills |
|---|---|---|
| gstack, by Garry Tan | https://github.com/garrytan/gstack | 64 |
| claude-skills, by Alireza Rezvani | https://github.com/alirezarezvani/claude-skills | 407 |

Both use the MIT license.

## How it works

`.claude/skills/` holds one short pointer for each skill. The outside code is not in this repository.
The first time you use a skill, `load.mjs` downloads the collection at the commit in `sources.json`.
For gstack, it also runs the gstack setup, without its hooks, telemetry or auto update.

gstack installs itself in `~/.claude/skills/gstack` on the computer that runs it.
On your own computer this stays after the session ends. It needs Git, Bash and Bun.
If you installed gstack yourself, `load.mjs` uses your install and changes nothing.

## Use a skill

Type the skill name, for example `/review`, or ask Claude to use it.
`freeze` and `office-hours` are in both collections. The Alireza ones are `ar-freeze` and `ar-office-hours`.

## Limits

- `/careful`, `/freeze` and `/guard` only give advice here. They do not block a command.
- The iOS skills need a Mac with Xcode.
- `/codex` needs the Codex command line tool and its sign-in.
- `/setup-gbrain` and `/sync-gbrain` need a gbrain service.
- The skills from Alireza do not include that collection's agents, commands or hooks.

## Update

1. Change a commit in `sources.json`.
2. Read what changed in the source. It is code that runs on your computer.
3. Run `node scripts/skills/generate.mjs`.
4. Open a pull request.
