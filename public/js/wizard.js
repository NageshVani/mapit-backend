// MapIt frontend: wizard.js. Release 10P (2026-12-10): "Post a Listing" as a
// 4-screen wizard (5 until Nagesh's click-test, 2026-12-10: price moved to
// Details, photos and location share one screen). Load order is set in public/index.html (after post.js,
// before controls.js). Functions are global on purpose (inline onclick=).
// At load time only one listener is added to #postModal (bottom of the file).
//
// Pattern: a stepper over ONE form. The inputs in #postModal keep their IDs
// and post.js keeps doing the work (submitListing, editListing, auto-title,
// "Write it for me"); this file only decides which .wz-screen is shown, draws
// the step bar and the footer, and moves between screens.
// Plan: docs/technical/posting-wizard-build-plan.md
// Gotcha: Leaflet measures its box when it starts. The location map may start
// while screen 3 is hidden (0 x 0 px), so wzGo(3) calls invalidateSize().

const WZ_STEPS = ['What', 'Details & price', 'Photos & location', 'Preview'];
const WZ_PREVIEW = WZ_STEPS.length, WZ_MAP = 3;   // screen numbers
const WZ = { step: 1, max: 1, edit: false, flag: 0 };

// "Needs change" → the screen to open for the reviewer's reason (step 5, plan §4).
// The page only gets the sentence (listings.rejection_reason = "<heading>: <label>[: note]"),
// so the labels here must match src/config/reviewReasons.js (group 'change'). Gotcha: a
// reworded label there falls back to Details (2) here, the same dependency reviewOutcome() has.
const WZ_REASON_SCREEN = [
  ["Photos don't match the item or category", 3],
  ['Wrong category', 1],
  ['Price missing or unrealistic', 2],
  ['Location looks wrong', 3],
  ['Phone number, email or links in the title or description', 2],
  ['Details are incomplete or misleading', 2],
];
function wzReasonScreen(reason){
  const hit = WZ_REASON_SCREEN.find(([label]) => reason.startsWith(label));
  return hit ? hit[1] : 2;   // 'Other' and anything unknown: Details
}

// Post: screen 1. Edit (decision 1, Nagesh 2026-12-10): the Preview, so the seller sees
// everything and taps Edit on the part to change. "Edit & resubmit" after a "Needs change":
// the screen for the reason, with the team's note on that screen and on the Preview.
function wzStart({ edit = false, outcome = null } = {}){
  WZ.edit = edit;
  WZ.max  = edit ? WZ_STEPS.length : 1;   // Edit: every step can be tapped
  WZ.flag = outcome?.kind === 'change' ? wzReasonScreen(outcome.reason) : (outcome ? WZ_PREVIEW : 0);
  document.getElementById('wzTitle').firstChild.textContent = edit ? 'Edit listing on ' : 'Post a Listing on ';
  const box = document.getElementById('wzChange');
  box.innerHTML = outcome ? `<b>${outcome.kind === 'change' ? 'Change requested by our team' : 'Not approved by our team'}:</b> ${escHtml(outcome.reason || '')}` : '';
  wzOnFields();   // Post / Edit set Sell / Rent after the fields were drawn
  wzGo(!edit ? 1 : (WZ.flag || WZ_PREVIEW));
}

// Edit: Next skips straight to the Preview ("Preview & resubmit"), unless a later
// screen is not complete (e.g. the type was changed on screen 1): then it goes there.
function wzFirstGap(from){
  for(let k = from; k < WZ_PREVIEW; k++) if(wzCheck(k)) return k;
  return 0;
}

function wzGo(n){
  n = Math.max(1, Math.min(WZ_STEPS.length, n));
  WZ.step = n;
  WZ.max  = Math.max(WZ.max, n);
  document.querySelectorAll('#postModal .wz-screen').forEach(s => s.classList.toggle('on', +s.dataset.wz === n));
  document.getElementById('wzBody').scrollTop = 0;
  wzClearErr();
  document.getElementById('wzChange').classList.toggle('hide', !WZ.flag || (n !== WZ.flag && n !== WZ_PREVIEW));
  if(n === WZ_MAP){
    if(!_postPickerMap) initPostPickerMap();
    else setTimeout(() => {
      if(!_postPickerMap) return;
      _postPickerMap.invalidateSize();
      if(_postPickerMarker) _postPickerMap.setView(_postPickerMarker.getLatLng(), Math.max(_postPickerMap.getZoom(), 15), { animate: false });
    }, 0);
  }
  if(n === WZ_PREVIEW) wzRenderPreview();
  wzRenderSteps();
  wzRenderFoot();
}

