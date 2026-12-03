// ============================================================
// Admin → Marketing Reports (Release 10J)
// Counts only, no personal data. Data: GET /api/admin/reports?from&to
// (admin-only, counted in SQL by report_summary, migration 024).
// Campaign start: PUT /api/admin/reports/settings.
// Print / PDF = the browser's own print (print styles in admin.html).
//
// Plain global script, loaded AFTER admin.html's inline script: it uses
// apiGet / apiPut / toast / escapeHtmlAdm from there, and its functions are
// called from inline onclick= (never type="module").
// Dates are plain 'YYYY-MM-DD' strings in the report timezone; date maths is
// done on UTC midnights so the viewer's own timezone can never shift a day.
// ============================================================
const MR_TZ = 'Asia/Kolkata';   // default only; the server's report_timezone is shown on the report
const MR_CAT = { re: 'Real Estate', veh: 'Vehicles', hh: 'Household Items', furn: 'Furniture (legacy)' };
let _mrMode = 'week';
let _mrInit = false;
let _mrSeq = 0;
let _mrLast = null;

function mrToday(){ return new Intl.DateTimeFormat('en-CA', { timeZone: MR_TZ }).format(new Date()); }
function mrMs(d){ return Date.parse(d + 'T00:00:00Z'); }
function mrIso(ms){ return new Date(ms).toISOString().slice(0, 10); }
function mrAdd(d, n){ return mrIso(mrMs(d) + n * 86400000); }
function mrMonday(d){ const dow = new Date(mrMs(d)).getUTCDay(); return mrAdd(d, -((dow + 6) % 7)); }
function mrNice(d){ return d ? new Date(mrMs(d)).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : ''; }
function mrShort(d){ return new Date(mrMs(d)).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' }); }
function mrDays(a, b){ return Math.round((mrMs(b) - mrMs(a)) / 86400000) + 1; }
const mrEsc = s => escapeHtmlAdm(String(s == null ? '' : s));

function mrOpen(){
  if(!_mrInit){
    _mrInit = true;
    const t = mrToday();
    document.getElementById('mrWeekDay').value = t;
    document.getElementById('mrFrom').value = mrAdd(t, -29);
    document.getElementById('mrTo').value = t;
  }
  mrLoad();
}

function mrSetMode(mode){
  _mrMode = mode;
  document.getElementById('mrModeWeek').classList.toggle('on', mode === 'week');
  document.getElementById('mrModeRange').classList.toggle('on', mode === 'range');
  document.getElementById('mrWeekRow').classList.toggle('hide', mode !== 'week');
  document.getElementById('mrRangeRow').classList.toggle('hide', mode !== 'range');
  mrLoad();
}

function mrShiftWeek(n){
  const el = document.getElementById('mrWeekDay');
  el.value = mrAdd(el.value || mrToday(), 7 * n);
  mrLoad();
}

function mrPeriod(){
  if(_mrMode === 'week'){
    const day = document.getElementById('mrWeekDay').value || mrToday();
    const from = mrMonday(day);
    return { from, to: mrAdd(from, 6) };
  }
  return { from: document.getElementById('mrFrom').value, to: document.getElementById('mrTo').value };
}

async function mrLoad(){
  const { from, to } = mrPeriod();
  const box = document.getElementById('mrReport');
  if(!from || !to){ box.innerHTML = '<div class="mr-empty" style="padding:20px 16px;">Choose both dates.</div>'; return; }
  if(from > to){ box.innerHTML = '<div class="mr-empty" style="padding:20px 16px;color:var(--red);">“From” must be on or before “To”.</div>'; return; }
  if(mrDays(from, to) > 400){ box.innerHTML = '<div class="mr-empty" style="padding:20px 16px;color:var(--red);">The period can be at most 400 days.</div>'; return; }
  const seq = ++_mrSeq;
  box.innerHTML = '<div style="padding:30px;text-align:center;color:var(--muted);">Loading…</div>';
  try {
    const data = await apiGet(`/api/admin/reports?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);
    if(seq !== _mrSeq) return;                     // a newer request is on its way
    _mrLast = data;
    document.getElementById('mrCampaign').value = data.campaign_start || '';
    box.innerHTML = mrRender(data);
  } catch(e){
    if(seq !== _mrSeq) return;
    box.innerHTML = `<div style="padding:20px 16px;color:var(--red);">Error: ${mrEsc(e.message)}</div>`;
  }
}

async function mrSaveCampaign(){
  const v = document.getElementById('mrCampaign').value;
  if(!v){ toast('Pick a campaign start date first'); return; }
  try { await apiPut('/api/admin/reports/settings', { campaign_start: v }); toast('Campaign start saved'); mrLoad(); }
  catch(e){ toast(e.message); }
}
async function mrClearCampaign(){
  try { await apiPut('/api/admin/reports/settings', { campaign_start: null }); toast('Campaign start cleared'); mrLoad(); }
  catch(e){ toast(e.message); }
}

// The PDF file name comes from document.title in most browsers.
function mrPrint(){
  if(!_mrLast){ toast('Load a report first'); return; }
  const old = document.title;
  document.title = `MapIt marketing report ${_mrLast.from} to ${_mrLast.to}`;
  window.print();
  setTimeout(() => { document.title = old; }, 500);
}

// ── Rendering ───────────────────────────────────────────────
function mrDelta(now, prev){
  if(prev == null) return '';
  const diff = now - prev;
  if(diff === 0) return ' <span>(no change)</span>';
  const cls = diff > 0 ? 'mr-up' : 'mr-down';
  const pct = prev > 0 ? ` · ${diff > 0 ? '+' : ''}${Math.round(diff / prev * 100)}%` : '';
  return ` <span class="${cls}">(${diff > 0 ? '▲ +' : '▼ '}${diff}${pct})</span>`;
}

// views: null when the whole span is before views were recorded.
function mrViewsFor(d, a, b){
  const rec = d.views_recorded_from;
  if(rec && b < rec) return null;
  return true;
}

function mrTile(label, sec, d, opts = {}){
  const prevRange = `${mrShort(d.prev_from)} – ${mrShort(d.prev_to)}`;
  const notRec = opts.views && !mrViewsFor(d, d.from, d.to);
  const prevNotRec = opts.views && !mrViewsFor(d, d.prev_from, d.prev_to);
  const num = notRec ? '<span class="mr-na" style="font-size:16px;">Not recorded</span>' : sec.total;
  const prev = prevNotRec
    ? `Previous period (${prevRange}): <span class="mr-na">not recorded</span>`
    : `Previous period (${prevRange}): <b>${sec.previous}</b>${notRec ? '' : mrDelta(sec.total, sec.previous)}`;
  let since = '';
  if(d.campaign_start){
    since = sec.since_campaign == null
      ? `<br>Since campaign start: <span class="mr-na">starts after this period</span>`
      : `<br>Since campaign start (${mrShort(d.campaign_start)}): <b>${sec.since_campaign}</b>`;
  }
  return `<div class="mr-tile"><div class="mr-tile-label">${label}</div><div class="mr-tile-num">${num}</div>
    <div class="mr-tile-line">${prev}${since}</div></div>`;
}

function mrCountMap(arr, key = 'day'){
  const m = {};
  (arr || []).forEach(x => { m[x[key]] = Number(x.count); });
  return m;
}

function mrRender(d){
  const days = mrDays(d.from, d.to);
  const rec = d.views_recorded_from;
  const tzLabel = d.timezone === 'Asia/Kolkata' ? 'IST' : d.timezone;
  const generated = new Date().toLocaleString('en-IN', { timeZone: d.timezone || MR_TZ, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

  let h = `<div class="mr-head">
    <div class="mr-title">Map<em>It</em> — Marketing report</div>
    <div class="mr-sub"><b>${mrNice(d.from)} – ${mrNice(d.to)}</b> (${days} day${days === 1 ? '' : 's'}, ${mrEsc(tzLabel)})
      ${d.campaign_start ? ` · Campaign start ${mrNice(d.campaign_start)}` : ''}<br>Generated ${mrEsc(generated)} ${mrEsc(tzLabel)}</div>
  </div>
  <div class="mr-tiles">
    ${mrTile('New approved listings', d.listings, d)}
    ${mrTile('New registered users', d.signups, d)}
    ${mrTile('Sold on MapIt', d.sold_on_mapit, d)}
    ${mrTile('Listing views', d.views, d, { views: true })}
  </div>`;

  // By day (up to 31 days) and by week (when the period spans more than one week)
  const L = mrCountMap(d.listings.by_day), U = mrCountMap(d.signups.by_day), V = mrCountMap(d.views.by_day);
  const viewCell = (day, n) => (rec && day < rec) ? '<span class="mr-na">—</span>' : (n || 0);
  if(days <= 31){
    let rows = '';
    for(let day = d.from; day <= d.to; day = mrAdd(day, 1)){
      const wd = new Date(mrMs(day)).toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' });
      rows += `<tr><td>${wd} ${mrShort(day)}</td><td class="n">${L[day] || 0}</td><td class="n">${U[day] || 0}</td><td class="n">${viewCell(day, V[day])}</td></tr>`;
    }
    h += `<div class="mr-block"><div class="mr-block-title">📅 By day</div>
      <table class="mr-table"><thead><tr><th>Day</th><th class="n">Approved listings</th><th class="n">Registered users</th><th class="n">Listing views</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }
  if(days > 7){
    const LW = mrCountMap(d.listings.by_week, 'week_start'), UW = mrCountMap(d.signups.by_week, 'week_start'), VW = mrCountMap(d.views.by_week, 'week_start');
    let rows = '';
    for(let ws = mrMonday(d.from); ws <= d.to; ws = mrAdd(ws, 7)){
      const a = ws < d.from ? d.from : ws, b = mrAdd(ws, 6) > d.to ? d.to : mrAdd(ws, 6);
      const partial = (a !== ws || b !== mrAdd(ws, 6)) ? ' <span class="mr-na">(part week)</span>' : '';
      const vw = (rec && b < rec) ? '<span class="mr-na">—</span>' : (VW[ws] || 0) + ((rec && a < rec) ? ' <span class="mr-na">(from ' + mrShort(rec) + ')</span>' : '');
      rows += `<tr><td>${mrShort(a)} – ${mrShort(b)}${partial}</td><td class="n">${LW[ws] || 0}</td><td class="n">${UW[ws] || 0}</td><td class="n">${vw}</td></tr>`;
    }
    h += `<div class="mr-block"><div class="mr-block-title">🗓 By week (Mon–Sun)</div>
      <table class="mr-table"><thead><tr><th>Week</th><th class="n">Approved listings</th><th class="n">Registered users</th><th class="n">Listing views</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }

  // Category → sub-category, and top areas
  const cats = {};
  (d.listings.by_category || []).forEach(c => { (cats[c.category] = cats[c.category] || []).push(c); });
  let catRows = '';
  Object.keys(cats).sort((a, b) => cats[b].reduce((s, x) => s + x.count, 0) - cats[a].reduce((s, x) => s + x.count, 0)).forEach(k => {
    const subs = cats[k], tot = subs.reduce((s, x) => s + Number(x.count), 0);
    catRows += `<tr class="mr-cat"><td>${mrEsc(MR_CAT[k] || k)}</td><td class="n">${tot}</td></tr>`;
    subs.forEach(s => { catRows += `<tr><td class="mr-sub-cell">${mrEsc(s.subcategory)}</td><td class="n">${s.count}</td></tr>`; });
  });
  const areaRows = (d.listings.top_areas || []).map(a => `<tr><td>${mrEsc(a.area)}</td><td class="n">${a.count}</td></tr>`).join('');
  h += `<div class="mr-block"><div class="mr-cols">
    <div><div class="mr-block-title">🏷 Approved listings by category</div>
      ${catRows ? `<table class="mr-table"><thead><tr><th>Category / sub-category</th><th class="n">Listings</th></tr></thead><tbody>${catRows}</tbody></table>` : '<div class="mr-empty">No approved listings in this period.</div>'}</div>
    <div><div class="mr-block-title">📍 Top areas</div>
      ${areaRows ? `<table class="mr-table"><thead><tr><th>Area</th><th class="n">Listings</th></tr></thead><tbody>${areaRows}</tbody></table>` : '<div class="mr-empty">No approved listings in this period.</div>'}</div>
  </div></div>`;

  // Notes (shown on screen and in the PDF)
  const recNice = mrNice(rec);
  h += `<div class="mr-notes"><b>How these numbers are counted</b><ul>
    <li>Counts only — no personal data.</li>
    <li><b>Approved listings</b>: the first approval of each listing, counted from the review queue. Listings that went live before the review queue (October 2026), and approvals of listings deleted before ${recNice}, are not included.</li>
    <li><b>Registered users</b>: people who finished registration (accepted the Terms). Accounts deleted before ${recNice} are not included.</li>
    <li><b>Sold on MapIt</b>: sellers who chose “Sold on MapIt” when closing a listing.</li>
    <li><b>Listing views</b>: signed-in visitors opening a listing (the seller's own views are not counted). Recorded from ${recNice}; earlier days show “—”.</li>
    <li>Days and weeks use ${mrEsc(tzLabel)}; weeks run Monday–Sunday. The previous period has the same length and ends the day before this one.</li>
    <li><b>Area</b>: the locality found in the listing address (Bangalore areas); “Other” = no known locality found.</li>
  </ul></div>`;
  return h;
}
