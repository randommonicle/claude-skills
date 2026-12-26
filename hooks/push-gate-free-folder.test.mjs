#!/usr/bin/env node
// Proves push-gate's first exemption (2026-12-24): a plain push of main to origin from the
// Dwarf Colony folder passes without a prompt, and nothing else does. The exemption is an
// exact allowlist, so most of this file is commands that must STILL ask.
//
// Goes red when: the freePush() call is removed (the PASS-THROUGH cases ask), the folder
// comparison or the tool check is dropped, or the command pattern loses an anchor (the ASK cases fall silent),
// or the call is moved above the lease check (the DENY case falls silent).
// Run: node hooks/push-gate-free-folder.test.mjs   (no network; no real repo needed)
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const GATE = join(dirname(fileURLToPath(import.meta.url)), 'push-gate.mjs');
const work = mkdtempSync(join(tmpdir(), 'pgf-'));
const noLease = join(work, 'no-lease.txt');
const liveLease = join(work, 'lease.txt');
const now = new Date().toISOString();
writeFileSync(liveLease, `HEARTBEAT ${now}\nDRIVER relay-test\nWINDOW-ENDS ${now}\nIN-FLIGHT t\n`);

const BS = String.fromCharCode(92);
const POSIX = '/c/Users/bengr/Projects/Dwarf Colony game';
const WIN = ['C:', 'Users', 'bengr', 'Projects', 'Dwarf Colony game'].join(BS);
const TAIL = '; git ls-remote origin main | cut -c1-7';
let fails = 0;

function decide(command, cwd, lease = noLease, tool = 'Bash') {
  const r = spawnSync(process.execPath, [GATE], {
    input: JSON.stringify({ tool_name: tool, cwd, tool_input: { command } }),
    encoding: 'utf8',
    env: { ...process.env, PROPOS_LEASE_FILE: lease },
  });
  if (r.status !== 0) return `exit ${r.status}`;
  if (!r.stdout.trim()) return 'silent';
  return JSON.parse(r.stdout).hookSpecificOutput.permissionDecision;
}

// [label, command, cwd, expected]
const CASES = [
  // The forms it was written for.
  ['plain push, Windows cwd', 'git push origin main', WIN, 'silent'],
  ['plain push, POSIX cwd', 'git push origin main', POSIX, 'silent'],
  ['cwd with a trailing slash', 'git push origin main', POSIX + '/', 'silent'],
  ['quiet flag', 'git push -q origin main', WIN, 'silent'],
  ['long quiet flag', 'git push --quiet origin main', WIN, 'silent'],
  ['cd into the folder first', `cd "${POSIX}" && git push origin main`, work, 'silent'],
  ['cd with a drive-letter path', 'cd "C:/Users/bengr/Projects/Dwarf Colony game" && git push origin main', work, 'silent'],
  ['with the ls-remote check after it', `git push -q origin main${TAIL}`, WIN, 'silent'],

  // Another folder.
  ['another folder', 'git push origin main', work, 'ask'],
  ['cd out to another folder', 'cd "/c/Users/bengr/Projects/PropOS" && git push origin main', WIN, 'ask'],
  ['a subfolder', 'git push origin main', POSIX + '/src', 'ask'],
  ['a folder whose name only starts the same', 'git push origin main', POSIX + ' 2', 'ask'],
  ['a path that climbs out', `cd "${POSIX}/../PropOS" && git push origin main`, WIN, 'ask'],
  ['no cwd in the event', 'git push origin main', undefined, 'ask'],

  // Another command.
  ['force', 'git push --force origin main', WIN, 'ask'],
  ['force, short, at the end', 'git push origin main -f', WIN, 'ask'],
  ['force by refspec', 'git push origin +main', WIN, 'ask'],
  ['another branch', 'git push origin feature', WIN, 'ask'],
  ['a branch whose name only starts with main', 'git push origin main2', WIN, 'ask'],
  ['another remote', 'git push backup main', WIN, 'ask'],
  ['a remote deletion', 'git push origin --delete main', WIN, 'ask'],
  ['a bare push', 'git push', WIN, 'ask'],
  ['-C pointing at another repository', 'git -C /c/x push origin main', WIN, 'ask'],
  ['a PR merge', 'gh pr merge 1 --merge', WIN, 'ask'],
  ['a second command chained after', 'git push origin main && gh pr merge 1', WIN, 'ask'],
  ['a second command on a new line', 'git push origin main\ngit push --force origin main', WIN, 'ask'],
  ['a command chained before', 'git remote set-url origin x && git push origin main', WIN, 'ask'],
];

try {
  for (const [label, command, cwd, want] of CASES) {
    const got = decide(command, cwd);
    if (got !== want) fails++;
    console.log(`${got === want ? 'PASS' : 'FAIL'}  ${want.padEnd(6)} | ${label}${got === want ? '' : `  (got ${got})`}`);
  }
  for (const [tool, want] of [['PowerShell', 'silent'], ['mcp__terminal__run_in_terminal', 'ask'], [null, 'ask']]) {
    const got = decide('git push origin main', WIN, noLease, tool);
    if (got !== want) fails++;
    console.log(`${got === want ? 'PASS' : 'FAIL'}  ${want.padEnd(6)} | plain push, tool ${tool}${got === want ? '' : `  (got ${got})`}`);
  }
  const d = decide('git push origin main', WIN, liveLease);
  if (d !== 'deny') fails++;
  console.log(`${d === 'deny' ? 'PASS' : 'FAIL'}  deny   | an unattended lease still denies the exempt push${d === 'deny' ? '' : `  (got ${d})`}`);
} finally {
  rmSync(work, { recursive: true, force: true });
}

console.log(fails === 0 ? '\nALL PASS' : `\n${fails} FAILED`);
process.exit(fails === 0 ? 0 : 1);
