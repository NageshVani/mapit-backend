// ============================================================
// Release 10O (FB-2026-002) — admin Overview charts.
// Loaded by admin.html only (after its inline script: uses apiGet and
// escapeHtmlAdm from there). Data: GET /api/admin/overview/trends.
//  - One period picker (Weeks / Months, ‹ Earlier / Later ›) drives all three:
//  - Signups: the chosen period + the ones before it (8 weeks / 6 months);
//    click a column to choose that period.
//  - Why listings left the map: one bar per close reason, clustered
//    Sold / Deleted by seller / Removed by admin (Arun's sample, 2026-12-08).
//  - Three donuts in one row (Nagesh's layout, 2026-12-08), all for the
//    listings live during the period: still live at the end / sold / deleted /
//    removed (the slices add up to the total in the middle), by sub-category,
//    by area. The tiles above the picker (live right now) are in admin.html.
// Hand-drawn HTML/SVG, no chart library (no CDN, no CSP change), like the
// region donut. Counting rules + data limits: src/utils/listingTrends.js.
// ============================================================

// Colours: categorical slots 1–4 in fixed order, checked for colour-blind
// separation (dataviz validator, 2026-12-08). Three of them are light on
// white, so every bar and slice also carries a printed number and name.
const OV_SERIES = { still_live: '#257de0', sold: '#f47230', deleted: '#00b894', admin_removed: '#f2a600' };
const OV_GROUPS = [
  { key: 'sold',    pie: 'sold',          name: 'Sold' },
  { key: 'deleted', pie: 'deleted',       name: 'Deleted by seller' },
  { key: 'admin',   pie: 'admin_removed', name: 'Removed by admin' },
];
let _ovUnit = 'week';
let _ovEnd  = null;        // any day inside the chosen period; null = today
let _ovData = null;
let _ovReq  = 0;           // ignore answers to clicks that were overtaken

const ovEsc = s => escapeHtmlAdm(String(s));
const ovMs  = d => Date.parse(d + 'T00:00:00Z');
const ovAdd = (d, n) => new Date(ovMs(d) + n * 86400000).toISOString().slice(0, 10);
const ovFmt = (d, opts) => new Date(ovMs(d)).toLocaleDateString('en-IN', { timeZone: 'UTC', ...opts });

function ovPeriodText(unit, p){
  if(unit === 'month') return ovFmt(p.start, { month: 'long', year: 'numeric' });
  return `Week ${ovFmt(p.start, { day: 'numeric', month: 'short' })} – ${ovFmt(p.end, { day: 'numeric', month: 'short', year: 'numeric' })}`;
}

async function loadOverviewTrends(){
  const req = ++_ovReq;
  const q = new URLSearchParams({ unit: _ovUnit });
  if(_ovEnd) q.set('end', _ovEnd);
  document.getElementById('ovTrends').classList.add('ov-busy');
  try {
    const data = await apiGet('/api/admin/overview/trends?' + q);
    if(req !== _ovReq) return;
    _ovData = data;
    renderOverviewTrends(data);
  } catch(e){
    if(req !== _ovReq) return;
    document.getElementById('ovPeriodLabel').textContent = 'Could not load the charts';
    document.getElementById('ovReasons').innerHTML = `<div class="ov-empty ov-err">Error: ${ovEsc(e.message)}</div>`;
  } finally {
    if(req === _ovReq) document.getElementById('ovTrends').classList.remove('ov-busy');
  }
}

function ovSetUnit(unit){
  if(unit === _ovUnit) return;
  _ovUnit = unit;
  // Keep the same moment: the week's Monday lies inside the month it starts in.
  _ovEnd = _ovData ? _ovData.selected.start : null;
  document.getElementById('ovUnitWeek').classList.toggle('on', unit === 'week');
  document.getElementById('ovUnitMonth').classList.toggle('on', unit === 'month');
  loadOverviewTrends();
}

function ovShift(dir){
  if(!_ovData) return;
  _ovEnd = dir < 0 ? ovAdd(_ovData.selected.start, -1) : ovAdd(_ovData.selected.end, 1);
  loadOverviewTrends();
}

function ovPick(start){ _ovEnd = start; loadOverviewTrends(); }

