-- Release 10H — add the admin rows (run AFTER migration 023, on the SAME project).
-- UAT first, then production BEFORE the 10H code is merged (Rule 10).
-- Check the SQL Editor project picker before running.
--
-- PRIVACY: this file is committed with PLACEHOLDERS. Type the two admin
-- emails into the SQL Editor only — never save them back into this file
-- (that is the point of 10H: no admin emails in git or page source).
--
-- Each admin must already have a MapIt account (signed up) on THIS project.
-- Safe to re-run: an existing row (e.g. an approver row) is turned into an
-- active admin; nothing else changes. Aborts if an email has no account.

BEGIN;

DO $$
DECLARE
  admins CONSTANT text[][] := ARRAY[
    ['<NAGESH_EMAIL>', 'Nagesh'],
    ['<ARUN_EMAIL>',   'Arun']
  ];
  uid uuid;
  i   int;
BEGIN
  FOR i IN 1 .. array_length(admins, 1) LOOP
    IF admins[i][1] LIKE '<%' THEN
      RAISE EXCEPTION 'Replace the placeholder % with the real email first', admins[i][1];
    END IF;
    SELECT id INTO uid FROM auth.users WHERE lower(email) = lower(trim(admins[i][1]));
    IF uid IS NULL THEN
      RAISE EXCEPTION 'No account for admin #% on this project — sign up first', i;
    END IF;
    INSERT INTO public.staff_members (user_id, display_name, role, status, decided_at)
    VALUES (uid, admins[i][2], 'admin', 'active', now())
    ON CONFLICT (user_id) DO UPDATE
      SET role = 'admin', status = 'active', decided_at = now();
  END LOOP;
END $$;

COMMIT;

-- Read-only check (run separately; must show 2 rows, role admin, status active):
-- SELECT display_name, role, status, decided_at FROM public.staff_members WHERE role = 'admin' ORDER BY display_name;
