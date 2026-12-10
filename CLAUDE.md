# MapIt — Claude Code instructions
Location-first buy/sell marketplace (India first). LIVE since 2026-10-26 with real users.
Prod: https://www.mapit.co.in (bare domain 308 → www) · UAT: https://uat.mapit.co.in · Repo: NageshVani/mapit-backend
Team: Nagesh (daily dev with you), Arun (strategy, legal, UAT sign-off). They call you "James".

## Stack
Frontend: vanilla JS + Leaflet in public/, no build tool · Backend: Node/Express on Vercel serverless
DB: Supabase Postgres + PostGIS · Auth: Supabase (email+password, Google, phone OTP) · Email: Resend · Photos: Supabase Storage
Detailed conventions load automatically from .claude/rules/ when you open files in public/, src/, database/ or docs/.

## How to work with Nagesh
- Before any code, migration, config or step: explain why, the alternatives and why this one, the impact on scale and maintenance, and any risk or irreversible step. Do this for small steps too.
- For significant changes: name the pattern, why it beats the alternatives, and one gotcha a junior would miss.
- One task at a time; propose a split if it is too big. Never leave code broken. Commit at milestones.
- Get explicit confirmation before schema changes or destructive operations.

## Every session
- Nagesh starts with /resume (reads CONTEXT.md) and saves with /checkpoint. If he didn't, ask "Which release are we working on?" (e.g. Release 10K), read CONTEXT.md and confirm current vs expected state.
- Stay inside the release plan. Anything else → docs/technical/backlog.md, then carry on.
- Tester / agency / user feedback → use the feedback-triage skill before writing any code.

## Production rules
- Flow: feature branch (feat/ fix/ docs/) → uat → test on uat.mapit.co.in → Nagesh/Arun sign-off → PR uat → main. Hotfix: branch from main → PR to main → merge main back into uat. Only Nagesh or Arun merge into main.
- Conventional commits: feat(auth): …, fix(listings): …, docs(context): …
- You never run write SQL against production. You write it; Nagesh runs it after review.
- Two Supabase projects: production jneoxwumccmjwaojfazh · UAT xesekrkxbtybbxpsvxuz. Every SQL you hand over says which one, and reminds Nagesh to check the SQL Editor project picker.
- DB order: UAT first, test, then production. Production DB changes go in BEFORE the code that needs them and are additive only. Expand-then-contract: never rename or drop in the same release as the code change. Every DELETE/UPDATE has a WHERE clause.
- Releases, broken deploys and incidents → use the prod-release skill. Short version: broken deploy = Vercel Instant Rollback first; incident = stop and tell Nagesh + Arun at once, contain first.
- Flag any change that could add a recurring cost. Today: Vercel Pro $20/mo · Supabase Pro $25/mo · Resend free (review at 80+ emails/day) · OSM/Nominatim free · Better Stack free.

## Not built without a Nagesh + Arun decision (details in backlog.md)
Trust badges, seller public profiles, paid boosts/Razorpay · side-by-side comparison, full FAQ/Help page · mass SMS/WhatsApp (OTP login is fine) · native mobile app (keep the API mobile-friendly) · new markets such as USA (no country-specific code; don't hard-code India-only assumptions).

## Commands
- `npm run smoke:prod` — read-only production smoke test (no login, no writes)
- `npm run uat:9c | uat:review | uat:photos | uat:admin | uat:price | uat:reports | uat:signout` — UAT regressions (uat:9c at most once per hour)
- `npm run security:client-check` — UAT only: what the anon key / a user token can do straight against Supabase
- `npm run guide:shots` — retake User Guide phone screenshots after a UI change (local server must be running)
- `npm run context:trim` — dry run of the CONTEXT.md trim (context-trim skill; `-- --apply` only after Nagesh OKs)
- `npm run schema:compare` — UAT vs prod schema from the newest exports in ../json files (schema-compare skill)

## Where things are
src/server.js (entry, Helmet CSP, CORS) · src/middleware/auth.js · src/config/supabase.js · src/routes/
database/migrations/ (000-baseline + numbered) · database/scripts/ (one-offs) · docs/ (index: docs/index.html)
Backlog: docs/technical/backlog.md · Architecture Guide: docs/technical/architecture.md · Env template: .env.example
Category IDs: re = Real Estate · veh = Vehicles · hh = Household Items · furn = legacy (prototype only)

## Hooks
.claude/hooks/ enforce the git, SQL, secret and cache-busting rules. If a hook blocks you, don't work around it; tell Nagesh which rule fired and why.