function renderOverviewTrends(d){
  const unitWord = d.unit === 'month' ? 'month' : 'week';
  document.getElementById('ovPeriodLabel').textContent = ovPeriodText(d.unit, d.selected) + (d.selected.partial ? ' (so far)' : '');
  document.getElementById('ovPrev').disabled = !d.can_go_earlier;
  document.getElementById('ovNext').disabled = !d.can_go_later;
  document.getElementById('ovSignupTitle').textContent =
    `📈 Signups — ${d.periods.length} ${unitWord}${d.periods.length === 1 ? '' : 's'} up to the chosen ${unitWord} (follows the period picker above)`;
  document.getElementById('ovReasonsTitle').textContent = `🏷️ Why listings left the map — ${ovPeriodText(d.unit, d.selected)}`;
  document.getElementById('ovPieTitle').textContent = `🥧 Live during the ${unitWord}`;

  const notes = [];
  if(d.before_reasons) notes.push('Reasons were recorded from 21 Nov 2026. Earlier sales show as "Not recorded", and deletions before then were not recorded at all, so this period\'s numbers are low.');
  if(d.selected.partial) notes.push(`This ${unitWord} is not over yet.`);
  notes.push('Weeks run Monday–Sunday, India time.');
  document.getElementById('ovNote').textContent = notes.join(' ');

  ovRenderSignups(d);
  ovRenderReasons(d);
  ovRenderPie(d);
  ovRenderTable(d);
}

// ── Signups: one column per period; the chosen one is solid ──
function ovRenderSignups(d){
  const row = document.getElementById('ovSparkRow');
  const max = Math.max(1, ...d.periods.map(p => p.signups));
  row.innerHTML = d.periods.map(p => {
    const h = Math.max(4, Math.round((p.signups / max) * 72));
    const label = d.unit === 'month' ? ovFmt(p.start, { month: 'short' }) : ovFmt(p.start, { day: 'numeric', month: 'short' });
    const sel = p.start === d.selected.start;
    const tip = `${ovPeriodText(d.unit, p)}${p.partial ? ' (so far)' : ''}: ${p.signups} signup${p.signups === 1 ? '' : 's'}`;
    return `
      <button type="button" class="ov-spark-col${sel ? ' sel' : ''}" onclick="ovPick('${p.start}')" data-tip="${ovEsc(tip)}" aria-label="${ovEsc(tip)}" aria-pressed="${sel}">
        <div class="ov-spark-count">${p.signups}</div>
        <div class="ov-spark-bar${p.signups === 0 ? ' zero' : ''}" style="height:${h}px;"></div>
        <div class="ov-spark-label">${ovEsc(label)}</div>
      </button>`;
  }).join('');
}

// ── Why listings left the map: clusters of reason bars ──
function ovRenderReasons(d){
  const box = document.getElementById('ovReasons');
  const all = OV_GROUPS.flatMap(g => d.reasons[g.key] || []);
  const max = Math.max(1, ...all.map(r => r.count));
  box.innerHTML = OV_GROUPS.map(g => {
    const rows = d.reasons[g.key] || [];
    const total = rows.reduce((s, r) => s + r.count, 0);
    const color = OV_SERIES[g.pie];
    const bars = rows.map(r => {
      const h = r.count ? Math.max(4, Math.round((r.count / max) * 110)) : 2;
      const tip = `${g.name} · ${r.label}: ${r.count}`;
      return `
        <div class="ov-rcol" data-tip="${ovEsc(tip)}" tabindex="0" aria-label="${ovEsc(tip)}">
          <div class="ov-rcount">${r.count}</div>
          <div class="ov-rbar${r.count ? '' : ' zero'}" style="height:${h}px;${r.count ? `background:${color};` : ''}"></div>
          <div class="ov-rlabel">${ovEsc(r.short)}</div>
        </div>`;
    }).join('');
    return `
      <div class="ov-cluster">
        <div class="ov-rbars">${bars}</div>
        <div class="ov-cluster-name"><span class="ov-legend-dot" style="background:${color};"></span>${ovEsc(g.name)} <b>${total}</b></div>
      </div>`;
  }).join('');
}

// ── Donuts (total in the middle; 2px gaps between slices) ──
// Sub-category / area: categorical slots 1–6 in fixed order (biggest first),
// "Other" grey, "Unknown area" light grey. Names + numbers are always printed
// in the legend, so colour is never the only key.
const OV_SLOTS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17'];
const OV_FOLD  = { 'Other': '#9ca3af', 'Unknown area': '#d1d5db' };

