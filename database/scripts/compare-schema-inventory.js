// Compare two schema inventories produced by session-9k-schema-inventory.sql
// (normally UAT vs production) and print a plain-words report.
//
// Usage:
//   npm run schema:compare                         newest UAT + prod export in the folder
//   npm run schema:compare -- --dir "<folder>"     same, another folder
//   npm run schema:compare -- <first.json> <second.json>
// Folder: --dir, else SCHEMA_JSON_DIR, else "../json files" next to the repo.
// Exit code: 0 = match (comment-only differences allowed), 1 = real differences,
// 2 = bad input. Schema metadata only: the inputs contain no user data.

const fs = require('fs');
const path = require('path');

// ---------- arguments ----------
const argv = process.argv.slice(2);
let dir = null;
const files = [];
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--dir') dir = argv[++i];
  else if (argv[i] === '--help' || argv[i] === '-h') {
    console.log('Usage: npm run schema:compare [-- --dir <folder>] [-- <first.json> <second.json>]');
    process.exit(0);
  } else files.push(argv[i]);
}
if (files.length !== 0 && files.length !== 2) {
  console.error('Give two files, or none (then the newest UAT and prod exports in the folder are used).');
  process.exit(2);
}

// ---------- loading ----------
// Accepts the bare inventory object, or the SQL Editor's export of the result
// row(s): [{"schema_inventory": {...}}], {"schema_inventory": "..."} (value as a
// JSON string), or any mix. Unwraps until it finds `tables`. Without this a
// wrapped file had no sections and compared as "empty = empty" (false match).
function unwrap(v) {
  for (let i = 0; i < 5; i++) {
    if (typeof v === 'string') { v = JSON.parse(v); continue; }
    if (Array.isArray(v)) { v = v[0]; continue; }
    if (v && typeof v === 'object' && !('tables' in v)) {
      const keys = Object.keys(v);
      if (keys.length === 1) { v = v[keys[0]]; continue; }
    }
    break;
  }
  return v;
}

// Returns { inv } or { error } in plain words.
function tryLoad(p) {
  let text;
  try { text = fs.readFileSync(p, 'utf8').replace(/^﻿/, ''); } catch (e) {
    return { error: `cannot read the file (${e.code || e.message}).` };
  }
  const t = text.trimStart();
  if (t.startsWith('|')) {
    return { error: 'this is a Markdown table ("Copy as Markdown"). In the SQL Editor copy the single result cell, or use "Copy as JSON".' };
  }
  let v;
  try { v = unwrap(JSON.parse(text)); } catch (e) {
    if (/after JSON/.test(e.message)) {
      return { error: 'two or more results are pasted one after the other. Keep only one export per file.' };
    }
    return { error: `not valid JSON (${e.message.slice(0, 80)}).` };
  }
  if (!v || typeof v !== 'object' || !Array.isArray(v.tables) || v.tables.length === 0) {
    return { error: 'no "tables" list found. Is this the output of session-9k-schema-inventory.sql?' };
  }
  return { inv: v };
}

function load(p) {
  const r = tryLoad(p);
  if (r.error) { console.error(`❌ ${path.basename(p)}: ${r.error}`); process.exit(2); }
  return r.inv;
}

const labelOf = (p, fallback) => {
  const b = path.basename(p).toLowerCase();
  if (/uat/.test(b)) return 'UAT';
  if (/prod/.test(b)) return 'prod';
  return fallback;
};

// Pick the newest UAT and newest prod export by the generated_at inside the
// file (names like "Run 2" / "R1" don't sort, and copying changes file dates).
function pickNewest(folder) {
  let names;
  try { names = fs.readdirSync(folder); } catch (e) {
    console.error(`❌ Folder not found: ${folder}\n   Use --dir "<folder>" or set SCHEMA_JSON_DIR.`);
    process.exit(2);
  }
  const best = {};
  const skipped = [];
  for (const n of names) {
    if (!/\.json$/i.test(n)) continue;
    const env = /uat/i.test(n) ? 'UAT' : /prod/i.test(n) ? 'prod' : null;
    if (!env) continue;
    const p = path.join(folder, n);
    const r = tryLoad(p);
    if (r.error) { skipped.push(`${n}: ${r.error}`); continue; }
    const at = Date.parse(r.inv.generated_at) || 0;
    if (!best[env] || at > best[env].at) best[env] = { p, at, inv: r.inv };
  }
  if (!best.UAT || !best.prod) {
    console.error(`❌ Need one UAT and one prod export in ${folder} (file names containing "uat" / "prod").`);
    process.exit(2);
  }
  return { best, skipped };
}

