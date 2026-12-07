// Stop: before Claude finishes, check cache-busting, .env.example and CONTEXT.md against the working tree.
// Exit 2 sends the message back to Claude so it fixes the gap. stop_hook_active prevents loops.
const fs = require('fs');
const path = require('path');
const { readInput, projectDir, git } = require('./_lib');

const input = readInput();
if (input.stop_hook_active) process.exit(0);
const root = projectDir(input);
if (!git('rev-parse --is-inside-work-tree', root)) process.exit(0);

const changed = git('status --porcelain -uall', root).split('\n').filter(Boolean).map((l) => ({
  untracked: l.startsWith('??'), file: l.slice(3).replace(/^.* -> /, '').replace(/"/g, ''),
}));
if (!changed.length) process.exit(0);
const msgs = [];

// 1. Changed css/js → its ?v= must change in index.html; new js → needs a script tag.
const assets = changed.filter((c) => /^public\/(css|js)\/[^/]+\.(css|js)$/.test(c.file));
if (assets.length) {
  // admin-reports.js is loaded by admin.html, everything else by index.html.
  const HOST = { 'admin-reports.js': 'public/admin.html' };
  for (const a of assets) {
    const base = path.posix.basename(a.file);
    const host = HOST[base] || 'public/index.html';
    const hostDiff = git(`diff HEAD -- ${host}`, root);
    let hostText = '';
    try { hostText = fs.readFileSync(path.join(root, host), 'utf8'); } catch {}
    if (a.untracked && !hostText.includes(base)) msgs.push(`New file ${a.file} has no <script>/<link> tag in ${host}.`);
    else if (!hostDiff.split('\n').some((l) => l.startsWith('+') && l.includes(base) && l.includes('?v='))) {
      msgs.push(`${a.file} changed but its ?v= tag in ${host} was not bumped.`);
    }
  }
}

// 2. New process.env.X in src/ → must be in .env.example.
let example = '';
try { example = fs.readFileSync(path.join(root, '.env.example'), 'utf8'); } catch {}
const srcFiles = changed.filter((c) => /^src\/.*\.(c|m)?js$/.test(c.file));
const added = new Set();
for (const c of srcFiles) {
  let body = '';
  if (c.untracked) { try { body = fs.readFileSync(path.join(root, c.file), 'utf8'); } catch {} }
  else body = git(`diff HEAD -U0 -- "${c.file}"`, root).split('\n').filter((l) => l.startsWith('+')).join('\n');
  for (const m of body.matchAll(/process\.env\.([A-Z][A-Z0-9_]+)|process\.env\[['"]([A-Z][A-Z0-9_]+)['"]\]/g)) added.add(m[1] || m[2]);
}
const missing = [...added].filter((v) => !['NODE_ENV', 'VERCEL', 'VERCEL_ENV', 'PORT'].includes(v) && !new RegExp(`^\\s*#?\\s*${v}\\s*=`, 'm').test(example));
if (missing.length) msgs.push(`New environment variable(s) not in .env.example: ${missing.join(', ')}.`);

// 3. Migration added/changed → CONTEXT.md must record it.
const migChanged = changed.some((c) => c.file.startsWith('database/migrations/'));
const ctxChanged = changed.some((c) => /^context\.md$/i.test(c.file));
if (migChanged && !ctxChanged) msgs.push('A migration changed but CONTEXT.md does not record the DB change yet.');

if (msgs.length) {
  process.stderr.write('MapIt checks before finishing:\n- ' + msgs.join('\n- ') + '\nFix these, or tell Nagesh why they should stay as they are.\n');
  process.exit(2);
}
process.exit(0);
