#!/usr/bin/env node
/*
 * context-trim — move old entries out of CONTEXT.md into an archive, word for word.
 *
 *   node scripts/maintenance/context-trim.js                 dry run: report only, writes nothing
 *   node scripts/maintenance/context-trim.js --apply         write CONTEXT.md + archive files
 *   options: --days 30 (history window) --today YYYY-MM-DD --report <file> (full list of moves)
 *
 * Rules (agreed by Nagesh 2026-12-08 / 2026-12-09):
 *   - Nothing is deleted or summarised. Every line ends up in CONTEXT.md, docs/context-archive/YYYY-MM.md
 *     or docs/technical/decisions.md; the script refuses to write if a single line would go missing.
 *   - Snapshot sections keep only the latest: Overview keeps one "Last updated" line; Current Goal and
 *     Next Steps keep the newest block (plus 🔔 standing reminders); In Progress keeps open rows only.
 *   - History sections (Completed, Key Files, Decisions) keep the last --days days. Older decisions go to
 *     docs/technical/decisions.md, everything else to the monthly archive.
 *   - Open Issues and Important Context are not touched (Open Issues is trimmed by hand after review).
 *   - Old one-off sections (Migration Note, "UAT Status — Session NN") are archived whole.
 * An entry without a date takes the date of the nearest dated entry above it (sections are newest-first).
 */
'use strict';
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; };
const ROOT = path.resolve(opt('--root', path.join(__dirname, '..', '..'))); // --root <copy> to preview an apply safely
const APPLY = args.includes('--apply');
const DAYS = Number(opt('--days', 30));
const TODAY = opt('--today', new Date().toLocaleDateString('en-CA')); // local date, YYYY-MM-DD
const REPORT = opt('--report', null);

const ctxName = ['CONTEXT.md', 'Context.md'].find(f => fs.readdirSync(ROOT).includes(f));
if (!ctxName) { console.error('CONTEXT.md not found in ' + ROOT); process.exit(2); }
const CTX = path.join(ROOT, ctxName);
const ARCHIVE_DIR = path.join(ROOT, 'docs', 'context-archive');
const DECISIONS = path.join(ROOT, 'docs', 'technical', 'decisions.md');

const cutDate = new Date(TODAY + 'T00:00:00Z'); cutDate.setUTCDate(cutDate.getUTCDate() - DAYS);
const CUTOFF = cutDate.toISOString().slice(0, 10);

const raw = fs.readFileSync(CTX, 'utf8');
const NL = raw.includes('\r\n') ? '\r\n' : '\n';
const lines = raw.split(/\r?\n/);
const DATE_RE = /20\d\d-\d\d-\d\d/;
const firstDate = s => (s.match(DATE_RE) || [null])[0];
const isStructure = l => l.trim() === '' || /^(```\w*|---)\s*$/.test(l);

// ---------- split into preamble + sections ----------
const sections = []; let pre = [];
for (const l of lines) {
  if (l.startsWith('## ')) sections.push({ heading: l, body: [] });
  else if (sections.length) sections[sections.length - 1].body.push(l);
  else pre.push(l);
}

const kind = h =>
  /Project Overview/.test(h) ? 'overview' :
  /Current Goal|Next Steps/.test(h) ? 'snapshot' :
  /In Progress/.test(h) ? 'progress' :
  /Completed|Key Files/.test(h) ? 'history' :
  /Decisions Made/.test(h) ? 'decisions' :
  /Migration Note|^## UAT Status/.test(h) ? 'whole' : 'keep';

// Entries: a structure line stands alone; an entry starts at a non-indented content line
// (block mode: only at a "**" line) and runs until the next entry start.
function entries(body, blockMode, tableHeads = false) {
  const out = []; let cur = null;
  for (const l of body) {
    if (/^(```\w*|---)\s*$/.test(l)) { cur = null; out.push({ lines: [l], structure: true }); continue; }
    const starts = blockMode ? /^\*\*/.test(l)
      : l.trim() !== '' && !/^\s/.test(l) && !/^\d+\.\s/.test(l);
    if (starts || !cur) { cur = { lines: [l], structure: !starts && l.trim() === '' }; out.push(cur); }
    else cur.lines.push(l);
  }
  // a table header ("| A | B |" + "|---|") travels with the row below it, so moved rows keep their header
  if (tableHeads) for (let i = out.length - 2; i >= 0; i--) {
    const a = out[i], b = out[i + 1];
    if (!a.structure && !b.structure && a.lines.length === 1 && /^\|\s*:?-{3,}/.test(b.lines[0]) && out[i + 2] && !out[i + 2].structure) {
      out[i + 2].lines.unshift(a.lines[0], ...b.lines); out.splice(i, 2);
    }
  }
  // date: first date on the first line, else anywhere in the entry, else inherited from above
  let last = null;
  for (const e of out) {
    if (e.structure) continue;
    const d = firstDate(e.lines[0]) || firstDate(e.lines.join(' '));
    e.inherited = !d; e.date = d || last; if (d) last = d;
  }
  return out;
}

