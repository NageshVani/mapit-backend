// PreToolUse (Bash|PowerShell): git flow, conventional commits, production DB, unsafe SQL, uat:9c rate limit.
const fs = require('fs');
const path = require('path');
const { readInput, projectDir, git, deny, ask, unsafeSql } = require('./_lib');

const input = readInput();
const cmd = String((input.tool_input && input.tool_input.command) || '');
const root = projectDir(input);
const cwd = input.cwd || root;
const PROD_REF = 'jneoxwumccmjwaojfazh';

const branch = () => git('rev-parse --abbrev-ref HEAD', cwd);

// Message text (commit messages, PR titles/bodies, heredoc bodies) is prose, not commands:
// strip it before the branch, production-DB and SQL checks so words like "delete from"
// or the prod ref inside a message don't trigger them. The commit-message check below
// still reads the original command.
const stripped = cmd
  .replace(/<<-?\s*['"]?(\w+)['"]?\s*\n[\s\S]*?\n\s*\1\b/g, '<<MSG')
  .replace(/(-m|--message|--body|--title|-b|-t)(\s+|=)("(?:[^"\\]|\\.)*"|'[^']*')/g, '$1$2""');
const segments = stripped.split(/&&|\|\||;|\n/).map((s) => s.trim()).filter(Boolean);

// --- Rule 6: branch discipline -------------------------------------------
// Follow the branch through a chained command ("git checkout main && git merge uat"),
// not only the branch the shell is on before the command runs.
let cur = null;
for (const seg of segments) {
  const sw = seg.match(/^git\s+(checkout|switch)\s+(.*)$/);
  if (sw) {
    const args = sw[2].split(/\s+/).filter(Boolean);
    if (args.includes('--')) continue; // "git checkout -- file" restores a file, no branch change
    const nb = args.findIndex((a) => /^-(b|B|c|C)$/.test(a));
    const target = nb >= 0 ? args[nb + 1] : args.find((a) => !a.startsWith('-'));
    if (target) cur = target;
    continue;
  }
  const onBranch = cur !== null ? cur : branch();
  if (/^git\s+push\b/.test(seg)) {
    if (/(\s|:|\/)main(\s|$)/.test(seg) || (onBranch === 'main' && !/^git\s+push\s+(-\S+\s+)*\S+\s+\S+/.test(seg))) {
      deny('Rule 6: never push to main. Push your branch and open a PR (uat → main, or hotfix branch → main). Only Nagesh or Arun merge into main.');
    }
    if (/\s(--force|-f)(\s|$)|--force-with-lease/.test(seg)) {
      ask('Force push rewrites shared history. Confirm with Nagesh first.');
    }
  }
  if (/^git\s+(commit|merge|rebase|cherry-pick|revert)\b/.test(seg) && onBranch === 'main') {
    deny('Rule 6: no direct commits or merges on main. Create a branch (feat/, fix/, docs/; hotfixes branch from main) and open a PR.');
  }
}
if (/\bgh\s+pr\s+merge\b/.test(cmd)) {
  ask('Only Nagesh or Arun merge into main. Confirm this PR is not targeting main.');
}

// --- Conventional commits --------------------------------------------------
if (/\bgit\s+commit\b/.test(cmd) && !/--amend\s+--no-edit/.test(cmd)) {
  let msg = null;
  const heredoc = cmd.match(/<<-?\s*['"]?(\w+)['"]?\s*\n([\s\S]*?)\n\s*\1/);
  if (heredoc) msg = heredoc[2];
  else {
    const m = cmd.match(/(?:-m|--message)(?:\s+|=)(?:"((?:[^"\\]|\\.)*)"|'([^']*)')/);
    if (m) msg = m[1] !== undefined ? m[1] : m[2];
  }
  if (msg !== null) {
    const first = msg.split('\n').map((l) => l.trim()).find(Boolean) || '';
    if (!/^(feat|fix|docs|chore|refactor|test|perf|style|build|ci|revert)(\([\w\-./]+\))?!?: \S/.test(first)) {
      deny(`Conventional commit required, e.g. "feat(auth): …", "fix(listings): …", "docs(context): …". Got: "${first.slice(0, 80)}"`);
    }
  }
}

// --- Rule 10/11: production database -------------------------------------
// Searching text that merely mentions the prod ref (grep, git log/grep/show/diff) is read-only.
const searchOnly = segments.every((s) => /^(grep|rg|findstr|select-string|git\s+(grep|log|show|diff))\b/i.test(s.split('|')[0].trim()));
if (stripped.includes(PROD_REF) && !searchOnly) {
  if (/\b(insert|update|delete|alter|drop|create|truncate|grant|revoke|rename)\b/i.test(stripped) || /\bdb\s+(push|reset)\b|\bmigration\b/i.test(stripped)) {
    deny('Rule 11: Claude never runs write SQL or migrations against production. Write the SQL and give it to Nagesh to run in the SQL Editor after review.');
  }
  ask('This command targets the PRODUCTION Supabase project. Confirm it is read-only and intended.');
}
const looksLikeSql = /\b(psql|supabase|sql)\b/i.test(stripped) || /\b(delete\s+from|update\s+\S+\s+set)\b/i.test(stripped);
if (looksLikeSql) {
  const bad = unsafeSql(stripped);
  if (bad) deny(`Rule 10: DELETE/UPDATE without a WHERE clause: "${bad.trim().slice(0, 100)}"`);
}
if (/database[\/\\]migrations[\/\\]0(0[1-9]|1[0-7])\D/.test(stripped) && /\b(psql|supabase|-f)\b/.test(stripped)) {
  deny('Rule 10: migrations 001–017 are history only. Never re-run them; 000-baseline.sql builds a new empty DB.');
}

// --- uat:9c may run at most once per hour --------------------------------
if (/\bnpm\s+run\s+uat:9c\b/.test(cmd)) {
  const stateDir = path.join(root, '.claude', 'state');
  const stamp = path.join(stateDir, 'uat9c-last-run');
  let last = 0;
  try { last = Number(fs.readFileSync(stamp, 'utf8')) || 0; } catch {}
  const mins = (Date.now() - last) / 60000;
  if (mins < 60) deny(`uat:9c hits the phone-OTP rate limit. Last run ${Math.floor(mins)} min ago; wait ${Math.ceil(60 - mins)} more min.`);
  try { fs.mkdirSync(stateDir, { recursive: true }); fs.writeFileSync(stamp, String(Date.now())); } catch {}
}

process.exit(0);
