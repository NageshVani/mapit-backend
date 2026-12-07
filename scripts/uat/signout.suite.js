// ============================================================
// Sign-out suite — Release 10K, S1 (2026-12-04)
// Run:  node -r dotenv/config src/server.js   (localhost:3001, .env = UAT), then
//       npm run uat:signout                    (or SIGNOUT_BASE=<preview url> for Vercel)
// UAT ONLY. Checks that POST /api/auth/logout really ends the session on
// Supabase (beta B2: before 10K the saved refresh token kept working), that
// it only ends THIS device's session (scope 'local'), that an expired access
// token can still be revoked with the refresh token, and that a token renewal
// (POST /api/auth/refresh) works, and (B3, needs migrations 025 + 026) that sign-up
// with an already-registered email answers 409 — including older accounts
// without a Terms date (026). Creates one throwaway @example.com account
// and deletes it at the end. No PII logged.
// ============================================================
const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');

const BASE = process.env.SIGNOUT_BASE || 'http://localhost:3001';
const VH = process.env.SIGNOUT_BASE && process.env.VERCEL_AUTOMATION_BYPASS_SECRET
  ? { 'x-vercel-protection-bypass': process.env.VERCEL_AUTOMATION_BYPASS_SECRET } : {};
const UAT_REF = 'xesekrkxbtybbxpsvxuz';
if (!(process.env.SUPABASE_URL || '').includes(UAT_REF)) {
  console.error('STOP: .env is not the UAT project — this suite only runs against UAT.');
  process.exit(1);
}
const supabaseAdmin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const anon = () => createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

