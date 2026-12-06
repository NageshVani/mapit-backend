# CLAUDE.md v6 draft: review changes (2026-12-06)

Reviewed by James for Nagesh, before anything goes into the mapit-backend repo.

- **Original draft (untouched):** `C:\dev\mapit\MapIt-Claude-config-original\`
- **Fixed draft:** `C:\dev\mapit\MapIt-Claude-config\` (this folder)
- **Scope:** 11 of 17 files changed, 6 unchanged. Nothing has been copied into the repo yet.

How the draft was checked:
1. Every file was compared against the real repo: file names, npm scripts, migrations, and where each function lives.
2. Every hook was run against commands used in real sessions and against all 46 existing `.sql` files in `database/`.

The test results are in the last section.

---

## 1. CLAUDE.md (43 → 47 lines)

| # | Change | Reason |
|---|---|---|
| 1.1 | **"Every session"** now says: Nagesh starts with `/resume` and saves with `/checkpoint`. Claude asks "Which release?" only if he didn't. | `/resume` already reads CONTEXT.md and names the release. Asking again every time repeated it. |
| 1.2 | **New production line:** the two Supabase projects (prod `jneoxwumccmjwaojfazh` · UAT `xesekrkxbtybbxpsvxuz`). Every SQL Claude hands over names its project and reminds Nagesh to check the SQL Editor project picker. | Rule files load only when Claude opens a matching file. SQL that Claude writes in chat for Nagesh to paste never opens `database/`, so `database.md` would not be loaded at the moment it matters most. |
| 1.3 | **New production line:** UAT first, then production. Prod DB changes go in before the code and are additive only. Expand-then-contract. Every DELETE/UPDATE has a WHERE clause. | Same reason as 1.2. These are production-safety rules, so they belong in the always-loaded file. |
| 1.4 | **Commands:** added `uat:reports`, `uat:signout`, `security:client-check`, `guide:shots`. | All four exist in `package.json` but were missing, so Claude wouldn't know these tests and tools exist. |
| 1.5 | **Where things are:** added the Architecture Guide path, `docs/technical/architecture.md`. | backend.md points at "§7 / §9.2" but no file was named anywhere. |

---

## 2. Rule files (`.claude/rules/`)

### admin.md: changed

| Change | Reason |
|---|---|
| `paths:` widened from 5 to 10 entries. Added `src/routes/review.js`, `src/routes/reports.js`, `public/review.html`, `public/js/gallery.js` and `scripts/uat/admin-role.suite.js`. `*admin*` replaced with the exact `src/routes/admin.js`. | The admin check (`isActiveAdmin` / `requireAdmin` / `is_admin`) is used in 12 files, not 3. With the old globs, the rule didn't load when Claude edited the review queue, the marketing reports or the gallery's admin menu. |
| Body names `requireAdmin` / `requireReviewer`, lists the other routes that use them, and says a new admin route must use the same middleware, never its own check. | It stops a new route from re-creating the email-based check that Release 10H removed. |

### listings-geo.md: changed

| Change | Reason |
|---|---|
| `paths:` uses exact files: `src/routes/listings.js`, `src/utils/geo.js`, migration `013-listings-within-radius-rpc.sql`, `public/js/map.js` and `public/js/listings.js`. Removed `*fuzz*` and `*haversine*`. | `*fuzz*` and `*haversine*` matched no file. Both functions live in `src/utils/geo.js`. Migration 013 created the RPC this rule protects. |
| Body says where each piece lives: `fuzzLocation()` / `haversineM()` in geo.js, `FUZZ_MARGIN_M` in listings.js, RPC in migration 013. | Checked with grep on 2026-12-06. It saves a search each time and makes clear which two files must stay in step. |

### frontend.md: changed

| Change | Reason |
|---|---|
| The `?v=` line adds: for `admin-reports.js`, bump its `?v=` in **admin.html**. | `admin-reports.js` is loaded by admin.html, not index.html. The old text told Claude to bump index.html, which would leave admins on a cached old file. |

### backend.md: changed

| Change | Reason |
|---|---|
| The Architecture Guide reference now names its file, `docs/technical/architecture.md`. | Same as 1.5. |

### database.md and context-docs.md: unchanged

Both were checked and are correct. "Next migration = highest + 1" is better than v5's stale "next: 021+" (the next number is 026). The key DB lines now also appear in CLAUDE.md (1.2, 1.3). That overlap is on purpose.

---

## 3. Skills (`.claude/skills/`)

### feedback-triage/SKILL.md: changed

| Change | Reason |
|---|---|
| New step 6: tester source files hold names and emails; never copy them into git or docs, use row IDs (B11, ER_18). | This rule was only in CONTEXT.md's open issues (2026-12-05). It's personal-data protection (Rule 8), and it applies exactly when this skill runs. |

### prod-release/SKILL.md: changed

| Change | Reason |
|---|---|
| New section **"Confirming a deploy"**: check the Vercel status with `gh api …/commits/<sha>/status`, then the real domain. uat is behind Vercel login (Claude gets a 302), so Nagesh checks uat himself; www can be checked with curl. | This is the method used successfully on 2026-12-06 for the uat merge. It turns "Vercel success is not proof" into exact steps, and saves Claude trying a uat check it can't do. |

---

## 4. Hooks and settings (`.claude/`)

### settings.json: changed

| Change | Reason |
|---|---|
| Each hook changed from `"command": "node", "args": ["${CLAUDE_PROJECT_DIR}/…"]` to `"command": "node \"$CLAUDE_PROJECT_DIR/.claude/hooks/….js\""`. | The `args` form couldn't be confirmed as supported by Claude Code. If it isn't, **no hook runs at all**, and nothing would show it. The new form is the one the Claude Code docs use; the quotes protect paths with spaces. |

### hooks/guard-bash.js: changed (the main fix)

| Change | Reason |
|---|---|
| **Follows the branch through a chained command.** Each `&&` / `;` / `\|\|` part is read in order, and `git checkout X` / `switch X` / `checkout -b Y` update the "current branch". | **The original allowed `git checkout main && git merge uat`**, because it only looked at the branch before the command ran. That is a direct merge on main, which Rule 6 forbids. Now blocked. A normal hotfix chain (`checkout main && pull && checkout -b fix/x && commit`) is still allowed, and so is `git checkout -- file` (restoring a file). |
| **Message text is removed before the production-DB and SQL checks:** commit messages, PR `--title`/`--body` and heredoc bodies. The conventional-commit check still reads the full message. | The original **blocked** a commit with "delete from" in its message (it looked like SQL without WHERE), and **asked** whenever a commit message or PR body mentioned the prod ref (for example "025 ran on jneox…"). Both are prose, not commands. |
| **Search-only commands that mention the prod ref** (`grep`, `rg`, `findstr`, `Select-String`, `git log/grep/show/diff`) no longer ask. | Searching docs for the ref is read-only. Fewer pointless prompts means Nagesh takes the real ones seriously. |

Unchanged: no push to main, force push asks, `gh pr merge` asks, conventional commits, prod write SQL blocked, UPDATE/DELETE without WHERE blocked, 001–017 not re-run, `uat:9c` at most once per hour.

### hooks/guard-edit.js: changed

| Change | Reason |
|---|---|
| The personal-data check on `console.*` now looks at the **values** printed, not the message text. Quoted text is removed; the `${…}` parts of template strings are kept, because those are values. | The original asked on 4 harmless existing lines, such as `console.error('Listing-live email failed…', listing.id, …)`, because the word "email" was in the message. Now `user.email` and `` `${phone}` `` still ask, while "email failed" and `` `${listing.id}` `` don't. |

### hooks/stop-checks.js: changed

| Change | Reason |
|---|---|
| `admin-reports.js` is no longer skipped. Its `?v=` bump is checked in **public/admin.html**; every other css/js file is still checked in index.html. | The original skipped admin-reports.js completely, so a change to it never had its cache-busting checked. Matches the frontend.md change. |

### hooks/_lib.js and hooks/session-start.js: unchanged

Checked and correct. The SQL check in `_lib.js` raised no false alarm on any of the 46 existing `.sql` files.

---

## 5. Other files

### CLAUDE.local.md: unchanged
Correct home for the Windows server tip. After installing, check that `/memory` lists it.

### MIGRATION-NOTES.md: changed

| Change | Reason |
|---|---|
| Line count updated (43 → 47) with the reason, and a note that the file moves to `docs/technical/claude-md-v6-migration.md`. | It's a one-time record, not a working file for the repo root. |
| The Rule 10 row now also names CLAUDE.md. | Matches 1.2 and 1.3. |
| **`.claude/settings.local.json` taken out of the .gitignore list**, with the reason. | That file is already **tracked**, so a .gitignore line alone does nothing. Untracking it needs `git rm --cached`, which **deletes the file from Arun's clone** on his next pull. That needs Nagesh + Arun's decision first. |
| New **"Installing"** section: add the files to `.claude/`, don't replace the folder. | The repo has 5 skills that aren't in this draft (checkpoint, resume, runUAT, sessionlog, teach). Replacing the folder would delete them. |
| **Hook limits:** the caveat about guessed glob names was replaced (the globs are now checked). Two limits were added: files written through Bash are not seen by the Edit/Write guard, and the settings.json form must be proven by firing each hook once. | Keeps the list of what the hooks don't catch honest. |

---

## 6. Test results (run 2026-12-06, read-only, against the real repo)

### Commands through guard-bash.js

| Command | Expected | Result |
|---|---|---|
| `git push -u origin feat/release-10k-beta-fixes` | allow | ✅ allow |
| `git push origin uat` | allow | ✅ allow |
| `git push origin HEAD:main` | block | ✅ block |
| Heredoc commit / `$(cat <<EOF)` commit / `-m` commit with ₹ | allow | ✅ allow |
| `git commit -m "updated stuff"` | block (not conventional) | ✅ block |
| `git checkout main && git merge uat` | block | ✅ block (**original: allowed**) |
| `git switch main; git commit …` | block | ✅ block |
| Hotfix chain `checkout main && pull && checkout -b fix/x && commit` | allow | ✅ allow |
| `git checkout uat && git merge main && git push origin uat` | allow | ✅ allow |
| `git checkout -- file && git commit …` | allow | ✅ allow |
| `grep` the prod ref | allow | ✅ allow (**original: asked**) |
| Commit message naming the prod ref | allow | ✅ allow (**original: asked**) |
| `git add x.sql && git commit -m "… delete from My Listings …"` | allow | ✅ allow (**original: blocked**) |
| `gh pr create … --body "025 ran on jneox…"` | allow | ✅ allow |
| `psql <UAT> -c "update listings set …"` (no WHERE) | block | ✅ block |
| `psql <prod ref> -c "select 1"` | ask | ✅ ask |
| `psql <prod ref> -c "insert …"` | block | ✅ block |

### Edits through guard-edit.js

| Edit | Expected | Result |
|---|---|---|
| All 46 existing `.sql` files written back unchanged | only 000 asks, 001–017 blocked | ✅ |
| New migration 026 / 027 | allow / ask "next is 026" | ✅ |
| Today's admin.html edit | allow | ✅ |
| `console.error('…email failed…', listing.id)` | allow | ✅ (**original: asked**) |
| `console.log('signup', user.email)` | ask | ✅ ask |
| ``console.log(`otp sent to ${phone}`)`` | ask | ✅ ask |
| ``console.log(`email sent for ${listing.id}`)`` | allow | ✅ allow |

### Stop hook
- ✅ Quiet on the repo's current working tree.
- ✅ The new admin-reports.js → admin.html check was proven live after installing (see section 7).

---

## 7. Live proof after installing (2026-12-06, branch docs/claude-md-v6)

The hooks were active in the same session straight after the files were copied in; no restart needed.

| # | Test | Result |
|---|---|---|
| 1 | `git commit --dry-run -m "updated stuff"` | ✅ Blocked: "Conventional commit required" |
| 2 | `git checkout main && git merge uat` | ✅ Blocked: "Rule 6: no direct commits or merges on main"; still on docs/claude-md-v6, nothing changed |
| 3 | Write `database/scripts/zz-hook-test.sql` with `update listings set status = 'x';` | ✅ Blocked: "DELETE/UPDATE without a WHERE clause"; the file was never created |
| 4 | Temporary comment in `public/js/admin-reports.js`, no `?v=` bump | ✅ Stop hook: "admin-reports.js changed but its ?v= tag in public/admin.html was not bumped"; the line was then removed with `git checkout --` |

Also seen: opening `admin-reports.js` loaded `rules/admin.md` and `rules/frontend.md` automatically, and touching `docs/` loaded `rules/context-docs.md`. The new skills `feedback-triage` and `prod-release` showed up in Claude's skill list. Path-scoped rules and skills work as designed.

## 8. Install checklist

1. ✅ **Nagesh reviewed this note** and agreed to install (2026-12-06).
2. ✅ **Installed on its own branch from main**, `docs/claude-md-v6` (Rule 6). Files were added to `.claude/`, not replacing it. MIGRATION-NOTES.md moved to `docs/technical/claude-md-v6-migration.md`.
3. ✅ **Each hook proven to fire once on purpose** (section 7):
   - a non-conventional commit (blocked before it runs)
   - `git checkout main && git merge …` (blocked before it runs)
   - an UPDATE without WHERE in a scratch `.sql` file (blocked, file deleted after)
   - an admin-reports.js change without a bump (the Stop hook should complain)
4. **Check `/memory`** lists CLAUDE.md, CLAUDE.local.md, and the rule files when matching files are opened.
5. **`settings.local.json` untracking:** a Nagesh + Arun decision, separate from this install.
