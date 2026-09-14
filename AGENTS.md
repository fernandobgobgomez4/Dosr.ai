# DOSR-AI — agent instructions

**This file is a pointer, not a copy. The source of truth is [`CLAUDE.md`](./CLAUDE.md) in this
same directory. Read that file, then come back for the note at the bottom.**

Codex, Claude Code, and any other agent working in this repo all read the same document. That is
deliberate.

## Why this file is a stub

Until 2026-09-13 this file was a full copy of `CLAUDE.md`, made on 2026-09-04 by search-replacing
"Claude" with "Codex". It was never updated again. `CLAUDE.md` moved on 9/7 (the DOSR-AI spelling
ship) and again on 9/13 (the 1.0.2 build record, the vault reconciliation), so for nine days every
Codex session opened on a stale picture — including the false claim that the 1.0.2 native build had
not been cut yet, when it had been cut on 9/1.

Nothing synced the two, because nothing could: the copy was untracked and there is no mechanism
that rewrites one file when the other changes. A pointer has no such failure mode.

The frozen 9/4 copy is kept outside the repo at
`C:\Users\Fernando\AppData\Local\Temp\AGENTS.md.frozen-2026-09-04.bak` in case anything in it is
worth recovering. It is a temp directory, so treat it as short-lived.

## The rule

**Never restore a full copy here.** If a future agent needs repo instructions, it reads `CLAUDE.md`.
If something in `CLAUDE.md` needs changing, change it there and commit it, so every tool sees the
change at once. Where `CLAUDE.md` says "Claude", read it as "whichever agent is running".

## The other source of truth

`CLAUDE.md` is the app/ops lane. Fernando's Obsidian vault at
`C:\Users\Fernando\Documents\claude-brain` is the **second** source of truth and is often ahead of
this repo: `MEMORY/week.md` for the current week, `WIKI/Queue.md` for the shared work queue,
`WIKI/Dosr-AI/` for project pages. It is its own git repo and it is what Faro reads. Check it
before trusting a status line in `CLAUDE.md`, and surface disagreements to Fernando rather than
picking a side.
