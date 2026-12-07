// PreToolUse (Edit|Write|MultiEdit): secrets in frontend, type="module", CORS *, admin emails,
// PII logging, history migrations, expand-then-contract, unsafe SQL in files.
const fs = require('fs');
const path = require('path');
const { readInput, projectDir, rel, deny, ask, unsafeSql } = require('./_lib');

const input = readInput();
const ti = input.tool_input || {};
const root = projectDir(input);
const file = rel(ti.file_path, root);
const text = [ti.content, ti.new_string, ...(Array.isArray(ti.edits) ? ti.edits.map((e) => e.new_string) : [])]
  .filter((s) => typeof s === 'string').join('\n');

// base64 fragments of "service_role" at the three byte offsets (catches pasted service-role JWTs)
const SERVICE_ROLE_B64 = /c2VydmljZV9yb2xl|NlcnZpY2Vfcm9sZ|zZXJ2aWNlX3JvbGU/;

if (file.startsWith('public/')) {
  if (/SUPABASE_SERVICE_ROLE_KEY|service_role/i.test(text) || SERVICE_ROLE_B64.test(text)) {
    deny('Rule 8: the Supabase service-role key must NEVER appear in frontend code.');
  }
  if (/\.html?$/.test(file) && /type\s*=\s*["']?module["']?/i.test(text)) {
    deny('Frontend rule: never use type="module". It breaks every inline onclick=; keep scripts plain and global.');
  }
}

if (/^(src|public)\//.test(file) && /\bADMIN_EMAILS\b/.test(text)) {
  deny('Rule 9: admins live in staff_members (SQL only). Never put admin emails back in code.');
}

if (file.startsWith('src/')) {
  if (/origin\s*:\s*['"`]\*['"`]|Access-Control-Allow-Origin['"`]?\s*,\s*['"`]\*/.test(text)) {
    deny('Rule 8: CORS must never be *. Allowlist: mapit.co.in, www.mapit.co.in, uat.mapit.co.in, localhost via APP_URL (dev).');
  }
  // Look at the VALUES a console.* call prints, not its message text: "email failed" in a
  // string is fine, user.email or ${phone} is not. Quoted text is removed, except the
  // ${...} parts of template literals, which are values.
  const PII = /\b(phone|email|full_?name|first_?name|last_?name|mobile)\b/i;
  for (const m of text.matchAll(/console\.(log|info|warn|error|debug)\(([^)]*)\)/g)) {
    const values = m[2]
      .replace(/`(?:[^`\\]|\\.)*`/g, (t) => (t.match(/\$\{[^}]*\}/g) || []).join(' '))
      .replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"/g, '');
    if (PII.test(values)) {
      ask('Rule 8: this log statement may print user PII (phone, email, name). Confirm it logs only IDs or redacted values.');
    }
  }
}

const mig = file.match(/^database\/migrations\/(\d{3})[-_]/);
if (mig) {
  const n = Number(mig[1]);
  if (n >= 1 && n <= 17) deny('Rule 10: migrations 001–017 are history only. Do not edit them.');
  if (n === 0) ask('000-baseline.sql builds every new empty DB. Confirm this baseline change with Nagesh.');
  const exists = fs.existsSync(path.join(root, file));
  if (!exists) {
    let max = 0;
    try {
      for (const f of fs.readdirSync(path.join(root, 'database/migrations'))) {
        const m = f.match(/^(\d{3})/); if (m) max = Math.max(max, Number(m[1]));
      }
    } catch {}
    if (max && n !== max + 1) ask(`Migration number ${mig[1]}: the next free number looks like ${String(max + 1).padStart(3, '0')}.`);
  }
  if (/\bdrop\s+(column|table)\b|\brename\s+(column|to)\b/i.test(text)) {
    ask('Expand-then-contract: dropping or renaming must ship in a LATER release than the code that stops using it. Confirm that is the case.');
  }
}

if (/\.sql$/i.test(file)) {
  const bad = unsafeSql(text);
  if (bad) deny(`Rule 10: DELETE/UPDATE without a WHERE clause: "${bad.trim().slice(0, 100)}"`);
}

process.exit(0);
