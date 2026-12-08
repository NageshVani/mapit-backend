-- Migration 026: email_registered() also counts older finished accounts
-- Release: 10K hotfix — beta fix B3 (Nagesh, 2026-12-07)
-- Run in: Supabase SQL Editor — UAT FIRST (mapit-uat / xesekrkxbtybbxpsvxuz),
--   test there (npm run uat:signout), then production (jneoxwumccmjwaojfazh)
--   after an explicit go. Check the SQL Editor project picker before running.
--   Select and run the WHOLE file (CREATE … through GRANT).
--   After each run: the read-only check below, then
--   database/scripts/session-9k-schema-inventory.sql on both projects +
--   compare-schema-inventory.js (must match).
--
-- Why: 025 counted an email as registered only when profiles.agreed_tos_at is
--   set. Accounts from the early prototype finished sign-up before that date
--   was recorded, so B3 sent them a code instead of "already registered"
--   (found by Nagesh on www, 2026-12-07; production count: 54 with the date,
--   2 older finished accounts without it, 4 unfinished sign-ups).
--
-- New rule: registered = the account has a profile that is FINISHED:
--   agreed_tos_at is set, OR it has a real full name AND a nickname (not
--   empty, not the 'MapIt User' placeholder). Same test the app uses to decide
--   whether a profile still needs setting up (public/js/auth.js needsProfile).
--   An abandoned sign-up stays NOT registered: the handle_new_user() trigger
--   only fills full_name (the placeholder, or the Google name) and never
--   nickname, which only /api/auth/register sets.
--
-- Not chosen: filling agreed_tos_at in for the older accounts — that column
--   records when a person accepted the Terms, so invented dates would be false.
--
-- Index: auth.users stores emails lower-case; the function compares the bare
--   column (u.email = lower(trim(p_email))) so idx_users_email is used.
--   No comments INSIDE the function body: they are stored with it and made the
--   prod/UAT schema compare differ (2026-12-07).
--
-- Safety: only the function body changes (CREATE OR REPLACE, same name,
--   arguments and return type). No table or row changed. Still returns only
--   true/false and stays server-only (grants repeated below).
--
-- Rollback: database/scripts/026-rollback.sql (puts back the 025 rule).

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
    WHERE u.email = lower(trim(p_email))
      AND (
        p.agreed_tos_at IS NOT NULL
        OR (    coalesce(nullif(trim(p.full_name), 'MapIt User'), '') <> ''
            AND coalesce(nullif(trim(p.nickname),  'MapIt User'), '') <> '')
      )
  );
$$;

REVOKE ALL ON FUNCTION public.email_registered(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.email_registered(TEXT) TO service_role;

-- Read-only checks after running: database/scripts/026-checks.sql
--   (one query at a time; kept out of this file so no notes get run as SQL).
