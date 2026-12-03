-- Migration 024: marketing report data (report_events, report_settings,
--   listing_view_daily, report_summary) + daily view totals
-- Release: 10J — marketing reports (design decided 2026-11-29; signup
--   definition + area label approved by Nagesh 2026-12-03)
-- Run in: Supabase SQL Editor — UAT FIRST (mapit-uat / xesekrkxbtybbxpsvxuz),
--   test there, then production (jneoxwumccmjwaojfazh) after an explicit go
--   and BEFORE the 10J code is merged to main (prod DB first, Rule 10).
--   Check the SQL Editor project picker before running.
--   Then run database/scripts/10j-backfill-report-events.sql on the SAME
--   project, and after each run: database/scripts/session-9k-schema-inventory.sql
--   on both projects + compare-schema-inventory.js (must match).
--
-- Why: the admin stats are computed from live rows, so deleting a listing or
--   an account changes last month's numbers. The agency's 3-month campaign
--   report needs numbers that never move once counted. This adds an
--   append-only event log (report_events) written by the backend when:
--     - a listing is approved for the FIRST time ('listing_approved')
--     - a person finishes registration (/api/auth/register, Terms accepted)
--       ('signup' — decided 2026-12-03; abandoned sign-ins are not users)
--   No foreign keys (deletions must not cascade into past counts) and no
--   names, emails or phones (Rule 8). subject_id is the listing / user UUID,
--   used only so each listing / person is counted once.
--
-- Views: increment_listing_view (021) now also adds 1 to today's row in
--   listing_view_daily, in the SAME statement (still atomic, same signature,
--   same rules: signed-in, not the seller, active listings only). Days before
--   this migration ran are "not recorded" (report_settings.views_recorded_from).
--
-- report_summary(from, to): the whole report as one JSON value, counted in
--   SQL (index on report_events (kind, occurred_at)). Counting in Node would
--   hit Supabase's 1000-rows-per-select cap and silently undercount.
--   Days/weeks follow report_settings.report_timezone (default Asia/Kolkata),
--   not UTC — an approval at 02:00 IST Monday is still Sunday in UTC.
--
-- Safety: ADDITIVE — 3 new tables, 1 new function, 1 function replaced with
--   the same signature. No existing table or row is changed.
--   All new objects are server-only: RLS on, no policies, no client grants
--   (018 deny-by-default); only service_role (the backend) may use them.
--
-- Rollback: database/scripts/024-rollback.sql (restores the 021 function).
-- Atomic: one transaction; the verify block aborts everything on a mismatch.

BEGIN;

-- Step 1: Event log — one row per counted event, never updated or deleted.
CREATE TABLE public.report_events (
  id          BIGSERIAL,
  kind        TEXT        NOT NULL,
  subject_id  UUID        NOT NULL,   -- listing id or user id; no FK on purpose
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  category    TEXT,                   -- listing events only (snapshot)
  subcategory TEXT,                   -- listing events only (snapshot)
  area        TEXT,                   -- listing events only (bucket label at approval)
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT report_events_pkey PRIMARY KEY (id),
  CONSTRAINT report_events_kind_subject_key UNIQUE (kind, subject_id),
  CONSTRAINT report_events_kind_check CHECK (kind = ANY (ARRAY['listing_approved', 'signup'])),
  CONSTRAINT report_events_category_check CHECK (category IS NULL OR char_length(category) BETWEEN 1 AND 20),
  CONSTRAINT report_events_subcategory_check CHECK (subcategory IS NULL OR char_length(subcategory) <= 60),
  CONSTRAINT report_events_area_check CHECK (area IS NULL OR char_length(area) <= 60)
);
ALTER TABLE public.report_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.report_events FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SEQUENCE public.report_events_id_seq FROM PUBLIC, anon, authenticated;
CREATE INDEX report_events_kind_time_idx ON public.report_events USING btree (kind, occurred_at);