let first, second, firstName, secondName, firstLabel, secondLabel;
const notes = [];
if (files.length === 2) {
  [firstName, secondName] = files;
  first = load(firstName);
  second = load(secondName);
  firstLabel = labelOf(firstName, 'first');
  secondLabel = labelOf(secondName, 'second');
  if (firstLabel === secondLabel) { firstLabel = 'first'; secondLabel = 'second'; }
} else {
  const folder = dir || process.env.SCHEMA_JSON_DIR || path.resolve(__dirname, '..', '..', '..', 'json files');
  const { best, skipped } = pickNewest(folder);
  first = best.UAT.inv; firstName = best.UAT.p; firstLabel = 'UAT';
  second = best.prod.inv; secondName = best.prod.p; secondLabel = 'prod';
  // Old broken files in the folder are only mentioned, not fatal
  skipped.forEach((x) => notes.push(`Skipped ${x}`));
  const gapH = Math.abs(best.UAT.at - best.prod.at) / 36e5;
  if (gapH > 2) {
    notes.push(`⚠️  The two exports were taken ${gapH.toFixed(1)} hours apart: make sure no migration ran in between, or export both again.`);
  }
}

// ---------- comparing ----------
const sections = {
  extensions: { what: 'extension', key: (x) => x.name },
  tables: { what: 'table', key: (x) => x.table },
  columns: { what: 'column', key: (x) => `${x.table}.${x.column}` },
  constraints: { what: 'constraint', key: (x) => `${x.table}.${x.name}` },
  indexes: { what: 'index', key: (x) => `${x.table}.${x.name}` },
  policies: { what: 'RLS policy', key: (x) => `${x.schema ? x.schema + '.' : ''}${x.table}: "${x.name}"` },
  table_grants: { what: 'table grant', key: (x) => `${x.table} to ${x.role}` },
  functions: { what: 'function', key: (x) => `${x.name}(${x.args})` },
  triggers: { what: 'trigger', key: (x) => `${x.table}.${x.name}` },
  views: { what: 'view', key: (x) => x.name },
  enum_types: { what: 'enum type', key: (x) => x.name },
  storage_buckets: { what: 'storage bucket', key: (x) => x.id },
  realtime_tables: { what: 'realtime table', key: (x) => x },
};

// CRLF vs LF is never a real difference
const crlf = (v) => JSON.stringify(v, (k, val) => (typeof val === 'string' ? val.replace(/\r\n/g, '\n') : val));

// Remove SQL comments (-- to end of line, /* */) outside single-quoted strings,
// then trailing spaces and blank lines. Only used on function bodies: Postgres
// keeps those as typed, while views, policies and triggers come back in its own
// normalised form, so a difference there is always real.
function stripComments(sql) {
  let out = '';
  let inStr = false;
  for (let i = 0; i < sql.length; i++) {
    const c = sql[i];
    if (inStr) { out += c; if (c === "'") inStr = false; continue; }
    if (c === "'") { inStr = true; out += c; continue; }
    if (c === '-' && sql[i + 1] === '-') { while (i < sql.length && sql[i] !== '\n') i++; out += '\n'; continue; }
    if (c === '/' && sql[i + 1] === '*') { const end = sql.indexOf('*/', i + 2); i = end < 0 ? sql.length : end + 1; continue; }
    out += c;
  }
  return out.split('\n').map((l) => l.trimEnd()).filter((l) => l !== '').join('\n');
}
const noComments = (fn) => crlf({ ...fn, def: stripComments(String(fn.def || '').replace(/\r\n/g, '\n')) });

const short = (v) => {
  const s = typeof v === 'string' ? v : JSON.stringify(v);
  return s === undefined ? '(none)' : s.length > 120 ? s.slice(0, 117) + '...' : s;
};

