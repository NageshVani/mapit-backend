// ============================================================
// MapIt Backend — Main Server
// ============================================================
// Polyfill for Node.js < 18 without built-in fetch API
if (!globalThis.fetch) {
  const nodeFetch = require('node-fetch');
  globalThis.fetch = nodeFetch;
  globalThis.Headers = nodeFetch.Headers;
  globalThis.Request = nodeFetch.Request;
  globalThis.Response = nodeFetch.Response;
}

// WebSocket polyfill for Node.js < 22
if (!globalThis.WebSocket) {
  try {
    globalThis.WebSocket = require('ws');
  } catch (e) {
    // ws not installed, will fail later if needed
  }
}

require('dotenv').config();
const Sentry = require('@sentry/node');

// Sentry must init before the rest of the app so it can instrument everything
// that follows. Without SENTRY_DSN (e.g. local dev) the SDK no-ops silently —
// same fail-open pattern as the other optional integrations in this app.
Sentry.init({
  dsn: process.env.SENTRY_DSN,
  // VERCEL_ENV tells prod ('production') from uat ('preview'); NODE_ENV is
  // 'production' on both (vercel.json), which made uat errors look like prod ones.
  environment: process.env.VERCEL_ENV || process.env.NODE_ENV || 'development',
  sendDefaultPii: false, // Rule 8: never send PII (emails, phone numbers, cookies) to a third party
});

const path        = require('path');
const express     = require('express');
const cors        = require('cors');
const helmet      = require('helmet');
const morgan      = require('morgan');
const compression = require('compression');
const rateLimit   = require('express-rate-limit');

const authRoutes         = require('./routes/auth');
const listingRoutes      = require('./routes/listings');
const pinRoutes          = require('./routes/pins');
const messageRoutes      = require('./routes/messages');
const conversationRoutes = require('./routes/conversations');
const userRoutes         = require('./routes/users');
const uploadRoutes       = require('./routes/uploads');
const grievanceRoutes    = require('./routes/grievances');
const adminRoutes        = require('./routes/admin');
const reportRoutes       = require('./routes/reports');
const reviewRoutes       = require('./routes/review');
const { errorHandler } = require('./middleware/errorHandler');
const { LISTING_EXPIRY_ENABLED } = require('./config/listingRules');
const { closeReasonsForPage } = require('./config/closeReasons');

const app  = express();
const PORT = process.env.PORT || 3001;

// ── Security & logging ───────────────────────────────────────
// CSP allowlist built from an audit of MapIt_MVP_v1.html's actual external
// resources (Leaflet CDN, Supabase JS CDN, Google Fonts, CartoDB tiles,
// Nominatim/Photon geocoding, Supabase Realtime for chat). script-src and
// style-src keep 'unsafe-inline' as a deliberate, documented gap — the
// frontend has 118 inline onclick= handlers and 168 inline style=
// attributes; removing them for a nonce-based CSP is a separate, larger
// refactor (tracked in CONTEXT.md), not part of this pass. Every other
// directive is a real allowlist, not a wildcard.
const supabaseHost = process.env.SUPABASE_URL ? new URL(process.env.SUPABASE_URL).host : '';
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc:  ["'self'"],
      scriptSrc:   ["'self'", "'unsafe-inline'", 'https://cdnjs.cloudflare.com', 'https://cdn.jsdelivr.net'],
      // Helmet defaults script-src-attr to 'none', which governs inline onclick=
      // handlers *separately* from script-src as of CSP3 — without this override,
      // every one of the app's 118 onclick= handlers would silently stop firing.
      scriptSrcAttr: ["'unsafe-inline'"],
      styleSrc:    ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://cdnjs.cloudflare.com'],
      fontSrc:     ["'self'", 'data:', 'https://fonts.gstatic.com', 'https://cdnjs.cloudflare.com'],
      // cdnjs.cloudflare.com: Leaflet's default marker icon (home-location
      // and post-listing pickers use L.marker() with no custom icon, unlike
      // the emoji divIcons the main map's listing pins use) — missed in the
      // original Session 7 CSP audit since it only showed up as a broken
      // image, not a console error.
      // api.mapbox.com (added 2026-08-29): Session 9D basemap switch away
      // from CARTO's raster tiles, which are now a deprecated legacy product
      // with degraded residential-street labels. cartocdn.com kept alongside
      // it (cartoTileUrl() is still defined in the frontend, unused, as a
      // one-line rollback path if the Mapbox switch needs to be undone).
      imgSrc:      ["'self'", 'data:', 'blob:', 'https://*.basemaps.cartocdn.com', 'https://api.mapbox.com', 'https://cdnjs.cloudflare.com', ...(supabaseHost ? [`https://${supabaseHost}`] : [])],
      connectSrc:  ["'self'", 'https://api.mapit.co.in', 'https://nominatim.openstreetmap.org', 'https://photon.komoot.io', ...(supabaseHost ? [`https://${supabaseHost}`, `wss://${supabaseHost}`] : [])],
      objectSrc:   ["'none'"],
      baseUri:     ["'self'"],
      frameAncestors: ["'none'"],
      formAction:  ["'self'"],
    },
  },
}));
// gzips text responses (HTML/CSS/JS/JSON) — Lighthouse flagged 169KB of
// potential savings with this off. Default filter/threshold; images and
// already-compressed assets are skipped automatically.
app.use(compression());
app.use(morgan('dev'));

