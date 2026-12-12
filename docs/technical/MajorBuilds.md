# MapIt — Major Builds since go-live

MapIt went live on **26 Oct 2026**. This file lists the big changes made since then, for future reference.
Small fixes are covered under the build they belong to. The full timeline of every production release is at the end.

Sources: git history on `main`, CONTEXT.md and docs/context-archive/. Last updated: 10 Dec 2026.

---

## 1. First user feedback releases (28–29 Oct)
**PR #29, #30, #31.** No DB change.
The first real listings and user feedback arrived within two days of launch.
- "Bangalore" city tag beside the logo. Line breaks kept in descriptions. 1.5 to 4.5 BHK options.
- PG added under Real Estate (rent only).
- Seller gets an email when their listing goes live.
- 30-day listing expiry switched off. Terms updated.
- Auto-title and "✨ Write it for me" description in Post a Listing.
- A single "Whole city" (65 km) radius. Explore stays a mode button, with search behind an optional 🔍.

## 2. Listing review queue — Release 9L (14 Nov)
**PR #33.** Migrations **019** (review queue) and **020** (personal invite links).
Every new or edited listing now waits for review before buyers see it.
- New `/review` page for the MapIt team: sign in, queue card, Approve, Needs change (grouped reasons), Reject, Skip.
- Nobody can review their own listing.
- Team panel with personal invite links for reviewers.
- The seller gets an email on Needs change or Reject, sees the outcome in My Listings and can Edit & resubmit.

## 3. Security and operations hardening (8 Nov onwards)
**PR #32, #34, #35, #52, #53.** No DB change.
- SPF email record fixed. Better Stack uptime monitor (free), later switched to `/health/db` so it checks the database too.
- `npm audit` fixes (8 Nov and 9 Dec). The unused `uuid` package removed.
- Photo metadata (EXIF, including GPS location) stripped on the server, so a photo can't reveal where a seller lives.
- Diagonal "UAT" / "LOCAL TEST" watermark on non-production sites, so nobody confuses test with live.
- 9 Dec: a pending or rejected listing can no longer be opened by its ID except by its seller or staff. Photo uploads that are too big or too many get a clear message (400 instead of 500).

## 4. Frontend split (15 Nov)
**PR #37.** No DB change.
- The one large HTML page was split into separate `public/css/` and `public/js/` files, with `?v=` version tags so browsers fetch new files after each release.
- The production smoke test (S-16) checks that every css/js file on www matches the repo.
- This made every later release smaller and safer to review.

## 5. Quick UX fixes — Releases 10A and 10A.1 (15–16 Nov)
**PR #38, #39.** No DB change.
- Browser Back closes the photo viewer instead of leaving MapIt.
- Admin gets a left navigation bar and links between MapIt, Admin and Review. The old Transfer tab was removed.
- The vehicle year field filters as you type (4 digits; note for vehicles 15+ years old).
- 10A.1: the map preview card stays inside the screen on phones.

## 6. Seller insights and closing listings — Releases 10B and 10C (20–21 Nov)
**PR #40, #41.** Migrations **021** (view counter) and **022** (close reasons).
- View counts: each signed-in viewer counted once per device; the seller's own views are skipped. Sellers see the exact count; buyers see it from 10 views.
- Marking a listing Sold or Deleting it needs a reason. Admin removals are recorded too (`closed_by`).
- Titles wrap to 2 lines in My Listings and Saved.

## 7. Price filter — Releases 10D and 10D.1 (29 Nov)
**PR #42, #43.** No DB change.
Asked for by a production user.
- "Price filter" pill with a two-handle slider and quick picks, for every category. The filtering is done on the server (`min_price` / `max_price`).
- New `/health/db` check.
- 10D.1: the map no longer shows a grey strip after the side panel is resized.

## 8. Admin role — Release 10H (29 Nov)
**PR #44.** Migration **023**.
- Admins are a role in `staff_members`, managed by SQL. The hard-coded admin emails are gone from the code.
- The unused Transfer route was removed.

## 9. Marketing reports and admin charts — Releases 10J and 10O (3 Dec, 8 Dec)
**PR #45, #51.** Migration **024** (`report_events`, backfilled from go-live).
- 10J: Admin → Marketing Reports. Signups and first approvals per day, week or custom range, with print / PDF, for the digital marketing agency. Campaign start date setting.
- 10J: "Review listings" back in the profile menu for admins.
- 10O: Admin Overview rebuilt. Live-now tiles (Rent, Buy, Vehicles, Household; users split by email / phone verified), a Weeks/Months picker from 26 Oct, 3 donuts (status, sub-category, area), close-reason bars.

