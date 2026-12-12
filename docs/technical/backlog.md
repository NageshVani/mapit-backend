# MapIt Backlog

Created 2026-11-15 (UAE) along with CLAUDE.md v5.0. Projects, ideas and leftovers that are not
operating rules live here. Order inside each section = rough priority.
Status: 🔜 planned · 💡 idea (needs a decision) · 🧹 small fix · 👤 manual (dashboard / person)

## 1. Planned releases (agreed order)
1. ✅ **Frontend split (option 1)**: LIVE 2026-11-15 (PR #37, `df04cd5`); smoke:prod 16/16, S-16 12/12.
2a. ✅ **Release 10A.1, map preview card cut off on phones**: LIVE 2026-11-16 (PR #39, `7962967`; smoke:prod 16/16). (found in the 10A family check, 2026-11-15;
   pre-existing on prod, not a 10A regression). `showHoverCard` / `showStackHoverCard` / `showClusterHoverCard`
   in `public/js/map.js` flip the card to the left of the pin with no left-edge check → negative `left` on a
   ~390 px map. Fix: one shared helper that clamps the card inside the map (both sides + top/bottom) using
   its real width. Frontend only. Branch from main after 10A ships → uat → phone check → main. Before 10B.
2. ✅ **Release 10A, quick UX fixes**: LIVE 2026-11-15 (PR #38, `a392d9e`); Nagesh phone check on www 4/4 2026-11-16 (from Nagesh's UAT observations, 2026-11-15). Frontend only, no DB:
   - **Back button closes the photo viewer** (obs. 1): opening the viewer adds a browser-history entry,
     so Back closes it and stays in MapIt. Recommended over a new window (popup blockers; a new tab
     loses the listing context on phones). Same fix later for other full-screen modals.
   - **Admin navigation** (obs. 4): a small top bar on /review and /admin with "MapIt map · Admin ·
     Review", so no page needs the browser Back button.
   - **Vehicle year** (obs. 3): a year dropdown (newest first) instead of a number box, which removes the
     need for 4-digit checks and input masks. Server-side check too (Rule 8). Lower limit TBD (decision below).
     The posting wizard reuses the same field config, so this work is not lost.
3. ✅ LIVE 2026-11-20 (PR #40) — **Release 10B, view counts** (obs. 5, extends the planned "views follow-up"). `views_count` already exists
   and goes up on every open, but is never shown:
   - show 👁 count to the seller (My Listings) and to buyers (listing detail)
   - stop counting the owner's own views
   - make the counter safe for two visitors at once (one atomic DB update instead of read-then-write):
     needs migration 021 (a small RPC), UAT first
4. ✅ LIVE 2026-11-21 (PR #41, `beaddd5`; migration 022 rev 2 on prod first; smoke:prod 16/16) — **Release 10C, reason when closing a listing** (obs. 2): dropdown on "Mark as sold" and "Delete".
   Delete removes the row today, so reasons need their own small table (migration 022, RLS deny-by-default).
   The "sold on MapIt vs elsewhere" answer is the most useful business number here. Reason list TBD (decision below).
5a. ⏳ **[PLACEHOLDER] Release 10D, price filter in the left panel** (production user feedback, 2026-11-16).
   Request: a "Price" filter in the left panel for ALL categories (Real Estate, Vehicles, Household).
   Not designed yet. Questions to settle first (James explains options, Rule 1):
   - rent (per month) vs sale (total) prices are not comparable → one range per category / sub-mode?
   - input style: min/max boxes, preset ranges (e.g. under ₹10K / ₹10K–50K / …), or a slider
   - ₹ units: K / L / Cr presets for Real Estate; keep currency-neutral code (new-market guardrail)
   - server-side filter (min_price / max_price on the listings query, validated — Rule 8) vs client-side only;
     EXPLAIN ANALYZE if it touches the query (Rule 10)
   - how the filter shows on the map pins + list count, and on phones (left panel is a separate view)
   Order: DECIDED 2026-11-21 (Nagesh + Arun) — 10D is NEXT after 10C, before 10E–10G.
   DESIGN DECIDED 2026-11-23 (Nagesh): one scale per chip, preset bands + Custom min/max (bands in CONTEXT.md Decisions). Confirmed: server-side min/max (before the 50 cap); hidden on "All", cleared on chip change.
5a2. 🔜 **Release 10H, admin role** (APPROVED 2026-11-29, next): role 'admin' in staff_members (migration 023), one release, SQL-managed admins, Transfer route removed. Then **Release 10I, count each viewer once per day** (approved 2026-11-29; privacy-policy note for Arun first).
5a3. 🔜 **Release 10J, marketing reports** (NEXT, before 10I — Nagesh 2026-11-29; stable counts via a permanent table) (Nagesh 2026-11-29, for the digital marketing agency): registered users by week + custom from/to dates; new listings by day / week / custom from/to dates (existing: Weekly Signups last 8 weeks, Listings by Area). Counts only, no personal data. DECIDED (Nagesh 2026-11-29): Admin page only (Nagesh/Arun), PDF export by date range + by week, approved listings only (first approval per listing). DECIDED (Nagesh 2026-11-29 evening): stable counts (report_events table, migration 024); NEXT before 10I; contents = campaign start date, new approved listings (category → sub-category, top locations), new registered users, Sold on MapIt, views in the period (daily totals from the release date, option A). Agency channels not built unless asked.
5b. 🔜 **Release 10E, real-estate posting form tweaks** (Nagesh + Arun observations, 2026-11-21). Frontend only, no migration:
   - **Commercial area → one "Area (sq ft)" field, for BOTH commercial types:** Office Space (today Carpet +
     Super Built-up) and Commercial Building (today Plot + Constructed). Keep an existing field id where
     possible so old listings + titles keep working (no data rewrite); exact mapping for Commercial
     Building to confirm in the 10E plan (Rule 1).
   - **Floor Number → dropdown with Basement, Ground, 1, 2 … 30+** (decided: Basement + Ground only, no Lower
     Ground). Titles read "Ground floor" / "Basement" / "Floor 3". Server-side check (Rule 8).
   - **Price label follows Sell/Rent:** "Rent per month (₹)" when Rent is chosen, "Total Price (₹)" for Sell;
     switches live when the seller changes it. Field id stays `total_price`.
5c. 🔜 **Release 10F, map defaults** (2026-11-21). Frontend only:
   - **Cluster balloon colour:** yellow `#FACC15` blends with Mapbox streets-v12 highways. Screenshots of the
     options on the real map FIRST (purple / navy / magenta / Nagesh's pick orange + white like the
     Post a Listing button) → Nagesh + Arun choose. Watch-out: orange is also the Real Estate pin colour.
     DECIDED 2026-11-23 (Nagesh): **orange + white** (screenshots in `docs/screenshots/10F/`).
   - **"Whole city" is the default view** (today 5 km). The listings API returns max 50 (nearest first) →
     raise the cap for whole-city mode in the same release. Trigger to revisit the default: ~200 listings.
5d. ⏸ **Release 10G, list follows the visible map (NoBroker-style)** (2026-11-21). **ON HOLD (Nagesh + Arun, 2026-12-09):** Whole city is now the default (10K); build this later, after more user feedback. Planned last.
   - Option A (recommended now, ½–1 day, $0): load the whole city once, filter the list to `map.getBounds()`
     on every pan/zoom ("N listings in this map area"). Uses the shown (fuzzed) point. Depends on 10F.
   - Option B (later, 2–3 days): server-side map-area query (migration, PostGIS envelope + GiST index,
     EXPLAIN ANALYZE, 500 m fuzz margin, debounce). Trigger: whole city no longer fits one load.
   - To decide (Nagesh + Arun): option A now? Map area replaces Explore's circle (recommended), radius slider
     stays for "near my pin"? On phones the list shows the last map area (map and list are separate views).
   - DECIDED 2026-11-23 (Nagesh): option A; map area replaces Explore's circle; search area KEPT (result pans/zooms to ~5 km);
     phones show "Showing the area you last viewed on the map · Whole city ✕".
5. ▶ **Posting wizard with listing preview = Release 10P** (building since 2026-12-10): text-only draft; at least 1 photo required (except plots); full preview.
   Phone mockups first. New code goes in its own `public/js/` file. Plan: `docs/technical/posting-wizard-build-plan.md`.
5e. 🔜 **Remove the remaining "paste GPS coordinates" boxes** (Nagesh, 2026-12-10: people find them hard to use; separate
   small release AFTER 10P, frontend only, no DB, no cost). Two places: the home-location picker (`homeLocCoordsIn`,
   `homeLocCoordsHint`, `_onHomeLocCoordsInput`) and "Add to My Locations" (`addPinCoordsIn`, `addPinCoordsHint`,
   `_onAddPinCoordsInput`) in `public/index.html` + `public/js/`. Park the code word for word next to
   `docs/technical/parked/gps-coordinates-input.md` (the post-form box, removed in 10P) so it can be put back; retake
   guide shots if a shot shows the box; bump `?v=`.

### Decisions for 10A–10C (Nagesh, 2026-11-15)
- **Vehicle year:** the field filters the suggested years as the user types. Years older than 15 are ALLOWED,
  and the listing shows a "15+ years old" note.
- **Close reasons:** the proposed lists are approved (Sold: Sold on MapIt / Sold elsewhere / Sold offline;
  Delete: No longer selling / Posted by mistake / Wrong details, will re-post / Too many calls or spam / Other).
  More reasons may be added later, so keep the list in one config place. Still open: required, or optional?
- **Views:** sellers see the exact count from 1; buyers see it only from 10 views.

## 2. Ideas waiting for a decision
- 🔥 **Crowd beta test results (2026-12-03)**: 30 student testers via the marketing agency's training partner, desktop only.
  Source (NOT in git, has tester names): `C:\dev\mapit\Digital marketing\Crowd test result\` (mapit.xlsx + Claude AI
  review PDF: 22 bugs B1–B22, validation package V1, decisions D1–D8, enhancements ER_xx). James checked it against
  the code on 2026-12-03:
  - **Full categories + proposed order: `docs/technical/beta-test-2026-12-plan.md`** (2026-12-03, for Nagesh + Arun).
  - Sign-in: email code (OTP) is one of four ways (password, email code, Google, phone); the PDF was right.
  - B1 ("refresh logs me out") = the "Who's using MapIt?" picker shown on every load; same decision as B2.
  - **B2 confirmed by code:** `logout()` (public/js/auth.js) deliberately keeps the session in `mapit_sessions`
    for the "Who's using MapIt?" picker, so after Sign out anyone on that browser can re-enter the account without a
    password. Fine on a family phone, risky on shared/office/college laptops. Decision needed (James suggests: Sign out
    = forget on this device; a separate "Switch user" keeps it). Security → first in the fix release.
  - ER_04: sellers already get an email on a buyer's FIRST message (notifySeller.js); missing = replies to buyers and
    later messages. Smaller than the PDF suggests.
  - B13 (Builder Flat not visible): probably the tester's own listing still pending review (by design); reproduce first.
  - B11 (feedback not sent): goes through POST /api/users/feedback/submit (service role), not client RLS; check logs.
  - B17 (circle drifts): radius already uses L.circle in metres (map.js); needs the video.
  - B5 (Back leaves MapIt): real; only the photo viewer uses history today.
  - Overlaps: V1 floor rules ↔ 10E floor dropdown; B6 (5 km after refresh) ↔ 10F whole-city default; ER_21 ↔ 10G.
  PROPOSED (James): finish 10J → new **Release 10K "beta P1 fixes"**: reproduce every P1 on UAT first (½ day), then fix
  B2, B1, B5, B10, B11, B12, B19/B20, V1 (+B13/B14 if reproduced); hold paid marketing until 10K is live; then decide
  D1–D8 and the order vs 10I/10E/10F/10G. Ask the agency for a phone round after 10K. Awaiting Nagesh + Arun.
  - 🧹 **10K (DECIDED Nagesh 2026-12-03):** map cursor = **open hand with a black border** at rest and a **closed
    hand with a black border** while dragging (the familiar drag icons); pins/clusters keep the click hand. Check
    first what Chrome/Edge on Windows show today for Leaflet's `.leaflet-grab` / `.leaflet-dragging`; if not the
    bordered hands, use two small SVG cursors (data URI, hotspot set, `grab`/`grabbing` as fallback). CSS only in
    app.css + ?v= bump. ~30 min.
- 💡 **Admin user-lookup report** (Nagesh 2026-12-03, kept OUT of 10J because 10J is counts only, no personal data):
  admin-only page; filter by sign-up date range, or search by name, or by the last 4 digits of the phone number;
  list shows name, partial email (e.g. `na****@gmail.com`) and partial phone (e.g. `******1234`).
  Needs (James's Rule 1 write-up first): masking done on the SERVER (full email/phone never sent to the
  browser); admin-only route (isActiveAdmin); results capped and paged; every lookup audit-logged (who
  searched, when, filter type, no search text); no CSV/PDF export of the list; name search min 3 letters;
  last-4 phone search is weak alone (many matches) → show at most 50. Arun to confirm the privacy-policy
  wording covers admin access to user details. Suggested slot: own release after 10J (~1 day, no migration
  except the audit table). Not built until Nagesh + Arun approve.
- 💡 **Alert on a mistaken review decision**: (A) seller "Ask for a second look" button → admin email;
  (B) daily admin digest with one-tap reopen; (C) random spot-check of approvals; (D) rule checks
  before Approve. James recommends A + B (~1 day each). NOTED by Nagesh 2026-11-29; no slot yet.
- ✅ **Admin role in `staff_members`**: shipped in Release 10H (migration 023, isActiveAdmin in
  src/middleware/auth.js; hard-coded emails removed). Marked done 2026-12-05.
- ✅ **Feedback change log — option A STARTED 2026-12-08 (Nagesh):** `docs/technical/feedback-log.md`
  (FB-YYYY-NNN, "Decided — not doing" table, linked from the feedback-triage skill). Option B/C later
  if volume justifies it. Original placeholder: record every change
  made from feedback (Supabase `feedback` table, beta sheets, agency), with the judgement (done /
  planned earlier / misunderstanding / genuine new / clash), the earlier decision it was checked
  against, and the release + commit, so later feedback is checked against these too. Options:
  A (recommended) `docs/technical/feedback-log.md` in git, IDs FB-YYYY-NNN, no PII, + one Rule 3
  line; B new DB table linked to `feedback` + Admin UI (migration, own release); C = A now, an
  optional `release`/`resolution_note` column later. Interim: set `feedback.status` = resolved in Admin.
- 🔜 **"Use my current location" button on the Home location step** (ER_17 / ER_30, decided by Nagesh
  2026-12-06 after talking to the digital team; reverses Arun's July removal). Put it where the user
  sets their home location at sign-up (auth.js home-location picker): browser GPS → drop the pin, the
  user can still drag it. Release slot to agree (not in the trimmed 10K). Check: GPS permission
  refused / timeout message; Permissions-Policy header allows geolocation on our own origin.
- 🔜 **Chat pop-up window (10M): Enter sends, Shift+Enter new line** (D7, Nagesh 2026-12-06). The chat
  box already does this today; the pop-up must keep it. The "I'm interested" note is not changed in 10K.
  *Superseded 2026-12-12 (Nagesh + Arun, FB-2026-010): the note box is gone; I'm Interested opens the chat window.*
- ⏳ **[PLACEHOLDER] Verification skill** (Nagesh 2026-12-06, rethink at the next real test run):
  after any test run James checks coverage (diff → suite), target (localhost / uat / www, UAT DB),
  that the tested code is the current code (server restarted / deploy = pushed commit), and the totals
  against the last known count, then gives a VERIFIED / PARTIAL / NOT VERIFIED block. Proposed: skill +
  PostToolUse hook on `npm run uat:* | smoke:prod | security:*` (option B); option C adds a Stop-hook
  gate. No cost, `.claude/` files only.
- ✅ **Decided, no change (2026-12-06, Nagesh):** ER_18 delete reasons stay codes only (no free text);
  D8 report confirmation stays on screen (no email); B22 "minimum 1" dropped (a building can be
  0.5 years old) — a 0 is simply not shown.
- 🔔 **Nonce-based CSP**: remove the inline onclick= handlers and style= attributes so 'unsafe-inline' can go.
  ~2–3 days, high regression risk. Nagesh 2026-11-29: "remind me" — raise again at each release planning.
- ✅ **DB-aware `/health`**: shipped in Release 10D as `/health/db` (src/server.js). Marked done 2026-12-05.
- 💡 (from old In Progress, 2026-10-07) **9C.1 emoji avatar picker**: decided, not started; needs a migration.
  Details: docs/context-archive/2026-10.md.
- 💡 (idea, Nagesh 2026-10-17) **Short video "Why approximate location is safer"** for sellers. Details: docs/context-archive/2026-10.md.
- 💡 **Native mobile app**: wait for real user response after go-live.
- 💡 **New market (USA)**: only after a decision based on response in India.
- 💡 Out of scope until agreed: trust badges, seller public profiles, paid boosts / Razorpay,
  side-by-side comparison, full FAQ / Help page, mass SMS/WhatsApp notifications.

## 3. Small fixes (🧹)
- 🔜 (Nagesh 2026-12-09, open issue #131) **Favicon still shows the old logo**: `public/favicon.svg`, `favicon-32.png`,
  `apple-touch-icon.png` are from 20 Oct; the 7 Dec brand release put the new pin (`public/mapit-icon.svg`) in the app
  only. Make the 3 files from the new pin, bump the `?v=` on the `<link rel="icon">` tags. Frontend only, no cost.
- 🔜 (Nagesh 2026-12-08, found in 10O click-test) Admin Overview "By area" donut: ~63% of live listings fall in "Other" because `src/utils/bangaloreAreas.js` only matches known area names in the address text. Options: (a) extend the area list (quick); (b) match by map position (lat/lng → area polygons or nearest area centre) — more reliable, more work. Same limit hits any area-based report.
- ✅ **Listing results capped at the 50 nearest** → raised to **200** (Nagesh 2026-12-09, branch `fix/small-fixes-2026-12-09`);
  `limit` clamped to 1–200, `offset` ≥ 0 (BROWSE_MAX_LIMIT in src/routes/listings.js).
- 🔔 **PLACEHOLDER — check the browse cap at 150 live listings** (Nagesh 2026-12-09): watch admin Overview → Live tile.
  At ~150, decide: "load more" in the list, or the server-side map-area query (10G option B). Past 200 the farthest
  listings silently drop off again. Every default load is the 65 km query (fine at today's volume).
- 💡 **Remember each user's last radius** (2026-12-07): today every visit starts at Whole city; saving the last
  choice in the browser is optional, decide after campaign feedback.
- 🧹 **User Guide screenshots show "5 km"** (2026-12-07): retake with `npm run guide:shots -- browse radius explore`
  after the 10K merge (Whole city is now the default).
- ✅ **MapIt never renews its sign-in token**: fixed in Release 10K S1 (`771b81e`, token renewal +
  logout revokes this device's session). Live once 10K ships. Marked done 2026-12-05.
- ✅ (2026-12-09) Multer errors (file over 5 MB, more than 5 files) returned 500 → now 400 with the friendly text (MulterError mapped in src/middleware/errorHandler.js).
- ✅ (2026-12-09) `compare-schema-inventory.js` false "match" on wrapped input → auto-unwraps SQL Editor exports; exit 2 if `tables` is missing.
- ✅ (2026-12-09) Unused `uuid` dependency removed. ⚠️ New `npm audit` findings the same day: `ws` 8.21 (high, prod dependency), `cross-spawn` (critical) + `minimatch` (moderate) via nodemon (dev only); `npm audit fix` available (semver-compatible) — own small fix, Nagesh to OK.
- 🧹 Rename `Context.md` → `CONTEXT.md` in git (two-step via a temp name on Windows).
- ✅ Old admin "Pending" section deleted in Release 10A (orphaned-photos clean-up moved to Cleanup).
- ✅ (Release 10H) Transfer server route + uat:transfer removed. Was: 🧹 Transfer removed from the Admin page in 10A (Nagesh: no listings posted on behalf of others). Its server route
  `/api/admin/handover/*` and `uat:transfer` suite are now unused; remove them in a later clean-up.
- ✅ (2026-12-09) `scripts/uat/review-queue.suite.js` admin login email → `UAT_ADMIN_EMAIL` in .env (suite stops if missing). ⏳ Nagesh adds `UAT_ADMIN_EMAIL=` to .env.example and the value to .env (James can't open .env files).
- ✅ (2026-12-09) GET /api/listings/:id returned pending/rejected listings to any signed-in user with the ID → now 404 unless seller or active staff (uat:review V1–V3).
- 🧹 Review Supabase Advisors: 15 Warnings / 14 Info.
- ✅ FIXED in Release 10D.1 (2026-11-29) — (Nagesh, local + uat, pre-existing, NOT Mapbox) **Map sometimes shows tiles only in a strip, rest grey.** Leaflet requests tiles for the size it last measured; #map grew without invalidateSize() (only header resize, side-panel collapse and List/Map switch call it; Leaflet itself only tracks window resize). Fix (~5 lines, ride with 10F): ResizeObserver on #map → map.invalidateSize(), and fold in the console-error fix below. Workaround: resize/zoom the browser window.
- ✅ FIXED in Release 10D.1 — (found in 10D, 2026-11-29, pre-existing) Console error on every page load: `map.invalidateSize is not a
  function` at `public/js/auth.js` ResizeObserver (~line 863). auth.js loads before map.js, so on the first
  fire `map` is the `<div id="map">` element (ids become globals), not Leaflet. Harmless (later fires work).
  Fix: `if(typeof map?.invalidateSize === 'function') map.invalidateSize();` + bump auth.js ?v=.
- 🧹 (found in 10B, 2026-11-20) `listings` has two view columns: `views_count` (used) and `view_count`
  (never used, 000-baseline). Drop `view_count` in a later clean-up release (contract step; never in the
  same release as a code change). Check nothing reads it first.
- 🧹 (found in 10B, 2026-11-20) The `listings_updated_at` trigger bumps `updated_at` on every counted view,
  so `updated_at` means "last touched", not "last edited". Nothing reads it today. Fix before anything
  sorts or shows by it (e.g. `WHEN` clause on the trigger that ignores views_count-only updates).
- 🔜 (APPROVED by Nagesh 2026-11-29; slot TBD) (10B follow-up) Count each viewer once per day (a `listing_views` table, viewer or IP hash + day) if
  inflated counts appear. Today `/view` is only limited by the `/api/` rate limiter.

## 4. Security / ops clean-up (post-9L)
- ⏸ (from old In Progress, moved to the archive 2026-12-09) **Vercel function region → `sin1`** (Mumbai/Singapore,
  closer to India users): scheduled "for later" by Nagesh 2026-10-05, never done. Details: docs/context-archive/2026-10.md.
- 💡 (from old In Progress, 2026-10-15) **Keep-warm ping + audit_log purge cron**: not started. Keep-warm only if
  cold starts are measured as a problem; purge = retention rule for audit_log. Details: docs/context-archive/2026-10.md.
- 🔜 Swap the Resend full-access key for a sending-only key.
- 🔜 Production auth redirect URLs: exact www and bare-domain entries.
- 🔜 Remove `SUPABASE_DB_PASSWORD` from the Vercel env.
- 👤 Gmail filter: forward Sentry alerts from mapit.backend@ to Nagesh.
- ✅ DECIDED (Nagesh 2026-12-09): Grievance Officer stays published WITHOUT a name (designation + phone only). Was: Arun to reconsider naming (IT Rules 2021 r.3(2)).

## 4b. Claude Code skills (dev tooling, APPROVED by Nagesh 2026-12-08)
Not product features: no user-facing change, no DB, no cost. Order agreed by Nagesh:
1. ✅ **context-trim** — DONE 2026-12-09 (`docs/context-trim`): 1218 KB → 179 KB, skill + `npm run context:trim`; ⏳ Open Issues pass after Nagesh's group B review. Was: START AFTER 10O IS LIVE. Move older CONTEXT.md entries into a monthly archive (e.g. docs/context-archive/2026-11.md), keep the live file to current state, open items and decisions. CONTEXT.md is ~1.2 MB, so /resume reads it in parts. Keep the full history (archive, never delete); update /resume + /checkpoint to match.
2. 🔜 **ui-shots** — scripts/frontend/shots.js: headless Chrome with mocked API answers (any role, SAMPLE data, no DB) for before/after phone + desktop screenshots; skill says when to run it and where shots go. Replaces the throwaway test-10n.js / test-10o.js scratch scripts.
3. 🔜 **mockup** — clickable HTML phone/desktop mockups in MapIt colours + logo before code, saved to docs/mockups/<release>/ with screenshots for Arun. First use: 10M chat pop-up.
4. 🔜 **release-plan** — one-page plan per agreed feedback item (why, alternatives, impact, risks, data limits, questions for Arun, estimate, files) in docs/plans/<release>.md.
5. ✅ **schema-compare** — DONE 2026-12-09 (`feat/schema-compare`): `npm run schema:compare` picks the newest UAT + prod export, ignores comment-only / CRLF differences in function code, folds missing tables into one line, plain-words errors for broken exports; skill + database rule + prod-release updated. Was: saved script comparing UAT vs prod schema JSON (ignores comments / CRLF), plain-words report; run after every migration.
6. 🔜 **stakeholder-update** — short plain-language note for Arun / the digital team on what went live (screenshots, IST times); closes the feedback-log loop.
Also: a pattern cookbook (docs/technical/patterns.md) for the existing `teach` skill — real MapIt patterns with short code samples.

## 5. Manual leftovers (👤)
- 👤 9L: production review invites for both reviewers → incognito test → send → Activate.
- 👤 Revoke the uat Vercel Shareable Link.
- 👤 Delete the disabled Sentry monitor "MapIt prod /health" (id 10889098).
- 👤 Namecheap: confirm Auto-Renew is ON for mapit.co.in.
- 👤 Better Stack: invite Arun if the free plan allows it.
- 👤 Confirm these v4 "manual actions" are done, then delete this line: the broken old frontend
  Vercel project is deleted; Google OAuth redirect URIs include the www and uat callbacks.
- ✅ **2026-12-07 PROD one-off: 3 Dec crowd-beta test listings deleted** (Nagesh). Read-only preview in the
  SQL Editor (listings created 3 Dec IST: 8 = 3 active + 4 rejected + 1 sold, every seller joined 3 Dec;
  none on 2/4 Dec), then the existing admin bulk-delete from the www/admin console
  (`POST /api/listings/cleanup/bulk-delete`) → "8 listing(s) deleted", 0 failed. Photos removed from
  Storage, chats/saved/reports cascaded, close reason `admin_cleanup`. Refs: MP-BLR-489GV6, T75V8M,
  2VGMB8, NM3V47, FQW3BT, AE97AE, XPGQDK, DK23JZ.
  Follow-up the same day: `database/scripts/2026-12-07-remove-beta-report-events.sql` run on PROD by
  Nagesh — 4 'listing_approved' rows deleted (report_events ids 4, 6, 7, 8; the other 4 listings were
  never approved, so had none), check = 0. Tester accounts KEPT (Nagesh: they may post genuine listings).
  Daily view totals can't be split per listing → Marketing Reports start date 7 Dec.
- ✅ DONE 2026-12-09 (Nagesh, UAT + PROD): **Supabase auth-email templates: add the MapIt logo header** (2026-12-07, after the brand release
  went live): manual Supabase dashboard step, steps in `docs/technical/supabase-email-templates.md`,
  UAT first, then PROD. Owner: Nagesh.

## History (moved out of CLAUDE.md v4.1, done long ago)
- `UPDATE invite_codes SET code = trim(code) WHERE code != trim(code);`: prototype clean-up, done.
- `ALTER TABLE listings DROP CONSTRAINT listings_condition_check;`: done (not in 000-baseline).
- uat.mapit.co.in subdomain set up on the uat branch: done.
- Session numbers replaced by release names ("Release 9L") from v5.0.
