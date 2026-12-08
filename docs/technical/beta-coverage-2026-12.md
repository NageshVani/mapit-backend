# Crowd beta test (3 Dec 2026): coverage check against earlier plans

*Prepared by James for Nagesh and Arun, 2026-12-05 (UAE). Planning only, no code.*

**Why this page exists.** Nagesh (5 Dec): some student testers did not understand the
posting → review → approval process, and filled "Post a listing" haphazardly. So a comment can be a
misunderstanding rather than a bug, and many points may already be covered by releases planned
**before** the test date. From now on, every comment is checked against earlier plans before anything
is built (CLAUDE.md Rule 3).

**Sources.**
- The testers' sheet `mapit.xlsx` and the agency review PDF (B1–B22, V1, D1–D8, ER_xx).
- Nagesh and Arun's comments sheet. It is used **for reference only**: some testers' points are
  real issues and stand on their own.
- Earlier plans: `docs/technical/backlog.md`, `CONTEXT.md` decisions, the posting wizard brief
  (`docs/business/posting-wizard-brief.html`), and the chat pop-up mockups (`docs/screenshots/session-9-chat-popup/`).
- The source files are in `C:\dev\mapit\Digital marketing\Crowd test result\`. They are not in git
  because they hold tester names. This page uses row IDs only.

**Verdicts used.**
| Verdict | Meaning |
|---|---|
| ✅ Done | Already built in 10K and click-tested. No further work. |
| 📋 Planned earlier | Covered by a release or item agreed **before** 3 Dec. Build it there, not as a separate fix. |
| ❓ Misunderstanding | The product works as designed; the tester expected something else. A wording or briefing fix at most. |
| 🐞 Genuine, new | A real issue that no earlier plan covers. Keep it in the beta releases. |
| ⚠️ Clash | The 4 Dec beta decision goes against an earlier decision. Nagesh and Arun need to confirm before building. |
| 🔍 Reproduce | Not yet confirmed. Nagesh recreates it from the recording. |
| ⛔ No change | Already decided: no change. |

---

## 1. Summary

| Group | Items |
|---|---|
| ✅ Done in 10K | S1 (B1, B2, mp_123), B3, B4, B5 (mp_76, mp_77), category reset, #10 "Under review" (click-test pending) |
| 📋 Covered by earlier plans | Posting confusion → **posting wizard** · B10, ER_13, ER_29 → **chat pop-up window** · V1 rows + B22 "min 1" → **10E + V1** (and the wizard's per-screen checks) · B6 → **10F** · ER_21 → **10G** · ER_10 → **9I** · B21 partly → **9H** |
| ⚠️ Clashes to settle | **ER_18** free text ↔ 10C "codes only, no free text" · **D8** email ↔ an in-app confirmation already exists · **D7** ↔ chat already sends on Enter; the box the tester meant is the "I'm interested" note · **ER_17 / ER_30** current-location button ↔ F16 decision (Jul 2026) |
| 🐞 Genuine and new | B14, B11 (counter), ER_02, ER_23, mp_165 (offline message), D2, ER_04 |
| 🔍 Reproduce first | B7, B8, B9, B12, B19, B20, ER_14, MP_35, Mp_23, mp_75 |
| ❓ / ⛔ | B13, Mp_009, MP_24 (review queue) · MP_042 · mp_120/121 · D3–D6 · ER_03 · B15–B17 · ER_05/07/09/11/15/16/20/28/31 |

**Main finding.** The posting confusion is the biggest theme. Most of it is already answered by two earlier plans:

- The **"Under review, usually live within 4 hours"** wording (10K #10, built).
- The **posting wizard** (brief of 8 Nov, all 4 questions answered 14 Nov). It has 5 short screens, per-screen "Next"
  checks, a full preview before "Submit for review" and a "Sent for review" screen.

The wizard was planned **before** the test and has no slot yet. We should not fix the posting form row by row:
the wizard and V1 replace most of it.

---

## 2. Item-by-item

### 2a. Sign-in and account
| Item (rows) | Verdict | Covered by / note |
|---|---|---|
| B1 refresh "logs out" (MP__006) | ✅ Done | 10K S1. The tester saw the "Who's using MapIt?" picker, not a sign-out. Now a refresh carries on in the same tab. |
| B2 sign back in without a password (mp_123) | ✅ Done | 10K S1: a genuine security bug (the server never ended the session). Fixed. |
| B3 email already registered (MP_126) | ✅ Done | 10K B3 (migration 025, UAT only so far). |
| B4 Enter in the code box (mp_74) | ✅ Done | 10K B4. |
| B8 nickname save jumps back (mp_83) | 🔍 Reproduce | Not reproduced 4 Dec. Most likely a Back gesture, which is now handled by B5. Nagesh checks recording mp_83. |
| ER_10 profile editing | 📋 Planned earlier | **9I** (profile editing with re-authentication + real "On Agreement" phone sharing), queued since Oct. |
| ER_03 post without verifying the phone | ⛔ No change | Verification stays; wording stays (4 Dec). |
| ER_19 remember user ID/password | ✅ Done | Covered by S1 (an account is remembered for 30 days unused). |

### 2b. Posting a listing (most of the student confusion)
| Item (rows) | Verdict | Covered by / note |
|---|---|---|
| B13 Builder Flat not visible to others (MP_125) | ❓ Misunderstanding | The listing was still in the review queue. Covered by the 10K #10 "Under review" wording + the wizard's "Sent for review" screen. |
| "Request pending" / "not authorised" (Mp_009, MP_24) | ❓ Misunderstanding | Same as B13. |
| V1 validation: negative numbers, 0 or 1 sq ft, floor 3 of 1, age −5, road width 10,000,000 ft, letters in floor, symbols in dates, description over the limit (Mp_010, MP_023, MP_040, mp_81, mp_062, MP__16, Mp_113, MP_002, MP__15, mp_80, MP_012, mp_060, mp_061, MP_100, MP_050, MP_63, mp_85, MP_003) | 📋 Planned earlier | **10E + V1** (agreed 4 Dec to build together). **10E** was planned 21 Nov: the floor dropdown fixes the floor rows by itself, and there is one area field. The **wizard**'s "Next" checks catch empty or impossible values per screen. **The rules are genuine**; only the slot is shared. |
| B22 empty optional fields show "0" (Mp_21, Mp_22) | 📋 Partly | "Hide empty fields on the listing" is a display fix; keep it in 10K. "If typed, minimum 1" is a V1 rule → move it to **10E + V1**, so the limits are set in one place. |
| BHK typed as "!BHK" (MP_003) | 🔍 Check | BHK is already a choice list with half sizes (FB-03, 28 Oct). Check whether the tester used another field. |
| MP_017 more than 5 photos | ⛔ No change | D4: stays at 5. |
| MP_051 PG deposit optional | ⛔ No change | D3: optional. |
| B19 price wrong after editing (MP_99) · B20 km driven shows less (MP_70) | 🔍 Reproduce | Genuine if recreated. Probably one number-format cause. Check against 10D's price parsing. |

### 2c. Chat and messages
| Item (rows) | Verdict | Covered by / note |
|---|---|---|
| B10 / ER_13 "Chat with seller" opens below the listing (MP_005, mp_86, MP__011) | 📋 Planned earlier | **Chat pop-up window (Batch 3)**. The design (centred window) was agreed 24 Oct and the 24 Oct audit already flagged "chat off-screen on laptops". It has had no slot since then. Arun and Nagesh confirmed on 4 Dec that the planned window fixes this. **3 defect rows + ER_13 report it: the strongest genuine signal in the test.** |
| ER_29 clearer chat bubbles | 📋 Planned earlier | Chat pop-up window. |
| D7 Enter sends (mp_84) | ⚠️ Clash / re-scope | The chat box (`#cinput`, a single line) **already sends on Enter**. mp_84 is about the **"I'm interested" note** (`#interestNote`, several lines), where Enter adds a new line. Choices: build D7 for the note only (Enter sends, Shift+Enter new line), or fold it into the chat window. Building it into the current chat code would be rewritten by the chat window. |
| ER_04 email for replies and later messages | 🐞 Genuine, new | 10L. Sellers already get an email for the first message (`notifySeller.js`, Oct); replies were never planned. |
| MP_004 "buyer didn't get message" | ❓ Needs info | Steps don't match the title. |
| MP_014 seller sees buyer location | ⛔ No change | D5: no (privacy). |

