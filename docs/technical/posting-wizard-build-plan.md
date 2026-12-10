# Posting wizard: Release 10P build plan (Release A)

**Written:** 2026-12-10 (UAE) by James. **Approved by Nagesh 2026-12-10** with the answers in section 8.
**Approved design:** [docs/mockups/wizard/posting-wizard.html](../mockups/wizard/posting-wizard.html) rev 6 (Nagesh + Arun, 2026-12-10).
**Branch:** `feat/posting-wizard` (the mockup commits are already on it).
**Scope:** frontend only. No DB change, no new API, no new service, no recurring cost.
Release B (10E + V1, server-side min/max checks) stays separate and waits for the limits.

---

## 1. What changes for the seller

Today, "Post a Listing" is one long scrolling form with 5 sections and jump chips at the top.
After this release it becomes 4 screens, one at a time. (It was 5 until Nagesh's localhost click-test on 2026-12-10, see section 8, item 6.)

1. **What:** large category tiles, type tiles, and Sell / Rent radios at the top right (Real Estate only).
2. **Details & price:** the fields for that type on the left. The price, title and description are on the right.
   - The price label follows Sell / Rent.
   - The price is shown in words, for example "₹ 28,000 (28K) per month" or "₹ 1,25,00,000 (1.25 Crore)".
3. **Photos & location:** up to 5 photos in one row, then use my current location, a saved location, or search, and the "show my exact pin" switch. The map is on the right. On phones it's one column with a map 200 px high, so the page can still be scrolled past the map.
4. **Preview:** what buyers will see, in the same style as the buyer's left panel (it may scroll), with Edit links. Then Submit for Review.

After submitting, the seller sees a **Sent for review** screen instead of a toast. Three more things are new:
- **7-day drafts:** text only, not photos.
- **A leave prompt** when the seller closes the form.
- **"Edit & resubmit" opens on the screen the reviewer flagged.**

## 2. The pattern, and why

**The pattern is a stepper over one form.** The `#postModal` stays, and so do the inputs and their IDs: `postCat`, `postSubcat`, `txType`, `pf_<field>`, `postTitle`, `postDesc`, `postLocation`, and the photo arrays. They are only regrouped into 5 screen containers, and only one container is shown at a time. A new file, `wizard.js`, decides which screen shows and checks it before Next.

Why this beats the other ways:

| Option | Why not |
|---|---|
| A new wizard form with new IDs | `submitListing()`, `editListing()`, auto-title, "Write it for me", the price words and the PG meals rule all read these IDs. Rewriting them means re-testing everything that works today. |
| Several separate modals, one per step | Field values would have to be copied between modals, and the phone Back button would need one history entry per modal. back.js deliberately keeps **one** guard entry. |
| Keep the scroll form and only restyle it | That doesn't meet the approved design: one question group per screen, and no scrolling. |

**Impact on scale and maintenance:**
- Saving still goes through one path, `submitListing()` → `POST` / `PUT /api/listings`, so the server checks don't change.
- A new field added in `config.js` appears on screen 2 automatically, as it does today.
- `post.js` gets smaller, because the scroll-chip code goes. `wizard.js` is about 400 lines.

**A gotcha a junior would miss:** Leaflet measures its box once, when it starts. If the map starts while screen 3 is hidden (0 × 0 px), it draws grey tiles or a map that is cut off. `wizard.js` must call `invalidateSize()` every time screen 3 opens, as the mockup notes say.

## 3. Files

| File | Change |
|---|---|
| `public/js/wizard.js` (new) | Screen state, the step bar, Next / Back with the step name, per-screen checks with inline errors, tiles and chips that set the existing selects, the price label and words, the Preview, the Sent screen, the draft, and the leave prompt. Loaded **after post.js** (load order: … chat → post → **wizard** → controls …). |
| `public/index.html` | Post modal markup regrouped into 4 screens. New header (logo, step counter, ✕). New footer (Back about 30%, Next about 70%, hint line). New script tag. `?v=` bumps. |
| `public/js/post.js` | Changes to existing functions:<br>• `openPostModal()` starts the wizard.<br>• `editListing()` opens it in edit mode.<br>• `renderDynamicFields()` puts the price field into the screen 2 slot instead of the details grid.<br>• `updatePriceWords()` uses the new format.<br>• `submitListing()` shows the Sent screen and clears the draft.<br>Removed: `POST_STEP_DONE`, `updatePostSteps`, `jumpPostStep` and the scroll observer. |
| `public/js/listings.js` | The buyer detail card's HTML moves into a function, `listingDetailHtml(l, {preview})`. The sidebar and the wizard Preview both use it, so the Preview can never drift from what buyers see. "Edit & resubmit" passes the review reason to the wizard. |
| `public/js/back.js` | Phone Back inside the wizard goes to the previous screen. On screen 1 it shows the leave prompt (new wording for drafts). |
| `public/js/core.js` | New `fmtPriceWords(n, rent)`, which gives the full Indian figure plus K / Lakh / Crore in brackets. `fmtINRWords` and `fmtPrice` stay as they are. |
| `public/css/app.css` | Wizard styles from the mockup (two columns on a laptop, one on phones, inputs stay 16 px). The old `.post-steps` / `.ps-chip` styles are removed. |
| `public/mapit-logo-horizontal.svg` (new, beside the other logos) | Copied from `Logo design/Claude design/MapIt-Logo-Horizontal.svg` (42 KB). |
| `scripts/guide-shots.js` | Its "post" shot targets `#postCat` and `#postPickerMap` in the scroll form. Update it to open screens 1 and 4. |
| `public/user-guide.html` | The "post a listing" text and screenshots change to describe the 4 screens. |

## 4. Behaviour details

**Next checks only the current screen.** Errors show in red under the field instead of a toast, and the field gets focus. Each screen checks the following; these are the checks `submitListing()` already does, split by screen:

| Screen | Next is blocked when |
|---|---|
| 1 What | no type chosen |
| 2 Details & price | a required field is missing (`missingRequiredField`), a vehicle year is bad (`yearIssue`), no price (for types that have one), or there is no title |
| 3 Photos & location | no photo (except Plots and PG, and the existing edit exception), no saved location chosen, or no pin dropped |

`submitListing()` keeps every check it has today as a safety net.

**Price label:**
- Real Estate Rent: "Rent per month (₹)".
- Real Estate Sell: "Total price (₹)".
- PG keeps "Monthly Rent per Bed (₹)".
- Vehicles and Household keep "Price (₹)".
- The label changes as soon as Sell / Rent changes on screen 1.

**Step bar:** a finished step can be tapped to go back to it. Steps ahead can't be skipped to in a new listing. In edit mode every step can be tapped.

**Preview:**
- It uses `listingDetailHtml()` with the form's values.
- Photos come from the local picks (`_newPhotos` blob URLs) plus kept photos.
- The buyer's buttons are greyed out. The distance line reads as an example.
- A small map shows the approximate area. Two Edit rows jump to screens 2 and 3.

**Sent screen:**
- New listing: "Sent for review, usually live within 4 hours", with **View in My Listings** and **Back to the map**.
- Edit: "Updated, under review again".
- A photo upload warning, if any, shows here instead of in a short toast.

**Draft (new listings only, 7 days):**
- Saved in this browser only, under `localStorage` key `mapit_post_draft_<userId>`.
- It holds the type, Sell / Rent, the details, the title, the description, the location choice or pin, the exact-pin switch, and the screen reached.
- **Photos are not saved** (the browser can't keep picked files). The draft prompt says so.
- Saved 0.8 s after typing stops, and on every screen change.
- On opening "Post a Listing" with a fresh draft, a prompt shows the draft's type and price, the time it was saved and the screen it stopped at, with **Continue** or **Start fresh**.
- Deleted on submit, on Start fresh, and after 7 days.
- Restore order matters: category → type → `renderDynamicFields()` → field values → `syncPgFood()` → screen. Otherwise the type-specific fields don't exist yet when their values are filled in.

**Leave prompt:**
- Triggered by ✕, by phone Back on screen 1, or by "Add to My Locations".
- New listing: "Leave? Your draft is kept for 7 days (photos aren't)."
- Edit: today's "What you typed will not be saved."

**Edit & resubmit from "Needs change":** the wizard opens on the screen for the reviewer's reason. Only the reason sentence reaches the page (`rejection_reason`), so the wizard matches it against the labels in `src/config/reviewReasons.js`:

| Reason | Opens on |
|---|---|
| Photos don't match the item or category | 3 Photos & location |
| Wrong category | 1 What |
| Price missing or unrealistic | 2 Details & price |
| Location looks wrong | 3 Photos & location |
| Phone number, email or links in the title or description | 2 Details |
| Details are incomplete or misleading | 2 Details |
| Other / no match | 2 Details |

Gotcha: if a label is reworded in `reviewReasons.js`, that reason falls back to Details. The match goes in one small table in `wizard.js`, with a comment pointing back to `reviewReasons.js`, the same way `reviewOutcome()` already depends on those labels. In edit mode the footer says **Preview & resubmit →**, and the last screen says **Update & resubmit**.

## 5. Order of work (a commit after each step, nothing left broken)

1. **Skeleton:**
   - Markup regrouped into 5 screens, plus the header, step bar, footer and CSS.
   - `wizard.js` with Next / Back and the step bar. The old scroll-chip code is removed.
   - Posting still works end to end, saving through the old path.
2. **Screens 1–3:**
   - Tiles, chips and the Sell / Rent radios.
   - The two-column details screen.
   - The price slot, label and words (`fmtPriceWords`), and photos.
   - Per-screen checks.
3. **Screen 4:** location controls, the map and `invalidateSize()`.
4. **Preview and Sent:** `listingDetailHtml()` extracted from listings.js (the buyer panel must look exactly the same afterwards; I'll compare before and after screenshots), then the Preview and the Sent screen.
5. **Edit mode and the "Needs change" link.**
6. **Draft, leave prompt and back.js.**
7. **Finishing:**
   - Logo, `?v=` bumps and guide-shots.
   - User Guide text.
   - The wizard UI check (section 6).
   - Before and after screenshots in `docs/screenshots/wizard-a/`, with filenames in CONTEXT.md.

Then a localhost click-test by Nagesh, then merge to uat, then a phone check by Nagesh and Arun (section 6), then PR uat → main, then `smoke:prod`.

Estimate: about 2–3 working sessions.

## 6. Tests

**Automated, new `npm run uat:wizard`:** a headless Chrome check against the local server. It uses Chrome itself and needs no new npm packages. It works the way the mockup's screenshot script does:
- **Walks all 4 screens** for 5 types: Apartment (Rent), Plot (Sell, no photo), PG, Car, Sofa.
- **Next is blocked** on an empty required field and when a needed photo is missing.
- **Price label and words** are right for Rent, Sell and PG.
- **No scrolling** on screens 1–4 at 1280×800, 1366×768, 390×844, 390×664 and 360×640.
- **Drafts:** a draft is saved, the page is reloaded, Continue restores it, and a draft older than 7 days is ignored.
- **"Needs change"** opens the right screen for each reason.
- **It does not submit by default.** With `-- --submit`, it posts one test listing to **UAT** and deletes it afterwards.

**Existing suites still pass:** `uat:photos` (upload path unchanged), `uat:review` (Needs change / resubmit), `uat:price`.

**Phone check on uat.mapit.co.in (Nagesh + Arun):**
- **iPhone Safari:** no zoom when tapping inputs; the camera opens from Add photo.
- **Android Chrome:** the phone Back button steps back through the screens, then shows the leave prompt.
- **Screen 3:** the map draws fully on first open.
- **Drafts:** close the tab halfway, reopen it, and the draft prompt appears.
- **Edit & resubmit:** opens on the flagged screen (use a listing sent back from /review on UAT).
- **Preview:** looks the same as the real listing after approval.

## 7. Risks

| Risk | How it's handled |
|---|---|
| Extracting `listingDetailHtml()` changes the live buyer panel | Done as its own step (4), with before and after screenshots of 3 listing types and no visual difference allowed. |
| A draft holds a pin that the seller wanted kept private | It stays in that browser only, under that user's key. I suggest also deleting it on sign-out (question 2). |
| Edit loads photos late (async) | `wizard.js` redraws the Preview and the photo screen when the photos arrive, instead of relying on today's 1.5 s re-check. |
| Old cached JS with new HTML (or the other way round) | `?v=` bumps on every changed file. The Stop hook checks this. |
| Rollback | Frontend only, so Vercel Instant Rollback brings the old form back at once. There is no DB change to undo. |

## 8. Decisions (Nagesh, 2026-12-10)

1. A plain **Edit opens on the Preview**; "Needs change" opens on the flagged screen.
2. **The draft is deleted on sign-out.**
3. **The "paste GPS coordinates" box is removed** from the post form: people found it hard to use. The code is parked word for word in [parked/gps-coordinates-input.md](parked/gps-coordinates-input.md). The same box in the home-location picker and in "Add to My Locations" stays for now.
4. **The buyer panel says "Rent per month (₹)"** for Real Estate rentals, instead of "Total Price (₹)". PG keeps "Monthly Rent per Bed (₹)".
5. The release is called **10P**.
6. **Localhost click-test (Nagesh, 2026-12-10, after step 3):**
   - Bigger category and type tiles.
   - The price moves to the Details screen, and photos and location share one screen, so there are 4 screens.
   - The Preview looks like the buyer's left panel (already planned in step 4).
   - On phones, screens 2 and 3 may scroll.
   - Built as step 3b. Screenshots: `docs/screenshots/wizard-a/3b-*.png`.
7. **Second click-test (Nagesh, 2026-12-10, after step 3b):**
   - Sell / Rent moves under the type tiles, bigger, with icons (🏷️ Sell, 🔑 Rent).
   - Next looks disabled until the screen is complete, on every screen. The line under it says what's missing. It stays tappable: a tap shows the red message at the field, so a seller is never stuck without knowing why.
   - Real Estate Sell price label: **"Total selling price (₹)"**, in the form and in the buyer panel (`priceFieldLabel()` in core.js, shared by both).
   - Preview = the buyer's listing panel, from the same code (`listingDetailHtml()` taken out of `renderSidebar()` in listings.js). Built as step 4. Screenshots: `docs/screenshots/wizard-a/4-*.png`.
8. **Third click-test (Nagesh, 2026-12-10, after step 4):** the Preview is approved.
   - Sell / Rent is centred.
   - The seller must see which location is being used. The control in use is highlighted (the dropdown for a saved location, the GPS button for the current location). The dropdown's 📍 option reads "My current location" after GPS. A green line says "✓ Using: …".
   - Fixed a race: a slow address lookup no longer overwrites the line under the map after the seller picks another location.
   - Screenshots: `docs/screenshots/wizard-a/5-*.png`.

### The questions as asked

1. **Where should a plain "Edit" (not "Needs change") open?** I recommend the **Preview**, so the seller sees everything and taps Edit on the part to change. The alternative is screen 1.
2. **Delete the draft on sign-out?** I recommend **yes**: it may hold the seller's exact pin, and a shared phone is common. The cost is that a seller who signs out loses the draft.
3. **What about the "paste GPS coordinates" box?** It exists today but isn't in the mockup. I recommend keeping it behind a small "Paste GPS coordinates" link on screen 4, because some sellers use it from Google Maps.
4. **Should the buyer panel say "Rent per month" for rentals?** Today a rental's detail tile says "Total Price (₹)". I recommend fixing it in this release, since it's a one-line label change in `listingDetailHtml()` and the Preview would show it.
5. **Release name:** I suggest **10P** for this release. Release B would then be 10E + V1 as planned.
