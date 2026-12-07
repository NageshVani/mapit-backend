# Supabase auth emails: MapIt logo header (2026-12-07, brand-logo release)

Manual dashboard step for Nagesh. **UAT first** (`xesekrkxbtybbxpsvxuz`), send yourself a test, **then production**
(`jneoxwumccmjwaojfazh`). Check the project picker at the top left before saving.

**When:** production only AFTER the brand-logo release is live on www, because the header loads
`https://www.mapit.co.in/email-logo.png`. Before that, the image is missing and email apps show the alt text "MapIt".

## Where
Supabase dashboard → Authentication → **Emails** → Templates. Do this for each template MapIt uses:

| Template | Used by MapIt for | What it must keep |
|---|---|---|
| **Confirm signup** | Create Account (6-digit code) | `{{ .Token }}` |
| **Magic Link** | "Use email OTP" sign-in, and Create Account for an existing email (6-digit code) | `{{ .Token }}` |
| **Reset Password** | "Forgot password? Send reset link" | `{{ .ConfirmationURL }}` |

## What to do
1. Open the template's **Source** (HTML) view.
2. **Copy the current body into a text file first** (your rollback).
3. Paste the block below at the **very top**, above everything that is already there.
4. Change nothing else: the `{{ … }}` variables, wording and links stay exactly as they are.
5. Save, then trigger the email on uat (Create Account / Use email OTP / Forgot password) and check:
   logo at the top, orange line under it, the code or link still works.

```html
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;max-width:600px;border-bottom:3px solid #f06030;margin-bottom:16px;">
  <tr><td style="padding:6px 0 12px;background:#ffffff;">
    <a href="https://www.mapit.co.in"><img src="https://www.mapit.co.in/email-logo.png" width="170" height="55" alt="MapIt" style="display:block;border:0;"></a>
  </td></tr>
</table>
```

## Rollback
Paste the saved original body back and save. Nothing else depends on the header.

## Note
Our own emails (buyer interested, listing approved / not approved, new listing for review) get the same header
from code: `withBrandHeader()` in `src/utils/email.js`.
