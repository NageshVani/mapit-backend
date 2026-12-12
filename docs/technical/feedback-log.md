# MapIt feedback log

Started 2026-12-08 (Nagesh). Every piece of feedback from Arun, the digital marketing team, testers,
the agency and real users gets **one row here** before anything is built, so nothing is missed and
nothing already declined is built by accident.

**Rules**
- **No personal data.** Source = a role only (Arun, Digital team, Tester, User, Agency), never a name,
  email or phone number. Beta rows keep their sheet ID (B11, ER_18) and live in
  [beta-coverage-2026-12.md](beta-coverage-2026-12.md); only new feedback is logged here.
- **Triage first** (feedback-triage skill): check the "Decided — not doing" list below, then the
  backlog, CONTEXT.md decisions and the release plan. Then log the verdict.
- **One batch per session.** Feedback is triaged at the start of a session, never in the middle of a build.
  Only Nagesh + Arun can mark an item 🔴 top priority to jump the release plan.
- **Close the loop.** When an item ships, fill in the release and commit, and set the status to ✅.
- **Times** are UAE time (Nagesh's laptop).

**Verdicts:** ✅ Done (already works) · 📅 Planned earlier · ❓ Misunderstanding · 🆕 Genuine new ·
⚠️ Clash (goes against an earlier decision, so Nagesh + Arun must decide) · ⛔ Declined

**Status:** ⏳ Waiting for an answer · 🔜 Agreed, waiting for its release · 🔨 Being built · ✅ Live · ⛔ Closed, no change

---

## Decided — not doing (check this first)

Asking again is fine, but a reversal needs a new Nagesh + Arun decision recorded here.

| Topic | Decision | Date / by | Where recorded |
|---|---|---|---|
| Delete reasons as free text (ER_18) | Codes only, no free text (personal data risk) | 2026-12-06, Nagesh | backlog §2, 10C |
| Email after reporting a listing (D8) | On-screen confirmation only, no email | 2026-12-06, Nagesh | backlog §2 |
| Minimum 1 in number fields (B22) | Dropped; a 0 is simply not shown | 2026-12-06, Nagesh | backlog §2 |
| Post without phone verification (ER_03) | Verification stays required | 2026-12-04, Nagesh + Arun | beta-coverage |
| More than 5 photos (MP_017, D4) | Stays at 5 | 2026-12-04 | beta-coverage |
| PG deposit (MP_051, D3) | Stays optional | 2026-12-04 | beta-coverage |
| Seller sees buyer's location (MP_014, D5) | No (privacy) | 2026-12-04 | beta-coverage |
| Exact address on the map (mp_114 / B18, D6) | Approximate location stays | 2026-12-04 | beta-coverage |
| Chatbot (mp_79 / ER_20), WhatsApp button (ER_28) | Outside agreed scope | 2026-12-04 | beta-coverage, CLAUDE.md |
| Phone-only sign-up (SMS or WhatsApp) | Email-only registration; WhatsApp OTP only for phone verification before posting | 2026-07-16, re-confirmed 2026-12-08, Nagesh + Arun | CONTEXT.md decisions · re-confirmed 2026-12-08 (FB-2026-005) |
| Trust badges, seller public profiles, paid boosts, comparison, full FAQ page, mass SMS/WhatsApp, native app, new markets | Not built without a Nagesh + Arun decision | standing | CLAUDE.md, backlog |
| ~~"Use My Current Location" removed (F16)~~ | **Reversed** 2026-12-06 (Nagesh, after the digital team): the button comes back | 2026-07-08 Arun → 2026-12-06 | backlog §2 · FB-2026-001 |

---

## Log

| ID | Date | Source | Feedback (short) | Verdict | Checked against | Status | Release | Commit |
|---|---|---|---|---|---|---|---|---|
| FB-2026-001 | 2026-12-08 | Arun + Digital team | Post a listing from my **current location**; finding the spot by pan/zoom is hard, worst on a phone. 🔴 Top priority. | 📅 Planned earlier (wider now) | backlog §2 "Use my current location" on the Home location step (2026-12-06, reverses F16); wizard design "search, GPS or tap". No GPS code exists today (the beta-coverage line "posting already offers GPS" refers to the planned wizard). | 🔜 Agreed 2026-12-08 (Nagesh + Arun): build for **Post a Listing + Home location**, release 10N, before 10M · ✅ Live 2026-12-08 (PR #49, `862476a`) | 10N | f8e2f46 |
| FB-2026-002 | 2026-12-08 | Arun + Digital team | Admin overview: **active listings** chart below "Weekly Signups"; select earlier weeks and months for both. | 🆕 Genuine new (overlaps 10J Marketing Reports, which show new listings per week) | admin.html overview (signups, last 8 weeks only); 10J reports | ✅ Live 2026-12-08. Agreed 2026-12-08 (Nagesh + Arun), scope changed: **clustered bar chart** of (a) sold listings by sold reason and (b) deleted listings by delete reason; **pie chart** of active / sold / deleted listings. Data: `listing_close_reasons` (10C, reasons recorded from 2026-11-21). Arun 2026-12-08: one bar per reason, clusters Sold / Deleted / Removed by admin; pie for the chosen period; weeks/months selector for signups AND listings; data from go-live 2026-10-26; Active = live during the period (Nagesh + Arun) | 10O ✅ Live 2026-12-08 (PR #51 `17dd04b`) | — |
| FB-2026-003 | 2026-12-08 | Arun + Digital team | Review page: show **Lakh / Crore** in brackets next to the exact amount. | 🆕 Genuine new (small) | review.html `priceText()` shows the exact figure only; the Lakh/Crore formatter exists in core.js (9J) | ✅ Live 2026-12-08 (PR #49, `862476a`) | 10N | f8e2f46 |
| FB-2026-004 | 2026-12-08 | Arun + Digital team | Household category: rename the field **"Item"** to **"Household type"**. | 🆕 Genuine new (label only; saved field id `item` stays, no data change) | config.js hh fields; sub-categories already say Electronic Appliances / Furniture / Home Decor | 🔜 Agreed 2026-12-08 (Nagesh + Arun; a student was confused by "Item"): label = **sub-category + " type"**, e.g. "Furniture type"; Electronic Appliances → **"Appliance type"** (Nagesh) · ✅ Live 2026-12-08 (PR #49, `862476a`) | 10N | f8e2f46 |
| FB-2026-005 | 2026-12-08 | Arun + Digital team | Sign up with **phone OR email**; posting needs **both** verified. | ✅ Half done · ⚠️ Clash | Posting already needs a verified WhatsApp phone (phoneGate.js, since 2026-10-04) and accounts are email-based. Phone-only sign-up goes against the 2026-07-16 email-only decision; adds a recurring WhatsApp OTP cost (MSG91) per login; needs account matching and a migration. | ⛔ Closed 2026-12-08 (Nagesh + Arun): **keep as today**: register with email; phone verification required before posting | — | — |
| FB-2026-006 | 2026-12-08 | Nagesh (10N click-test) | **My Locations**: "Use my current location" when adding or editing a saved location. | 📅 Extension of FB-2026-001 | 10N scope was Post a Listing + Home location only; same geo.js helper | ✅ Live 2026-12-08 (PR #49, `862476a`); Add: pin dropped, name kept · Edit: pin moved, name + edit mode kept | 10N | e083d68 |
| FB-2026-007 | 2026-12-03 | Crowd beta (B10 / ER_13) | "Chat with seller" opens the chat below the listing; you have to scroll to find it. | 📅 Planned earlier (chat pop-up, Oct mockups) | beta plan B10 "waits for the planned chat window"; docs/mockups/10M | ✅ Live 2026-12-10 (PR #54): one chat window for the whole site, minimise pill | 10M | e6f63e1 |
| FB-2026-008 | 2026-12-03 | Crowd beta (ER_29) | Chat bubbles hard to read. | 🆕 Genuine new (small) | chat.js bubbles (old size) | ✅ Live 2026-12-10 (PR #54): 14 px bubbles + day labels | 10M | e6f63e1 |
| FB-2026-009 | 2026-12-03 | Crowd beta (D7, mp_84) | Should Enter send a chat message? | 📅 Decided earlier (beta plan D7: Enter sends, Shift+Enter new line) | beta plan D7; moved from 10K to the chat window | ✅ Live 2026-12-10 (PR #54) | 10M | e6f63e1 |
| FB-2026-010 | 2026-12-12 | Arun | **I'm Interested** first opens a note box in the left panel; the chat window only opens after the note is sent. Wanted: chat only in the window, no typing in the left panel first. | ⚠️ Clash (with the 18 Jul 2026 note-first decision, decisions.md) | decisions.md 2026-07-18 note-first flow; backlog §2 D7 ("note not changed in 10K"); 10M chat window; `conversations.js` emails the seller on the buyer's first message whichever screen sends it | ✅ Decided 2026-12-12 (Nagesh + Arun): note-first dropped. I'm Interested opens the chat window in a new-chat state; the chat is created on the first Send (no empty chats); the box starts empty with "Hi! I'm interested in your listing …" as a hint, so the buyer types the first message, or taps **✓ Send suggested message** to send the hint as is (Nagesh, same day); seller email unchanged · ✅ Live 2026-12-12 (PR #55 `05d6ee0`, smoke:prod 17/17) | fix (after 10M) | 6755e8d, f5a98ef |