-- Step 2: Report settings (key/value; only these keys).
CREATE TABLE public.report_settings (
  key        TEXT        NOT NULL,
  value      TEXT        NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID,
  CONSTRAINT report_settings_pkey PRIMARY KEY (key),
  CONSTRAINT report_settings_key_check CHECK (key = ANY (ARRAY['campaign_start', 'report_timezone', 'views_recorded_from'])),
  CONSTRAINT report_settings_value_check CHECK (char_length(value) BETWEEN 1 AND 60),
  CONSTRAINT report_settings_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL
);
ALTER TABLE public.report_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.report_settings FROM PUBLIC, anon, authenticated;

INSERT INTO public.report_settings (key, value) VALUES
  ('report_timezone',     'Asia/Kolkata'),
  ('views_recorded_from', to_char((now() AT TIME ZONE 'Asia/Kolkata')::date, 'YYYY-MM-DD'));
-- campaign_start is set later from the Admin Reports page.

-- Step 3: Daily view totals (one row per local day).
CREATE TABLE public.listing_view_daily (
  day   DATE   NOT NULL,
  views BIGINT NOT NULL DEFAULT 0,
  CONSTRAINT listing_view_daily_pkey PRIMARY KEY (day),
  CONSTRAINT listing_view_daily_views_check CHECK (views >= 0)
);
ALTER TABLE public.listing_view_daily ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.listing_view_daily FROM PUBLIC, anon, authenticated;

