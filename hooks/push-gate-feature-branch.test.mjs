#!/usr/bin/env node
// Proves push-gate's third exemption (2026-12-27): a plain push of an existing feature branch to
// origin passes without a prompt, and nothing near it does. Protected branches, force, deletion,
// tags and any other shape still ask.
//
// Goes red when: the freeBranchPush() call, the protected-name list, the local-branch check, the
// tag check, the default-branch check, the settings check or a pattern anchor is removed, or when
// the call moves above the lease check.
// Run: node hooks/push-gate-feature-branch.test.mjs   (no network)
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const GATE = join(dirname(fileURLToPath(import.meta.url)), 'push-gate.mjs');
const work = mkdtempSync(join(tmpdir(), 'pgb-'));
const repo = join(work, 'repo');
const plain = join(work, 'plain');
const noLease = join(work, 'no-lease.txt');
const liveLease = join(work, 'lease.txt');
const now = new Date().toISOString();
const posix = (p) => p.replaceAll('\\', '/').replace(/^([A-Za-z]):/, '/$1');
const fwd = (p) => p.replaceAll('\\', '/');
let fails = 0;

// Only this suite's settings may decide a case, never those of the machine it runs on.
const ENV = { ...process.env, GIT_CONFIG_GLOBAL: join(work, 'empty.gitconfig'), GIT_CONFIG_NOSYSTEM: '1' };
for (const k of Object.keys(ENV)) if (/^GIT_CONFIG_(COUNT|KEY_|VALUE_)/.test(k)) delete ENV[k];

function git(...args) {
  const r = spawnSync('git', ['-C', repo, ...args], { encoding: 'utf8', env: ENV });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${r.stderr}`);
}

function decide(command, { cwd = repo, tool = 'Bash', lease = noLease, setting } = {}) {
  const env = { ...ENV, PROPOS_LEASE_FILE: lease };
  if (setting) Object.assign(env, { GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: setting[0], GIT_CONFIG_VALUE_0: setting[1] });
  const r = spawnSync(process.execPath, [GATE], {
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
  mkdirSync(repo);
  mkdirSync(plain);
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Fixture');
  git('config', 'user.email', 'fixture@example.invalid');
  git('config', 'commit.gpgsign', 'false');
  git('commit', '-q', '--allow-empty', '-m', 'base');
  const protectedNames = ['master', 'trunk', 'develop', 'staging', 'production', 'prod', 'live', 'gh-pages', 'release/1.0', 'deploy', 'Production'];
  for (const b of ['feature/x', 'fix-1', 'v2', 'stable', ...protectedNames.slice(0, -1)]) git('branch', b);
  git('tag', 'v2');
  git('tag', 'v3');
  git('symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/stable');

  // What it was written for.
  const PUSH = 'git push origin feature/x';
  check('plain push', 'silent', decide(PUSH));
  check('from PowerShell', 'silent', decide(PUSH, { tool: 'PowerShell' }));
  check('setting upstream', 'silent', decide('git push -u origin feature/x'));
  check('quiet', 'silent', decide('git push --quiet origin fix-1'));
  check('cd into the repo first', 'silent', decide(`cd "${posix(repo)}" && ${PUSH}`, { cwd: plain }));
  check('-C with a quoted folder', 'silent', decide(`git -C "${fwd(repo)}" push origin feature/x`, { cwd: plain }));
  check('-C with a bare folder', 'silent', decide('git -C repo push origin feature/x', { cwd: work }));
  check('-C absolute, no folder in the event', 'silent', decide(`git -C "${fwd(repo)}" push origin feature/x`, { cwd: null }));

  // Protected branches.
  check('main', 'ask', decide('git push origin main'));
  for (const b of protectedNames) check(b, 'ask', decide(`git push origin ${b}`));
  check("the remote's default branch", 'ask', decide('git push origin stable'));

  // Everything else near it.
  for (const [label, command] of [
    ['bare push', 'git push'],
    ['no branch', 'git push -u origin'],
    ['force', 'git push --force origin feature/x'],
    ['force after', `${PUSH} -f`],
    ['force with lease', 'git push --force-with-lease origin feature/x'],
    ['force by refspec', 'git push origin +feature/x'],
    ['deletion by flag', 'git push origin --delete feature/x'],
    ['deletion by refspec', 'git push origin :feature/x'],
    ['refspec into main', `${PUSH}:main`],
    ['HEAD', 'git push origin HEAD'],
    ['a full ref', 'git push origin refs/heads/main'],
    ['a short ref path', 'git push origin heads/main'],
    ['a tag', 'git push origin v3'],
    ['a name that is both branch and tag', 'git push origin v2'],
    ['a branch that does not exist', 'git push origin nothing-here'],
    ['two branches', `${PUSH} main`],
    ['all', 'git push --all origin'],
    ['tags flag', `git push --tags origin feature/x`],
    ['another remote', 'git push backup feature/x'],
    ['chained merge', `${PUSH} && gh pr merge 1`],
    ['a command in front', `gh alias delete x; ${PUSH}`],
    ['a second push on a new line', `${PUSH}\ngit push origin main`],
    ['a setting given in the command', 'git -c push.default=upstream push origin feature/x'],
    ['nested in a shell', 'bash -c "git push origin feature/x"'],
  ]) check(label, 'ask', decide(command));

  check('not a repository', 'ask', decide(PUSH, { cwd: plain }));
  check('no folder in the event', 'ask', decide(PUSH, { cwd: null }));
  check('the Terminal panel', 'ask', decide(PUSH, { tool: 'mcp__terminal__run_in_terminal' }));

  for (const setting of [
    ['push.default', 'upstream'],
    ['push.followTags', 'true'],
    ['push.recurseSubmodules', 'on-demand'],
    ['submodule.recurse', 'true'],
    ['remote.origin.push', 'refs/heads/*:refs/heads/main'],
    ['remote.origin.pushurl', 'https://example.invalid/x.git'],
    ['remote.origin.mirror', 'true'],
    ['url.https://example.invalid/.insteadOf', 'https://github.com/'],
  ]) check(`setting ${setting.join('=')}`, 'ask', decide(PUSH, { setting }));
  check('setting push.default=simple', 'silent', decide(PUSH, { setting: ['push.default', 'simple'] }));

  check('an unattended lease still denies', 'deny', decide(PUSH, { lease: liveLease }));
} finally {
  rmSync(work, { recursive: true, force: true });
}

console.log(fails === 0 ? '\nALL PASS' : `\n${fails} FAILED`);
process.exit(fails === 0 ? 0 : 1);
