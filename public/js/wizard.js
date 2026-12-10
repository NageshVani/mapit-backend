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
const WZ = { step: 1, max: 1, edit: false };

function wzStart({ edit = false } = {}){
  WZ.edit = edit;
  WZ.max  = edit ? WZ_STEPS.length : 1;   // Edit: every step can be tapped
  document.getElementById('wzTitle').firstChild.textContent = edit ? 'Edit listing on ' : 'Post a Listing on ';
  wzOnFields();   // Post / Edit set Sell / Rent after the fields were drawn
  wzGo(1);
}

function wzGo(n){
  n = Math.max(1, Math.min(WZ_STEPS.length, n));
  WZ.step = n;
  WZ.max  = Math.max(WZ.max, n);
  document.querySelectorAll('#postModal .wz-screen').forEach(s => s.classList.toggle('on', +s.dataset.wz === n));
  document.getElementById('wzBody').scrollTop = 0;
  wzClearErr();
  if(n === WZ_MAP){
    if(!_postPickerMap) initPostPickerMap();
    else setTimeout(() => {
      if(!_postPickerMap) return;
      _postPickerMap.invalidateSize();
      if(_postPickerMarker) _postPickerMap.setView(_postPickerMarker.getLatLng(), Math.max(_postPickerMap.getZoom(), 15));
    }, 0);
  }
  if(n === WZ_PREVIEW) wzRenderPreview();
  wzRenderSteps();
  wzRenderFoot();
}

function wzNext(){
  if(WZ.step < WZ_STEPS.length){
    const err = wzCheck(WZ.step);
    if(err){ wzShowErr(err); return; }
    wzGo(WZ.step + 1); return;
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
    : `Next: ${WZ_STEPS[WZ.step]} →`;
  hint.textContent = last ? `Reviewed by our team, usually live within ${REVIEW_HOURS} hours.` : '';
}

// Screen 4. Build step 4 replaces this with the buyer's view (listingDetailHtml).
function wzRenderPreview(){
  const title = document.getElementById('postTitle').value.trim() || '(no title yet)';
  const price = parseFloat(document.getElementById('pf_total_price')?.value) || 0;
  const desc  = document.getElementById('postDesc').value.trim();
  document.getElementById('wzPreview').innerHTML =
    `<div class="wz-pv-tmp"><b>${escHtml(title)}</b>${price ? `<div>${escHtml(fmtPrice(price))}</div>` : ''}${desc ? `<p>${escHtml(desc)}</p>` : ''}</div>`;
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
    `<button type="button" class="wz-chip${s === sub ? ' on' : ''}" onclick="wzPickSub('${escHtml(s)}')">${SUBCAT_EMOJI[s] || ''} ${escHtml(s)}</button>`).join('');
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
}

// Real Estate rentals (and PG, rent only) show "per month"
function wzIsRent(){
  const cat = document.getElementById('postCat').value, sub = document.getElementById('postSubcat').value;
  if(cat !== 're') return false;
  return RENT_ONLY_SUBCATS.includes(sub) || document.querySelector('input[name="txType"]:checked')?.value === 'Rent';
}

// Called by renderDynamicFields() after it draws the fields for the chosen type.
// Price label follows Sell / Rent (Nagesh, mockup rev 2); PG keeps "Monthly Rent per Bed (₹)",
// Vehicles / Household keep "Price (₹)".
function wzOnFields(){
  wzRenderWhat();
  const cat = document.getElementById('postCat').value, sub = document.getElementById('postSubcat').value;
  const f = ((LISTING_FIELDS[cat] || {})[sub] || []).find(x => x.id === 'total_price');
  const lbl = document.getElementById('pfl_total_price');
  if(f && lbl){
    const text = cat === 're' && !RENT_ONLY_SUBCATS.includes(sub)
      ? (wzIsRent() ? 'Rent per month (₹)' : 'Total price (₹)')
      : f.label;
    lbl.innerHTML = escHtml(text) + (f.required ? ' <span style="color:var(--red);">*</span>' : '');
  }
  updatePriceWords();  renderPostPhotos();   // its hint says when photos are optional for the type
}

// ── Next: check only the current screen (submitListing() still checks everything) ──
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
      document.querySelector('#postCurPhotos .pcp-tile-add')?.classList.add('err');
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
  }));
})();
