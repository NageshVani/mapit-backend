---
name: schema-compare
description: Use after any migration has run on UAT or production, before a uat → main release, or when Nagesh says he saved new schema exports, to compare the UAT and production schemas and report in plain words.
---

# Schema compare (UAT vs production)

## When
- After a migration ran on UAT (expect "Only on UAT" for the new objects until prod gets it).
- After the same migration ran on production: the result must be ✅ MATCH.
- Before every uat → main PR (prod-release skill, "Before release").

## Steps
1. Ask Nagesh to run `database/scripts/session-9k-schema-inventory.sql` (read-only) in the SQL Editor on both projects,
   checking the project picker each time: UAT `xesekrkxbtybbxpsvxuz`, production `jneoxwumccmjwaojfazh`.
   He copies the single result cell (or "Copy as JSON") into `C:\dev\mapit\json files\` as
   `schema-uat-YYYY-MM-DD.json` and `schema-prod-YYYY-MM-DD.json` (names must contain `uat` / `prod`).
2. Run `npm run schema:compare`. It picks the newest UAT and prod export by the `generated_at` inside each file.
   Other folder: `-- --dir "<folder>"` or `SCHEMA_JSON_DIR`; two given files: `-- <uat.json> <prod.json>`.
3. Report to Nagesh in plain words: the verdict line, every "Only on …" and "Different" item, and what each means
   (expected from a migration that ran on one side only, or a real drift to fix).
4. Record the result in CONTEXT.md (date, files, verdict). A drift gets an Open Issue with the fix.

## Reading the report
- **Exit 0 ✅ MATCH**: same schema. Comment-only differences in function code are listed but not counted.
- **Exit 1 ❌ NO MATCH**: real differences. A table missing on one side is one line with its column / index counts.
- **Exit 2**: a file could not be used (Markdown table, two results pasted together, not an inventory); the message says which.
- Notes: Postgres version differences are Supabase upgrades, not drift. A gap of more than 2 hours between the two
  exports is flagged: check no migration ran in between.

## Rules
- Never fix a drift on production yourself: write the SQL, Nagesh runs it (UAT first, then prod; additive only).
- Only function bodies are compared without comments. Views, policies and triggers come back from Postgres in its own
  normalised form, so any difference there is real.
- The exports hold schema metadata only (no user data), and they stay outside the repo.