function wzNext(){
  if(WZ.step < WZ_STEPS.length){
    const err = wzCheck(WZ.step);
    if(err){
      if(err.el.id === 'postCurPhotos') document.querySelector('#postCurPhotos .pcp-tile-add')?.classList.add('err');
      wzShowErr(err); return;
    }
    wzGo(WZ.edit ? (wzFirstGap(WZ.step + 1) || WZ_PREVIEW) : WZ.step + 1); return;
  }
  submitListing();
}

function wzBack(){
  if(WZ.step > 1){ wzGo(WZ.step - 1); return; }
  closePostModal();
}

function wzRenderSteps(){
  document.getElementById('wzSteps').innerHTML = WZ_STEPS.map((name, i) => {
    const n = i + 1;
    const cls = n === WZ.step ? 'on' : (n <= WZ.max ? 'done' : '');
    const tap = n !== WZ.step && n <= WZ.max;
    return `<button type="button" class="wz-st ${cls}"${tap ? ` onclick="wzGo(${n})"` : ' tabindex="-1"'}><i></i>${name}</button>`;
  }).join('');
  document.getElementById('wzCount').textContent = `Step ${WZ.step} of ${WZ_STEPS.length}`;
}

// Footer: Back names the previous step (Nagesh, mockup rev 5); Next names the next one.
function wzRenderFoot(){
  const back = document.getElementById('wzBackBtn');
  const next = document.getElementById('postSubmitBtn');
  const hint = document.getElementById('wzHint');
  const last = WZ.step === WZ_STEPS.length;
  back.style.display = WZ.step > 1 ? '' : 'none';
  if(WZ.step > 1) back.innerHTML = `← Back <span class="bk">(${escHtml(WZ_STEPS[WZ.step - 2])})</span>`;
  next.classList.toggle('go', last);
  next.textContent = last
    ? (WZ.edit ? 'Update & resubmit 🔄' : 'Submit for Review 🚀')
    : wzNextLabel();
  hint.textContent = last ? `Reviewed by our team, usually live within ${REVIEW_HOURS} hours.` : '';
  wzRefreshNext();
}

// Next looks disabled until the screen is complete (Nagesh, click-test 2026-12-10),
// and the line under it says what is still missing. It stays tappable on purpose:
// a tap puts the red message under the field (a truly disabled button would do nothing,
// and the seller would not know why). Called on every input/change in the form, and by
// renderPostPhotos() and _placePostLocPin(), which change things without an input event.
function wzNextLabel(){
  if(!WZ.edit) return `Next: ${WZ_STEPS[WZ.step]} →`;
  const gap = wzFirstGap(WZ.step + 1);
  return gap ? `Next: ${WZ_STEPS[gap - 1]} →` : 'Preview & resubmit →';
}
function wzRefreshNext(){
  const next = document.getElementById('postSubmitBtn');
  if(!next || WZ.step === WZ_STEPS.length || next.disabled) return;   // last screen / submitting
  const err = wzCheck(WZ.step);
  if(WZ.edit) next.textContent = wzNextLabel();   // a change on this screen can empty a later one
  next.classList.toggle('off', !!err);
  next.setAttribute('aria-disabled', err ? 'true' : 'false');
  document.getElementById('wzHint').textContent = err ? err.msg : '';
}

