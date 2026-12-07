-- ============================================================================
-- One-off (2026-12-07): remove Marketing Report "listing_approved" events for the
-- 8 crowd-beta TEST listings posted on 3 Dec 2026 (IST), which were deleted from
-- production on 2026-12-07 via the admin bulk-delete (backlog §5).
--
-- PROJECT: PRODUCTION  jneoxwumccmjwaojfazh  — CHECK THE SQL EDITOR PROJECT PICKER.
-- Run by Nagesh only, after reviewing Step 1.
--
-- Exception to migration 024's rule "report_events rows are never updated or
-- deleted": these events describe test data, not real marketplace activity.
-- Signup events are NOT touched (tester accounts are kept, decision 2026-12-07).
-- ============================================================================

-- Step 1 — PREVIEW (read-only). Expect at most 8 rows, all kind = 'listing_approved'.
-- Likely 4 (the 3 active + 1 sold were approved; rejected ones usually never were).
SELECT id, kind, subject_id, occurred_at AT TIME ZONE 'Asia/Kolkata' AS occurred_ist, category, subcategory, area
FROM public.report_events
WHERE kind = 'listing_approved'
  AND subject_id IN (
    'cdca359b-bdfa-4734-ab16-6a7ec4331576',  -- MP-BLR-489GV6
    '2fc075e3-8826-4607-a071-e89b84cbae56',  -- MP-BLR-T75V8M
    '4b54d574-28ef-45e7-81b0-e24e3a996af7',  -- MP-BLR-2VGMB8
    '1ce46ddc-ab40-4b5b-b6e8-221554aa98c5',  -- MP-BLR-NM3V47
    '0b066156-5fae-4e7c-9dbf-6bb1722fe8c1',  -- MP-BLR-FQW3BT
    '9a0ff67e-294b-4915-9136-76ef7f8a4daa',  -- MP-BLR-AE97AE
    '4ee37b46-c60e-4d75-9982-371ae242ceb4',  -- MP-BLR-XPGQDK
    'd69c0533-d83a-490b-9b5e-389d265e93fe'   -- MP-BLR-DK23JZ
  )
ORDER BY occurred_at;

-- Step 2 — DELETE (write). Run ONLY after Step 1 looks right.
-- RETURNING shows exactly what was removed; the row count must equal Step 1's.
-- DELETE FROM public.report_events
-- WHERE kind = 'listing_approved'
--   AND subject_id IN (
--     'cdca359b-bdfa-4734-ab16-6a7ec4331576',
--     '2fc075e3-8826-4607-a071-e89b84cbae56',
--     '4b54d574-28ef-45e7-81b0-e24e3a996af7',
--     '1ce46ddc-ab40-4b5b-b6e8-221554aa98c5',
--     '0b066156-5fae-4e7c-9dbf-6bb1722fe8c1',
--     '9a0ff67e-294b-4915-9136-76ef7f8a4daa',
--     '4ee37b46-c60e-4d75-9982-371ae242ceb4',
--     'd69c0533-d83a-490b-9b5e-389d265e93fe'
--   )
-- RETURNING id, kind, subject_id, occurred_at;

-- Step 3 — CHECK (read-only). Expect 0.
-- SELECT count(*) FROM public.report_events
-- WHERE kind = 'listing_approved'
--   AND subject_id IN ('cdca359b-bdfa-4734-ab16-6a7ec4331576','2fc075e3-8826-4607-a071-e89b84cbae56',
--     '4b54d574-28ef-45e7-81b0-e24e3a996af7','1ce46ddc-ab40-4b5b-b6e8-221554aa98c5',
--     '0b066156-5fae-4e7c-9dbf-6bb1722fe8c1','9a0ff67e-294b-4915-9136-76ef7f8a4daa',
--     '4ee37b46-c60e-4d75-9982-371ae242ceb4','d69c0533-d83a-490b-9b5e-389d265e93fe');