function ovDonut(pieId, legendId, slices, total, centre, totalLabel){
  const size = 150, r = 54, c = 2 * Math.PI * r, cx = size / 2;
  const shown = slices.filter(s => s.n > 0);
  const gap = shown.length > 1 ? 2 : 0;
  let off = 0;
  const arcs = total ? shown.map(s => {
    const len = (s.n / total) * c, dash = Math.max(0.5, len - gap);
    const html = `<circle class="ov-slice" cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="${s.color}" stroke-width="24"
      stroke-dasharray="${dash} ${c - dash}" stroke-dashoffset="${-off}" transform="rotate(-90 ${cx} ${cx})"
      data-tip="${ovEsc(`${s.name}: ${s.n} of ${total} (${Math.round(s.n / total * 100)}%)`)}"></circle>`;
    off += len;
    return html;
  }).join('') : `<circle cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="var(--border2)" stroke-width="24"></circle>`;
  document.getElementById(pieId).innerHTML = `
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${ovEsc(`${total} ${centre}`)}">
      ${arcs}
      <text x="${cx}" y="${cx - 2}" text-anchor="middle" class="ov-pie-num">${total}</text>
      <text x="${cx}" y="${cx + 15}" text-anchor="middle" class="ov-pie-sub">${ovEsc(centre)}</text>
    </svg>`;
  document.getElementById(legendId).innerHTML = (slices.length ? slices.map(s => `
    <div class="ov-legend-item">
      <span class="ov-legend-dot" style="background:${s.color};"></span>
      <span>${ovEsc(s.name)}</span>
      <span class="ov-legend-count">${s.n}${total ? ` · ${Math.round(s.n / total * 100)}%` : ''}</span>
    </div>`).join('') : '<div class="ov-legend-item" style="color:var(--muted);">No live listings in this period.</div>') +
    (totalLabel ? `<div class="ov-legend-item ov-legend-total"><span>${ovEsc(totalLabel)}</span><span class="ov-legend-count">${total}</span></div>` : '');
}

function ovRenderPie(d){
  const p = d.pie, wk = d.unit === 'month' ? 'month' : 'week';
  ovDonut('ovPie', 'ovPieLegend', [
    { name: `Still live at the end of the ${wk}`, n: p.still_live,    color: OV_SERIES.still_live },
    { name: 'Sold',                               n: p.sold,          color: OV_SERIES.sold },
    { name: 'Deleted by seller',                  n: p.deleted,       color: OV_SERIES.deleted },
    { name: 'Removed by admin',                   n: p.admin_removed, color: OV_SERIES.admin_removed },
  ], p.live_total, 'live listings', 'Live during the period');
  const named = rows => { let i = 0; return rows.map(x => ({ name: x.name, n: x.count, color: OV_FOLD[x.name] || OV_SLOTS[i++ % OV_SLOTS.length] })); };
  ovDonut('ovSubPie',  'ovSubLegend',  named(d.by_subcategory || []), p.live_total, 'live listings');
  ovDonut('ovAreaPie', 'ovAreaLegend', named(d.by_area || []),        p.live_total, 'live listings');
}

// ── The same numbers as a table (screen readers, print, colour-blind) ──
function ovRenderTable(d){
  const rows = OV_GROUPS.flatMap(g => (d.reasons[g.key] || []).map(r =>
    `<tr><td>${ovEsc(g.name)}</td><td>${ovEsc(r.label)}</td><td class="num">${r.count}</td></tr>`)).join('');
  document.getElementById('ovTable').innerHTML =
    `<thead><tr><th>Group</th><th>Reason</th><th class="num">Listings</th></tr></thead><tbody>${rows}</tbody>`;
}

// ── Hover / focus tooltip for anything with data-tip ──
(function(){
  const tip = () => document.getElementById('ovTip');
  function show(e){
    const el = e.target.closest && e.target.closest('#ovTrends [data-tip]');
    const t = tip(); if(!t) return;
    if(!el){ t.classList.add('hide'); return; }
    t.textContent = el.dataset.tip;
    t.classList.remove('hide');
    const box = el.getBoundingClientRect();
    const x = Math.min(window.innerWidth - t.offsetWidth - 8, Math.max(8, box.left + box.width / 2 - t.offsetWidth / 2));
    t.style.left = x + 'px';
    t.style.top  = Math.max(8, box.top - t.offsetHeight - 8) + 'px';
  }
  document.addEventListener('mouseover', show);
  document.addEventListener('focusin', show);
  document.addEventListener('scroll', () => tip() && tip().classList.add('hide'), true);
})();
