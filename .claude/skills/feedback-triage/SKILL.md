---
name: feedback-triage
description: Use when Nagesh shares feedback from testers, the agency, users or a beta test (e.g. the 3 Dec 2026 crowd beta) and before building anything from it.
---
# Feedback triage (never build straight from a comment)
1. For each comment, decide whether it is a genuine issue or a misunderstanding of how MapIt works (e.g. the review queue, OTP sign-in).
2. Check the "Decided — not doing" list at the top of docs/technical/feedback-log.md first. Then search docs/technical/backlog.md, the decisions in CONTEXT.md and the design briefs. Was this already discussed or planned (e.g. posting wizard, chat pop-up window, 10E + V1, 10F, 10G, 9H, 9I)? If so, it gets built in that release, not as a one-off fix.
3. If a new decision goes against an earlier one, flag the clash to Nagesh + Arun first.
4. Show Nagesh a mapping table with one row per comment: done / planned earlier (which release) / misunderstanding / genuine new / clash. Write no code until he has reviewed it.
5. Log every item in docs/technical/feedback-log.md (next FB-YYYY-NNN ID, source as a role only, verdict, what it was checked against, status). When an item ships, fill in the release + commit. A new "won't do" decision goes into its "Decided — not doing" table.
6. For the December 2026 beta, keep docs/technical/beta-coverage-2026-12.md updated.
7. Tester source files (sheets, PDFs, recordings) hold names and emails. Never copy them into git or docs; refer to rows by their ID only (e.g. B11, ER_18).
