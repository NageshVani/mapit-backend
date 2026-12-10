// MapIt frontend: wizard.js. Release 10P (2026-12-10): "Post a Listing" as a
// 5-screen wizard. Load order is set in public/index.html (after post.js,
// before controls.js). Functions are global on purpose (inline onclick=).
// Nothing here runs at load time.
//
// Pattern: a stepper over ONE form. The inputs in #postModal keep their IDs
// and post.js keeps doing the work (submitListing, editListing, auto-title,
// "Write it for me"); this file only decides which .wz-screen is shown, draws
// the step bar and the footer, and moves between screens.
// Plan: docs/technical/posting-wizard-build-plan.md
// Gotcha: Leaflet measures its box when it starts. The location map may start
// while screen 4 is hidden (0 x 0 px), so wzGo(4) calls invalidateSize().

const WZ_STEPS = ['What', 'Details', 'Price & photos', 'Location', 'Preview'];
const WZ = { step: 1, max: 1, edit: false };

function wzStart({ edit = false } = {}){
  WZ.edit = edit;
  WZ.max  = edit ? WZ_STEPS.length : 1;   // Edit: every step can be tapped
  document.getElementById('wzTitle').firstChild.textContent = edit ? 'Edit listing on ' : 'Post a Listing on ';
  wzGo(1);
}

function wzGo(n){
  n = Math.max(1, Math.min(WZ_STEPS.length, n));
  WZ.step = n;
  WZ.max  = Math.max(WZ.max, n);
  document.querySelectorAll('#postModal .wz-screen').forEach(s => s.classList.toggle('on', +s.dataset.wz === n));
  document.getElementById('wzBody').scrollTop = 0;
  if(n === 4 && typeof _postPickerMap !== 'undefined' && _postPickerMap){
    setTimeout(() => { if(_postPickerMap) _postPickerMap.invalidateSize(); }, 0);
  }
  if(n === 5) wzRenderPreview();
  wzRenderSteps();
  wzRenderFoot();
}

function wzNext(){
  if(WZ.step < WZ_STEPS.length){ wzGo(WZ.step + 1); return; }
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

// Screen 5. Build step 4 replaces this with the buyer's view (listingDetailHtml).
function wzRenderPreview(){
  const title = document.getElementById('postTitle').value.trim() || '(no title yet)';
  const price = parseFloat(document.getElementById('pf_total_price')?.value) || 0;
  const desc  = document.getElementById('postDesc').value.trim();
  document.getElementById('wzPreview').innerHTML =
    `<div class="wz-pv-tmp"><b>${escHtml(title)}</b>${price ? `<div>${escHtml(fmtPrice(price))}</div>` : ''}${desc ? `<p>${escHtml(desc)}</p>` : ''}</div>`;
}
