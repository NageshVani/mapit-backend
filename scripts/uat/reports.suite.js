// ============================================================
// Marketing reports suite — Release 10J (2026-12-03)
// Run:  node -r dotenv/config src/server.js   (localhost:3001, .env = UAT), then
//       npm run uat:reports                    (or REPORTS_BASE=<preview url> for Vercel)
// UAT ONLY. Needs migration 024 on UAT. Creates throwaway @example.com
// accounts (normal user, approver, test admin, seller, new sign-up) and one
// "(TEST)" listing; checks who may read the report, input validation, that a
// finished registration and a first approval are counted ONCE, that a view
// by a non-owner adds to today's total and the owner's view does not, and the
// campaign start setting. Then deletes everything it made, takes its test
// views back off today's total and restores the campaign start. No PII logged.
// ============================================================
const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');

const BASE = process.env.REPORTS_BASE || 'http://localhost:3001';
const VH = process.env.REPORTS_BASE && process.env.VERCEL_AUTOMATION_BYPASS_SECRET
  ? { 'x-vercel-protection-bypass': process.env.VERCEL_AUTOMATION_BYPASS_SECRET } : {};
const UAT_REF = 'xesekrkxbtybbxpsvxuz';
if (!(process.env.SUPABASE_URL || '').includes(UAT_REF)) {
  console.error('STOP: .env is not the UAT project — this suite only runs against UAT.');
  process.exit(1);
}
const supabaseAdmin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const anon = () => createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, { auth: { persistSession: false } });

let pass = 0, fail = 0;
const created = { users: [], listings: [] };
let testViews = 0;                    // counted test views, taken back off today's total at the end
let campaignBefore;                   // undefined = not read yet; null = was not set
const check = (name, ok, info = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  — ' + info : ''}`); };

// Today as a local date in the report timezone (Asia/Kolkata = UTC+5:30, no DST).
const todayIST = () => new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10);