-- Step 4: View counter — same as 021, plus +1 on today's daily row.
--   Both writes are one statement, so they succeed or fail together.
--   Nothing counted (owner / not active / unknown id) → no daily row change.
CREATE OR REPLACE FUNCTION public.increment_listing_view(
  p_listing_id UUID,
  p_viewer_id  UUID DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE sql
SET search_path = public
AS $function$
  WITH bumped AS (
    UPDATE listings
       SET views_count = COALESCE(views_count, 0) + 1
     WHERE id = p_listing_id
       AND status = 'active'
       AND seller_id IS DISTINCT FROM p_viewer_id
    RETURNING views_count
  ), daily AS (
    INSERT INTO listing_view_daily AS d (day, views)
    SELECT (now() AT TIME ZONE COALESCE(
              (SELECT value FROM report_settings WHERE key = 'report_timezone'),
              'Asia/Kolkata'))::date,
           1
      FROM bumped
    ON CONFLICT (day) DO UPDATE SET views = d.views + 1
  )
  SELECT views_count FROM bumped;
$function$;

REVOKE ALL ON FUNCTION public.increment_listing_view(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_listing_view(UUID, UUID) TO service_role;

-- Step 5: The report. p_from / p_to are LOCAL dates (report_timezone),
--   both inclusive. The previous period has the same length and ends the day
--   before p_from. "since_campaign" runs from campaign_start to p_to (NULL
--   when no campaign start is set or it is after p_to).
--   The API validates the dates (Rule 8); this function also refuses
--   from > to and ranges over 400 days.
CREATE OR REPLACE FUNCTION public.report_summary(p_from DATE, p_to DATE)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $function$
DECLARE
  v_tz        TEXT;
  v_campaign  DATE;
  v_views_from DATE;
  v_days      INTEGER;
  v_prev_from DATE;
  v_prev_to   DATE;
  -- period bounds as timestamptz (index-friendly range on occurred_at)
  t_from TIMESTAMPTZ; t_to TIMESTAMPTZ;
  p_from_ts TIMESTAMPTZ; p_to_ts TIMESTAMPTZ;
  c_from TIMESTAMPTZ;
  v_result JSONB;
BEGIN
  IF p_from IS NULL OR p_to IS NULL OR p_from > p_to THEN
    RAISE EXCEPTION 'report_summary: from must be on or before to';
  END IF;
  v_days := p_to - p_from + 1;
  IF v_days > 400 THEN
    RAISE EXCEPTION 'report_summary: range is longer than 400 days';
  END IF;

  SELECT COALESCE(MAX(value) FILTER (WHERE key = 'report_timezone'), 'Asia/Kolkata'),
         (MAX(value) FILTER (WHERE key = 'campaign_start'))::date,
         (MAX(value) FILTER (WHERE key = 'views_recorded_from'))::date
    INTO v_tz, v_campaign, v_views_from
    FROM report_settings;

  v_prev_to   := p_from - 1;
  v_prev_from := p_from - v_days;

  t_from    := p_from::timestamp AT TIME ZONE v_tz;
  t_to      := (p_to + 1)::timestamp AT TIME ZONE v_tz;      -- exclusive
  p_from_ts := v_prev_from::timestamp AT TIME ZONE v_tz;
  p_to_ts   := t_from;                                         -- exclusive
  c_from    := CASE WHEN v_campaign IS NOT NULL AND v_campaign <= p_to
                    THEN v_campaign::timestamp AT TIME ZONE v_tz END;

  SELECT jsonb_build_object(
    'timezone',            v_tz,
    'from',                p_from,
    'to',                  p_to,
    'prev_from',           v_prev_from,
    'prev_to',             v_prev_to,
    'campaign_start',      v_campaign,
    'views_recorded_from', v_views_from,

    'listings', jsonb_build_object(
      'total',    (SELECT count(*) FROM report_events WHERE kind = 'listing_approved' AND occurred_at >= t_from AND occurred_at < t_to),
      'previous', (SELECT count(*) FROM report_events WHERE kind = 'listing_approved' AND occurred_at >= p_from_ts AND occurred_at < p_to_ts),
      'since_campaign', CASE WHEN c_from IS NULL THEN NULL ELSE
                  (SELECT count(*) FROM report_events WHERE kind = 'listing_approved' AND occurred_at >= c_from AND occurred_at < t_to) END,
      'by_day', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('day', day, 'count', n) ORDER BY day)
          FROM (SELECT (occurred_at AT TIME ZONE v_tz)::date AS day, count(*) AS n
                  FROM report_events
                 WHERE kind = 'listing_approved' AND occurred_at >= t_from AND occurred_at < t_to
                 GROUP BY 1) x), '[]'::jsonb),
      'by_category', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('category', category, 'subcategory', subcategory, 'count', n)
                         ORDER BY category, n DESC, subcategory)
          FROM (SELECT COALESCE(category, '?') AS category, COALESCE(subcategory, '?') AS subcategory, count(*) AS n
                  FROM report_events
                 WHERE kind = 'listing_approved' AND occurred_at >= t_from AND occurred_at < t_to
                 GROUP BY 1, 2) x), '[]'::jsonb),
      'top_areas', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('area', area, 'count', n) ORDER BY n DESC, area)
          FROM (SELECT COALESCE(area, 'Other') AS area, count(*) AS n
                  FROM report_events
                 WHERE kind = 'listing_approved' AND occurred_at >= t_from AND occurred_at < t_to
                 GROUP BY 1
                 ORDER BY 2 DESC, 1
                 LIMIT 10) x), '[]'::jsonb)
    ),

    'signups', jsonb_build_object(
      'total',    (SELECT count(*) FROM report_events WHERE kind = 'signup' AND occurred_at >= t_from AND occurred_at < t_to),
      'previous', (SELECT count(*) FROM report_events WHERE kind = 'signup' AND occurred_at >= p_from_ts AND occurred_at < p_to_ts),
      'since_campaign', CASE WHEN c_from IS NULL THEN NULL ELSE
                  (SELECT count(*) FROM report_events WHERE kind = 'signup' AND occurred_at >= c_from AND occurred_at < t_to) END,
      'by_day', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('day', day, 'count', n) ORDER BY day)
          FROM (SELECT (occurred_at AT TIME ZONE v_tz)::date AS day, count(*) AS n
                  FROM report_events
                 WHERE kind = 'signup' AND occurred_at >= t_from AND occurred_at < t_to
                 GROUP BY 1) x), '[]'::jsonb)
    ),

    -- Sold on MapIt: listing_close_reasons (022) is already a permanent log.
    'sold_on_mapit', jsonb_build_object(
      'total',    (SELECT count(*) FROM listing_close_reasons WHERE action = 'sold' AND reason = 'sold_on_mapit' AND created_at >= t_from AND created_at < t_to),
      'previous', (SELECT count(*) FROM listing_close_reasons WHERE action = 'sold' AND reason = 'sold_on_mapit' AND created_at >= p_from_ts AND created_at < p_to_ts),
      'since_campaign', CASE WHEN c_from IS NULL THEN NULL ELSE
                  (SELECT count(*) FROM listing_close_reasons WHERE action = 'sold' AND reason = 'sold_on_mapit' AND created_at >= c_from AND created_at < t_to) END
    ),

    -- Views: whole local days; days before views_recorded_from are not recorded.
    'views', jsonb_build_object(
      'total',    (SELECT COALESCE(sum(views), 0) FROM listing_view_daily WHERE day BETWEEN p_from AND p_to),
      'previous', (SELECT COALESCE(sum(views), 0) FROM listing_view_daily WHERE day BETWEEN v_prev_from AND v_prev_to),
      'since_campaign', CASE WHEN c_from IS NULL THEN NULL ELSE
                  (SELECT COALESCE(sum(views), 0) FROM listing_view_daily WHERE day BETWEEN v_campaign AND p_to) END,
      'by_day', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('day', day, 'count', views) ORDER BY day)
          FROM listing_view_daily WHERE day BETWEEN p_from AND p_to), '[]'::jsonb)
    )
  ) INTO v_result;

  RETURN v_result;