### 2d. Sold, saved, duplicates, reports
| Item (rows) | Verdict | Covered by / note |
|---|---|---|
| D1 Sold rules (Mp_008, mp_87) + B21 Saved doesn't show Sold (Mp_007) | 📋 Partly | 10L (decided 4 Dec). Overlaps **9H** (listing expiry, planned Oct). CONTEXT has noted since 20 Oct: "Saved tab still shows expired listings: acceptable until 9H". The **10C** close reasons (live) already record why a listing closed. Design D1 and 9H's "not live any more" state together, so Saved handles Sold and Expired the same way. |
| MP_35 house shows "Sold out" | 🔍 Reproduce | Probably the seller marked it sold. Nagesh checks the recording. |
| D2 duplicates approved (MP_043) | 🐞 Genuine, new | 10L. Related idea in the backlog: "Alert on a mistaken review decision", option D "rule checks before Approve". Build them as one reviewer-check feature, not two. |
| D8 confirmation after reporting (Mp_041) | ⚠️ Clash | An in-app message **already exists**: "🚩 Report submitted — thanks for flagging this." (`account.js`). The toast is brief, so the tester may have missed it. Arun and Nagesh decided on 4 Dec to send an email (10L). Confirm: is the email still wanted, or is a longer or clearer message enough? An email adds Resend volume (Rule 12, review at 80+/day). |

