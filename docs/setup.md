# Set up a computer

## Recommended folders (Windows)

```text
C:\Users\<you>\Enos\REZERVATE\
├── Rezervate\    copy of this repository: documents and code
├── brand\        logos and design source files (not in git)
└── archive\      original handover files, kept as they were
```

Keep other projects in their own folders.
Keep SSH keys and passwords in a password manager or in `C:\Users\<you>\.ssh`. Never keep them in a project folder.

## Steps

1. Install Git, Node.js 22, pnpm and Docker Desktop.
2. Run `git clone https://github.com/ImmerShift/Rezervate.git`.
3. In the new folder, run `pnpm install`.
4. Run `pnpm check`.
5. Open the `Rezervate` folder in Claude Code or your editor.