END;
$function$;

REVOKE ALL ON FUNCTION public.report_summary(DATE, DATE) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.report_summary(DATE, DATE) TO service_role;

-- Step 6: Verify — abort (roll back everything) on any mismatch.
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['report_events', 'report_settings', 'listing_view_daily'] LOOP
    IF to_regclass('public.' || t) IS NULL THEN
      RAISE EXCEPTION '024 verify: table % missing', t;
    END IF;
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = ('public.' || t)::regclass) THEN
      RAISE EXCEPTION '024 verify: RLS is off on %', t;
    END IF;
    IF has_table_privilege('anon', 'public.' || t, 'SELECT')
       OR has_table_privilege('authenticated', 'public.' || t, 'SELECT')
       OR has_table_privilege('authenticated', 'public.' || t, 'INSERT') THEN
      RAISE EXCEPTION '024 verify: a client role can reach %', t;
    END IF;
    IF NOT has_table_privilege('service_role', 'public.' || t, 'SELECT')
       OR NOT has_table_privilege('service_role', 'public.' || t, 'INSERT') THEN
      RAISE EXCEPTION '024 verify: service_role cannot use %', t;
    END IF;
  END LOOP;

  IF has_function_privilege('anon', 'public.increment_listing_view(uuid, uuid)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.increment_listing_view(uuid, uuid)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.report_summary(date, date)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.report_summary(date, date)', 'EXECUTE') THEN
    RAISE EXCEPTION '024 verify: a client role can execute a 024 function';
  END IF;
  IF NOT has_function_privilege('service_role', 'public.increment_listing_view(uuid, uuid)', 'EXECUTE')
     OR NOT has_function_privilege('service_role', 'public.report_summary(date, date)', 'EXECUTE') THEN
    RAISE EXCEPTION '024 verify: service_role cannot execute a 024 function';
  END IF;

  IF (SELECT count(*) FROM public.report_settings) <> 2 THEN
    RAISE EXCEPTION '024 verify: expected 2 report_settings rows';
  END IF;

  -- Smoke-call the report (empty tables are fine; it must not error).
  PERFORM public.report_summary(current_date - 6, current_date);

  RAISE NOTICE '024 verify: OK';
END;
$$;

COMMIT;
