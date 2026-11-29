// ============================================================
// Price filter suite — GET /api/listings ?min_price / ?max_price (Release 10D, 2026-11-29)
// Run:  node -r dotenv/config src/server.js   (localhost:3001, .env = UAT), then
//       npm run uat:price                      (or PRICE_BASE=<preview url> for Vercel)
// UAT ONLY. Creates one throwaway @example.com seller + 5 active listings at a
// fixed rural test point, checks the filter (bounds, swap, validation, filter
// before pagination), then deletes everything it made. No PII or coordinates logged.
// Also checks /health/db answers 200 with db "ok".
// ============================================================
const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');

const BASE = process.env.PRICE_BASE || 'http://localhost:3001';
const VH = process.env.PRICE_BASE && process.env.VERCEL_AUTOMATION_BYPASS_SECRET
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
const check = (name, ok, info = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  — ' + info : ''}`); };

// Fixed rural test point (no real listings expected), all listings within ~200 m.
const PT = { lat: 13.6001, lng: 76.2001 };
const TOKEN = 'pricesuite' + crypto.randomBytes(3).toString('hex');   // unique word in every title
const PRICES = [0, 5000, 15000, 20000, 60000];

(async () => {
  try {
    // /health/db
    const h = await fetch(`${BASE}/health/db`, { headers: VH });
    const hb = await h.json().catch(() => ({}));
    check('/health/db answers 200 with db ok', h.status === 200 && hb.db === 'ok', `HTTP ${h.status} ${JSON.stringify(hb)}`);
    check('/health/db is not cacheable', /no-store/.test(h.headers.get('cache-control') || ''), h.headers.get('cache-control'));

    // Seller + listings
    const email = `price-${Date.now()}@example.com`, password = 'Pri!' + crypto.randomBytes(8).toString('hex');
    const { data: u, error: uErr } = await supabaseAdmin.auth.admin.createUser({ email, password, email_confirm: true });
    if (uErr) throw uErr;
    created.users.push(u.user.id);
    await supabaseAdmin.from('profiles').upsert({ id: u.user.id, full_name: 'Price Suite' });
    const { data: s, error: sErr } = await anon().auth.signInWithPassword({ email, password });
    if (sErr) throw sErr;
    const token = s.session.access_token;

    const rows = PRICES.map((price, i) => ({
      seller_id: u.user.id, category: 'hh', subcategory: 'Furniture',
      title: `${TOKEN} item ${i}`, description: 'Price filter suite test listing.',
      price, lat: PT.lat + i * 0.0003, lng: PT.lng, display_lat: PT.lat + i * 0.0003, display_lng: PT.lng,
      show_exact_location: true, address: 'Test point', status: 'active', show_phone: 'never',
      details: { total_price: price }, moderation_verdict: 'clean',
    }));
    const { data: L, error: lErr } = await supabaseAdmin.from('listings').insert(rows).select('id, price');
    if (lErr) throw lErr;
    created.listings.push(...L.map(l => l.id));

    const get = async (extra) => {
      const r = await fetch(`${BASE}/api/listings?lat=${PT.lat}&lng=${PT.lng}&radius=2000&q=${TOKEN}${extra}`,
        { headers: { ...VH, Authorization: `Bearer ${token}` } });
      const data = await r.json().catch(() => ({}));
      const prices = (data.listings || []).map(l => Number(l.price)).sort((a, b) => a - b);
      return { status: r.status, data, prices };
    };
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

    let r = await get('');
    check('no price filter → all 5', same(r.prices, PRICES), r.prices.join(','));
    r = await get('&min_price=10000');
    check('min only (10000) → 15000, 20000, 60000', same(r.prices, [15000, 20000, 60000]), r.prices.join(','));
    r = await get('&max_price=10000');
    check('max only, lowest band (10000) → includes price 0', same(r.prices, [0, 5000]), r.prices.join(','));
    r = await get('&min_price=10000&max_price=20000');
    check('band 10000–20000 is inclusive at both ends', same(r.prices, [15000, 20000]), r.prices.join(','));
    r = await get('&min_price=20000&max_price=35000');
    check('next band 20000–35000 also includes 20000', same(r.prices, [20000]), r.prices.join(','));
    r = await get('&min_price=20000&max_price=10000');
    check('min > max is swapped', same(r.prices, [15000, 20000]), r.prices.join(','));
    r = await get('&min_price=1');
    check('min 1 → price 0 ("on request") excluded', !r.prices.includes(0), r.prices.join(','));
    r = await get('&min_price=&max_price=');
    check('empty values are ignored', same(r.prices, PRICES), r.prices.join(','));
    r = await get('&min_price=10000&limit=1');
    check('filter runs before pagination (total 3, 1 returned)', r.data.total === 3 && r.prices.length === 1, `total ${r.data.total}, returned ${r.prices.length}`);

    for (const bad of ['-5', 'abc', '1e5', '0x10', '99999999999999', '5;drop']) {
      r = await get(`&min_price=${encodeURIComponent(bad)}`);
      check(`min_price=${bad} → 400`, r.status === 400, `HTTP ${r.status}`);
    }
    r = await get('&max_price=1&max_price=2');
    check('repeated max_price → 400', r.status === 400, `HTTP ${r.status}`);
  } catch (err) {
    fail++;
    console.log('FAIL  suite error —', err.message);
  } finally {
    if (created.listings.length) await supabaseAdmin.from('listings').delete().in('id', created.listings);
    for (const id of created.users) await supabaseAdmin.auth.admin.deleteUser(id);
    console.log(`\nCleanup: ${created.listings.length} listings, ${created.users.length} user removed.`);
    console.log(`Result: ${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
  }
})();
