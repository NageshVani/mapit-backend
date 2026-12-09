---
description: Resume work from CONTEXT.md after a /clear or starting a new session. Always run this at the start of a new chat to restore full context.
---

Read `CONTEXT.md` from the project root. It holds current state and the last 30 days; older history is in
docs/context-archive/YYYY-MM.md and older decisions in docs/technical/decisions.md. Don't read those at resume;
search them only when something in CONTEXT.md points back further.

Then do the following:

1. Silently absorb the full contents — project structure, stack, decisions, constraints, completed work, and open issues.
2. Print a short, formatted **Session Resume Summary** with these sections:
   - 🎯 **Current Goal** (one sentence)
   - ✅ **Already Done** (bullet list, max 5 most recent)
   - 🔜 **Up Next** (ordered list of next steps from the file)
   - ⚠️ **Blockers / Watch-outs** (any open issues or constraints I must not forget)
3. Ask: *"Ready to continue — should I start with [first item in Next Steps], or do you want to adjust the plan?"*

Do NOT begin any coding or file changes until I confirm the direction.
Keep the summary tight — it's a briefing, not a transcript.
