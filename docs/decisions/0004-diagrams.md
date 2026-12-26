# 0004 Diagrams with Archify

Date: 2026-12-26. Asked by: Enos.

## Decision

- Diagrams are text files in `docs/diagrams/src/`. Archify (github.com/tt-a1i/archify, Apache-2.0) draws them.
- `pnpm diagrams` downloads 1 fixed version into `.tools/`. Its code is not copied into this repository.
- Its update check is switched off.
- The images are in git. The pages are not.

## Reason

A person can see a flow faster than they can read it. A text source shows each change in a pull request.

## Later

When product code exists, look at 2 more functions of Archify: drawings of what a pull request changes, and a report on how the modules depend on each other.
