-- Rollback for migration 024 (marketing report data)
-- Run ONLY after the 10J code is rolled back / not deployed. The 10J code
--   writes report_events and calls report_summary; the writes are
--   best-effort (approve / register keep working), but the Reports page fails.
-- Check the SQL Editor project picker before running.
--
-- DATA LOSS: dropping report_events / listing_view_daily deletes every
--   counted event and daily view total, and those cannot be rebuilt
--   (deleted listings/accounts, views). So this script REFUSES when either
--   table has rows, unless you deliberately add this line right after BEGIN:
--     SET LOCAL mapit.force_024_rollback = 'yes';
--   On production, never force it once the campaign has started.
--
-- What it does: restores increment_listing_view exactly as in 021, drops
--   report_summary and the three 024 tables.

BEGIN;

DO $$
BEGIN
  IF COALESCE(current_setting('mapit.force_024_rollback', true), '') <> 'yes'
     AND (EXISTS (SELECT 1 FROM public.report_events)
          OR EXISTS (SELECT 1 FROM public.listing_view_daily)) THEN
    RAISE EXCEPTION '024 rollback refused: report_events / listing_view_daily hold data (see header)';
  END IF;
END;
$$;

-- Step 1: The 021 view counter (no daily total) — must come before the
--   table drop, because the 024 version references listing_view_daily.
CREATE OR REPLACE FUNCTION public.increment_listing_view(
  p_listing_id UUID,
  p_viewer_id  UUID DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE sql
SET search_path = public
AS $function$
  UPDATE listings
     SET views_count = COALESCE(views_count, 0) + 1
   WHERE id = p_listing_id
     AND status = 'active'
     AND seller_id IS DISTINCT FROM p_viewer_id
  RETURNING views_count;
$function$;
REVOKE ALL ON FUNCTION public.increment_listing_view(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_listing_view(UUID, UUID) TO service_role;

-- Step 2: Drop the report function and tables.
DROP FUNCTION IF EXISTS public.report_summary(DATE, DATE);
DROP TABLE IF EXISTS public.listing_view_daily;
DROP TABLE IF EXISTS public.report_settings;
DROP TABLE IF EXISTS public.report_events;

DO $$
BEGIN
  IF to_regclass('public.report_events') IS NOT NULL
     OR to_regclass('public.report_settings') IS NOT NULL
     OR to_regclass('public.listing_view_daily') IS NOT NULL
     OR to_regprocedure('public.report_summary(date, date)') IS NOT NULL THEN
    RAISE EXCEPTION '024 rollback: an object still exists';
  END IF;
  IF to_regprocedure('public.increment_listing_view(uuid, uuid)') IS NULL THEN
    RAISE EXCEPTION '024 rollback: increment_listing_view missing';
  END IF;
  IF position('listing_view_daily' IN pg_get_functiondef('public.increment_listing_view(uuid, uuid)'::regprocedure)) > 0 THEN
    RAISE EXCEPTION '024 rollback: increment_listing_view still writes daily totals';
  END IF;
  RAISE NOTICE '024 rollback: OK';
END;
$$;

COMMIT;
