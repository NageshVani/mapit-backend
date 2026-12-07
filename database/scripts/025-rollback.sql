-- Rollback for migration 025 (email_registered) — Release 10K, B3
-- Safe at any time: the 10K /api/auth/signup code treats a failed check as
-- "not registered" and carries on exactly like before 10K (sends the code).
-- Check the SQL Editor project picker before running.
DROP FUNCTION IF EXISTS public.email_registered(TEXT);
