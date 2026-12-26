#!/usr/bin/env node
// Proves the command gates cover the desktop app's Terminal-panel tool,
// mcp__terminal__run_in_terminal, as well as Bash and PowerShell (2026-12-18: the TLDR
// review found every command matcher was `Bash|PowerShell`, so a `git push` typed into
// the Terminal panel reached no gate). Three parts:
//   1. config: every command matcher in hooks.json and in HOOKS.md's install block names
//      all three tools, and matches each as Claude Code reads a matcher (enumerate-the-set:
//      the matcher a later edit forgets is the one this fails on);
//   2. each PreToolUse gate fires on a terminal-tool event exactly as on a Bash one;
//   3. dialect: the hooks that parse quoting read the terminal tool as PowerShell on
//      Windows and as POSIX elsewhere, on commands where the two readings disagree, so the
//      case fails if the mapping is lost in either direction.
// record-time-warn.mjs (PostToolUse) reads no tool name; part 1 covers its matcher.
// Run: node hooks/terminal-tool.test.mjs
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const DIR = dirname(fileURLToPath(import.meta.url));
const TERM = 'mcp__terminal__run_in_terminal';
const SHELL_TOOLS = ['Bash', 'PowerShell', TERM];
const BS = String.fromCharCode(92); // a backslash, built so this file's own bytes stay plain
const BT = String.fromCharCode(96); // a backtick, likewise
const WIN = process.platform === 'win32';
const scratch = mkdtempSync(join(tmpdir(), 'terminal-tool-'));

let fails = 0;
const report = (ok, name, detail = '') => {
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ` (${detail})`}`);
};

// ---- 1. config -------------------------------------------------------------------------
// Claude Code reads a matcher of letters, digits, _ and | as an exact name or a |-list,
// and anything else as a regular expression; both readings are checked.
const matches = (matcher, tool) =>
  /^[A-Za-z0-9_|]+$/.test(matcher) ? matcher.split('|').includes(tool) : new RegExp(matcher).test(tool);

function checkConfig(label, cfg) {
  for (const event of ['PreToolUse', 'PostToolUse']) {
    const cmd = (cfg.hooks?.[event] ?? []).filter((e) => SHELL_TOOLS.some((t) => matches(e.matcher ?? '', t)));
    report(cmd.length > 0, `${label} ${event}: has a command matcher`, 'none found, so the rest of this check is vacuous');
    for (const e of cmd) {
      const missing = SHELL_TOOLS.filter((t) => !matches(e.matcher, t));
      report(missing.length === 0, `${label} ${event} "${e.matcher}" covers ${SHELL_TOOLS.join(', ')}`, `missing ${missing.join(', ')}`);
    }
  }
}

checkConfig('hooks.json', JSON.parse(readFileSync(join(DIR, 'hooks.json'), 'utf8')));
const md = readFileSync(join(DIR, 'HOOKS.md'), 'utf8');
const block = /```json\n([\s\S]*?)\n```/.exec(md);
report(Boolean(block), 'HOOKS.md: install block found', 'no ```json block');
if (block) checkConfig('HOOKS.md', JSON.parse(block[1]));

// ---- 2. each gate fires on the terminal tool ----------------------------------------------
function run(hook, evt, env = {}) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, [join(DIR, hook)], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, ...env } });
    let out = '';
    p.stdout.on('data', (c) => (out += c));
    p.on('close', (code) => resolve({ out, code }));
    p.stdin.end(JSON.stringify(evt));
  });
}
const decision = (out) => /"permissionDecision":"(\w+)"/.exec(out)?.[1] ?? (out.trim() ? 'warn' : 'allow');
const evt = (tool, command) => ({ tool_name: tool, cwd: scratch, tool_input: { command } });

const GATES = [
  ['push-gate.mjs', 'git push origin main', 'ask'],
  ['sql-surgery-warn.mjs', 'psql "$DB" -c "DELETE FROM demands"', 'ask'],
  ['secret-echo-guard.mjs', 'Write-Output $env:GITHUB_TOKEN', 'deny'],
  ['kill-guard.mjs', 'Stop-Process -Name node', 'deny'],
  ['delete-guard.mjs', 'rm -r "$SOMEWHERE"', 'ask'],
  ['byte-layer-warn.mjs', "sed -i 's/a/b/' NOTES.md", 'warn'],
  ['check-gate-warn.mjs', 'npm test; git commit -m x', 'warn'],
];
const env = { SURGERY_LOG_PATH: join(scratch, 'SURGERY_LOG.jsonl') };
for (const [hook, command, want] of GATES) {
  const t = await run(hook, evt(TERM, command), env);
  const b = await run(hook, evt('Bash', command), env);
  const got = decision(t.out);
  report(t.code === 0 && got === want && decision(b.out) === want, `${hook} on the terminal tool: ${want}`, `terminal=${got} bash=${decision(b.out)} exit=${t.code}`);
}

// ---- 3. dialect ---------------------------------------------------------------------------
// Each command reads differently under PowerShell quoting (no backslash escapes, backtick
// escapes) and POSIX quoting. The case first proves the two readings disagree, then that
// the terminal tool takes the reading of this platform's shell.
const DIALECT = [
  // PowerShell: the string ends at the second quote, so taskkill runs. POSIX: \" escapes it
  // and the kill is text. Under Bash reading on Windows this kill would pass.
  ['kill-guard.mjs', `Write-Output "c:${BS}temp${BS}"; taskkill /IM node.exe /F`],
  // The same quoting: PowerShell runs the delete, POSIX reads it as text.
  ['delete-guard.mjs', `Write-Output "c:${BS}temp${BS}"; Remove-Item $where -Recurse #"`],
  // PowerShell: backtick-dollar is a literal $, nothing is printed. POSIX: a print of the var.
  ['secret-echo-guard.mjs', `echo "${BT}$GITHUB_TOKEN"`],
  // PowerShell: the string ends at the second quote, so the commit runs. POSIX: it is text.
  ['check-gate-warn.mjs', `npm test; Write-Output "c:${BS}temp${BS}"; git commit -m x #"`],
];
for (const [hook, command] of DIALECT) {
  const ps = decision((await run(hook, evt('PowerShell', command))).out);
  const sh = decision((await run(hook, evt('Bash', command))).out);
  report(ps !== sh, `${hook} dialect case discriminates`, `PowerShell=${ps} Bash=${sh}: case no longer tests the mapping`);
  const term = decision((await run(hook, evt(TERM, command))).out);
  const want = WIN ? ps : sh;
  report(term === want, `${hook} reads the terminal tool as ${WIN ? 'PowerShell (win32)' : 'POSIX (non-Windows)'}`, `terminal=${term} want=${want}`);
}

rmSync(scratch, { recursive: true, force: true });
console.log(fails === 0 ? '\nALL PASS' : `\n${fails} FAILED`);
process.exit(fails === 0 ? 0 : 1);