// ── Screen 4: Preview = the buyer's view ──
// The form's values go into a listing-shaped object and through listingDetailHtml()
// (listings.js), the same code that draws the buyer's listing panel. The values are
// collected the same way as in submitListing().
function wzFormListing(){
  const cat = document.getElementById('postCat').value, sub = document.getElementById('postSubcat').value;
  const details = {};
  ((LISTING_FIELDS[cat] || {})[sub] || []).forEach(f => {
    const el = document.getElementById(`pf_${f.id}`);
    if(el) details[f.id] = el.value;
  });
  if(cat === 're') details.transaction_type = document.querySelector('input[name="txType"]:checked')?.value || 'Sell';
  const price = parseFloat(details.total_price) || 0;
  const kept = ST.editingId ? _editPhotos.filter(p => !_editPhotosRemove.has(p.id)).map(p => ({ public_url: p.public_url })) : [];
  return {
    category: cat, subcategory: sub, details, price,
    price_label: price ? fmtPrice(price) : '',
    title: document.getElementById('postTitle').value.trim(),
    description: document.getElementById('postDesc').value.trim(),
    photos: [...kept, ..._newPhotos.map(p => ({ url: p.url }))],
  };
}
// The listing's point: the pin, or the saved location chosen in the dropdown
function wzPinLatLng(){
  const v = document.getElementById('postLocation').value;
  if(v === '__manual__') return _postPickerCoords;
  try { return v ? JSON.parse(v) : null; } catch(_){ return null; }
}
let _wzPvMap = null, _wzPvLayer = null;
function wzRenderPreview(){
  const l = wzFormListing();
  document.getElementById('wzPreview').innerHTML = listingDetailHtml(l, { preview: true });
  const exact = document.getElementById('postShowExactLocation').checked;
  const sel = document.getElementById('postLocation');
  const place = sel.value === '__manual__'
    ? (document.getElementById('postPickerAddr').textContent.replace(/^📍\s*/, '').trim() || 'Pin on the map')
    : (sel.selectedOptions[0]?.textContent || '').replace(/\s*\((Active|keep)\)\s*$/, '').trim();
  const nPh = l.photos.length;
  const row = (n, name, what) => `<button type="button" class="wz-pv-row" onclick="wzGo(${n})"><div><b>${name}</b><span>${escHtml(what)}</span></div><span class="ed">Edit</span></button>`;
  document.getElementById('wzPvRows').innerHTML =
    row(2, WZ_STEPS[1], [l.subcategory, l.details.transaction_type, l.price ? fmtPriceWords(l.price, wzIsRent()) : ''].filter(Boolean).join(' · ')) +
    row(3, WZ_STEPS[2], `${nPh} photo${nPh === 1 ? '' : 's'} · ${place} · ${exact ? 'exact pin' : 'approximate area'}`);
  document.getElementById('wzPvMapLbl').textContent = exact
    ? 'On the map, buyers see your exact pin'
    : 'On the map, buyers see this area, not your exact address';
  // A small, still map (no dragging, so it never catches a swipe on phones).
  // Made once, after the screen is visible (Leaflet measures its box when it starts).
  setTimeout(() => {
    const pt = wzPinLatLng();
    if(!pt || WZ.step !== WZ_PREVIEW) return;
    if(!_wzPvMap){
      _wzPvMap = L.map('wzPvMap', { zoomControl: false, attributionControl: false, dragging: false, touchZoom: false,
        scrollWheelZoom: false, doubleClickZoom: false, boxZoom: false, keyboard: false, tap: false });
      const tiles = L.tileLayer(mapboxTileUrl(), { tileSize: 512, zoomOffset: -1, maxZoom: 20 }).addTo(_wzPvMap);
      runtimeCfgPromise.then(() => tiles.setUrl(mapboxTileUrl()));
      _wzPvLayer = L.layerGroup().addTo(_wzPvMap);
    }
    _wzPvMap.invalidateSize();
    _wzPvLayer.clearLayers();
    // Area circle about the size of the server's fuzzing (150–400 m); centred on the
    // real pin because only the seller sees this, the server moves the public point.
    if(exact) L.marker([pt.lat, pt.lng]).addTo(_wzPvLayer);
    else L.circle([pt.lat, pt.lng], { radius: 400, color: '#F06030', weight: 2, fillOpacity: .15 }).addTo(_wzPvLayer);
    _wzPvMap.setView([pt.lat, pt.lng], exact ? 16 : 15);
  }, 0);
}

// ── Screen 1: category tiles and type chips ──
// They only set the hidden #postCat / #postSubcat selects and call post.js
// (updatePostSubcats / renderDynamicFields), which then call wzOnFields().
function wzRenderWhat(){
  const cat = document.getElementById('postCat').value, sub = document.getElementById('postSubcat').value;
  document.getElementById('wzCats').innerHTML = [...document.getElementById('postCat').options].map(o => {
    const [emoji, ...name] = o.textContent.trim().split(' ');
    return `<button type="button" class="wz-cat${o.value === cat ? ' on' : ''}" onclick="wzPickCat('${o.value}')"><span>${emoji}</span>${escHtml(name.join(' '))}</button>`;
  }).join('');
  document.getElementById('wzSubs').innerHTML = (SUBCAT_MAP[cat] || []).map(s =>
    `<button type="button" class="wz-chip${s === sub ? ' on' : ''}" onclick="wzPickSub('${escHtml(s)}')"><span class="wz-chip-ic" aria-hidden="true">${SUBCAT_EMOJI[s] || ''}</span>${escHtml(s)}</button>`).join('');
}
function wzPickCat(c){
  const el = document.getElementById('postCat');
  if(el.value === c) return;
  el.value = c;
  updatePostSubcats();
  wzChangedType();
}
function wzPickSub(s){
  document.getElementById('postSubcat').value = s;
  renderDynamicFields();
  wzChangedType();
}
// A new type redraws the details, so the screens after this one must be done again
function wzChangedType(){
  if(!WZ.edit) WZ.max = WZ.step;
  wzClearErr();
  wzRenderSteps();
  wzRefreshNext();
}

