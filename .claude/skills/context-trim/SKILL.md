---
name: context-trim
description: Use when CONTEXT.md is over 250 KB (/checkpoint warns), when Nagesh asks to trim or archive CONTEXT.md, or to find something older than CONTEXT.md holds (archive + decisions register).
---
# context-trim (move, never delete)
CONTEXT.md holds current state and the last 30 days. Older entries live word for word in
docs/context-archive/YYYY-MM.md, older decisions in docs/technical/decisions.md.
The script scripts/maintenance/context-trim.js does the moving; never trim by hand.

## Run it
1. Clean start: on a docs/ branch, CONTEXT.md committed (so `git checkout CONTEXT.md` can undo).
2. Dry run: `npm run context:trim -- --report <scratchpad>/trim-report.txt` (writes nothing).
3. Show Nagesh: size before/after, KB moved per section, and every "Please glance at" line.
   - "moved stale open row": an In Progress row that was never marked done. If it is still wanted, add a line to
     docs/technical/backlog.md that points to the archive month.
   - "kept standing block": 🔔 reminders stay in Next Steps; check they are still wanted.
   Optional preview: copy CONTEXT.md to <scratchpad>/previewN/ and run with `--root <that folder> --apply`.
4. Only after Nagesh says OK: `npm run context:trim -- --apply`. Both checks must print PASS
   (no-loss + on-disk). If either fails, nothing is committed: `git checkout CONTEXT.md docs/` and report.
5. Commit `docs(context): trim CONTEXT.md <before> KB -> <after> KB` (only CONTEXT.md, docs/context-archive/,
   docs/technical/decisions.md, backlog.md), then add a Completed line to CONTEXT.md.

## What the script does (agreed by Nagesh 2026-12-09)
- Snapshots keep only the latest: 1 "Last updated" line, the newest Current Goal and Next Steps block
  (+ 🔔 STANDING blocks), In Progress open rows (⏸ / 🔜 rows of any age; other open rows older than the window move).
- Completed, Key Files Modified, Decisions Made keep the last 30 days (`--days` to change, only if Nagesh asks).
- An entry with no date takes the date of the entry above it (sections are newest-first); new entries must
  start with their date, e.g. `- ✅ **(2026-12-09) …**`, or they may be archived with the wrong month.
- Never touched: Open Issues / Blockers, Important Context / Constraints.

## Open Issues (by hand, with Nagesh)
Not scripted: an issue is only archived after Nagesh confirms it is closed. Make a review table
(A resolved, B probably resolved + evidence, C open, D standing how-to, E accepted, ? unsure), Nagesh answers,
then move A/B/E word for word to the archive month of the entry, D to a "Working notes" section, C stays.

## Finding old context
`grep -rn "<term>" docs/context-archive/ docs/technical/decisions.md` before saying something was never decided.

## Never
Delete or summarise an entry; edit archive files by hand (they are append-only); run --apply without Nagesh's OK.
