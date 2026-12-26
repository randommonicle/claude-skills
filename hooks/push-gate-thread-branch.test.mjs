#!/usr/bin/env node
// Proves push-gate's second exemption (2026-12-26): a push of a claude/project-thread-<id> branch
// to origin from the Dwarf Colony folder passes without a prompt, and nothing near it does.
//
// The exemption reads the folder's git settings, so it needs a real repository. The suite runs a
// copy of the hook in which only the FREE_FOLDER line is changed, to point at a throwaway repo.
//
// Goes red when: the freeThreadPush() call, the tool check, the folder check, the settings check
// or a pattern anchor is removed, or when the call moves above the lease check.
// Run: node hooks/push-gate-thread-branch.test.mjs   (no network)
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOOK = join(dirname(fileURLToPath(import.meta.url)), 'push-gate.mjs');
const work = mkdtempSync(join(tmpdir(), 'pgt-'));
const repo = join(work, 'game');
const other = join(work, 'other');
const plain = join(work, 'plain');
const gate = join(work, 'push-gate.mjs');
const noLease = join(work, 'no-lease.txt');
const liveLease = join(work, 'lease.txt');
const now = new Date().toISOString();
const BRANCH = 'claude/project-thread-0g58d2';
const PUSH = `git push origin ${BRANCH}`;
const posix = (p) => p.replaceAll('\\', '/').replace(/^([A-Za-z]):/, '/$1');
let fails = 0;

// Only this suite's settings may decide a case, never those of the machine it runs on.
const ENV = { ...process.env, GIT_CONFIG_GLOBAL: join(work, 'empty.gitconfig'), GIT_CONFIG_NOSYSTEM: '1' };

function copyGate(folder) {
  const src = readFileSync(HOOK, 'utf8');
  const parts = src.split(/^const FREE_FOLDER = .*$/m);
  if (parts.length !== 2) throw new Error(`expected one FREE_FOLDER line, found ${parts.length - 1}`);
  writeFileSync(gate, parts.join(`const FREE_FOLDER = ${JSON.stringify(posix(folder).toLowerCase())};`));
}

function decide(command, { cwd = repo, tool = 'Bash', lease = noLease, setting } = {}) {
  const env = { ...ENV, PROPOS_LEASE_FILE: lease };
  if (setting) Object.assign(env, { GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: setting[0], GIT_CONFIG_VALUE_0: setting[1] });
  const r = spawnSync(process.execPath, [gate], {
    input: JSON.stringify({ tool_name: tool, cwd, tool_input: { command } }),
    encoding: 'utf8',
    env,
  });
  if (r.status !== 0) return `exit ${r.status}`;
  if (!r.stdout.trim()) return 'silent';
  return JSON.parse(r.stdout).hookSpecificOutput.permissionDecision;
}

function check(label, want, got) {
  if (got !== want) fails++;
  console.log(`${got === want ? 'PASS' : 'FAIL'}  ${want.padEnd(6)} | ${label}${got === want ? '' : `  (got ${got})`}`);
}

try {
  writeFileSync(ENV.GIT_CONFIG_GLOBAL, '');
  writeFileSync(liveLease, `HEARTBEAT ${now}\nDRIVER relay-test\nWINDOW-ENDS ${now}\nIN-FLIGHT t\n`);
  for (const d of [repo, other, plain, join(repo, 'src')]) mkdirSync(d, { recursive: true });
  for (const d of [repo, other]) {
    const r = spawnSync('git', ['init', '-q', d], { encoding: 'utf8', env: ENV });
    if (r.status !== 0) throw new Error(`git init failed: ${r.stderr}`);
  }
  copyGate(repo);

  // The forms it was written for.
  check('plain push', 'silent', decide(PUSH));
  check('from PowerShell', 'silent', decide(PUSH, { tool: 'PowerShell' }));
  check('folder given as /c/...', 'silent', decide(PUSH, { cwd: posix(repo) }));
  for (const f of ['-u', '--set-upstream', '-q', '--quiet', '-u -q']) {
    check(`with ${f}`, 'silent', decide(`git push ${f} origin ${BRANCH}`));
  }

  // Another command.
  for (const [label, command] of [
    ['refspec into main', `${PUSH}:main`],
    ['HEAD to the thread branch', `git push origin HEAD:${BRANCH}`],
    ['force by refspec', `git push origin +${BRANCH}`],
    ['force, before', `git push --force origin ${BRANCH}`],
    ['force, after', `${PUSH} -f`],
    ['deletion by flag', `git push origin --delete ${BRANCH}`],
    ['deletion by refspec', `git push origin :${BRANCH}`],
    ['a second branch', `${PUSH} main`],
    ['no branch', 'git push -u origin'],
    ['another branch', 'git push origin feature'],
    ['a branch that only contains the name', `git push origin x/${BRANCH}`],
    ['a prefix with no id', 'git push origin claude/project-thread-'],
    ['a longer branch path', `${PUSH}/more`],
    ['another remote', `git push backup ${BRANCH}`],
    ['a cd in front', `cd "${posix(repo)}" && ${PUSH}`],
    ['-C in front', `git -C "${posix(repo)}" push origin ${BRANCH}`],
    ['a setting given in the command', `git -c push.default=upstream push origin ${BRANCH}`],
    ['the ls-remote check after it', `${PUSH}; git ls-remote origin main | cut -c1-7`],
    ['a merge chained after', `${PUSH} && gh pr merge 1`],
    ['a second push on a new line', `${PUSH}\ngit push --force origin main`],
  ]) check(label, 'ask', decide(command));

  // Another folder or tool.
  check('another repository', 'ask', decide(PUSH, { cwd: other }));
  check('a subfolder', 'ask', decide(PUSH, { cwd: join(repo, 'src') }));
  check('no folder in the event', 'ask', decide(PUSH, { cwd: null }));
  check('the Terminal panel', 'ask', decide(PUSH, { tool: 'mcp__terminal__run_in_terminal' }));
  check('no tool name in the event', 'ask', decide(PUSH, { tool: null }));

  // Git settings that would send the push elsewhere or add to it.
  for (const setting of [
    ['push.default', 'upstream'],
    ['push.default', 'tracking'],
    ['push.followTags', 'true'],
    ['remote.origin.push', 'refs/heads/*:refs/heads/main'],
    ['remote.origin.pushurl', 'https://example.invalid/x.git'],
    ['remote.origin.mirror', 'true'],
    ['url.https://example.invalid/.insteadOf', 'https://github.com/'],
    ['url.https://example.invalid/.pushInsteadOf', 'https://github.com/'],
  ]) check(`setting ${setting.join('=')}`, 'ask', decide(PUSH, { setting }));
  // Harmless settings still pass, so the cases above are not asking for some other reason.
  check('setting push.default=simple', 'silent', decide(PUSH, { setting: ['push.default', 'simple'] }));
  check('setting push.followTags=false', 'silent', decide(PUSH, { setting: ['push.followTags', 'false'] }));

  check('an unattended lease still denies', 'deny', decide(PUSH, { lease: liveLease }));

  // Settings that cannot be read are not taken as harmless.
  copyGate(join(work, 'missing'));
  check('folder that git cannot open', 'ask', decide(PUSH, { cwd: join(work, 'missing') }));
} finally {
  rmSync(work, { recursive: true, force: true });
}

console.log(fails === 0 ? '\nALL PASS' : `\n${fails} FAILED`);
process.exit(fails === 0 ? 0 : 1);
