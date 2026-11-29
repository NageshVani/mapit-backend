// ============================================================
// Auth Middleware
// Verifies the Supabase JWT sent in the Authorization header.
// Attaches req.user and req.supabaseClient to the request.
// ============================================================
const { createClient } = require('@supabase/supabase-js');
const { supabaseAdmin } = require('../config/supabase');

async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        error: 'Missing or invalid authorization header. Format: Bearer <token>',
      });
    }

    const token = authHeader.split(' ')[1];

    // Create a Supabase client scoped to this user's token
    const userClient = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_ANON_KEY,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
        global: {
          headers: { Authorization: `Bearer ${token}` },
        },
      }
    );

    // Verify the token by fetching the user
    const { data: { user }, error } = await userClient.auth.getUser(token);

    if (error || !user) {
      return res.status(401).json({ error: 'Invalid or expired session. Please log in again.' });
    }

    // Suspension check — real-time, not just at login: an already-signed-in
    // suspended user is rejected on their very next request, not just kept
    // out of future sign-ins. Fail-open on a missing profile row — a brand
    // new user's row doesn't exist yet at the moment POST /api/auth/register
    // (itself requireAuth-gated) runs.
    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('suspended')
      .eq('id', user.id)
      .maybeSingle();
    if (profile?.suspended) {
      return res.status(403).json({
        error: 'Your account has been suspended. Contact MapIt support if you believe this is a mistake.',
        suspended: true,
      });
    }

    // Attach to request for use in route handlers
    req.user          = user;
    req.supabaseClient = userClient;

    next();
  } catch (err) {
    console.error('Auth middleware error:', err.message);
    res.status(500).json({ error: 'Authentication check failed.' });
  }
}

// ── Staff roles (Release 10H, 2026-11-29) ────────────────────
// Who is an admin or an approver lives in public.staff_members (migrations
// 019 + 023), not in code: admin = role 'admin' AND status 'active'.
// Admins are managed by SQL only (database/scripts/10h-seed-admins.sql).
// Read on every request (one primary-key lookup), so a revoke applies on
// that person's next request. The row is cached on req, so a route that
// checks twice still reads once. staff_members is server-only (RLS, no
// client grants) — no browser can make itself an admin.

// Returns { role, status, display_name } or null. Must run after requireAuth.
async function staffFor(req) {
  if (req._staff !== undefined) return req._staff;
  if (!req.user?.id) return (req._staff = null);
  const { data, error } = await supabaseAdmin
    .from('staff_members')
    .select('role, status, display_name')
    .eq('user_id', req.user.id)
    .maybeSingle();
  if (error) throw error;
  return (req._staff = data || null);
}

async function isActiveAdmin(req) {
  const staff = await staffFor(req);
  return staff?.role === 'admin' && staff?.status === 'active';
}

async function requireAdmin(req, res, next) {
  try {
    if (!(await isActiveAdmin(req))) {
      return res.status(403).json({ error: 'Admin access required.' });
    }
    next();
  } catch (err) {
    console.error('Admin check error:', err.message);
    res.status(500).json({ error: 'Admin check failed.' });
  }
}

// Reviewer gate (Session 9L, /review page) — must run AFTER requireAuth.
// Active admins and active approvers may review.
// Attaches req.reviewer = { role: 'admin' | 'approver', userId }.
async function requireReviewer(req, res, next) {
  try {
    const staff = await staffFor(req);
    if (staff?.status !== 'active') {
      return res.status(403).json({ error: 'Reviewer access required.', access: staff?.status || 'none' });
    }
    req.reviewer = { role: staff.role === 'admin' ? 'admin' : 'approver', userId: req.user.id };
    next();
  } catch (err) {
    console.error('Reviewer check error:', err.message);
    res.status(500).json({ error: 'Reviewer check failed.' });
  }
}

module.exports = { requireAuth, requireAdmin, requireReviewer, isActiveAdmin, staffFor };