// ── Keep non-production hosts out of search engines ──────────
// Vercel adds X-Robots-Tag: noindex only on *.vercel.app URLs, not on custom
// domains — uat.mapit.co.in (UAT dummy listings) would otherwise be indexable.
// Allowlist by host, so production can never be noindexed by a missing env var.
const INDEXABLE_HOSTS = ['www.mapit.co.in', 'mapit.co.in'];
app.use((req, res, next) => {
  if (!INDEXABLE_HOSTS.includes(req.hostname)) res.setHeader('X-Robots-Tag', 'noindex');
  next();
});

// ── CORS ─────────────────────────────────────────────────────
// Allow requests from the frontend (update APP_URL in .env)
const allowedOrigins = [
  'https://mapit.co.in',
  'https://www.mapit.co.in',
  'https://uat.mapit.co.in',
  // dev: add APP_URL env var (e.g. http://localhost:3001) locally only — never committed
  ...(process.env.APP_URL ? [process.env.APP_URL] : []),
];
app.use(cors({
  origin: (origin, cb) => {
    // allow server-to-server calls (no origin) and listed origins
    if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
    // allow all Vercel preview deployments — case-insensitive to handle uppercase in deployment hash URLs
    if (/^https:\/\/mapit-backend(-[a-zA-Z0-9-]+)?\.vercel\.app$/i.test(origin)) return cb(null, true);
    const corsErr = new Error('Not allowed by CORS'); corsErr.statusCode = 403; cb(corsErr);
  },
  credentials: true,
}));

// ── Body parsing ─────────────────────────────────────────────
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Trust Vercel's proxy so rate limiters use the real client IP from X-Forwarded-For,
// not the shared Vercel edge IP (which would bucket all users together).
app.set('trust proxy', 1);

// ── API rate limiter ─────────────────────────────────────────
// Max 1000 API requests per 15 minutes per real client IP. Was 200 on every
// path (pages and images too — on Vercel all of it goes through this app):
// one normal session uses ~90, so 2–3 people sharing one IP (home Wi-Fi,
// office, Jio/Airtel CGNAT) got "Too many requests" (pre-listing audit,
// 2026-10-24). Login/OTP keep their own strict limiters (routes/auth.js).
// The store is per serverless instance — a rough flood guard, not exact.
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please try again in 15 minutes.' },
});
app.use('/api/', limiter);

// ── Health check ─────────────────────────────────────────────
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    app: 'MapIt Backend',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
  });
});

// ── Database health check (Release 10D, 2026-11-29) ──────────
// /health above only proves the server runs. /health/db also proves the
// database answers, so the uptime monitor (Better Stack) turns red on a
// Supabase outage, a paused project or a wrong key.
//   - one tiny HEAD read (no rows come back), 5 s time limit: the Supabase
//     client has no timeout of its own, so a hung DB would hang the check.
//     Not 3 s: the first query on a cold server took >3 s on localhost
//     (2026-11-29), and Vercel cold starts would raise false alarms
//   - result reused per server instance (30 s if ok, 5 s if down): /health is
//     outside the /api/ rate limiter, so repeated hits must not each reach the
//     DB, while a one-off timeout is re-checked quickly
//   - answers only ok/down — never the error text (Rule 8)
const { supabaseAdmin } = require('./config/supabase');
const DB_HEALTH_TIMEOUT_MS = 5000;
const DB_HEALTH_CACHE_OK_MS   = 30000;
const DB_HEALTH_CACHE_DOWN_MS = 5000;
let dbHealth = { ok: false, at: 0, pending: null };

async function probeDatabase() {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), DB_HEALTH_TIMEOUT_MS);
  try {
    const { error } = await supabaseAdmin
      .from('listings').select('id', { head: true }).limit(1).abortSignal(ctrl.signal);
    if (error) console.error('[health/db] database check failed:', error.code || error.message);
    return !error;
  } catch (err) {
    console.error('[health/db] database check failed:', err.name === 'AbortError' ? 'timeout' : err.message);
    return false;
  } finally {
    clearTimeout(timer);
  }
}

