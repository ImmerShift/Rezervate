# Outside skills

Claude Code can use the skills from these outside collections in this repository.

| Collection | Source | License | Skills | Names start with |
|---|---|---|---|---|
| gstack, by Garry Tan | https://github.com/garrytan/gstack | MIT | 64 | none |
| claude-skills, by Alireza Rezvani | https://github.com/alirezarezvani/claude-skills | MIT | 407 | `alireza-` |
| marketing-skills, by kostja94 | https://github.com/kostja94/marketing-skills | MIT | 172 | `kostja-` |
| Digital Marketing Pro, by Indranil Banerjee | https://github.com/indranilbanerjee/digital-marketing-pro | MIT at this commit | 163 | `indranil-` |
| Science skills, by Google DeepMind | https://github.com/google-deepmind/science-skills | Apache 2.0 | 40 | `science-` |
| UI UX Pro Max | https://github.com/nextlevelbuilder/ui-ux-pro-max-skill | MIT | 7 | none |
| Ponytail, by DietrichGebert | https://github.com/DietrichGebert/ponytail | MIT | 1 (`ponytail-task-to-pr`) | none |
| Archify | https://github.com/tt-a1i/archify | Apache 2.0 | 1 | none |

`.claude/skills/simple-english/` is a full copy (MIT license). We replaced its long dashes.

## How it works

`.claude/skills/` holds one short pointer for each skill. The outside code is not in this repository, except `simple-english`.
The first time you use a skill, `load.mjs` downloads the collection at the commit in `sources.json`.
For gstack, it also runs the gstack setup, without its hooks, telemetry or auto update.

gstack installs itself in `~/.claude/skills/gstack` on the computer that runs it.
On your own computer this stays after the session ends. It needs Git, Bash and Bun.
If you installed gstack yourself, `load.mjs` uses your install and changes nothing.

## Use a skill

Type the skill name, for example `/review`, or ask Claude to use it.
Type a prefix to see one collection, for example `/alireza-` or `/kostja-`.

## Limits

- `/careful`, `/freeze` and `/guard` only give advice here. They do not block a command.
- The iOS skills need a Mac with Xcode.
- `/codex` needs the Codex command line tool and its sign-in.
- `/setup-gbrain` and `/sync-gbrain` need a gbrain service.
- The skills from other collections do not include their agents, commands or hooks as Claude Code features.
- Some marketing and science skills need their own accounts, API keys or Python packages.
- Some science skills call websites that a cloud thread blocks.
- Newer versions of Digital Marketing Pro use the AGPL license. Read the license before you change its commit.
- Claude Code shortens the skill list when it is long. All names stay. Some descriptions drop out.

## Update

1. Change a commit in `sources.json`.
2. Read what changed in the source. It is code that runs on your computer.
3. Run `node scripts/skills/generate.mjs`.
4. Open a pull request.
