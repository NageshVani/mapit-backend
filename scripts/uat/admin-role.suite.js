// ============================================================
// Admin role suite — Release 10H (2026-11-29)
// Run:  node -r dotenv/config src/server.js   (localhost:3001, .env = UAT), then
//       npm run uat:admin                      (or ADMIN_BASE=<preview url> for Vercel)
// UAT ONLY. Needs migration 023 on UAT. Creates three throwaway @example.com
// accounts (normal user, approver, test admin — staff_members rows written
// with the service role, exactly like 10h-seed-admins.sql does), checks who
// may do what, revokes the test admin and checks it is refused on the very
// next request, then deletes everything it made. No PII logged.
// ============================================================
const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');

const BASE = process.env.ADMIN_BASE || 'http://localhost:3001';
const VH = process.env.ADMIN_BASE && process.env.VERCEL_AUTOMATION_BYPASS_SECRET
  ? { 'x-vercel-protection-bypass': process.env.VERCEL_AUTOMATION_BYPASS_SECRET } : {};
const UAT_REF = 'xesekrkxbtybbxpsvxuz';
if (!(process.env.SUPABASE_URL || '').includes(UAT_REF)) {
  console.error('STOP: .env is not the UAT project — this suite only runs against UAT.');
  process.exit(1);
}
const supabaseAdmin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const anon = () => createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, { auth: { persistSession: false } });

let pass = 0, fail = 0;
const created = [];
const check = (name, ok, info = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  — ' + info : ''}`); };

async function account(label) {
  const email = `admin10h-${label}-${Date.now()}@example.com`, password = 'Adm!' + crypto.randomBytes(8).toString('hex');
  const { data: u, error } = await supabaseAdmin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  created.push(u.user.id);
  await supabaseAdmin.from('profiles').upsert({ id: u.user.id, full_name: `Suite ${label}` });
  const { data: s, error: sErr } = await anon().auth.signInWithPassword({ email, password });
  if (sErr) throw sErr;
  return { id: u.user.id, token: s.session.access_token };
}
async function call(who, method, path, body) {
  const r = await fetch(BASE + path, {
    method, headers: { ...VH, Authorization: `Bearer ${who.token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, data: await r.json().catch(() => ({})) };
}
const staff = (user_id, role, status, display_name) =>
  supabaseAdmin.from('staff_members').upsert({ user_id, role, status, display_name }, { onConflict: 'user_id' }).then(r => { if (r.error) throw r.error; });

(async () => {
  try {
    const user = await account('user');
    const approver = await account('approver');
    const admin = await account('admin');
    await staff(approver.id, 'approver', 'active', 'Suite Approver');
    await staff(admin.id, 'admin', 'active', 'Suite Admin');

    // Normal user
    let r = await call(user, 'GET', '/api/admin/overview');
    check('normal user → /api/admin/overview 403', r.status === 403, `HTTP ${r.status}`);
    r = await call(user, 'GET', '/api/auth/me');
    check('normal user → is_admin false', r.status === 200 && r.data.is_admin === false, `is_admin ${r.data.is_admin}`);
    r = await call(user, 'GET', '/api/review/me');
    check('normal user → review access none', r.data.access === 'none', r.data.access);

    // Approver
    r = await call(approver, 'GET', '/api/admin/overview');
    check('approver → /api/admin/overview 403', r.status === 403, `HTTP ${r.status}`);
    r = await call(approver, 'GET', '/api/review/team');
    check('approver → /api/review/team 403', r.status === 403, `HTTP ${r.status}`);
    r = await call(approver, 'GET', '/api/review/me');
    check('approver → review access active', r.data.access === 'active', r.data.access);
    r = await call(approver, 'GET', '/api/auth/me');
    check('approver → is_admin false', r.data.is_admin === false, `is_admin ${r.data.is_admin}`);

    // Active admin
    r = await call(admin, 'GET', '/api/admin/overview');
    check('admin → /api/admin/overview 200', r.status === 200, `HTTP ${r.status}`);
    r = await call(admin, 'GET', '/api/auth/me');
    check('admin → is_admin true', r.data.is_admin === true, `is_admin ${r.data.is_admin}`);
    r = await call(admin, 'GET', '/api/review/me');
    check('admin → review access admin', r.data.access === 'admin', r.data.access);
    r = await call(admin, 'GET', '/api/review/team');
    const me = (r.data.team || []).find(m => m.user_id === admin.id);
    check('admin → team list shows own row as role admin', r.status === 200 && me?.role === 'admin', `HTTP ${r.status}, role ${me?.role}`);
    r = await call(admin, 'POST', `/api/review/team/${admin.id}`, { status: 'revoked' });
    check('team page cannot change an admin row (400)', r.status === 400, `HTTP ${r.status}`);
    r = await call(admin, 'POST', `/api/review/team/${approver.id}`, { status: 'revoked' });
    check('admin can still revoke an approver', r.status === 200 && r.data.member?.status === 'revoked', `HTTP ${r.status}`);
    r = await call(approver, 'GET', '/api/review/me');
    check('revoked approver → access revoked', r.data.access === 'revoked', r.data.access);

    // Removed Transfer route
    r = await call(admin, 'GET', '/api/admin/handover/listings');
    check('Transfer route removed (404)', r.status === 404, `HTTP ${r.status}`);

    // Revoke the admin by SQL (service role) → refused on the NEXT request
    await staff(admin.id, 'admin', 'revoked', 'Suite Admin');
    r = await call(admin, 'GET', '/api/admin/overview');
    check('revoked admin → /api/admin/overview 403 on next request', r.status === 403, `HTTP ${r.status}`);
    r = await call(admin, 'GET', '/api/auth/me');
    check('revoked admin → is_admin false', r.data.is_admin === false, `is_admin ${r.data.is_admin}`);
    r = await call(admin, 'GET', '/api/review/me');
    check('revoked admin → review access revoked', r.data.access === 'revoked', r.data.access);

    // Database rule: only approver/admin roles exist (migration 023)
    const { error: badRole } = await supabaseAdmin.from('staff_members').update({ role: 'superadmin' }).eq('user_id', admin.id);
    check('database refuses an unknown role', !!badRole, badRole ? 'refused' : 'ACCEPTED');
  } catch (err) {
    fail++;
    console.log('FAIL  suite error —', err.message);
  } finally {
    for (const id of created) await supabaseAdmin.auth.admin.deleteUser(id);   // staff rows cascade
    console.log(`\nCleanup: ${created.length} throwaway accounts removed (staff rows cascade).`);
    console.log(`Result: ${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
  }
})();
