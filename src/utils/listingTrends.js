// ============================================================
// Release 10O (FB-2026-002) — admin Overview charts, the counting part.
// Pure functions (no database), so they can be tested with plain objects.
// The route (GET /api/admin/overview/trends in routes/admin.js) fetches the
// rows and hands them in here.
//
// Agreed with Nagesh + Arun on 2026-12-08:
//  - Periods are weeks (Mon–Sun) or calendar months in the report time zone
//    (report_settings.report_timezone, Asia/Kolkata), same as 10J reports.
//  - Charts start on go-live, 2026-10-26.
//  - "Active" = live at any time during the period, whatever the posting date.
//    The pie's total is that number, split into: still live at the end of the
//    period / sold / deleted by the seller / removed by admin during it, so
//    the slices never overlap and add up to the total.
//
// What the data can and cannot tell us (shown on the page as a note):
//  - Close reasons exist only from 2026-11-21 (Release 10C). A listing sold
//    before that has status 'sold' but no reason row: it counts as
//    "Reason not recorded", dated by its last change (updated_at).
//  - Deletes are hard deletes. Before 2026-11-21 nothing kept a trace, so
//    those listings are missing from the early weeks entirely.
//  - A listing only counts once, at its FIRST close (e.g. sold, then deleted
//    a week later = sold).
//  - We don't keep status history. Live-from = approval time, read from
//    expires_at - 30 days (approval resets expires_at). Deleted listings have
//    no row left, so their posting time comes from the audit log
//    (listing_created); without one they count as live on the close day only.
//    A listing deleted while still pending counts as "deleted" too.
// ============================================================
const { CLOSE_REASONS } = require('../config/closeReasons');
const { bucketAddress } = require('./bangaloreAreas');
const { listingTxn } = require('./listingTxn');

const GO_LIVE       = '2026-10-26';   // MapIt public release
const REASONS_FROM  = '2026-11-21';   // first listing_close_reasons row (10C)
const LISTING_TTL_DAYS = 30;          // = listingRules LISTING_TTL_MS
const DAY_MS = 24 * 60 * 60 * 1000;
const PERIODS_SHOWN = { week: 8, month: 6 };
const GROUPS = ['sold', 'deleted', 'admin'];
const GROUP_OF_ACTION = { sold: 'sold', deleted: 'deleted', admin_removed: 'admin' };
const DONUT_TOP = 6;                  // slices shown by name; the rest fold into "Other"
const UNKNOWN_AREA = 'Unknown area';  // deleted listings: the row (and its address) is gone
const NOT_RECORDED = { code: 'not_recorded', label: 'Reason not recorded (sold before 21 Nov 2026)', short: 'Not recorded' };

// ── Dates ─────────────────────────────────────────────────────
// All period maths uses plain local dates 'YYYY-MM-DD' (string order = date
// order); an instant becomes a local date once, via Intl, in the report tz.
const _fmtCache = new Map();
function localDay(ts, tz) {
  if (!_fmtCache.has(tz)) {
    _fmtCache.set(tz, new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }));
  }
  return _fmtCache.get(tz).format(new Date(ts));
}
const dayMs  = d => Date.parse(d + 'T00:00:00Z');
const isoDay = ms => new Date(ms).toISOString().slice(0, 10);
const addDays = (d, n) => isoDay(dayMs(d) + n * DAY_MS);

function isRealDay(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  return isoDay(dayMs(s)) === s;   // rejects 2026-02-30 etc.
}

// The period (week Mon–Sun or calendar month) that contains local day d.
function periodOf(unit, d) {
  if (unit === 'month') {
    const [y, m] = d.split('-').map(Number);
    const start = `${y}-${String(m).padStart(2, '0')}-01`;
    const end = isoDay(Date.UTC(y, m, 0));          // day 0 of next month = last day
    return { start, end };
  }
  const dow = new Date(dayMs(d)).getUTCDay();       // 0 = Sunday
  const start = addDays(d, -((dow + 6) % 7));
  return { start, end: addDays(start, 6) };
}
const previousPeriod = (unit, p) => periodOf(unit, addDays(p.start, -1));
const nextPeriod     = (unit, p) => periodOf(unit, addDays(p.end, 1));