### 2e. Navigation, map and location
| Item (rows) | Verdict | Covered by / note |
|---|---|---|
| B5 Back leaves MapIt (mp_76, mp_77) | ✅ Done | 10K B5 (`back.js`). |
| B9 saved location opens the previous page (mp_78) | 🔍 Reproduce | Probably the same Back cause as B5. Recheck after 10K is on uat. |
| B6 whole city back to 5 km after refresh (MP_21) | 📋 Planned earlier | **10F** (whole city by default), planned 21 Nov. |
| ER_21 smoother map / list follows the map | 📋 Planned earlier | **10G**, planned 21 Nov (option A decided 23 Nov). |
| B14 editing a saved location changes only the name (MP_001) | 🐞 Genuine, new | Only Rename exists (9J, Oct). Moving the pin was never planned. It can reuse the tap-to-drop-pin map from the "Add New Location" form (F16). 10K. |
| ER_02 close the location list after a choice | 🐞 Genuine, new | Small. 10K. |
| ER_14 closing the price filter reloads | 🔍 Reproduce | The tester used **10D** (live 29 Nov). Recreate on www first; it may already behave correctly. |
| ER_22 default tab when choosing a module | 🔍 Check | 10K's "Saved / My Listings → category All" may already cover it. Recheck after 10K. |
| ER_17 / ER_30 / ER_06 current location + area name | ⚠️ Clash | **F16 (8 Jul 2026, Arun's instruction):** the "Use My Current Location" option was deliberately **removed** from Add Location. Posting already offers GPS (the wizard keeps "search, GPS or tap"). **Correction 2026-12-08:** no GPS is built anywhere today; "search, GPS or tap" is the planned wizard design. The F16 removal was reversed on 2026-12-06; see feedback-log FB-2026-001. Confirm with Arun before adding a button back anywhere. |
| B15 typed coordinates · B16 GPS not refreshing · B17 circle drift (MP_001, Mp_024, Mp_32) | ⛔ Closed | Nagesh and Arun rechecked on 4 Dec: the location is fine. The tester probably expected the exact location. |
| mp_114 / B18 exact address | ⛔ No change | D6: approximate stays. |
| mp_165 map with mobile data off | 🐞 Genuine, new (small) | No earlier plan. A "You're offline" message. Add to the backlog; low priority. |
| ER_23 Back in the User Guide | 🐞 Genuine, new (small) | `user-guide.html` is a separate page, so B5 doesn't cover it. Add to the backlog. |
| Mp_23 map not clear · mp_75 home page UI | 🔍 Reproduce | Too vague. Nagesh checks the recordings. |
| B12 "Buy Property" shows vehicles (MP__18) | 🔍 Reproduce | Genuine if recreated. |
| B7 My Listings unstable (Mp_011) | 🔍 Reproduce | Possibly the 1-hour sign-in expiry that 10K S1 fixed (calls failed after 1 h). Recheck after 10K. |

### 2f. Feedback, help and other
| Item (rows) | Verdict | Covered by / note |
|---|---|---|
| B11 feedback not sent (MP__17, MP_016) | 🐞 Genuine (wording) | The form needs at least 10 characters, and the message saying so is brief. 10K: show "min 10, max 2000" + a counter (4 Dec). |
| mp_79 / ER_20 chatbot · ER_28 WhatsApp button | ⛔ No change | Outside the agreed scope (CLAUDE.md guardrails). |
| MP_042 no "Rent" button on PG · mp_120/121 BMW i4 | ⛔ No change | By design / seller-entered data. |
| ER_05, ER_07, ER_09, ER_11, ER_15/31, ER_16 | ⛔ Not required | 4 Dec. |

---

## 3. What this changes in the plan (for Nagesh and Arun to decide)

1. **Rest of 10K, trimmed to genuine new items:** B14, B11 counter, ER_02, B22 (display part only). This needs
   Nagesh's go, because it changes the 4 Dec plan.
   - Hold **D7** until the clash is settled (note box only, or with the chat window).
   - Hold **ER_18** until the clash is settled (see 4).
   - **ER_14**: reproduce on www first.
2. **The chat pop-up window** fixes the most-reported genuine issue (B10: 3 defect rows + ER_13) and was planned before
   the test. James suggests its own release (10M) right after 10K, as proposed earlier on 5 Dec.
3. **The posting wizard + 10E + V1** answer the posting confusion and all the validation rows. They change the
   same form, so plan them as one block. 10E + V1 first, or the wizard first: this needs a decision.
4. **Clashes to settle before building:**
   - **ER_18 free text for "Other".** 10C (21 Nov) chose codes only, so no personal data is stored (Rule 8). Free
     text means a new column (migration, prod DB first), a length limit, and a "don't type phone numbers"
     hint. Is it still wanted?
   - **D8.** An in-app "thanks" already shows. Is the email still wanted?
   - **D7.** The chat box already sends on Enter. Should the change apply to the "I'm interested" note?
   - **ER_17 / ER_30.** A current-location button goes against Arun's F16 instruction. Keep it removed?
5. **10L (D1, D2, D8, ER_04).** Design D1 together with 9H (expired listings), and D2 together with the
   "rule checks before Approve" idea.
6. **For the agency's next round:** a short product briefing before testing (OTP sign-in, the review queue, the
   "Who's using MapIt?" picker), a phone round (Android + iPhone), and a retest of closed items.