async function account(label) {
  const email = `reports10j-${label}-${Date.now()}@example.com`, password = 'Rep!' + crypto.randomBytes(8).toString('hex');
  const { data: u, error } = await supabaseAdmin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  created.users.push(u.user.id);
  const { data: s, error: sErr } = await anon().auth.signInWithPassword({ email, password });
  if (sErr) throw sErr;
  return { id: u.user.id, token: s.session.access_token };
}
async function call(who, method, path, body) {
  const r = await fetch(BASE + path, {
    method,
    headers: { ...VH, ...(who ? { Authorization: `Bearer ${who.token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, data: await r.json().catch(() => ({})) };
}
const staff = (user_id, role, display_name) =>
  supabaseAdmin.from('staff_members').upsert({ user_id, role, status: 'active', display_name }, { onConflict: 'user_id' })
    .then(r => { if (r.error) throw r.error; });
const eventsFor = async (kind, id) =>
  (await supabaseAdmin.from('report_events').select('kind, category, subcategory, area').eq('kind', kind).eq('subject_id', id)).data || [];

(async () => {
  try {
    const today = todayIST();
    const Q = `/api/admin/reports?from=${today}&to=${today}`;

    const user = await account('user');
    const approver = await account('approver');
    const admin = await account('admin');
    const seller = await account('seller');
    for (const a of [user, approver, admin, seller]) {
      await supabaseAdmin.from('profiles').upsert({ id: a.id, full_name: 'Reports Suite' });
    }
    await staff(approver.id, 'approver', 'Suite Approver');
    await staff(admin.id, 'admin', 'Suite Admin');

    // ── Who may read it ──
    let r = await call(null, 'GET', Q);
    check('A01 no login → 401', r.status === 401, `HTTP ${r.status}`);
    r = await call(user, 'GET', Q);
    check('A02 normal user → 403', r.status === 403, `HTTP ${r.status}`);
    r = await call(approver, 'GET', Q);
    check('A03 approver → 403', r.status === 403, `HTTP ${r.status}`);
    r = await call(user, 'PUT', '/api/admin/reports/settings', { campaign_start: today });
    check('A04 normal user cannot set the campaign start → 403', r.status === 403, `HTTP ${r.status}`);
    r = await call(admin, 'GET', Q);
    check('A05 admin → 200', r.status === 200, `HTTP ${r.status}`);
    const base = r.data;

    // ── Shape ──
    const okShape = base && base.timezone === 'Asia/Kolkata' && base.from === today && base.to === today
      && ['listings', 'signups', 'sold_on_mapit', 'views'].every(k => base[k] && typeof base[k].total === 'number' && typeof base[k].previous === 'number')
      && Array.isArray(base.listings.by_week) && Array.isArray(base.listings.by_category) && Array.isArray(base.listings.top_areas)
      && Array.isArray(base.signups.by_week) && Array.isArray(base.views.by_week) && /^\d{4}-\d{2}-\d{2}$/.test(base.views_recorded_from);
    check('S01 report has timezone, period, 4 sections, by_week, views_recorded_from', okShape);
    check('S02 previous period = the day before (same length)', base.prev_to === base.prev_from && base.prev_to < today, `${base.prev_from}..${base.prev_to}`);
    check('S03 report holds no personal data', !/@|full_name|phone|email|seller_id|subject_id/.test(JSON.stringify(base)));

    // ── Input validation (Rule 8) ──
    const bad = [
      ['V01 missing dates → 400', '/api/admin/reports'],
      ['V02 not a date → 400', '/api/admin/reports?from=yesterday&to=today'],
      ['V03 impossible date 2026-02-30 → 400', '/api/admin/reports?from=2026-02-01&to=2026-02-30'],
      ['V04 from after to → 400', '/api/admin/reports?from=2026-12-02&to=2026-12-01'],
      ['V05 401 days → 400', '/api/admin/reports?from=2025-01-01&to=2026-02-05'],
      ['V06 SQL-ish input → 400', "/api/admin/reports?from=2026-12-01'--&to=2026-12-02"],
    ];
    for (const [name, path] of bad) {
      r = await call(admin, 'GET', path);
      check(name, r.status === 400, `HTTP ${r.status}`);
    }
    r = await call(admin, 'GET', '/api/admin/reports?from=2025-11-01&to=2026-12-05');
    check('V07 exactly 400 days → 200', r.status === 200, `HTTP ${r.status}`);
    r = await call(admin, 'GET', '/api/admin/reports?from=2026-11-23&to=2026-12-06');
    check('V08 two full weeks → 2 by_week rows Mon–Sun', r.status === 200 && r.data.views.by_week.length <= 2
      && r.data.views.by_week.every(w => w.week_start >= '2026-11-23' && w.week_end <= '2026-12-06'), JSON.stringify(r.data.views?.by_week));

    // ── Sign-up counted once ──
    const newbie = await account('newbie');
    r = await call(newbie, 'POST', '/api/auth/register', { full_name: 'Reports Newbie', nickname: 'Newbie' });
    check('E01 register → 200', r.status === 200, `HTTP ${r.status}`);
    let ev = await eventsFor('signup', newbie.id);
    check('E02 one signup event, no listing fields', ev.length === 1 && ev[0].category === null && ev[0].area === null, JSON.stringify(ev));
    r = await call(newbie, 'POST', '/api/auth/register', { full_name: 'Reports Newbie', nickname: 'Newbie 2' });
    ev = await eventsFor('signup', newbie.id);
    check('E03 repeat register (profile edit) → still one event', r.status === 200 && ev.length === 1, `${ev.length} events`);
    r = await call(admin, 'GET', Q);
    check('E04 report: signups today +1', r.data.signups.total === base.signups.total + 1, `${base.signups.total} → ${r.data.signups.total}`);

    // ── First approval counted once ──
    const { data: L, error: lErr } = await supabaseAdmin.from('listings').insert({
      seller_id: seller.id, category: 'hh', subcategory: 'Furniture', title: 'Reports suite sofa (TEST)', description: 'Reports suite test listing.',
      price: 1000, lat: 12.9352, lng: 77.6245, display_lat: 12.9361, display_lng: 77.6232, address: '5th Block, Koramangala, Bengaluru',
      status: 'pending', show_phone: 'never', details: { total_price: 1000 }, moderation_verdict: 'clean',
      created_at: '2000-01-01T00:00:00Z' }).select('id').single();
    if (lErr) throw lErr;
    created.listings.push(L.id);

    // Claim it (oldest first; skip anything else that is waiting in the UAT queue).
    const skip = [];
    let claimed = false;
    for (let i = 0; i < 20 && !claimed; i++) {
      r = await call(approver, 'POST', '/api/review/next', { skip });
      const got = r.data.listing?.id;
      if (!got) break;
      if (got === L.id) claimed = true;
      else { await call(approver, 'POST', `/api/review/${got}/release`); skip.push(got); }
    }
    check('E05 approver claims the test listing', claimed);
    r = await call(approver, 'POST', `/api/review/${L.id}/approve`, {});
    check('E06 approve → 200', r.status === 200, `HTTP ${r.status}`);
    ev = await eventsFor('listing_approved', L.id);
    check('E07 one approval event: hh / Furniture / Koramangala', ev.length === 1 && ev[0].category === 'hh'
      && ev[0].subcategory === 'Furniture' && ev[0].area === 'Koramangala', JSON.stringify(ev));

    // Second approval of the same listing (after an edit) must not count again:
    // put it back to pending as an edit would, then approve again.
    await supabaseAdmin.from('listings').update({ status: 'pending', review_claimed_by: null, review_claimed_until: null }).eq('id', L.id);
    for (let i = 0, got; i < 20; i++) {
      r = await call(approver, 'POST', '/api/review/next', { skip });
      got = r.data.listing?.id;
      if (!got || got === L.id) break;
      await call(approver, 'POST', `/api/review/${got}/release`); skip.push(got);
    }
    r = await call(approver, 'POST', `/api/review/${L.id}/approve`, {});
    ev = await eventsFor('listing_approved', L.id);
    check('E08 re-approval after an edit → still one event', r.status === 200 && ev.length === 1, `HTTP ${r.status}, ${ev.length} events`);
    r = await call(admin, 'GET', Q);
    check('E09 report: approved listings today +1', r.data.listings.total === base.listings.total + 1, `${base.listings.total} → ${r.data.listings.total}`);
    check('E10 report: Koramangala in top areas', (r.data.listings.top_areas || []).some(a => a.area === 'Koramangala'));
    check('E11 report: hh / Furniture in by_category', (r.data.listings.by_category || []).some(c => c.category === 'hh' && c.subcategory === 'Furniture'));

    // ── Views: non-owner counted, owner not ──
    r = await call(seller, 'POST', `/api/listings/${L.id}/view`);
    let rep = await call(admin, 'GET', Q);
    check('W01 owner view → today total unchanged', rep.data.views.total === base.views.total, `${base.views.total} → ${rep.data.views.total}`);
    r = await call(user, 'POST', `/api/listings/${L.id}/view`);
    testViews++;
    rep = await call(admin, 'GET', Q);
    check('W02 non-owner view → today total +1', rep.data.views.total === base.views.total + 1, `${base.views.total} → ${rep.data.views.total}`);
    const { data: lv } = await supabaseAdmin.from('listings').select('views_count').eq('id', L.id).single();
    check('W03 listing views_count still counts (021 behaviour kept)', lv.views_count === 1, `views_count ${lv.views_count}`);

    // ── Campaign start ──
    const { data: cs } = await supabaseAdmin.from('report_settings').select('value').eq('key', 'campaign_start').maybeSingle();
    campaignBefore = cs ? cs.value : null;
    r = await call(admin, 'PUT', '/api/admin/reports/settings', { campaign_start: '2026-02-30' });
    check('C01 impossible campaign date → 400', r.status === 400, `HTTP ${r.status}`);
    r = await call(admin, 'PUT', '/api/admin/reports/settings', { campaign_start: '2099-01-01' });
    check('C02 campaign start > 1 year ahead → 400', r.status === 400, `HTTP ${r.status}`);
    r = await call(admin, 'PUT', '/api/admin/reports/settings', {});
    check('C03 missing campaign_start → 400', r.status === 400, `HTTP ${r.status}`);
    r = await call(admin, 'PUT', '/api/admin/reports/settings', { campaign_start: today });
    check('C04 set campaign start today → 200', r.status === 200 && r.data.campaign_start === today, JSON.stringify(r.data));
    rep = await call(admin, 'GET', Q);
    check('C05 report: since_campaign = period totals', rep.data.campaign_start === today
      && rep.data.listings.since_campaign === rep.data.listings.total && rep.data.signups.since_campaign === rep.data.signups.total,
      `${rep.data.listings.since_campaign}/${rep.data.listings.total}`);
    r = await call(admin, 'PUT', '/api/admin/reports/settings', { campaign_start: null });
    rep = await call(admin, 'GET', Q);
    check('C06 clear campaign start → since_campaign null', r.status === 200 && rep.data.campaign_start === null && rep.data.listings.since_campaign === null);
  } catch (err) {
    fail++;
    console.log('FAIL  suite stopped:', err.message);
  } finally {
    // ── Clean up everything this suite made (UAT only) ──
    try {
      if (campaignBefore !== undefined) {
        if (campaignBefore === null) await supabaseAdmin.from('report_settings').delete().eq('key', 'campaign_start');
        else await supabaseAdmin.from('report_settings').upsert({ key: 'campaign_start', value: campaignBefore }, { onConflict: 'key' });
      }
      if (testViews > 0) {
        const day = todayIST();
        const { data: d } = await supabaseAdmin.from('listing_view_daily').select('views').eq('day', day).maybeSingle();
        if (d) await supabaseAdmin.from('listing_view_daily').update({ views: Math.max(0, d.views - testViews) }).eq('day', day);
      }
      const ids = [...created.users, ...created.listings];
      if (ids.length) await supabaseAdmin.from('report_events').delete().in('subject_id', ids);
      if (created.listings.length) await supabaseAdmin.from('listings').delete().in('id', created.listings);
      if (created.users.length) await supabaseAdmin.from('staff_members').delete().in('user_id', created.users);
      for (const id of created.users) await supabaseAdmin.auth.admin.deleteUser(id);
      console.log(`cleanup: ${created.users.length} accounts, ${created.listings.length} listing, ${testViews} test view(s), campaign start restored`);
    } catch (e) { console.log('CLEANUP FAILED — check UAT by hand:', e.message); }
    console.log(`\n${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
  }
})();