// ── Who was live when ────────────────────────────────────────
// Returns one entry per listing that ever went live or was closed:
//   { from: 'YYYY-MM-DD', to: 'YYYY-MM-DD' | null, close: { group, code, day } | null,
//     subcategory, area }
// listings:  [{ id, status, created_at, updated_at, expires_at, subcategory, address }]  (rows that still exist)
// closes:    [{ listing_id, action, reason, created_at, subcategory }]                   (listing_close_reasons)
// postedAt:  Map listing_id → created_at, from audit_log listing_created
function buildLifetimes({ listings, closes, postedAt }, tz) {
  // First close per listing only.
  const firstClose = new Map();
  for (const c of closes || []) {
    const prev = firstClose.get(c.listing_id);
    if (!prev || c.created_at < prev.created_at) firstClose.set(c.listing_id, c);
  }

  const out = [];
  const seen = new Set();
  for (const l of listings || []) {
    seen.add(l.id);
    const c = firstClose.get(l.id);
    let close = null;
    if (c) {
      close = { group: GROUP_OF_ACTION[c.action], code: c.reason, day: localDay(c.created_at, tz) };
    } else if (l.status === 'sold') {
      // Sold before reasons were recorded: date it by the last change.
      close = { group: 'sold', code: NOT_RECORDED.code, day: localDay(l.updated_at || l.created_at, tz) };
    } else if (l.status !== 'active') {
      continue;   // pending / rejected / expired without a close: never on the map in a way we can date
    }
    const approved = l.expires_at ? Date.parse(l.expires_at) - LISTING_TTL_DAYS * DAY_MS : NaN;
    const posted = Date.parse(l.created_at);
    const fromTs = Number.isFinite(approved) && approved >= posted ? approved : posted;
    let from = localDay(fromTs, tz);
    if (close && from > close.day) from = close.day;   // clock / data oddities: never end before start
    out.push({ from, to: close ? close.day : null, close, subcategory: l.subcategory || 'Other', area: bucketAddress(l.address) });
  }

  // Listings whose row is gone (deleted / removed): only the close row is left.
  for (const [id, c] of firstClose) {
    if (seen.has(id)) continue;
    const day = localDay(c.created_at, tz);
    const posted = postedAt && postedAt.get(id);
    let from = posted ? localDay(posted, tz) : day;
    if (from > day) from = day;
    out.push({ from, to: day, close: { group: GROUP_OF_ACTION[c.action], code: c.reason, day },
               subcategory: c.subcategory || 'Other', area: UNKNOWN_AREA });
  }
  return out;
}

// Reason list per group (every reason, zeros included, in CLOSE_REASONS order).
function emptyReasonCounts() {
  const out = { sold: [], deleted: [], admin: [] };
  for (const r of CLOSE_REASONS) out[r.group].push({ code: r.code, label: r.label, short: r.short || r.label, count: 0 });
  // "Not recorded" goes last, after the real sold reasons.
  out.sold.push({ code: NOT_RECORDED.code, label: NOT_RECORDED.label, short: NOT_RECORDED.short, count: 0 });
  return out;
}

// { name → count } → [{ name, count }], biggest first, top DONUT_TOP by name,
// the rest (and any 'Other' / 'Unknown area') folded in at the end.
function topSlices(counts) {
  const tail = ['Other', UNKNOWN_AREA];
  const named = Object.entries(counts).filter(([n]) => !tail.includes(n)).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const out = named.slice(0, DONUT_TOP).map(([name, count]) => ({ name, count }));
  const rest = named.slice(DONUT_TOP).reduce((s, [, c]) => s + c, 0) + (counts.Other || 0);
  if (rest) out.push({ name: 'Other', count: rest });
  if (counts[UNKNOWN_AREA]) out.push({ name: UNKNOWN_AREA, count: counts[UNKNOWN_AREA] });
  return out;
}