// Real Estate rentals (and PG, rent only) show "per month"
function wzIsRent(){
  const cat = document.getElementById('postCat').value, sub = document.getElementById('postSubcat').value;
  if(cat !== 're') return false;
  return RENT_ONLY_SUBCATS.includes(sub) || document.querySelector('input[name="txType"]:checked')?.value === 'Rent';
}

// Called by renderDynamicFields() after it draws the fields for the chosen type.
// Price label follows Sell / Rent (Nagesh, mockup rev 2); PG keeps "Monthly Rent per Bed (₹)",
// Vehicles / Household say "Total selling price (₹)" (see priceFieldLabel in core.js).
function wzOnFields(){
  wzRenderWhat();
  const cat = document.getElementById('postCat').value, sub = document.getElementById('postSubcat').value;
  const f = ((LISTING_FIELDS[cat] || {})[sub] || []).find(x => x.id === 'total_price');
  const lbl = document.getElementById('pflbl_total_price');
  if(f && lbl){
    const text = priceFieldLabel(cat, sub, wzIsRent(), f.label);
    lbl.innerHTML = escHtml(text) + (f.required ? ' <span style="color:var(--red);">*</span>' : '');
  }
  updatePriceWords();  renderPostPhotos();   // its hint says when photos are optional for the type
}

// ── Next: check only the current screen. No side effects: wzRefreshNext() calls it on every keystroke (submitListing() still checks everything) ──
function wzCheck(n){
  const cat = document.getElementById('postCat').value, sub = document.getElementById('postSubcat').value;
  const fields = (LISTING_FIELDS[cat] || {})[sub] || [];
  const pf = id => document.getElementById(`pf_${id}`);
  if(n === 1 && !sub) return { msg: 'Choose the type of item.', el: document.getElementById('wzSubs') };
  if(n === 2){
    const miss = fields.find(f => f.id !== 'total_price' && f.required && !String(pf(f.id)?.value || '').trim());
    if(miss) return { msg: `Please fill in "${miss.label}".`, el: pf(miss.id) };
    const bad = fields.find(f => f.type === 'year' && yearIssue(pf(f.id)?.value));
    if(bad) return { msg: yearIssue(pf(bad.id).value), el: pf(bad.id) };
    const tp = pf('total_price');
    if(tp && !(parseFloat(tp.value) > 0)) return { msg: 'Enter the price.', el: tp };
    const t = document.getElementById('postTitle');
    if(!t.value.trim()) return { msg: 'Add a title, or tap ✨ Suggest.', el: t };
  }
  if(n === 3){
    // Same rule as submitListing(): Plots / PG, and older photo-less listings being edited, may go without
    const needsPhoto = !PHOTO_OPTIONAL_SUBCATS.includes(sub) && (!ST.editingId || _editPhotos.length > 0);
    if(needsPhoto && (ST.editingId ? keptPhotoTotal() : 0) + _newPhotos.length === 0){
      return { msg: 'Add at least 1 photo to continue.', el: document.getElementById('postCurPhotos') };
    }
    const v = document.getElementById('postLocation').value;
    if(v === '__manual__' && !_postPickerCoords) return { msg: 'Tap the map to place your pin.', el: document.getElementById('postPickerMap') };
    if(!v) return { msg: 'Choose a location.', el: document.getElementById('postLocation') };
  }
  return null;
}
function wzShowErr({ msg, el }){
  wzClearErr();
  const d = document.createElement('div');
  d.className = 'wz-err'; d.setAttribute('role', 'alert'); d.textContent = msg;
  el.insertAdjacentElement('afterend', d);
  if(/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) el.focus({ preventScroll: true });
  d.scrollIntoView({ block: 'nearest' });
}
function wzClearErr(){
  document.querySelectorAll('#postModal .wz-err').forEach(e => e.remove());
  document.querySelectorAll('#postModal .pcp-tile-add.err').forEach(e => e.classList.remove('err'));
}

// Typing or choosing clears the message; Sell / Rent also changes the price label + words.
// (The only code here that runs at load time: the modal is already in the page.)
(() => {
  const modal = document.getElementById('postModal');
  ['input', 'change'].forEach(t => modal.addEventListener(t, e => {
    wzClearErr();
    if(e.target.name === 'txType') wzOnFields();
    wzRefreshNext();
  }));
})();
