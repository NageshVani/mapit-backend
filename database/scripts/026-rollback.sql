-- Rollback for migration 026 — puts back the 025 rule (agreed_tos_at only).
-- Safe at any time: older finished accounts then get a code again instead of
-- "already registered" (the behaviour before 026). Nothing else changes.
-- Check the SQL Editor project picker before running.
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
      AND p.agreed_tos_at IS NOT NULL
  );
$$;

REVOKE ALL ON FUNCTION public.email_registered(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.email_registered(TEXT) TO service_role;
