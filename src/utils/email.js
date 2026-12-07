// ============================================================
// Email — thin wrapper around the Resend REST API
// No SDK dependency: Node 18+ (our Vercel runtime) has global fetch,
// and Resend's send call is a single POST — an SDK buys us nothing here.
// ============================================================
const RESEND_API_URL = 'https://api.resend.com/emails';
const FROM = `${process.env.EMAIL_FROM_NAME || 'MapIt'} <noreply@mapit.co.in>`;

// Brand header (2026-12-07): every email starts with the MapIt logo. A PNG on
// www, not the site's SVG — Gmail/Outlook block SVG — on a white background so
// it survives dark mode. Always the www URL: email apps fetch it from anywhere,
// and uat sits behind Vercel login (until this release is live the alt text
// "MapIt" shows instead). email-logo.png is 440×142 (sharp on 2× screens);
// shown at 170×55, same ratio — change both if the file changes.
const LOGO_URL = 'https://www.mapit.co.in/email-logo.png';
function withBrandHeader(html) {
  return `<div style="max-width:600px;font-family:Arial,Helvetica,sans-serif;color:#222;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border-bottom:3px solid #f06030;margin-bottom:16px;"><tr><td style="padding:6px 0 12px;background:#ffffff;">
    <a href="https://www.mapit.co.in"><img src="${LOGO_URL}" width="170" height="55" alt="MapIt" style="display:block;border:0;"></a>
  </td></tr></table>
  ${html}
</div>`;
}

// sendEmail() never throws for a missing key — callers use this in
// fire-and-forget paths where a misconfigured/unavailable email service
// must never break the feature (message send, listing post, etc).
async function sendEmail({ to, subject, html }) {
  if (!process.env.RESEND_API_KEY) {
    console.warn('RESEND_API_KEY not set — email skipped:', subject);
    return;
  }
  // Test accounts (UAT suites) use example.com, reserved by RFC 2606 — it can
  // never receive mail, and every bounce hurts our Resend sender reputation.
  if (/@example\.com$/i.test(String(to))) return;

  const res = await fetch(RESEND_API_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type':  'application/json',
    },
    body: JSON.stringify({ from: FROM, to, subject, html: withBrandHeader(html) }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Resend API error ${res.status}: ${body}`);
  }
}

// Escapes user-supplied text before it's interpolated into an HTML email body.
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

module.exports = { sendEmail, escapeHtml };
