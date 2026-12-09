---
paths:
  - "CONTEXT.md"
  - "docs/**"
---
# CONTEXT.md and docs
- CONTEXT.md is the source of truth. Keep it updated during the session with: current release and goal, completed work, open issues and next steps, decisions with reasoning, screenshot filenames for UI changes, and any DB changes made in the SQL Editor.
- Older entries are in docs/context-archive/YYYY-MM.md and older decisions in docs/technical/decisions.md, moved word for word by the context-trim skill (`npm run context:trim`, dry run first). Archive files are append-only: never edit or delete them by hand.
- Feature notes go in the relevant docs/ file, with date and time.
- Out-of-scope items, one-off SQL fixes and manual dashboard actions go in docs/technical/backlog.md, not CLAUDE.md.
- Incidents are written up in CONTEXT.md: what, when, impact, fix, follow-up.
