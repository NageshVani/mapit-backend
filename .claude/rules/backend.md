---
paths:
  - "src/**"
---
# Backend (src/)
- Never log user PII (phone, email, names). The hook asks before console.* calls that mention them.
- Validate all input server-side, even if the client validates too.
- Every route that touches user data needs an RLS policy.
- SUPABASE_SERVICE_ROLE_KEY is server-only. Never in public/ (hook blocks it).
- CORS allowlist: mapit.co.in, www.mapit.co.in, uat.mapit.co.in, plus localhost via APP_URL in dev only. Never * (hook blocks it).
- Helmet CSP is ON with an explicit allowlist in src/server.js. A new CDN, tile or API host needs a CSP update.
- Uploaded photos: EXIF/GPS is stripped server-side with sharp. Never bypass it. Limits: 5 photos (multer), MAX_PHOTO_SIZE 5 MB.
- Invite codes are off (REQUIRE_INVITE_CODE=false). The invite_codes table is archived; don't delete it.
- New environment variable → add it to .env.example straight away (the Stop hook checks this).
- Keep the API mobile-friendly, and don't hard-code India-only assumptions.
- Before auth-adjacent code, check the Architecture Guide (docs/technical/architecture.md) §7 (Security) and §9.2 (Out-of-Scope).
