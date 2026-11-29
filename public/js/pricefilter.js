// ═══════════════════════════════════════════════
// PRICE FILTER — Release 10D (2026-11-29)
// ═══════════════════════════════════════════════
// One price scale per browse chip (PRICE_BANDS in config.js): preset bands +
// Custom min/max. The server does the filtering (?min_price / ?max_price on
// GET /api/listings, before the 50-listing cap) — this file only keeps the
// choice in ST.price and draws the pill + panel.
// Hidden on "All"; cleared when the chip changes (setCat in controls.js).
// ST.price = null | { band: index|null, min: number|null, max: number|null }

let _priceMenuOpen = false;

// Short label for a number: 1500000 → "₹15L", 10000000 → "₹1Cr", 2500 → "₹2.5K"
function priceShort(n){
  for(const [size, unit] of PRICE_FMT.units){
    if(n >= size) return PRICE_FMT.symbol + String(+(n / size).toFixed(2)) + unit;
  }
  return PRICE_FMT.symbol + n;
}
function priceRangeText(min, max){
  const mo = ST.chip === 'rent' ? '/mo' : '';
  if(!min && max != null) return `Under ${priceShort(max)}${mo}`;
  if(max == null) return `${priceShort(min || 0)}+${mo}`;
  return `${priceShort(min)} – ${priceShort(max)}${mo}`;
}
function priceBandsForChip(){ return PRICE_BANDS[ST.chip] || null; }

// Query string part for loadListings() (map.js). Empty on "All" or no choice.
function priceQuery(){
  if(!ST.price || !priceBandsForChip()) return '';
  let q = '';
  if(ST.price.min) q += `&min_price=${ST.price.min}`;
  if(ST.price.max != null) q += `&max_price=${ST.price.max}`;
  return q;
}
function priceActiveText(){
  return ST.price ? priceRangeText(ST.price.min, ST.price.max) : '';
}

function renderPriceRow(){
  const row = document.getElementById('priceRow');
  if(!row) return;
  const bands = priceBandsForChip();
  if(!bands){ row.innerHTML = ''; row.style.display = 'none'; _priceMenuOpen = false; return; }
  row.style.display = 'block';
  const on = !!ST.price;
  const pill = on
    ? `<button type="button" class="pf-pill on" onclick="togglePriceMenu()" aria-expanded="${_priceMenuOpen}">${priceActiveText()}<span class="pf-x" onclick="event.stopPropagation();clearPrice()" title="Clear price" aria-label="Clear price">✕</span></button>`
    : `<button type="button" class="pf-pill" onclick="togglePriceMenu()" aria-expanded="${_priceMenuOpen}">${PRICE_FMT.symbol} Price <span class="pf-caret">▾</span></button>`;
  let panel = '';
  if(_priceMenuOpen){
    const isBand = i => ST.price && ST.price.band === i;
    const custom = ST.price && ST.price.band == null ? ST.price : { min: null, max: null };
    panel = `<div class="pf-panel">
      <div class="pf-bands">${bands.map(([mn, mx], i) =>
        `<span class="spill ${isBand(i) ? 'on' : ''}" onclick="setPriceBand(${i})">${priceRangeText(mn, mx)}</span>`).join('')}</div>
      <div class="pf-custom">
        <div class="pf-lbl">Custom${ST.chip === 'rent' ? ' (per month)' : ''}</div>
        <div class="pf-inputs">
          <label class="pf-box"><input id="pfMin" type="text" inputmode="numeric" maxlength="13" placeholder="Min" value="${custom.min || ''}" oninput="_pfInput(this)" onkeydown="if(event.key==='Enter')applyCustomPrice()"><span class="pf-hint" id="pfMinHint">${custom.min ? priceShort(custom.min) : ''}</span></label>
          <span class="pf-dash">to</span>
          <label class="pf-box"><input id="pfMax" type="text" inputmode="numeric" maxlength="13" placeholder="Max" value="${custom.max != null ? custom.max : ''}" oninput="_pfInput(this)" onkeydown="if(event.key==='Enter')applyCustomPrice()"><span class="pf-hint" id="pfMaxHint">${custom.max != null ? priceShort(custom.max) : ''}</span></label>
          <button type="button" class="pf-apply" onclick="applyCustomPrice()">Apply</button>
        </div>
      </div>
    </div>`;
  }
  row.innerHTML = `<div class="pf-row">${pill}</div>${panel}`;
}

function togglePriceMenu(){
  _priceMenuOpen = !_priceMenuOpen;
  renderPriceRow();
}
function _setPrice(p){
  ST.price = p;
  _priceMenuOpen = false;
  ST.selId = null;
  renderPriceRow();
  loadListings();
}
function setPriceBand(i){
  const b = (priceBandsForChip() || [])[i];
  if(!b) return;
  // tapping the chosen band again clears it (like the sub-type pills)
  if(ST.price && ST.price.band === i){ _setPrice(null); return; }
  _setPrice({ band: i, min: b[0] || null, max: b[1] });
}
// Digits only; show the short form beside the box so 2500000 reads "₹25L"
function _pfInput(el){
  const digits = el.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  if(el.value !== digits) el.value = digits;
  const hint = document.getElementById(el.id + 'Hint');
  if(hint) hint.textContent = digits ? priceShort(Number(digits)) : '';
}
function applyCustomPrice(){
  const read = id => { const v = (document.getElementById(id)?.value || '').replace(/\D/g, ''); return v ? Number(v) : null; };
  let min = read('pfMin'), max = read('pfMax');
  if(min == null && max == null){ _setPrice(null); return; }
  if(min != null && max != null && min > max) [min, max] = [max, min];   // swapped silently (decided 2026-11-23)
  if(!min && max == null){ _setPrice(null); return; }                   // "0 to (empty)" = any price
  _setPrice({ band: null, min: min || null, max });
}
function clearPrice(){
  _setPrice(null);
}