let pass = 0, fail = 0, userId = null;
const check = (name, ok, info = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  — ' + info : ''}`); };

async function call(method, path, { token, body } = {}) {
  const r = await fetch(BASE + path, {
    method,
    headers: { ...VH, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, data: await r.json().catch(() => ({})) };
}

(async () => {
  try {
    const email = `signout10k-${Date.now()}@example.com`, password = 'Sgn!' + crypto.randomBytes(8).toString('hex');
    const { data: u, error } = await supabaseAdmin.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) throw error;
    userId = u.user.id;
    await supabaseAdmin.from('profiles').upsert({ id: userId, full_name: 'Suite Signout' });
    const signIn = async () => {
      const { data, error: e } = await anon().auth.signInWithPassword({ email, password });
      if (e) throw e;
      return data.session;
    };

    // 1. Renewal works (the page now renews tokens before the 1-hour expiry)
    let a = await signIn();
    let r = await call('POST', '/api/auth/refresh', { body: { refresh_token: a.refresh_token } });
    check('refresh → 200 with a new session', r.status === 200 && !!r.data.session?.access_token, `HTTP ${r.status}`);
    a = { ...a, ...r.data.session };
    r = await call('GET', '/api/auth/me', { token: a.access_token });
    check('renewed access token works on /me', r.status === 200, `HTTP ${r.status}`);

    // 2. A second device (session B) of the same user
    const b = await signIn();

    // 3. Sign out on device A with its access token
    r = await call('POST', '/api/auth/logout', { token: a.access_token, body: { refresh_token: a.refresh_token } });
    check('logout → 200', r.status === 200 && r.data.success === true, `HTTP ${r.status}`);
    r = await call('POST', '/api/auth/refresh', { body: { refresh_token: a.refresh_token } });
    check('device A refresh token is dead after sign-out (B2 fix)', r.status === 401, `HTTP ${r.status}`);
    r = await call('GET', '/api/auth/me', { token: a.access_token });
    check('device A access token refused after sign-out', r.status === 401, `HTTP ${r.status}`);

    // 4. Device B is untouched (scope 'local')
    r = await call('GET', '/api/auth/me', { token: b.access_token });
    check('device B still signed in (only this device signed out)', r.status === 200, `HTTP ${r.status}`);

    // 5. Revoke with only a refresh token (picker ✕ on an account whose access token expired)
    r = await call('POST', '/api/auth/logout', { token: 'expired.or.garbage', body: { refresh_token: b.refresh_token } });
    check('logout with bad access token + refresh token → 200', r.status === 200, `HTTP ${r.status}`);
    r = await call('GET', '/api/auth/me', { token: b.access_token });
    check('device B session ended via its refresh token', r.status === 401, `HTTP ${r.status}`);

    // 6. Nothing to revoke still answers 200 (signing out must never fail)
    r = await call('POST', '/api/auth/logout', {});
    check('logout with nothing → 200', r.status === 200, `HTTP ${r.status}`);
    r = await call('POST', '/api/auth/logout', { body: { refresh_token: 'x'.repeat(600) } });
    check('logout with oversized refresh token → 200, ignored', r.status === 200, `HTTP ${r.status}`);

    // 7. B3 (needs migration 025 on UAT): sign-up with an email that already
    //    has a finished account → 409 + code, and NO code email is sent.
    //    (The "new email" path is not called here: it would email @example.com.)
    // Abandoned sign-up = what the handle_new_user() trigger leaves: placeholder
    // name, no nickname, no Terms date.
    await supabaseAdmin.from('profiles').update({ full_name: 'MapIt User', nickname: null, agreed_tos_at: null }).eq('id', userId);
    let rr = await supabaseAdmin.rpc('email_registered', { p_email: email });
    check('025: abandoned sign-up (no Terms yet) is NOT registered', !rr.error && rr.data === false, rr.error?.message || `→ ${rr.data}`);
    // A Google name but still no nickname = also unfinished (026)
    await supabaseAdmin.from('profiles').update({ full_name: 'Suite Google Name' }).eq('id', userId);
    rr = await supabaseAdmin.rpc('email_registered', { p_email: email });
    check('026: name but no nickname (unfinished) is NOT registered', !rr.error && rr.data === false, rr.error?.message || `→ ${rr.data}`);
    // 026: an early-prototype account — finished (name + nickname) but no Terms date
    await supabaseAdmin.from('profiles').update({ full_name: 'Suite Older', nickname: 'Older' }).eq('id', userId);
    rr = await supabaseAdmin.rpc('email_registered', { p_email: email });
    check('026: older finished account (no Terms date) IS registered', !rr.error && rr.data === true, rr.error?.message || `→ ${rr.data}`);
    // 025 rule still works on its own: Terms date set, nickname placeholder
    await supabaseAdmin.from('profiles').update({ nickname: 'MapIt User', agreed_tos_at: new Date().toISOString() }).eq('id', userId);
    rr = await supabaseAdmin.rpc('email_registered', { p_email: '  ' + email.toUpperCase() + ' ' });
    check('025: finished account IS registered (case/space-insensitive)', !rr.error && rr.data === true, rr.error?.message || `→ ${rr.data}`);
    r = await call('POST', '/api/auth/signup', { body: { email: email.toUpperCase(), password: 'Another!Pass9' } });
    check('B3: /signup with a registered email → 409 email_registered', r.status === 409 && r.data.code === 'email_registered', `HTTP ${r.status} ${r.data.code || ''}`);
    check('B3: message says "already registered"', /already registered/i.test(r.data.error || ''));
    const anonCall = await fetch(`${process.env.SUPABASE_URL}/rest/v1/rpc/email_registered`, {
      method: 'POST',
      headers: { apikey: process.env.SUPABASE_ANON_KEY, Authorization: `Bearer ${process.env.SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_email: email }),
    });
    check('025: browser (anon key) cannot call email_registered', anonCall.status === 401 || anonCall.status === 403 || anonCall.status === 404, `HTTP ${anonCall.status}`);
  } catch (e) {
    check('suite ran without crashing', false, e.message);
  } finally {
    if (userId) {
      await supabaseAdmin.from('profiles').delete().eq('id', userId);
      const { error } = await supabaseAdmin.auth.admin.deleteUser(userId);
      check('cleanup: throwaway account deleted', !error, error?.message || '');
    }
    console.log(`\n${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
  }
})();
