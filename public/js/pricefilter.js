// ═══════════════════════════════════════════════
// PRICE FILTER — Release 10D (2026-11-29)
// ═══════════════════════════════════════════════
// One price scale per browse chip: a two-handle slider on stepped stops
// (PRICE_STEPS in config.js) + one-tap quick picks (PRICE_BANDS). The server
// does the filtering (?min_price / ?max_price on GET /api/listings, before
// the 50-listing cap) — this file only keeps the choice in ST.price and draws
// the pill + panel. Hidden on "All"; cleared when the chip changes (setCat).
// ST.price = null | { min: number|null, max: number|null }
//
// The slider is two <input type="range"> laid on one track (no library):
// they carry STEP INDEXES, not prices, so every part of the bar is equally
// useful even though prices span 0 → ₹10Cr. Dragging updates the label only;
// listings reload when the handle is let go (change event, debounced so arrow
// keys don't fire one request per press).

let _priceMenuOpen = false;
let _priceLoadTimer = null;
// Slider icon, so the pill reads as a filter control, not another sub-type pill
const PF_ICON = '<svg class="pf-ico" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M2 4h12M2 12h12"/><circle cx="6" cy="4" r="1.8" fill="currentColor"/><circle cx="10.5" cy="12" r="1.8" fill="currentColor"/></svg>';

// Short label for a number: 1500000 → "₹15L", 10000000 → "₹1Cr", 2500 → "₹2.5K"
function priceShort(n){
  for(const [size, unit] of PRICE_FMT.units){
    if(n >= size) return PRICE_FMT.symbol + String(+(n / size).toFixed(2)) + unit;
  }
  return PRICE_FMT.symbol + n;
}
function priceRangeText(min, max){
  const mo = ST.chip === 'rent' ? '/mo' : '';
  if(!min && max == null) return 'Any price';
  if(!min) return `Under ${priceShort(max)}${mo}`;
  if(max == null) return `${priceShort(min)}+${mo}`;
  return `${priceShort(min)} – ${priceShort(max)}${mo}`;
}
function priceStepsForChip(){ return PRICE_STEPS[ST.chip] || null; }

// Query string part for loadListings() (map.js). Empty on "All" or no choice.
function priceQuery(){
  if(!ST.price || !priceStepsForChip()) return '';
  let q = '';
  if(ST.price.min) q += `&min_price=${ST.price.min}`;
  if(ST.price.max != null) q += `&max_price=${ST.price.max}`;
  return q;
}
function priceActiveText(){
  return ST.price ? priceRangeText(ST.price.min, ST.price.max) : '';
}

// ── price ⇄ slider index ──
function _pfIndexes(){
  const s = priceStepsForChip(), last = s.length - 1;
  if(!ST.price) return [0, last];
  const lo = ST.price.min ? Math.max(0, s.indexOf(ST.price.min)) : 0;
  const hi = ST.price.max == null ? last : Math.max(1, s.indexOf(ST.price.max));
  return [lo, hi];
}
function _pfPriceFromIndexes(lo, hi){
  const s = priceStepsForChip(), last = s.length - 1;
  if(lo === 0 && hi === last) return null;                       // whole scale = any price
  return { min: lo === 0 ? null : s[lo], max: hi === last ? null : s[hi] };
}
function _pfStepLabel(i){
  const s = priceStepsForChip();
  return i === s.length - 1 ? priceShort(s[i]) + '+' : priceShort(s[i]);
}

