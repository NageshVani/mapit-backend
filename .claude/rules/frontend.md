---
paths:
  - "public/**"
---
# Frontend (public/)
- The main page is only in public/: index.html (HTML only), css/app.css (all styles), js/*.js. MapIt_MVP_v1.html no longer exists.
- index.html loads 14 plain scripts IN ORDER: config → core → geo → auth → map → listings → chat → post → controls → pricefilter → gallery → account → back → main (init() stays last). admin-reports.js and admin-trends.js (10O Overview charts) are loaded by admin.html only.
- Functions stay global because of inline onclick=. Never use type="module" (hook blocks it).
- Code that runs while a file loads must not call anything from a later file.
- New feature → new js file, with its script tag in the right place in index.html.
- Changed a css/js file → bump its ?v= tag in index.html (the Stop hook checks this). admin-reports.js / admin-trends.js are the exception: bump their ?v= in admin.html.
- Adding a CDN, tile or API host → update the Helmet CSP directives in src/server.js too. CSP still allows 'unsafe-inline' because of the inline handlers.
- Photo limit: 5 per listing, 5 MB each. Keep the frontend check in step with multer.
- UI change: before and after screenshots at 100% zoom → docs/screenshots/<release>/, filenames noted in CONTEXT.md. Then offer Nagesh a localhost click-test.