## 10. Beta test fixes and brand logo — Release 10K (7 Dec)
**PR #46, #47, #48.** Migrations **025** and **026** (hotfix).
From the 3 Dec crowd beta test.
- MapIt pin logo beside the wordmark across the app and in emails. "Post a Listing on MapIt" header.
- Sign-out really ends the session; refresh keeps you signed in; 30-day "remember me".
- Signing up with an email that is already registered says so, with Google as an icon at the top (026 fixed this for older accounts).
- Enter presses the right button in the code boxes. Browser Back closes MapIt's windows and panels.
- Whole city is the default radius. "Under review, usually live within 4 hours" message.
- Feedback needs 10 to 2000 characters, with a live counter. Number details show only when above 0.
- Saved locations can be edited (name and pin).

## 11. Use my current location — Release 10N (8 Dec)
**PR #49, #50.** No DB change.
- 📍 "Use my current location" in Post a Listing, Home location and My Locations (add and edit). Outside the supported region you get a message, not a pin.
- Prices shown in Lakh / Crore on the review step. Household listings show Appliance / Furniture / Home Decor type labels.
- User Guide screenshots retaken (PR #50).

## 12. Chat pop-up window — Release 10M (10 Dec)
**PR #54.** No DB change, frontend only. From the 3 Dec crowd beta (B10 / ER_13, ER_29, D7).
- One chat window for the whole site: centred on a laptop, full screen on a phone, minimise to a pill that shows new messages. Buyers no longer scroll below the listing to find the chat.
- Listing strip on top of the chat (View listing / No longer available; the seller sees the real status). Day labels and bigger message bubbles; Enter sends, Shift+Enter starts a new line.
- Inbox opens the chat directly. My Listings shows "💬 N buyers · M new" per listing with a buyer picker.
- Bigger Safety tips line. Back minimises, Esc closes, signing out closes the chat.
- Same release carried tooling only: CONTEXT.md trim into docs/context-archive/ (context-trim skill) and `npm run schema:compare`.

---

## Database migrations since go-live
Each one was run on UAT first, then on production before the code that needs it.

| # | What it added | Release |
|---|---|---|
| 019 | Review queue tables and columns | 9L |
| 020 | Personal invite links for reviewers | 9L |
| 021 | Atomic view counter `increment_listing_view` | 10B |
| 022 | Listing close reasons + `closed_by` | 10C |
| 023 | Admin role in `staff_members` | 10H |
| 024 | `report_events` for marketing reports | 10J |
| 025 | Sign-up check for an already registered email | 10K |
| 026 | Hotfix: older finished accounts count as registered | 10K (B3) |

---

## Production release timeline

| Date | PR | What |
|---|---|---|
| 28 Oct | #29 | Feedback Release 1 (Bangalore tag, PG, half-BHK, live email, expiry off, Terms) |
| 28 Oct | #30 | Feedback Release 2 (auto-title, Write it for me) |
| 29 Oct | #31 | Feedback Release 3 (Whole city 65 km, Explore 🔍) |
| 8 Nov | #32 | npm audit fix |
| 14 Nov | #33 | 9L review queue |
| 14 Nov | #34 | Photo EXIF strip |
| 14 Nov | #35 | UAT / LOCAL watermark |
| 15 Nov | #36 | CLAUDE.md v5 (ways of working) |
| 15 Nov | #37 | Frontend split |
| 15 Nov | #38 | 10A quick UX fixes |
| 16 Nov | #39 | 10A.1 map card on phones |
| 20 Nov | #40 | 10B view counts |
| 21 Nov | #41 | 10C close reasons |
| 29 Nov | #42 | 10D price filter |
| 29 Nov | #43 | 10D.1 grey map strip |
| 29 Nov | #44 | 10H admin role |
| 3 Dec | #45 | 10J marketing reports |
| 7 Dec | #46 | Brand logo |
| 7 Dec | #47 | 10K beta fixes |
| 7 Dec | #48 | B3 hotfix (migration 026) |
| 8 Dec | #49 | 10N current location |
| 8 Dec | #50 | User Guide screenshots |
| 8 Dec | #51 | 10O admin Overview charts |
| 9 Dec | #52 | Small fixes (listing by ID, browse cap 200, upload messages) |
| 9 Dec | #53 | npm audit fix |
| 10 Dec | #54 | 10M chat pop-up + My Listings chat alerts (also context-trim, schema-compare, docs) |

## Still to come (at 10 Dec)
Posting wizard (+10E + V1) → 10L. Stricter script CSP (nonce / no inline handlers) waiting for a Nagesh + Arun decision. 10I (count each viewer once per day) approved. 10G (list follows the map) on hold until there is more user feedback.
