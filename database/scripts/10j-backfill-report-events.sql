-- Release 10J — backfill report_events from existing data (run AFTER 024)
-- Run in: Supabase SQL Editor, on the SAME project as 024 — UAT first,
--   production only after an explicit go (Nagesh runs it, Rule 11).
--   Check the SQL Editor project picker before running.
-- Safe to re-run: ON CONFLICT (kind, subject_id) DO NOTHING — a listing or
--   person already counted is never counted twice, and rows written by the
--   live 10J code are never touched.
--
-- What can be recovered (shown on the report as a note):
--   - Approvals: the FIRST 'approved' row in listing_reviews (019) for
--     listings that STILL EXIST (listing_reviews cascades on delete, so
--     approvals of deleted listings are gone). Category / sub-category / area
--     come from the listing as it is today (it may have been edited since).
--   - Signups: profiles with agreed_tos_at set (= finished /register, the
--     10J signup definition), at that time. Deleted accounts are gone.
--
-- Area: same rule as src/utils/bangaloreAreas.js bucketAddress() — first
--   name in THIS ORDER found in the address (case-insensitive), else 'Other'.
--   Keep the two lists identical.

BEGIN;

-- Step 1: First approval per existing listing.
INSERT INTO public.report_events (kind, subject_id, occurred_at, category, subcategory, area)
SELECT 'listing_approved', l.id, fa.first_at, l.category, left(l.subcategory, 60),
       COALESCE((
         SELECT a.name
           FROM (VALUES
             (1,'Koramangala'),(2,'Indiranagar'),(3,'Whitefield'),(4,'HSR Layout'),(5,'Jayanagar'),
             (6,'JP Nagar'),(7,'BTM Layout'),(8,'Marathahalli'),(9,'Electronic City'),(10,'Banashankari'),
             (11,'Malleshwaram'),(12,'Basavanagudi'),(13,'Yelahanka'),(14,'Hebbal'),(15,'Bellandur'),
             (16,'Sarjapur'),(17,'Kammanahalli'),(18,'RT Nagar'),(19,'Vijayanagar'),(20,'Rajajinagar'),
             (21,'Frazer Town'),(22,'Ulsoor'),(23,'Domlur'),(24,'CV Raman Nagar'),(25,'Kalyan Nagar'),
             (26,'Yeshwanthpur'),(27,'Peenya'),(28,'Hennur')
           ) AS a(ord, name)
          WHERE strpos(lower(COALESCE(l.address, '')), lower(a.name)) > 0
          ORDER BY a.ord
          LIMIT 1), 'Other')
  FROM (SELECT listing_id, min(created_at) AS first_at
          FROM public.listing_reviews
         WHERE decision = 'approved'
         GROUP BY listing_id) fa
  JOIN public.listings l ON l.id = fa.listing_id
ON CONFLICT (kind, subject_id) DO NOTHING;

-- Step 2: Finished registrations.
INSERT INTO public.report_events (kind, subject_id, occurred_at)
SELECT 'signup', p.id, p.agreed_tos_at
  FROM public.profiles p
 WHERE p.agreed_tos_at IS NOT NULL
ON CONFLICT (kind, subject_id) DO NOTHING;

COMMIT;

-- Step 3 (read-only): what is in the log now.
SELECT kind, count(*) AS events, min(occurred_at) AS first, max(occurred_at) AS last
  FROM public.report_events
 GROUP BY kind
 ORDER BY kind;

-- Step 4 (read-only): listings that went live WITHOUT a review row
--   (e.g. before the review queue existed). They are NOT in the log.
--   Send James the number; including them is a separate decision.
SELECT count(*) AS live_without_approval_row
  FROM public.listings l
 WHERE l.status IN ('active', 'sold', 'expired')
   AND NOT EXISTS (SELECT 1 FROM public.listing_reviews r
                    WHERE r.listing_id = l.id AND r.decision = 'approved');