app.get('/health/db', async (req, res) => {
  const keepFor = dbHealth.ok ? DB_HEALTH_CACHE_OK_MS : DB_HEALTH_CACHE_DOWN_MS;
  if (Date.now() - dbHealth.at > keepFor) {
    // concurrent requests share one probe instead of starting several
    dbHealth.pending = dbHealth.pending || probeDatabase().then(ok => {
      dbHealth = { ok, at: Date.now(), pending: null };
    });
    await dbHealth.pending;
  }
  res.set('Cache-Control', 'no-store');
  res.status(dbHealth.ok ? 200 : 503).json({
    status: dbHealth.ok ? 'ok' : 'degraded',
    db: dbHealth.ok ? 'ok' : 'down',
    checked_at: new Date(dbHealth.at).toISOString(),
  });
});

// ── Public runtime config ────────────────────────────────────
// Frontend needs the Supabase URL + anon key to open a Realtime connection
// for live chat. The anon key is meant to be public (RLS is the real
// boundary) — never expose SUPABASE_SERVICE_ROLE_KEY here.
// cartoApiKey (added 2026-08-29): CARTO started requiring a key on its free
// basemap tiles — also a public-by-design key (embedded in browser tile
// requests), same trust model as the Supabase anon key above, not a secret.
// mapboxToken (added 2026-08-29, Session 9D): the active basemap provider as
// of this change — a Mapbox *public* access token (pk.*), also meant to be
// embedded client-side (same trust model), never a secret token (sk.*).
app.get('/api/config', (req, res) => {
  res.json({
    supabaseUrl:      process.env.SUPABASE_URL,
    supabaseAnonKey:  process.env.SUPABASE_ANON_KEY,
    cartoApiKey:      process.env.CARTO_API_KEY || '',
    mapboxToken:      process.env.MAPBOX_ACCESS_TOKEN || '',
    listingExpiry:    LISTING_EXPIRY_ENABLED,
    // Release 10C: pickable close reasons { sold, deleted, admin } — one list
    // (src/config/closeReasons.js) for the dropdowns and the server check.
    closeReasons:     closeReasonsForPage(),
    // 'production' | 'preview' (uat + branch previews) | 'local' — drives the
    // UAT / LOCAL TEST watermark (public/env-badge.js). Not a secret.
    environment:      process.env.VERCEL_ENV || 'local',
  });
});

// ── Routes ───────────────────────────────────────────────────
app.use('/api/auth',          authRoutes);
app.use('/api/listings',      listingRoutes);
app.use('/api/pins',          pinRoutes);
app.use('/api/messages',      messageRoutes);
app.use('/api/conversations', conversationRoutes);
app.use('/api/users',         userRoutes);
app.use('/api/uploads',       uploadRoutes);
app.use('/api/grievances',    grievanceRoutes);
app.use('/api/admin/reports', reportRoutes);   // Release 10J marketing reports
app.use('/api/admin',         adminRoutes);
app.use('/api/review',        reviewRoutes);   // Session 9L review queue

// ── Admin dashboard (clean URL) ─────────────────────────────────
// Client-side check inside admin.html is just a friendly front door —
// every admin API route is independently gated by requireAdmin.
app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/admin.html'));
});

// ── Review queue for approvers (Session 9L) — same idea: /api/review is
// gated by requireReviewer / requireAdmin, the page is only the front door.
app.get('/review', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/review.html'));
});

// ── Legal pages ──────────────────────────────────────────────
// Terms and Privacy are one combined document (docs/legal/terms-privacy-draft2.html,
// finalized v1.0, approved by Arun 2026-07-21) — Part I is Terms, Part II is
// Privacy. /privacy redirects to the same file's Privacy anchor (#p1) rather
// than duplicating the document, so there's only one file to keep in sync.
// The app links only to /terms (one page, Arun 2026-10-24); keep /privacy —
// the Google OAuth consent screen and WhatsApp/MSG91 profiles may point to it.
app.get('/terms', (req, res) => {
  res.sendFile(path.join(__dirname, '../docs/legal/terms-privacy-draft2.html'));
});
app.get('/privacy', (req, res) => {
  res.redirect('/terms#p1');
});

// ── Frontend static files ─────────────────────────────────────
// Serves public/index.html at mapit.co.in (API routes above take priority)
app.use(express.static(path.join(__dirname, '../public')));

// ── 404 handler ──────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ error: `Route ${req.method} ${req.path} not found` });
});

// ── Error handler ────────────────────────────────────────────
// Sentry's handler reports the error upstream, then re-throws to our own
// handler below so the JSON response shape to clients is unchanged.
Sentry.setupExpressErrorHandler(app);
app.use(errorHandler);

// ── Start server (local dev only — Vercel uses module.exports) ─
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`\nMapIt backend running on http://localhost:${PORT}`);
    console.log(`Health check: http://localhost:${PORT}/health`);
    console.log(`Environment: ${process.env.NODE_ENV || 'development'}\n`);
  });
}

module.exports = app;
