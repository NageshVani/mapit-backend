// SessionStart: stdout is added to Claude's context.
const { readInput, projectDir, git } = require('./_lib');
const root = projectDir(readInput());
const branch = git('rev-parse --abbrev-ref HEAD', root) || 'unknown';
const dirty = git('status --porcelain -uall', root).split('\n').filter(Boolean).length;
const lines = [`Git branch: ${branch}. Uncommitted files: ${dirty}.`];
if (branch === 'main') lines.push('You are on main. Create a feature branch (or a hotfix branch from main) before changing anything.');
lines.push('Ask Nagesh which release this session is for, then read CONTEXT.md.');
console.log(lines.join('\n'));