// Which fields differ, in words; for long SQL, the lines only one side has
function describe(a, b) {
  const out = [];
  for (const f of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (crlf(a[f]) === crlf(b[f])) continue;
    if (typeof a[f] === 'string' && typeof b[f] === 'string' && (a[f].includes('\n') || b[f].includes('\n'))) {
      const la = a[f].replace(/\r\n/g, '\n').split('\n').map((l) => l.trim());
      const lb = b[f].replace(/\r\n/g, '\n').split('\n').map((l) => l.trim());
      const onlyA = la.filter((l) => l && !lb.includes(l)).slice(0, 4);
      const onlyB = lb.filter((l) => l && !la.includes(l)).slice(0, 4);
      out.push(`${f} differs:`);
      onlyA.forEach((l) => out.push(`    only on ${firstLabel}:  ${short(l)}`));
      onlyB.forEach((l) => out.push(`    only on ${secondLabel}: ${short(l)}`));
    } else {
      out.push(`${f}: ${firstLabel} ${short(a[f])} · ${secondLabel} ${short(b[f])}`);
    }
  }
  return out;
}

const onlyFirst = [], onlySecond = [], changed = [], commentOnly = [];
for (const [section, { what, key }] of Object.entries(sections)) {
  const toMap = (arr) => new Map((arr || []).map((x) => [key(x), x]));
  const a = toMap(first[section]);
  const b = toMap(second[section]);
  for (const [k, v] of a) {
    if (!b.has(k)) { onlyFirst.push({ section, what, k, table: v && v.table }); continue; }
    const w = b.get(k);
    if (crlf(v) === crlf(w)) continue;
    if (section === 'functions' && noComments(v) === noComments(w)) { commentOnly.push(`${what} ${k}`); continue; }
    changed.push({ name: `${what} ${k}`, lines: describe(v, w) });
  }
  for (const [k, w] of b) if (!a.has(k)) onlySecond.push({ section, what, k, table: w && w.table });
}
if (first.server_version !== second.server_version) {
  notes.push(`Postgres version: ${firstLabel} ${first.server_version} · ${secondLabel} ${second.server_version} (Supabase upgrades this, not a migration difference).`);
}

// ---------- report ----------
const when = (inv) => (inv.generated_at ? String(inv.generated_at).slice(0, 16).replace('T', ' ') + ' UTC' : 'no time');
console.log('Schema compare');
console.log(`  ${firstLabel.padEnd(6)} ${path.basename(firstName)} (exported ${when(first)})`);
console.log(`  ${secondLabel.padEnd(6)} ${path.basename(secondName)} (exported ${when(second)})`);
const counts = (inv) => Object.keys(sections).filter((s) => Array.isArray(inv[s])).map((s) => `${inv[s].length} ${s}`).join(', ');
console.log(`  ${firstLabel}: ${counts(first)}`);
console.log(`  ${secondLabel}: ${counts(second)}`);

const list = (title, items) => {
  if (!items.length) return;
  console.log(`\n${title} (${items.length}):`);
  items.forEach((x) => console.log(`  - ${x}`));
};
// A table missing on one side brings all its columns, constraints, indexes...:
// show it as one line with counts instead of dozens of lines.
function fold(items) {
  const tables = new Set(items.filter((x) => x.section === 'tables').map((x) => x.k));
  const extra = {};
  const out = [];
  for (const x of items) {
    if (x.section !== 'tables' && tables.has(x.table)) {
      (extra[x.table] = extra[x.table] || {})[x.section] = (extra[x.table][x.section] || 0) + 1;
    } else out.push(x);
  }
  return out.map((x) => {
    if (x.section !== 'tables' || !extra[x.k]) return `${x.what} ${x.k}`;
    const parts = Object.entries(extra[x.k]).map(([sec, n]) => `${n} ${sec.replace('_', ' ')}`);
    return `table ${x.k} (with its ${parts.join(', ')})`;
  });
}
const foldedFirst = fold(onlyFirst);
const foldedSecond = fold(onlySecond);
list(`Only on ${firstLabel}`, foldedFirst);
list(`Only on ${secondLabel}`, foldedSecond);
if (changed.length) {
  console.log(`\nDifferent on the two (${changed.length}):`);
  for (const c of changed) {
    console.log(`  - ${c.name}`);
    c.lines.forEach((l) => console.log(`      ${l}`));
  }
}
list('Comment-only differences in function code (ignored)', commentOnly);
list('Notes', notes);

const real = foldedFirst.length + foldedSecond.length + changed.length;
console.log('');
console.log(real === 0
  ? `✅ MATCH: ${firstLabel} and ${secondLabel} have the same schema${commentOnly.length ? ' (apart from comments)' : ''}.`
  : `❌ NO MATCH: ${real} real difference(s).`);
process.exit(real === 0 ? 0 : 1);
