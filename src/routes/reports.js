// ============================================================
// Marketing reports (Release 10J) — admin-only
// GET /api/admin/reports?from=YYYY-MM-DD&to=YYYY-MM-DD
//   Counts for the period, the previous period of the same length, and since
//   the campaign start: new approved listings (by day / week, category →
//   sub-category, top areas), new registered users, Sold on MapIt, listing
//   views. Dates are LOCAL dates in report_settings.report_timezone
//   (Asia/Kolkata), both inclusive, max 400 days. Counts only, no PII.
// PUT /api/admin/reports/settings   Body: { campaign_start: 'YYYY-MM-DD' | null }
//
// Counting happens in SQL (report_summary, migration 024): Supabase returns
// at most 1000 rows per select, so counting rows in Node would silently
// undercount once the log grows.
// ============================================================
const express = require('express');
const { supabaseAdmin } = require('../config/supabase');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { createError } = require('../middleware/errorHandler');

const router = express.Router();

const MAX_DAYS = 400;           // = report_summary's own limit
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

// 'YYYY-MM-DD' → UTC-midnight ms, or null when it is not a real calendar
// date (e.g. 2026-02-30). Plain dates, so UTC arithmetic has no DST/tz drift.
function parseDate(s) {
  if (typeof s !== 'string' || !DATE_RE.test(s)) return null;
  const [y, m, d] = s.split('-').map(Number);
  const ms = Date.UTC(y, m - 1, d);
  const back = new Date(ms);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== m - 1 || back.getUTCDate() !== d) return null;
  if (y < 2020 || y > 2100) return null;
  return ms;
}
const fmt = ms => new Date(ms).toISOString().slice(0, 10);

// Monday of the week (Mon–Sun) that contains a 'YYYY-MM-DD' date.
function weekStart(day) {
  const ms = parseDate(day);
  const dow = new Date(ms).getUTCDay();           // 0 = Sunday
  return fmt(ms - ((dow + 6) % 7) * DAY_MS);
}

// [{day, count}] → [{week_start, week_end, count}], weeks Mon–Sun.
function byWeek(byDay) {
  const weeks = new Map();
  for (const { day, count } of byDay || []) {
    const ws = weekStart(day);
    weeks.set(ws, (weeks.get(ws) || 0) + Number(count));
  }
  return [...weeks.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([ws, count]) => ({ week_start: ws, week_end: fmt(parseDate(ws) + 6 * DAY_MS), count }));
}

// ── Report ────────────────────────────────────────────────────
router.get('/', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const fromMs = parseDate(req.query.from);
    const toMs   = parseDate(req.query.to);
    if (fromMs === null || toMs === null) {
      return next(createError('from and to must be dates as YYYY-MM-DD', 400));
    }
    if (fromMs > toMs) return next(createError('from must be on or before to', 400));
    if ((toMs - fromMs) / DAY_MS + 1 > MAX_DAYS) {
      return next(createError(`The period can be at most ${MAX_DAYS} days`, 400));
    }

    const { data, error } = await supabaseAdmin.rpc('report_summary', {
      p_from: fmt(fromMs),
      p_to:   fmt(toMs),
    });
    if (error) {
      console.error('report_summary failed:', error.message);
      return next(createError('Could not build the report. Please try again.', 500));
    }

    for (const key of ['listings', 'signups', 'views']) {
      data[key].by_week = byWeek(data[key].by_day);
    }
    res.set('Cache-Control', 'no-store');
    res.json(data);
  } catch (err) { next(err); }
});

// ── Campaign start date ───────────────────────────────────────
// null / '' clears it. Not more than a year ahead (typo guard).
router.put('/settings', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const raw = req.body ? req.body.campaign_start : undefined;
    if (raw === undefined) return next(createError('campaign_start is required (a date or null)', 400));

    if (raw === null || raw === '') {
      const { error } = await supabaseAdmin
        .from('report_settings').delete().eq('key', 'campaign_start');
      if (error) return next(createError('Could not save. Please try again.', 500));
      return res.json({ ok: true, campaign_start: null });
    }

    const ms = parseDate(raw);
    if (ms === null) return next(createError('campaign_start must be a date as YYYY-MM-DD', 400));
    if (ms > Date.now() + 366 * DAY_MS) {
      return next(createError('campaign_start cannot be more than a year ahead', 400));
    }

    const { error } = await supabaseAdmin
      .from('report_settings')
      .upsert({ key: 'campaign_start', value: fmt(ms), updated_at: new Date().toISOString(), updated_by: req.user.id },
              { onConflict: 'key' });
    if (error) return next(createError('Could not save. Please try again.', 500));
    res.json({ ok: true, campaign_start: fmt(ms) });
  } catch (err) { next(err); }
});

module.exports = router;
module.exports._test = { parseDate, weekStart, byWeek };
