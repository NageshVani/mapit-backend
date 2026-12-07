-- Read-only checks for migration 026. Run ONE query at a time (select it, then Run).
-- Check the SQL Editor project picker first.

-- Check 1 — expect: true | false | true
SELECT
  to_regprocedure('public.email_registered(text)') IS NOT NULL AS function_exists,
  CASE WHEN to_regprocedure('public.email_registered(text)') IS NULL THEN NULL
       ELSE has_function_privilege('anon', 'public.email_registered(text)', 'EXECUTE') END AS client_can_execute,
  pg_get_functiondef('public.email_registered(text)'::regprocedure) LIKE '%nickname%' AS new_rule;

-- Check 2 (production) — counts only, no names or emails. 2026-12-07 expectation: registered = 56
SELECT count(*) FILTER (WHERE public.email_registered(u.email)) AS registered,
       count(*) AS accounts_with_profile
FROM auth.users u JOIN public.profiles p ON p.id = u.id;

-- Check 3 — expect a line "Index Scan using idx_users_email" (not "Seq Scan")
EXPLAIN ANALYZE SELECT 1 FROM auth.users u JOIN public.profiles p ON p.id = u.id
WHERE u.email = 'nobody@example.com';
