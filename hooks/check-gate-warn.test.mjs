#!/usr/bin/env node
// Proves check-gate-warn.mjs warns when a commit, push or deploy does not depend on the check
// before it, and stays quiet when it does (prove-it-can-fail) and on innocent commands
// (prove-it-can-pass). Run: node hooks/check-gate-warn.test.mjs
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { ungated } from './check-gate-warn.mjs';

const HOOK = join(dirname(fileURLToPath(import.meta.url)), 'check-gate-warn.mjs');
const BS = String.fromCharCode(92);
const BT = String.fromCharCode(96);

let fails = 0;
const report = (ok, name, detail = '') => {
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ` (${detail})`}`);
};

// ---- warns: [name, command] ----------------------------------------------------------------
const WARN_SH = [
  ['semicolon', 'npm run lint; git commit -m x'],
  ['newline', 'npm test\ngit add -A\ngit commit -m x'],
  ['or-true swallows the failure', 'npm test || true && git commit -m x'],
  ['or-echo swallows the failure', 'npm test || echo FAILED; git push'],
  ['or-false without set -e stops nothing', 'npm test || false; git commit -m x'],
  ['piped check then &&', 'npm test 2>&1 | tail -5 && git commit -m x'],
  ['piped check, $? is tail\'s', 'npm test | tail; if [ $? -eq 0 ]; then git commit -m x; fi'],
  ['only the last of two checks gates', 'npm run lint; npm test && git commit -m x'],
  ['status read too late', 'npm test; echo done; if [ $? -eq 0 ]; then git commit -m x; fi'],
  ['status printed, not tested', 'npm test; echo "exit $?"; git commit -m x'],
  ['status echoed then &&', 'npm test; echo $? && git commit -m x'],
  ['status kept, echoed then &&', 'npm test; rc=$?; echo $rc && git commit -m x'],
  ['status kept, never tested', 'npm test; rc=$?; git commit -m x'],
  ['set -e does not cover a && list', 'set -e\nnpm test && echo ok\ngit commit -m x'],
  ['set -e after the check', 'npm test; set -e; git commit -m x'],
  ['set -e does not see a masked pipe', 'set -e\nnpm test | tail\ngit commit -m x'],
  ['the exit guards another command', 'npm test; true || exit 1; git commit -m x'],
  ['for loop over test files', 'for f in hooks/*.test.mjs; do node "$f"; done; git commit -m x'],
  ['for loop, flag set and never read', 'for f in hooks/*.test.mjs; do node "$f" || bad=1; done; git commit -m x'],
  ['after cd, timeout and env', 'cd app && CI=1 timeout 300 npx vitest run; git push'],
  ['node test file', 'node hooks/push-gate.test.mjs; git commit -m x'],
  ['library check script', 'node hooks/check-index.mjs; git push -u origin main'],
  ['git -C and a heredoc message', `tsc --noEmit\ngit -C ../x commit -F - <<'EOF'\nmsg\nEOF`],
  ['background &', 'npm test & git commit -m x'],
  ['deploy', 'npm run build; vercel deploy --prod'],
  ['supabase push', 'pytest -q; supabase db push'],
  ['gh pr merge', 'cargo test; gh pr merge 5'],
  ['group whose own check is not last', '{ npm test; git add -A; } && git commit -m x'],
  ['group swallowed after it closes', '(npm test) || true; git commit -m x'],
  ['pipe into the commit', 'go test ./...; echo msg | git commit -F -'],
];
const WARN_PS = [
  ['ps semicolon', 'npm run lint; git commit -m x'],
  ['ps $LASTEXITCODE printed only', 'npm test; Write-Output $LASTEXITCODE; git commit -m x'],
  ['ps if after the commit', 'npm test; git commit -m x; if ($LASTEXITCODE -ne 0) { exit 1 }'],
  ['ps backslash path is not an escape', `npm test --prefix "C:${BS}app${BS}"; git commit -m x`],
  ['ps ErrorActionPreference does not stop a native failure', "$ErrorActionPreference = 'Stop'; npm test; git commit -m x"],
];

// ---- quiet ---------------------------------------------------------------------------------
const QUIET_SH = [
  ['&&', 'npm test && git commit -m x'],
  ['&& across lines', 'npm run lint &&\n  npm test &&\n  git add -A && git commit -m x'],
  ['|| exit', 'npm test || exit 1; git commit -m x'],
  ['|| block that exits', 'npm test || { echo "tests failed; not committing"; exit 1; }\ngit commit -m x'],
  ['chain then || exit', 'npm run lint && npm test || exit 1\ngit commit -m x'],
  ['piped with pipefail', 'set -o pipefail; npm test | tail && git commit -m x'],
  ['set -e', 'set -e\nnpm test\ngit commit -m x'],
  ['set -euo pipefail with a pipe', 'set -euo pipefail\nnpm test | tail\ngit push'],
  ['if on the check', 'if npm test; then git commit -m x; fi'],
  ['if ! check then exit', 'if ! npm test; then exit 1; fi; git commit -m x'],
  ['$? tested', 'npm test; if [ $? -ne 0 ]; then exit 1; fi; git commit -m x'],
  ['$? in a test joined by &&', 'npm test; [ "$?" -eq 0 ] && git commit -m x'],
  ['$? kept then tested', 'npm test; rc=$?; echo $rc; [ $rc -eq 0 ] && git commit -m x'],
  ['PIPESTATUS', 'npm test | tail; [ ${PIPESTATUS[0]} -eq 0 ] && git commit -m x'],
  ['&& into a { } group', 'npm test && { git add -A; git commit -m x; }'],
  ['&& into a subshell', 'npm test && (git add -A; git commit -m x)'],
  ['check in a subshell then &&', '(cd app && npm test) && git commit -m x'],
  ['check last in a group then &&', '{ cd app; npm test; } && git commit -m x'],
  ['commit message from a heredoc', `npm test && git commit -m "$(cat <<'EOF'\nfix: "a"; b\nEOF\n)"`],
  ['for loop with || exit', 'for f in hooks/*.test.mjs; do node "$f" || exit 1; done; git commit -m x'],
  ['for loop with a flag tested', 'for f in hooks/*.test.mjs; do node "$f" || bad=1; done; [ -z "$bad" ] && git commit -m x'],
  ['commit then test', 'git commit -m x; npm test'],
  ['check words inside a commit message', 'git commit -m "run npm test; git push after"'],
  ['check words inside a heredoc', `cat > notes.md <<'EOF'\nnpm test; git commit\nEOF`],
  ['check words in a comment', '# npm test\ngit commit -m x'],
  ['a quoted string standing alone is data', "'npm test'; git commit -m x"],
  ['searching for the words', 'grep -rn "npm test" .; git commit -m x'],
  ['not a check', 'npm install; git commit -m x'],
  ['not a check: ls of a test file', 'cat a.test.mjs; git commit -m x'],
  ['not an action', 'npm test; git status; git log --oneline | head'],
  ['not an action: commit-graph', 'npm test; git commit-graph write'],
  ['dry run', 'npm test; git push --dry-run'],
  ['version probe', 'tsc --version; git commit -m x'],
  ['a check alone', 'npm test 2>&1 | tail'],
];
const QUIET_PS = [
  ['ps if $LASTEXITCODE', 'npm test; if ($LASTEXITCODE -eq 0) { git commit -m x }'],
  ['ps exit on failure', 'npm test\nif ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }\ngit commit -m x'],
  ['ps if ($?)', 'npm test; if ($?) { git push }'],
  ['ps &&', 'npm test && git commit -m x'],
  ['ps native error preference', '$PSNativeCommandUseErrorActionPreference = $true; npm test; git commit -m x'],
  ['ps here-string holding the words', "$m = @'\nnpm test; git commit\n'@\nSet-Content note.txt $m"],
  ['ps backtick continuation keeps the &&', `npm test ${BT}\n  && git commit -m x`],
];

for (const [name, c] of WARN_SH) report(ungated(c, false) !== null, `warns  | ${name}`, 'quiet');
for (const [name, c] of WARN_PS) report(ungated(c, true) !== null, `warns  | ${name}`, 'quiet');
for (const [name, c] of QUIET_SH) report(ungated(c, false) === null, `quiet  | ${name}`, JSON.stringify(ungated(c, false)));
for (const [name, c] of QUIET_PS) report(ungated(c, true) === null, `quiet  | ${name}`, JSON.stringify(ungated(c, true)));

// ---- the hook as Claude Code runs it --------------------------------------------------------
function run(stdin) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, [HOOK], { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    p.stdout.on('data', (c) => (out += c));
    p.on('close', (code) => resolve({ out, code }));
    p.stdin.end(stdin);
  });
}
const event = (tool_name, command) => JSON.stringify({ tool_name, tool_input: { command } });

for (const [tool, hint] of [['Bash', '|| exit 1'], ['PowerShell', '$LASTEXITCODE']]) {
  const { out, code } = await run(event(tool, 'npm test; git commit -m x'));
  let parsed = {};
  try { parsed = JSON.parse(out); } catch {}
  const msg = parsed.systemMessage ?? '';
  report(
    code === 0 && msg.startsWith('check-gate-warn:') && msg.includes(hint) && msg.includes('`git commit`') && msg.includes('`npm test`') &&
      parsed.hookSpecificOutput?.additionalContext === msg && parsed.hookSpecificOutput.permissionDecision === undefined,
    `${tool} event warns with its own dialect's fix and no permission decision`,
    out || `exit=${code}`,
  );
}
for (const [name, stdin] of [['gated command', event('Bash', 'npm test && git commit -m x')], ['malformed stdin', 'not json'], ['no command', '{}']]) {
  const { out, code } = await run(stdin);
  report(code === 0 && out === '', `quiet  | ${name} exits 0 silently`, out || `exit=${code}`);
}

console.log(fails === 0 ? '\nALL PASS' : `\n${fails} FAILED`);
process.exit(fails === 0 ? 0 : 1);
