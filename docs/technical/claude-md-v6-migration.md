# CLAUDE.md v5.0 → v6.0 split: where every rule went

The old CLAUDE.md was 205 lines and all of it loaded every session. CLAUDE.md is now 47 lines
(43 in the first draft + 4 after James's review on 2026-12-06: DB essentials, all npm scripts).
This file is a one-time record: it lives in docs/technical/claude-md-v6-migration.md in the repo, not the root.
The six rule files load only when Claude opens matching files, the two skills load only when relevant,
and the hooks enforce the hard rules in code. Instructions only shape what Claude does; hooks block it.

| Old section | New home |
|---|---|
| Header + v5.0 changelog | Dropped. Git history keeps it |
| Project overview, stack, developers | CLAUDE.md (compressed) |
| Frontend Files | rules/frontend.md (public/**) · hooks: type="module" blocked, ?v= bump and script tag checked at Stop |
| Rule 1 Mentor, Rule 5 Every Action Teaches | CLAUDE.md "How to work with Nagesh" (needs judgment, so no hook) |
| Rule 2 One thing at a time | CLAUDE.md |
| Rule 3 Scope + release name | CLAUDE.md · SessionStart hook reminds Claude to ask |
| Rule 3 Feedback triage | skills/feedback-triage |
| Rule 4 CONTEXT.md | CLAUDE.md (one line) + rules/context-docs.md · Stop hook: a changed migration needs a CONTEXT.md entry |
| Rule 6 Branch discipline | CLAUDE.md · hooks: push to main, commit/merge on main, non-conventional commit messages blocked; force push and gh pr merge ask first |
| Rule 7 Document as you build | rules/context-docs.md, rules/database.md · Stop hook: new process.env var must be in .env.example |
| Rule 8 Security | rules/backend.md · hooks: service-role key in public/ (also as a base64 JWT), CORS *, ADMIN_EMAILS blocked; PII in console.* asks first |
| Rule 9 Known constraints | rules/listings-geo.md, rules/admin.md, rules/backend.md, rules/frontend.md |
| Rule 10 DB safety | CLAUDE.md (the two project refs, UAT first, prod DB before code, expand-then-contract, WHERE — these apply to SQL given in chat too) + rules/database.md · hooks: UPDATE/DELETE without WHERE (commands and .sql files) and edits or re-runs of 001–017 blocked; baseline edit, wrong migration number, DROP/RENAME ask first |
| Rule 11 Live operations | CLAUDE.md (short) + skills/prod-release · hook: any write/migration command naming the prod project ref blocked; read-only prod commands ask first |
| Rule 12 Budget | CLAUDE.md |
| Rule 13 Screenshots + click-test | rules/frontend.md |
| Scope guardrails | CLAUDE.md (one paragraph) |
| Quick reference + npm scripts | CLAUDE.md · hook: uat:9c limited to once per hour |
| Windows dev tip | CLAUDE.local.md (Nagesh's machine, gitignored) |

## Add to .gitignore
```
CLAUDE.local.md
.claude/state/
```
`.claude/settings.local.json` is NOT added yet: it is already tracked by git, so a .gitignore line alone
does nothing. Untracking it needs `git rm --cached .claude/settings.local.json`, which deletes the file
from Arun's clone on his next pull. Decision for Nagesh + Arun first; until then it is simply never staged.

## Installing
Add these files to the repo's existing .claude/ folder; do not replace the folder. The repo already has
the skills checkpoint, resume, runUAT, sessionlog and teach, which must stay.

## Known limits of the hooks
- The production-DB guard only sees commands that contain the prod ref `jneoxwumccmjwaojfazh`. A command that reaches prod through an env var with no ref in it isn't caught. Your rule that Nagesh runs all prod writes in the SQL Editor still matters.
- The PII and CORS checks match patterns, so a strange formatting can slip past. They are a safety net, not a code review.
- The Edit/Write guard only sees Claude's Edit and Write tools. A file written through Bash (a Python
  script, sed, a redirect) is not checked; the Stop hook still checks ?v= tags, .env.example and CONTEXT.md.
- The hooks need Node on PATH (already true for this repo). settings.json uses the documented
  `"command": "node \"$CLAUDE_PROJECT_DIR/…\""` form; after installing, prove each hook fires once on purpose.
- Rule files load when Claude reads a matching file. Glob paths were checked against the repo on 2026-12-06;
  if files are renamed or new admin/geo files are added, update the `paths:` lists.
