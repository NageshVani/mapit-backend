---
paths:
  - "database/**"
  - "**/*.sql"
---
# Database safety
- Two Supabase projects. Check the SQL Editor project picker before EVERY run:
  Production jneoxwumccmjwaojfazh (mapit.co.in, Vercel Production env) · UAT xesekrkxbtybbxpsvxuz (uat preview, Vercel Preview env, local .env).
- You never run write SQL (INSERT/UPDATE/DELETE/DDL) on production; Nagesh runs it after review. Hooks block commands naming the production ref.
- Schema changes go in database/migrations/ as numbered files (next: check the highest number, then +1). 000-baseline.sql builds an empty DB; 001–017 are history, never edit or re-run them.
- Order: UAT first, test, then production. Production DB changes go in BEFORE the code that needs them, and must be additive.
- Expand-then-contract: add columns/tables, release code that uses them, remove old ones only in a later release. Never rename or drop in the same release as the code change.
- After each migration, run database/scripts/session-9k-schema-inventory.sql on both projects and compare with compare-schema-inventory.js (copy the single result cell; a "Copy as JSON" export is unwrapped by the script, which stops if `tables` is missing).
- Every DELETE or UPDATE has a WHERE clause (hook blocks it otherwise).
- Check the schema first; never assume a column exists.
- New query → EXPLAIN ANALYZE and confirm an Index Scan, not a Seq Scan.
- Test data lives in UAT only (database/scripts/uat-dummy-listings.sql). Production checks use `npm run smoke:prod`.
- Note every SQL Editor change in CONTEXT.md.
