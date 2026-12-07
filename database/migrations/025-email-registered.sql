-- Migration 025: email_registered(email) — "is this email already a MapIt account?"
-- Release: 10K — beta fix B3 (decided by Nagesh + Arun 2026-12-04: sign-up with
--   an email that already exists must say so clearly)
-- Run in: Supabase SQL Editor — UAT FIRST (mapit-uat / xesekrkxbtybbxpsvxuz),
--   test there, then production (jneoxwumccmjwaojfazh) after an explicit go
--   and BEFORE the 10K code is merged to main (prod DB first, Rule 10).
--   Check the SQL Editor project picker before running.
--   After each run: database/scripts/session-9k-schema-inventory.sql on both
--   projects + compare-schema-inventory.js (must match).
--
-- Why: POST /api/auth/signup sends a code to ANY email, so a person who
--   already has an account gets no hint and ends up confused (beta B3).
--   The server needs to ask "is this email fully registered?" on a public,
--   unauthenticated route. Paging through every account with the Auth admin
--   API (the old Transfer tab's way) costs more with every new user; this is
--   one indexed lookup on auth.users.
--
-- "Registered" = an auth account with this email whose profile has
--   agreed_tos_at set. Only /api/auth/register sets agreed_tos_at, so an
--   abandoned sign-up (account created by the OTP step, never finished) is
--   NOT registered and can still sign up. Same definition as the 10J
--   'signup' report event.
--
-- Safety: ADDITIVE — 1 new function, no table or row changed. Returns only
--   true/false (no ids, names or emails). Server-only: EXECUTE revoked from
--   anon/authenticated, granted to service_role (the backend) only, so the
--   browser cannot call it through PostgREST. The public /signup route that
--   uses it is rate limited (otpLimiter).
--
-- Rollback: database/scripts/025-rollback.sql (drops the function; the 10K
--   code then falls back to the old behaviour — it never blocks sign-up when
--   the check fails).

CREATE OR REPLACE FUNCTION public.email_registered(p_email TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM auth.users u
    JOIN public.profiles p ON p.id = u.id
    -- auth.users stores emails lower-case; comparing the bare column keeps
    -- the email index usable (lower(u.email) would force a full scan)
    WHERE u.email = lower(trim(p_email))
      AND p.agreed_tos_at IS NOT NULL
  );
$$;

REVOKE ALL ON FUNCTION public.email_registered(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.email_registered(TEXT) TO service_role;

-- Read-only check after running (expect: function_exists = true, client_can_execute = false).
-- If function_exists is false, 025 did not run on this project — check the picker.
-- (2026-12-07: has_function_privilege() errors 42883 when the function is missing,
--  so it only runs when the function exists.)
-- SELECT
--   to_regprocedure('public.email_registered(text)') IS NOT NULL AS function_exists,
--   CASE WHEN to_regprocedure('public.email_registered(text)') IS NULL THEN NULL
--        ELSE has_function_privilege('anon', 'public.email_registered(text)', 'EXECUTE') END AS client_can_execute;
--
-- Index check (Rule 10; expect "Index Scan" or "Bitmap Index Scan" on auth.users, not "Seq Scan"):
-- EXPLAIN ANALYZE SELECT 1 FROM auth.users u JOIN public.profiles p ON p.id = u.id
--   WHERE u.email = 'nobody@example.com' AND p.agreed_tos_at IS NOT NULL;
