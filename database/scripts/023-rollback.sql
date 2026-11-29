-- Rollback for migration 023 ('admin' role in staff_members), Release 10H.
-- SAFE ONLY while no admin rows exist (i.e. before 10h-seed-admins.sql ran on
-- this project) — otherwise the narrower rule would fail on those rows, and
-- once the 10H code is live, removing the admin rows LOCKS EVERYONE OUT of
-- /admin. The guard below refuses in that case.
-- Check the SQL Editor project picker before running.

BEGIN;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.staff_members WHERE role = 'admin') THEN
    RAISE EXCEPTION '023 rollback refused: admin rows exist on this project';
  END IF;
END $$;

ALTER TABLE public.staff_members DROP CONSTRAINT staff_members_role_check;
ALTER TABLE public.staff_members
  ADD CONSTRAINT staff_members_role_check CHECK (role = ANY (ARRAY['approver']));

COMMIT;
