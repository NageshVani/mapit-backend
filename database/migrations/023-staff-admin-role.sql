-- Migration 023: 'admin' role in staff_members
-- Release: 10H — admin role replaces the two hard-coded admin emails
--   (decided 2026-11-14, design approved by Nagesh 2026-11-29)
-- Run in: Supabase SQL Editor — UAT FIRST (mapit-uat / xesekrkxbtybbxpsvxuz),
--   test there, then production (jneoxwumccmjwaojfazh) after an explicit go
--   and BEFORE the 10H code is merged to main (prod DB first, Rule 10).
--   Check the SQL Editor project picker before running.
--   Then run database/scripts/10h-seed-admins.sql on the SAME project
--   (adds the admin rows), and after each run:
--   database/scripts/session-9k-schema-inventory.sql on both projects +
--   compare-schema-inventory.js (unwrap "Copy as JSON" first; must match).
--
-- Why: admin rights lived in code (src/middleware/auth.js + public/js/gallery.js),
--   so adding or removing an admin needed a release and the emails were in
--   the page source. From 10H an admin = a staff_members row with
--   role 'admin' and status 'active'. Revoking = status 'revoked', effective
--   on that person's next request. Admins are managed by SQL only (Nagesh).
--
-- What it does: widens staff_members_role_check from ('approver') to
--   ('approver', 'admin'). ADDITIVE ONLY — no column, row or grant changes.
--   staff_members stays server-only (RLS on, no policies, no client grants:
--   migrations 018/019), so no browser can make itself an admin.
--
-- Atomic: one transaction; the verify block aborts everything on a mismatch.

BEGIN;

ALTER TABLE public.staff_members DROP CONSTRAINT staff_members_role_check;
ALTER TABLE public.staff_members
  ADD CONSTRAINT staff_members_role_check CHECK (role = ANY (ARRAY['approver', 'admin']));

-- Verify — the new rule exists and client roles still cannot read the table.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'staff_members_role_check'
      AND pg_get_constraintdef(oid) LIKE '%admin%'
      AND pg_get_constraintdef(oid) LIKE '%approver%'
  ) THEN
    RAISE EXCEPTION '023 verify: role check does not allow approver + admin';
  END IF;
  IF has_table_privilege('anon', 'public.staff_members', 'SELECT')
     OR has_table_privilege('authenticated', 'public.staff_members', 'SELECT')
     OR has_table_privilege('authenticated', 'public.staff_members', 'UPDATE') THEN
    RAISE EXCEPTION '023 verify: a client role can reach staff_members';
  END IF;
END $$;

COMMIT;