// ── drawing ──
function renderPriceRow(){
  const row = document.getElementById('priceRow');
  if(!row) return;
  const steps = priceStepsForChip();
  if(!steps){ row.innerHTML = ''; row.style.display = 'none'; _priceMenuOpen = false; return; }
  row.style.display = 'block';
  let panel = '';
  if(_priceMenuOpen){
    const last = steps.length - 1, [lo, hi] = _pfIndexes();
    const bands = PRICE_BANDS[ST.chip] || [];
    panel = `<div class="pf-panel">
      <div class="pf-now" id="pfNow" aria-live="polite"></div>
      <div class="pf-slider" id="pfSlider">
        <div class="pf-track"><div class="pf-fill" id="pfFill"></div></div>
        <input id="pfLo" type="range" min="0" max="${last}" step="1" value="${lo}" aria-label="Lowest price"
          oninput="_pfSlide('lo')" onchange="_pfCommit()">
        <input id="pfHi" type="range" min="0" max="${last}" step="1" value="${hi}" aria-label="Highest price"
          oninput="_pfSlide('hi')" onchange="_pfCommit()">
      </div>
      <div class="pf-ticks"><span>${_pfStepLabel(0)}</span><span>${_pfStepLabel(Math.round(last / 2))}</span><span>${_pfStepLabel(last)}</span></div>
      <div class="pf-bands">${bands.map(([mn, mx], i) =>
        `<span class="spill" id="pfBand${i}" onclick="setPriceBand(${i})">${priceRangeText(mn, mx)}</span>`).join('')}</div>
      <div class="pf-actions">
        <button type="button" class="pf-clear" onclick="clearPrice()">Clear</button>
        <button type="button" class="pf-done" onclick="togglePriceMenu()">Done</button>
      </div>
    </div>`;
  }
  row.innerHTML = `<div class="pf-row" id="pfPillWrap"></div>${panel}`;
  _pfDrawPill();
  if(_priceMenuOpen) _pfDrawSlider();
}
function _pfDrawPill(){
  const wrap = document.getElementById('pfPillWrap');
  if(!wrap) return;
  wrap.innerHTML = ST.price
    ? `<button type="button" class="pf-pill on" onclick="togglePriceMenu()" aria-expanded="${_priceMenuOpen}">${priceActiveText()}<span class="pf-x" onclick="event.stopPropagation();clearPrice()" title="Clear price" aria-label="Clear price">✕</span></button>`
    : `<button type="button" class="pf-pill" onclick="togglePriceMenu()" aria-expanded="${_priceMenuOpen}">${PF_ICON} Price filter <span class="pf-caret">${_priceMenuOpen ? '▴' : '▾'}</span></button>`;
}
// Fill between the handles, live label, spoken values, highlighted quick pick
function _pfDrawSlider(){
  const loEl = document.getElementById('pfLo'), hiEl = document.getElementById('pfHi');
  if(!loEl || !hiEl) return;
  const last = Number(loEl.max), lo = Number(loEl.value), hi = Number(hiEl.value);
  const fill = document.getElementById('pfFill');
  fill.style.left = (lo / last * 100) + '%';
  fill.style.right = (100 - hi / last * 100) + '%';
  // near the right end the low handle must sit on top, or it can't be grabbed
  loEl.style.zIndex = lo >= last - 1 ? 4 : 3;
  const p = _pfPriceFromIndexes(lo, hi);
  document.getElementById('pfNow').textContent = p ? priceRangeText(p.min, p.max) : 'Any price';
  loEl.setAttribute('aria-valuetext', _pfStepLabel(lo));
  hiEl.setAttribute('aria-valuetext', _pfStepLabel(hi));
  (PRICE_BANDS[ST.chip] || []).forEach(([mn, mx], i) => {
    const on = !!p && (p.min || 0) === mn && p.max === mx;
    document.getElementById('pfBand' + i)?.classList.toggle('on', on);
  });
}

// ── interaction ──
function togglePriceMenu(){
  _priceMenuOpen = !_priceMenuOpen;
  renderPriceRow();
}
// Dragging: keep the handles apart (low < high), update the label only
function _pfSlide(which){
  const loEl = document.getElementById('pfLo'), hiEl = document.getElementById('pfHi');
  let lo = Number(loEl.value), hi = Number(hiEl.value);
  if(which === 'lo' && lo >= hi){ lo = hi - 1; loEl.value = lo; }
  if(which === 'hi' && hi <= lo){ hi = lo + 1; hiEl.value = hi; }
  _pfDrawSlider();
}
// Handle let go: save the choice, refresh the pill, reload (debounced)
function _pfCommit(){
  const lo = Number(document.getElementById('pfLo').value), hi = Number(document.getElementById('pfHi').value);
  ST.price = _pfPriceFromIndexes(lo, hi);
  _pfReload();
}
function _pfReload(){
  ST.selId = null;
  _pfDrawPill();
  clearTimeout(_priceLoadTimer);
  _priceLoadTimer = setTimeout(loadListings, 300);
}
function setPriceBand(i){
  const b = (PRICE_BANDS[ST.chip] || [])[i];
  if(!b) return;
  const p = { min: b[0] || null, max: b[1] };
  // tapping the chosen quick pick again clears it (like the sub-type pills)
  const same = ST.price && (ST.price.min || null) === p.min && ST.price.max === p.max;
  ST.price = same ? null : p;
  const [lo, hi] = _pfIndexes();
  const loEl = document.getElementById('pfLo'), hiEl = document.getElementById('pfHi');
  if(loEl && hiEl){ loEl.value = lo; hiEl.value = hi; _pfDrawSlider(); }
  _pfReload();
}
function clearPrice(){
  ST.price = null;
  _priceMenuOpen = false;
  ST.selId = null;
  clearTimeout(_priceLoadTimer);
  renderPriceRow();
  loadListings();
}
