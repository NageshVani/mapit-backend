---
paths:
  - "src/middleware/auth.js"
  - "src/routes/admin.js"
  - "src/routes/review.js"
  - "src/routes/reports.js"
  - "public/admin.html"
  - "public/review.html"
  - "public/js/admin-reports.js"
  - "public/js/gallery.js"
  - "database/scripts/10h-*"
  - "scripts/uat/admin-role.suite.js"
---
# Admin role (Release 10H, don't change without flagging)
- An admin is a `staff_members` row with role 'admin' and status 'active' (migration 023).
- Checked server-side on every request by isActiveAdmin in src/middleware/auth.js (requireAdmin / requireReviewer). Routes in listings.js, users.js, grievances.js, uploads.js and server.js use it too — a new admin route uses the same middleware, never its own check. The page asks /api/auth/me for is_admin (gallery.js).
- Admins are managed by SQL only (database/scripts/10h-seed-admins.sql). Emails are typed in the SQL Editor and never committed.
- Never put admin emails back in code (hook blocks ADMIN_EMAILS).
- Regression: `npm run uat:admin` (revoking takes effect on the next request).