const live = [...pre];
const moved = [];          // { section, date, lines, dest: 'archive'|'decisions' }
const flags = [];          // things for Nagesh to glance at
const stats = [];
const bytes = ls => ls.reduce((n, l) => n + Buffer.byteLength(l, 'utf8') + 1, 0);

for (const s of sections) {
  const k = kind(s.heading);
  const keep = [], move = [];
  const mv = (e, dest = 'archive') => move.push({ section: s.heading, date: e.date, lines: e.lines, dest, inherited: e.inherited });

  if (k === 'keep') keep.push(...s.body);
  else if (k === 'whole') mv({ lines: [s.heading, ...s.body], date: firstDate(s.body.join(' ')) });
  else if (k === 'overview') {
    for (const e of entries(s.body, false)) {
      if (!e.structure && /^- \*\*Last updated \(previous\):\*\*/.test(e.lines[0])) mv(e);
      else keep.push(...e.lines);
    }
  } else if (k === 'snapshot') {
    let seenFirst = false;
    for (const e of entries(s.body, true)) {
      if (e.structure || !/^\*\*/.test(e.lines[0])) { keep.push(...e.lines); continue; } // section head text
      const standing = /STANDING/.test(e.lines[0]);
      if (!seenFirst) { seenFirst = true; keep.push(...e.lines); }
      else if (standing) { keep.push(...e.lines); flags.push(`kept standing block: ${s.heading.slice(3)}: ${e.lines[0].slice(0, 90)}`); }
      else mv(e);
    }
  } else if (k === 'progress') {
    const seen = new Set();
    for (const e of entries(s.body, false)) {
      const row = e.lines[0];
      if (e.structure || !row.startsWith('|') || /^\|\s*-+/.test(row) || /^\| Task \|/.test(row)) { keep.push(...e.lines); continue; }
      const cells = row.split('|').map(c => c.trim());
      const task = cells[1].replace(/\*/g, '').toLowerCase(); const status = cells[2] || '';
      const done = /^(✅|~~)|SUPERSEDED|^DONE/i.test(status) && !/⏳/.test(status);
      const parked = /⏸|🔜/.test(status);           // on hold / next: stays whatever its age
      if (seen.has(task)) mv(e);
      else if (done) { seen.add(task); mv(e); }
      else if (e.date && e.date < CUTOFF && !parked) {
        seen.add(task); mv(e);
        flags.push(`moved stale open row (${e.date}) — still wanted? then it belongs in backlog.md: ${row.slice(0, 90)}`);
      } else { seen.add(task); keep.push(...e.lines); }
    }
  } else { // history / decisions
    for (const e of entries(s.body, false, true)) {
      if (e.structure || !e.date || e.date >= CUTOFF) keep.push(...e.lines);
      else mv(e, k === 'decisions' ? 'decisions' : 'archive');
    }
  }
  // drop fences left empty and runs of blank lines in the kept text (structure only, never content)
  const tidy = []; let inFence = false, openAt = -1;
  for (const l of keep) {
    if (/^```/.test(l.trim())) {
      if (!inFence) { inFence = true; openAt = tidy.length; tidy.push(l); continue; }
      inFence = false;
      if (tidy.slice(openAt + 1).every(x => x.trim() === '')) { tidy.length = openAt; continue; } // empty fence pair
      tidy.push(l); continue;
    }
    if (l.trim() === '' && tidy.length && tidy[tidy.length - 1].trim() === '') continue;
    tidy.push(l);
  }
  if (k !== 'whole') live.push(s.heading, ...tidy);
  moved.push(...move);
  const mb = move.reduce((n, m) => n + bytes(m.lines), 0);
  stats.push({ heading: s.heading, keptKB: bytes(tidy) / 1024, movedKB: mb / 1024, moved: move.length,
    inherited: move.filter(m => m.inherited).length });
}

// ---------- no-loss check: every content line of the original is in live or moved, same count ----------
const count = (arr, m = new Map()) => { for (const l of arr) if (!isStructure(l)) m.set(l, (m.get(l) || 0) + 1); return m; };
const orig = count(lines);
const after = count(live); for (const m of moved) count(m.lines, after);
const lost = [], extra = [];
for (const [l, n] of orig) if ((after.get(l) || 0) < n) lost.push(l);
for (const [l, n] of after) if ((orig.get(l) || 0) < n) extra.push(l);
if (lost.length || extra.length) {
  console.error(`NO-LOSS CHECK FAILED: ${lost.length} lines missing, ${extra.length} lines extra. Nothing written.`);
  lost.slice(0, 5).forEach(l => console.error('  missing: ' + l.slice(0, 120)));
  extra.slice(0, 5).forEach(l => console.error('  extra:   ' + l.slice(0, 120)));
  process.exit(1);
}

// ---------- build outputs ----------
const monthOf = d => (d ? d.slice(0, 7) : 'undated');
const byMonth = new Map();
for (const m of moved.filter(m => m.dest === 'archive')) {
  const key = monthOf(m.date);
  if (!byMonth.has(key)) byMonth.set(key, new Map());
  const secs = byMonth.get(key);
  if (!secs.has(m.section)) secs.set(m.section, []);
  secs.get(m.section).push(...m.lines);
}
const decisions = moved.filter(m => m.dest === 'decisions');

const banner = `<!-- moved by scripts/maintenance/context-trim.js on ${TODAY} -->`;
const archiveText = (month, secs, exists) => {
  const head = exists ? [] : [`# CONTEXT.md archive — ${month}`, '',
    'Entries moved word for word from CONTEXT.md (newest first within each section). Nothing here is current;',
    'check CONTEXT.md and docs/technical/decisions.md first.', ''];
  const body = [banner, ''];
  for (const [sec, ls] of secs) body.push(...(ls[0] === sec ? [] : [sec]), ...ls, ''); // whole sections carry their own heading
  return head.concat(body).join(NL);
};

const DEC_MARK = '<!-- decisions:start (newest first; context-trim inserts below this line) -->';
const decBlock = () => {
  const out = [banner];
  let month = null;
  for (const d of decisions) {
    const m = monthOf(d.date);
    if (m !== month) { out.push('', `## ${m}`); month = m; }
    out.push(...d.lines);
  }
  return out;
};

const pointer = `> **Older entries:** docs/context-archive/ (one file per month) · older decisions: docs/technical/decisions.md · trimmed ${TODAY} by scripts/maintenance/context-trim.js (window ${DAYS} days, cut-off ${CUTOFF}).`;
let liveOut = live.slice();
const pIdx = liveOut.findIndex(l => l.startsWith('> **Older entries:**'));
if (pIdx >= 0) liveOut[pIdx] = pointer;
else { const at = liveOut.findIndex(l => l.startsWith('## ')); liveOut.splice(at, 0, pointer, ''); }

// ---------- report ----------
const fmt = n => n.toFixed(0).padStart(5);
console.log(`context-trim ${APPLY ? 'APPLY' : 'DRY RUN'} — ${ctxName}, today ${TODAY}, window ${DAYS} days → cut-off ${CUTOFF}`);
console.log(`before: ${(Buffer.byteLength(raw) / 1024).toFixed(0)} KB, ${lines.length} lines`);
console.log('  kept KB  moved KB  entries (date inherited)  section');
for (const s of stats) console.log(`  ${fmt(s.keptKB)}   ${fmt(s.movedKB)}    ${String(s.moved).padStart(4)} (${s.inherited})  ${s.heading.slice(3)}`);
const liveText = liveOut.join(NL);
console.log(`after:  ${(Buffer.byteLength(liveText) / 1024).toFixed(0)} KB, ${liveOut.length} lines`);
console.log('archive files: ' + [...byMonth.keys()].sort().map(m => `${m}.md`).join(', '));
console.log(`decisions.md: +${decisions.length} decisions`);
console.log('no-loss check: PASS (every content line is kept or moved, same count)');
if (flags.length) { console.log('\nPlease glance at:'); flags.forEach(f => console.log('  - ' + f)); }

if (REPORT) {
  const rep = [`# context-trim ${APPLY ? 'apply' : 'dry run'} ${TODAY} (cut-off ${CUTOFF})`, ''];
  for (const m of moved) rep.push(`${m.date || 'undated'}${m.inherited ? '*' : ' '} → ${m.dest === 'decisions' ? 'decisions.md' : monthOf(m.date) + '.md'} | ${m.section.slice(3)} | ${m.lines[0].slice(0, 140)}`);
  rep.push('', '* = no date of its own; took the date of the entry above it');
  fs.writeFileSync(REPORT, rep.join('\n'));
  console.log(`\nfull list of moves: ${REPORT}`);
}

if (!APPLY) { console.log('\nDry run: nothing written. Re-run with --apply after Nagesh agrees.'); process.exit(0); }

// ---------- write ----------
fs.mkdirSync(ARCHIVE_DIR, { recursive: true });
for (const [month, secs] of byMonth) {
  const f = path.join(ARCHIVE_DIR, `${month}.md`);
  const exists = fs.existsSync(f);
  const text = archiveText(month, secs, exists);
  if (exists) fs.appendFileSync(f, NL + text + NL); else fs.writeFileSync(f, text + NL);
}
if (decisions.length) {
  if (!fs.existsSync(DECISIONS)) {
    fs.writeFileSync(DECISIONS, ['# MapIt decisions register', '',
      `Decisions older than the CONTEXT.md window (${DAYS} days), moved word for word by context-trim. Recent decisions are in CONTEXT.md → Decisions Made.`,
      '', DEC_MARK, ''].join(NL));
  }
  const cur = fs.readFileSync(DECISIONS, 'utf8');
  const at = cur.indexOf(DEC_MARK);
  if (at < 0) { console.error('decisions.md has no start marker; not written.'); process.exit(1); }
  const cut = at + DEC_MARK.length;
  fs.writeFileSync(DECISIONS, cur.slice(0, cut) + NL + decBlock().join(NL) + NL + cur.slice(cut));
}
fs.writeFileSync(CTX, liveText);

// verify what is on disk: every moved line must be in the archive/decisions files now
const disk = count(fs.readdirSync(ARCHIVE_DIR).flatMap(f => fs.readFileSync(path.join(ARCHIVE_DIR, f), 'utf8').split(/\r?\n/)));
if (fs.existsSync(DECISIONS)) count(fs.readFileSync(DECISIONS, 'utf8').split(/\r?\n/), disk);
count(fs.readFileSync(CTX, 'utf8').split(/\r?\n/), disk);
const missing = [...orig].filter(([l, n]) => (disk.get(l) || 0) < n);
console.log(missing.length ? `ON-DISK CHECK FAILED: ${missing.length} lines not found. Restore with git checkout.` : 'on-disk check: PASS');
process.exit(missing.length ? 1 : 0);
