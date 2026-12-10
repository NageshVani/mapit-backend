---
name: prod-release
description: Use when preparing or verifying a production release, merging uat to main, shipping a hotfix, handling a broken deploy, or responding to a production incident on mapit.co.in.
---
# Production release, hotfix and incident

## Before release
- Any DB change has already been run on UAT, tested, then given to Nagesh to run on production BEFORE the code ships (additive only, expand-then-contract).
- Schema inventory compared on both projects: schema-compare skill, `npm run schema:compare` must say ✅ MATCH.
- Nagesh/Arun signed off on uat.mapit.co.in. Open the PR uat → main; only Nagesh or Arun merge it.

## Confirming a deploy (uat or production)
- Vercel status for the pushed commit: `gh api repos/NageshVani/mapit-backend/commits/<sha>/status` (wait until it leaves "pending").
- Then the real domain. uat.mapit.co.in is behind Vercel login (Claude gets a 302), so Nagesh checks uat himself; www can be checked with curl.

## After every production release
1. `npm run smoke:prod` (read-only; S-16 checks every css/js file).
2. Check the changed page on https://www.mapit.co.in itself. A Vercel "success" label is not proof.
3. Record the release in CONTEXT.md.

## Hotfix
Branch from main (not uat) → fix/… → PR straight to main → after merge, merge main back into uat.

## Broken production deploy
1. Vercel "Instant Rollback" to the last good deployment first.
2. Then fix forward with a hotfix.

## Incident (outage, data leak, account takeover, abuse)
1. Stop and tell Nagesh and Arun at once.
2. Contain first: roll back, disable the feature, or rotate the key.
3. Write it up in CONTEXT.md: what, when, impact, fix, follow-up.
