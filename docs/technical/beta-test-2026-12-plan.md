# Crowd beta test (3 Dec 2026): categories and plan

For: Nagesh and Arun, to decide the order of work. Written by James, 2026-12-03.
Source (not in git, contains tester names): `C:\dev\mapit\Digital marketing\Crowd test result\`
(mapit.xlsx + the Claude AI review PDF). IDs below (B1–B22, V1, D1–D8, ER_xx) are the PDF's.

## What changed from the PDF

The PDF triage is good, but it was written without the code. Checked against the code and the
testers' own steps:

| Item | PDF says | Code / steps show | New category |
|---|---|---|---|
| B1 "refresh logs me out" | Session lost on refresh (P1) | Every page load shows **"Who's using MapIt?"** when the browser has saved accounts (gallery.js `init()`). Testers read that as the login page. | Design decision (same as B2) |
| B2 "sign back in without password" | Possible security bug | Confirmed and **by design**: "Sign Out & Switch User" keeps the account on the device for the picker (auth.js `logout()`). Risky on shared college/office laptops. | Design decision, security, first |
| ER_19 "remember user ID and password" | Decline | Same picker. One decision covers B1, B2, ER_19. | Design decision |
| B13 "Builder Flat not visible to others" | Bug (P1) | Steps: posted, then searched from another laptop straight away. New listings wait in the review queue, so they are hidden from others. Same for Mp_009 / MP_24 "request pending". | Not a bug: clearer "Under review" wording |
| B11 "feedback not sent" | RLS bug | Feedback goes through the backend (service role), not RLS. The form needs **at least 10 characters**; shorter text only shows a small toast. | Reproduce (likely wording) |
| B12 "Buy Property shows vehicles" | Filter not applied | Chip filter and stale-response guard are correct. Possible cause: a listing opened from a shared link is deliberately kept in the list (`_keepSharedListing`). | Reproduce |
| B17 "circle drifts on zoom" | Circle drawn in pixels | The circle is already in metres (`L.circle`, map.js). | Reproduce (video) |
| ER_04 "message notifications" | Build email notifications | Sellers already get an email for a buyer's **first** message (notifySeller.js). Missing: replies to buyers, later messages. | Smaller enhancement |
| Sign-in method | "Email OTP" | Correct: email code is one of four ways (password, email code, Google, phone). | — |

## Categories

### A. Confirmed bugs: fix (Release 10K)
| # | Issue | Why it matters | Size |
|---|---|---|---|
| B2 + B1 | Shared-device picker: Sign out does not forget the account; refresh shows the picker | Security on shared laptops; looks like being logged out | ½–1 day after the decision |
| B5 | Browser Back leaves MapIt (only the photo viewer uses history today) | Users lose their place | 1 day |
| B10 / ER_13 | "Chat with seller" opens the chat below the listing; user must scroll | Main way buyers reach sellers | ¼ day |
| B14 | Editing a saved location changes only the name, not the pin | Wrong search area | ½ day |
| B4 | Enter in the code field does nothing | Small | ¼ day |
| B22 | Empty optional fields show "0" (age of building, age of sofa) | Looks broken | ¼ day |
| — | "Under review — usually live within X hours" on new and edited listings (B13, Mp_009, MP_24) | Prevents false bug reports and worried sellers | ¼ day |

### B. Reproduce first (½ day on UAT + videos; then fix or close)
B11 feedback · B12 Buy filter · B19 price after edit (video) · B20 Kms driven shows less ·
B15 typed coordinates · B16 GPS not refreshing · B17 circle drift (video) · B7 My Listings unstable (video) ·
B8 nickname save jumps back · B9 saved location opens previous page · B21 Saved list does not show Sold ·
MP_35 "sold out" shown wrongly · Mp_23 / mp_75 "map / home page not clear" (ask for screenshots).
**B6** (whole city resets to 5 km after refresh) is covered by Release 10F (whole city becomes the default).

Read-only check for Nagesh: Admin → Feedback on www, any entries from 3 Dec? (tells us if B11 is real).

### C. Not a bug: content or wording only
- MP_042 no "Rent" button on a PG listing: by design, MapIt connects people.
- mp_120 / mp_121 BMW i4 shown as Petrol at ₹5 lakh: seller-entered. **Check it is not test data on production** (Rule 10: no test listings on prod) and that "Electric" is in the fuel list.

### D. Input validation package (V1): its own release with 10E
19 rows: negative numbers, 0 or 1 sq ft, floor 3 of 1, age −5, 10,000,000 ft road width, letters in floor, typed
symbols in dates, 1000+ characters in the description. One set of rules, checked in the browser (instant message
next to the field) **and on the server** (Rule 8). Release 10E already changes the same form (floor dropdown, one
area field, Rent/Sell price label), so **merge V1 into 10E**. Needs the min/max numbers decided (the PDF's table is a
good starting point). About 2–3 days.

### E. Decisions for Nagesh + Arun
| # | Question | James's suggestion |
|---|---|---|
| **S1** | **What does Sign out do?** (B1, B2, ER_19) | "Sign out" forgets the account on this device. A separate "Switch user" keeps it for family phones. Refresh continues as the same person in the same tab. |
| D1 | What happens when a listing is Sold? (Mp_008, mp_87, B21) | Lock editing, Sold badge everywhere incl. Saved, no new chats, existing chats readable. (Close reasons from 10C already record why.) |
| D2 | Duplicate listings get approved (MP_043) | Show the reviewer "possible duplicate" (same seller, category, similar title/price/place) on /review. Reviewer decides. |
| D3 | PG security deposit optional? (MP_051) | Optional; show "Not specified". |
| D4 | More than 5 photos? (MP_017) | Keep 5 (Rule 9; storage cost, Rule 12). Revisit for real estate later. |
| D5 | Seller sees buyer's location? (MP_014) | No (privacy). Close. |
| D6 | Exact address or approximate area? (mp_114, B18) | Approximate stays the default (already built: fuzzed point, `show_exact_location`). Close. |
| D7 | Enter sends a chat message? (mp_84) | Enter sends, Shift+Enter new line. |
| D8 | Confirmation after reporting a listing? (Mp_041) | Check what shows today; if nothing clear, "Thanks, our team will review this". |
| ER_03 | Post without phone verification ("Verify later")? | Keep verification required; change the "Verify later" wording. |

### F. Enhancements
| When | Items |
|---|---|
| With 10K (small) | ER_02 close the location list after choosing · ER_18 free text for "Other" when deleting · ER_14 closing the price filter must not reload (check against 10D first) |
| Next | ER_04 reply notifications by email (no new cost; Resend free tier, watch 80+/day) · ER_17 / ER_30 / ER_06 current location + area name · ER_29 clearer chat bubbles · ER_22 default tab · ER_10 profile edit · ER_23 Back in User Guide · ER_21 smoother map = Release 10G |
| Later / decline | ER_11 own page per listing (share links exist) · ER_15 / ER_31 video (cost) · ER_16 purchase confirmation · ER_20 chatbot and ER_28 WhatsApp button: outside the agreed scope (CLAUDE.md guardrails: no full FAQ/Help page, no mass WhatsApp) unless Nagesh + Arun decide · ER_05 / ER_07 / ER_09 too vague (ask) |

## Proposed order

1. **10J marketing reports**: uat check → prod 024 + backfill → PR. (Now.)
2. **10K beta fixes**: reproduce pass (½ day) → S1 decision + fix → B5, B10, B14, B4, B22, "Under review"
   wording → whatever the reproduce pass confirms → ER_02, ER_18. About 4–5 days. **Hold paid marketing until 10K is live.**
3. **10E + V1** posting form and validation (needs the numbers). About 3 days.
4. 10I views once per day → 10F map defaults (fixes B6) → 10G map-area list (ER_21).
5. Decisions D1–D8 built as they are agreed; ER_04 reply notifications.

## For the agency (next round)
Ask for a **phone round** (Android Chrome + iPhone Safari) after 10K, and a retest of every closed item (Pass/Fail).
The PDF's 8-point feedback list is good to send as is: unique IDs, one severity scale, separate Expected/Actual,
browser + OS + screen size, own steps per row, phones, a short product briefing (sign-in options, review queue,
shared-device picker), and a retest pass.