// The charts for one chosen period.
//   signupDays: [local 'YYYY-MM-DD', …] — one per profile created
function buildTrends({ unit, end, today, lifetimes, signupDays }) {
  const selected = periodOf(unit, end);

  // Signups: the chosen period and the ones before it, never before go-live.
  const firstPeriod = periodOf(unit, GO_LIVE);
  const periods = [];
  for (let p = selected, i = 0; i < PERIODS_SHOWN[unit] && p.end >= firstPeriod.start; i++, p = previousPeriod(unit, p)) {
    periods.unshift({ start: p.start, end: p.end, signups: 0, partial: p.start <= today && p.end > today });
  }
  for (const d of signupDays || []) {
    if (d < GO_LIVE) continue;
    const per = periods.find(p => d >= p.start && d <= p.end);
    if (per) per.signups++;
  }

  // Closes in the chosen period, by reason.
  const reasons = emptyReasonCounts();
  const pie = { live_total: 0, still_live: 0, sold: 0, deleted: 0, admin_removed: 0 };
  const bySub = {}, byArea = {};
  for (const life of lifetimes || []) {
    const liveDuring = life.from <= selected.end && (life.to === null || life.to >= selected.start);
    if (!liveDuring) continue;
    bySub[life.subcategory || 'Other'] = (bySub[life.subcategory || 'Other'] || 0) + 1;
    byArea[life.area || 'Other'] = (byArea[life.area || 'Other'] || 0) + 1;
    const closedInPeriod = life.close && life.close.day >= selected.start && life.close.day <= selected.end;
    if (!closedInPeriod) {
      if (life.to === null || life.to > selected.end) { pie.still_live++; pie.live_total++; }
      continue;
    }
    pie.live_total++;
    const g = life.close.group;
    pie[g === 'admin' ? 'admin_removed' : g]++;
    const row = reasons[g] && (reasons[g].find(r => r.code === life.close.code));
    if (row) row.count++;
    else if (reasons[g]) {
      // A reason code no longer in CLOSE_REASONS: still count it, under its code.
      reasons[g].push({ code: life.close.code, label: life.close.code, short: life.close.code, count: 1 });
    }
  }
  // Hide "Not recorded" once the period is wholly after reasons began.
  if (selected.start >= REASONS_FROM) reasons.sold = reasons.sold.filter(r => r.code !== NOT_RECORDED.code || r.count > 0);

  return {
    unit,
    selected: { ...selected, partial: selected.end > today },
    can_go_earlier: previousPeriod(unit, selected).end >= GO_LIVE,
    can_go_later: nextPeriod(unit, selected).start <= today,
    periods,
    reasons,
    pie,
    by_subcategory: topSlices(bySub),   // same listings as pie.live_total
    by_area: topSlices(byArea),
    before_reasons: selected.start < REASONS_FROM,
    data_start: GO_LIVE,
    reasons_from: REASONS_FROM,
  };
}

// Overview tiles: listings live RIGHT NOW (status 'active'; 30-day expiry is
// switched off, so active = on the map). Does not follow the period picker.
// furn = legacy prototype category → counted as Household.
function liveNowTiles(activeListings) {
  const t = { total: 0, rent: 0, buy: 0, vehicles: 0, household: 0, other: 0 };
  for (const l of activeListings || []) {
    t.total++;
    if (l.category === 're') t[listingTxn(l) === 'Rent' ? 'rent' : 'buy']++;
    else if (l.category === 'veh') t.vehicles++;
    else if (l.category === 'hh' || l.category === 'furn') t.household++;
    else t.other++;
  }
  return t;
}

module.exports = { liveNowTiles, topSlices, UNKNOWN_AREA, buildLifetimes, buildTrends, periodOf, localDay, isRealDay, GO_LIVE, REASONS_FROM, GROUPS };
