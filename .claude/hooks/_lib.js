// Shared helpers for MapIt Claude Code hooks. Plain Node, no dependencies (works on Windows without jq).
const { execSync } = require('child_process');
const path = require('path');

function readInput() {
  try { return JSON.parse(require('fs').readFileSync(0, 'utf8') || '{}'); } catch { return {}; }
}
function projectDir(input) {
  return process.env.CLAUDE_PROJECT_DIR || (input && input.cwd) || process.cwd();
}
function git(args, cwd) {
  try { return execSync('git ' + args, { cwd, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trimEnd(); }
  catch { return ''; }
}
function rel(file, root) {
  if (!file) return '';
  return path.relative(root, path.resolve(root, file)).split(path.sep).join('/');
}
// PreToolUse decisions via JSON on stdout (exit 0).
function decide(decision, reason) {
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: decision, permissionDecisionReason: reason }
  }));
  process.exit(0);
}
const deny = (r) => decide('deny', r);
const ask = (r) => decide('ask', r);

// UPDATE/DELETE statements with no WHERE clause.
function unsafeSql(text) {
  const stmts = String(text).replace(/--[^\n]*/g, '').split(';');
  for (const s of stmts) {
    const m = s.match(/\b(delete\s+from|update\s+[\w."]+\s+set)\b/i);
    if (m && !/\bwhere\b/i.test(s.slice(m.index))) return s.slice(m.index);
  }
  return null;
}

module.exports = { readInput, projectDir, git, rel, deny, ask, unsafeSql };
