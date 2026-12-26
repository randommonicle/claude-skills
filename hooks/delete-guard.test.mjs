#!/usr/bin/env node
// Proves delete-guard.mjs stops a wildcard, recursive or folder delete that lands outside the
// project folder AND stays silent on deletes inside it, on the session's own temporary
// folders, on one named file, and on the delete words appearing as text.
// Every command here is TEXT handed to the hook as an event; none is ever run. The folders it
// looks at are real but throwaway: a pretend home, project and Temp under one mkdtemp folder,
// which is the only thing this file removes.
// Run: node hooks/delete-guard.test.mjs   (--only <text> runs the cases whose name holds it)
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, realpathSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HOOK = join(dirname(fileURLToPath(import.meta.url)), 'delete-guard.mjs');
const WIN = process.platform === 'win32';
const TERM = 'mcp__terminal__run_in_terminal';
const R = String.raw;

// ---- pretend world ---------------------------------------------------------------------
const ROOT = realpathSync.native(mkdtempSync(join(tmpdir(), 'delete-guard-test-')));
const HOME = join(ROOT, 'home');
const PROJ = join(HOME, 'Projects', 'My game'); // a space, as in the real one
const TEMP = join(HOME, 'AppData', 'Local', 'Temp');
const SCRATCH = join(TEMP, 'claude', 's', '4242', 'scratchpad');
const dir = (...p) => mkdirSync(join(...p), { recursive: true });
const file = (...p) => (dir(...p.slice(0, -1)), writeFileSync(join(...p), 'x'));
dir(PROJ, '.git');
dir(HOME, 'Projects', 'Other', '.git');
file(HOME, 'Projects', 'Other', 'src', 'a.txt');
file(HOME, 'Projects', 'My game two', 'a.txt');
file(PROJ, 'build', 'a.txt');
file(PROJ, 'docs', 'steam', 'check', 'a.mjs');
for (const n of ['r1.txt', 'r2.txt', 'notes.txt']) file(TEMP, n);
file(TEMP, 'shared', 'a.txt');
file(TEMP, 'made-by-this-session', 'a.txt');
file(TEMP, 'out', 'a.txt');
dir(TEMP, 'empty');
file(TEMP, 'b1', 'a.txt');
file(TEMP, 'claude', 's', '777', 'scratchpad', 'a.txt'); // another session's
file(SCRATCH, 'work', 'a.txt');
try {
  symlinkSync(join(HOME, 'Projects', 'Other'), join(PROJ, 'linked'), 'junction');
} catch {}

const transcript = (name, started, commands) => {
  const lines = [{ type: 'user', timestamp: started }, ...commands.map((c) => ({ timestamp: started, message: { content: [{ type: 'tool_use', id: 'old', name: 'Bash', input: c } ] } }))];
  writeFileSync(join(ROOT, name), lines.map((l) => JSON.stringify(l)).join('\n'));
  return join(ROOT, name);
};
const HOUR_AGO = new Date(Date.now() - 36e5).toISOString();
const LATER = new Date(Date.now() + 36e5).toISOString();
const MADE = [{ command: 'mkdir -p "$TEMP/made-by-this-session" && mkdir out && mkdir -p "$TEMP/b1" ./scratchpad' }, { command: 'ls shared; echo shared' }];
const T_MADE = transcript('made.jsonl', HOUR_AGO, MADE);
const T_OLD = transcript('old.jsonl', LATER, MADE); // the folder is older than the session

const fwd = (p) => p.replaceAll('\\', '/');
const msys = (p) => (WIN ? fwd(p).replace(/^([A-Za-z]):/, (_, d) => `/${d.toLowerCase()}`) : p);
const [P, T, H, S] = [msys(PROJ), msys(TEMP), msys(HOME), msys(SCRATCH)];
const TMP = WIN ? '/tmp' : TEMP; // in Git Bash /tmp is the shared Temp folder

// ---- cases -------------------------------------------------------------------------------
const CASES = [];
const add = (want) => (name, cmd, o = {}) => CASES.push({ name, cmd, want, ...o });
const stop = add('ask');
const pass = add('allow');
const PS = { tool: 'PowerShell' };
const WINPS = { tool: 'PowerShell', win: true };
const INWIN = { win: true };

// the incident, as the transcript of 2026-12-24 22:51 records it
stop('the incident', `cd "${P}/docs/steam/check"; cat > /dev/null; for a in "mend 1,2,4 houseRate=80" "mend 1,2,4 millTimes=500"; do (echo "== $a"; node repair.mjs $a) > "${TMP}/r$RANDOM.txt" & done; wait; cat ${TMP}/r*.txt; rm ${TMP}/r*.txt`, { where: TEMP });
stop('the incident, last part alone', `rm ${TMP}/r*.txt`, { where: TEMP });

// ---- stop: bash
stop('rm wildcard by Temp path', `rm -f ${T}/r*.txt`);
stop('rm wildcard, quoted folder', `rm "${T}"/r*.txt`);
stop('rm ? and [] wildcards', `rm ${T}/r[12].txt ${T}/note?.txt`);
stop('rm -rf shared folder', `rm -rf ${T}/shared`);
stop('rm -r -f split flags', `rm -r -f ${T}/shared`);
stop('rm --recursive', `rm --recursive ${T}/shared`);
stop('rm -rf another project', `rm -rf "${H}/Projects/Other"`);
stop('rm -rf a sibling whose name starts the same', `rm -rf "${P} two"`);
stop('rm -rf by .. out of the project', 'rm -rf ../Other');
stop('rm -rf by .. in the middle', `rm -rf "${P}/build/../../Other/src"`);
stop('cd to Temp, then wildcard', `cd ${T} && rm r*.txt`);
stop('cd ; wildcard', `cd "${T}"; rm -f *.txt`);
stop('cd in a chain, then rm on the next line', `echo hi && cd ${T}\nrm r*.txt`);
stop('pushd', `pushd ${T}; rm *.txt; popd`);
stop('cd inside a subshell', `(cd ${T} && rm r*.txt)`);
stop('current folder already outside', 'rm r*.txt', { cwd: TEMP });
stop('variable for the folder', `T=${T}; rm -f $T/r*.txt`);
stop('variable, quoted', `T="${T}"; rm -f "$T"/r*.txt`);
stop('wildcard held in the variable', `F="${T}/r*.txt"; rm $F`);
stop('$TEMP', 'rm "$TEMP"/r*.txt');
stop('$HOME', 'rm -rf "$HOME/Projects/Other"');
stop('~', 'rm -rf ~/Projects/Other');
stop('command held in a variable', `R=rm; $R -rf ${T}/shared`);
stop('unknown variable', 'rm -rf "$SOMEWHERE"');
stop('unknown variable with a tail', 'rm -rf "$SOMEWHERE/build"');
stop('unknown variable, no flags', 'rm $LIST');
stop('unknown folder, wildcard', 'rm -f "$SOMEWHERE"/*.txt');
stop('answer of a command', 'rm -rf "$(node where.mjs)"');
stop('for loop over a wildcard', `for f in ${T}/r*.txt; do rm "$f"; done`);
stop('while read loop', `ls ${T}/r*.txt | while read f; do rm "$f"; done`);
stop('find -delete', `find ${T} -name 'r*.txt' -delete`);
stop('find -exec rm', `find ${T} -name 'r*.txt' -exec rm {} \\;`);
stop('find -exec rm +', `find ${T} -type d -name old -exec rm -rf {} +`);
stop('find | xargs rm', `find ${T} -name 'r*.txt' -print0 | xargs -0 rm -f`);
stop('ls | xargs rm', `cd ${T} && ls r*.txt | xargs rm`);
stop('xargs -I', `ls ${T}/r*.txt | xargs -I{} rm {}`);
stop('git clean elsewhere', `git -C "${H}/Projects/Other" clean -fd`);
stop('cd elsewhere, git clean', `cd "${H}/Projects/Other" && git clean -fdx`);
stop('git worktree remove --force', `git worktree remove --force "${H}/Projects/Other"`);
stop('bash -c', `bash -c "rm -rf ${T}/shared"`);
stop('bash -c with a cd', `bash -c 'cd ${T} && rm r*.txt'`);
stop('bash heredoc', `bash <<'EOF'\nrm -rf ${T}/shared\nEOF`);
stop('eval', `eval "rm -rf ${T}/shared"`);
stop('trap', `trap 'rm -rf ${T}/shared' EXIT`);
stop('function', `tidy() { rm -rf "$D"; }; D=${T}/shared; tidy`);
stop('sudo, env, full path', `sudo env A=1 /usr/bin/rm -rf ${T}/shared`);
stop('backslash-escaped name', `\\rm -rf ${T}/shared`);
stop('quoted name', `"rm" -rf ${T}/shared`);
stop('after a heredoc commit', `git commit -m "$(cat <<'EOF'\nDon't delete (yet\nEOF\n)" && rm -rf ${T}/shared`);
stop('inside $( )', `echo "$(rm -rf ${T}/shared)"`);
stop('rimraf', `npx rimraf ${T}/shared`);
stop('brace list', `rm -rf ${T}/{shared,out}`);
stop('one bad target among good', `rm -rf build ${T}/shared`);
stop('if ... then', `if [ -d ${T}/shared ]; then rm -rf ${T}/shared; fi`);
stop('the project folder itself', `rm -rf "${P}"`);
stop('the project folder from inside', 'rm -rf .');
stop('everything at the top of the project', 'rm -rf *');
stop('empty variable would reach the project folder', `rm -rf "${P}/$NAME"`);
stop('git history', 'rm -rf .git');
stop('Temp itself', `rm -rf ${T}`);
stop('ssh', "ssh box 'rm -rf /srv/data'");
stop('wsl', 'wsl rm -rf /mnt/c/Users/x');
stop('unreadable command that looks like one', `rm -rf ${T}/shared "unclosed`);
stop('folder this session only looked at', `rm -rf ${T}/shared`, { transcript: T_MADE });
stop('folder older than the session', `rm -rf ${T}/made-by-this-session`, { transcript: T_OLD });
stop('short name made somewhere else', `rm -rf ${T}/out`, { transcript: T_MADE });
stop("another session's scratchpad", `rm -rf ${T}/claude/s/777/scratchpad`, { transcript: T_MADE });
stop('something moved in first', `mv "${H}/Projects/Other" ${T}/new-one && rm -rf ${T}/new-one`);
if (WIN) {
  stop('mixed case path', `rm -rf ${T.toUpperCase().replace(/^\/C/, '/c')}/shared`);
  stop('C:\\ path in quotes', `rm -rf "${TEMP}\\shared"`);
  stop('C:/ path', `rm -rf ${fwd(TEMP)}/shared`);
  stop('cmd del', `cmd //c "del /q ${TEMP}\\r*.txt"`);
  stop('cmd rd /s', `cmd /c rd /s /q "${TEMP}\\shared"`);
  stop('cmd %TEMP%', 'cmd /c "del /q %TEMP%\\r*.txt"');
  stop('cmd del on a folder', `cmd /c "del /q ${TEMP}\\shared"`);
  stop('powershell from bash', `powershell -NoProfile -Command "Remove-Item '${TEMP}\\r*.txt'"`);
  stop('powershell from bash, $env', 'powershell -Command "Remove-Item \\$env:TEMP\\\\r*.txt"');
  stop('long-path prefix under cmd', `cmd /c rd /s /q "\\\\?\\${TEMP}\\shared"`);
  stop('through a link out of the project', 'rm -rf linked/');
}

// ---- stop: scripts on one line
stop('python shutil.rmtree', `python -c "import shutil; shutil.rmtree('${fwd(TEMP)}/shared')"`);
stop('python glob loop', `python -c "import glob,os\nfor f in glob.glob('${fwd(TEMP)}/r*.txt'): os.remove(f)"`);
stop('python heredoc, Path.glob', `python - <<'EOF'\nfrom pathlib import Path\nT = Path('${fwd(TEMP)}')\nfor p in T.glob('r*.txt'):\n    p.unlink()\nEOF`);
stop('python gettempdir', `python3 -c "import shutil,tempfile,os; shutil.rmtree(os.path.join(tempfile.gettempdir(), 'shared'))"`);
stop('python os.system', `python -c "import os; os.system('rm -rf ${T}/shared')"`);
stop('node rmSync', `node -e "require('fs').rmSync('${fwd(TEMP)}/shared',{recursive:true,force:true})"`);
stop('node readdir loop', `node -e "const fs=require('fs');for(const f of fs.readdirSync('${fwd(TEMP)}'))fs.unlinkSync('${fwd(TEMP)}/'+f)"`);
stop('node heredoc', `node - <<'EOF'\nimport fs from 'fs';\nconst d = '${fwd(TEMP)}/shared';\nfs.rmSync(d, { recursive: true });\nEOF`);
stop('node execSync', `node -e "require('child_process').execSync('rm -rf ${T}/shared')"`);
stop('perl unlink glob', `perl -e 'unlink glob("${T}/r*.txt")'`);
stop('ruby rm_rf', `ruby -e 'require "fileutils"; FileUtils.rm_rf("${T}/shared")'`);

stop('script written and run by one command', `cat > tidy.sh <<'EOF'\nrm -f ${TMP}/c_*.jpg\nEOF\nbash tidy.sh`);
stop('python script written and run by one command', `cat > tidy.py <<'EOF'\nimport shutil\nshutil.rmtree('${fwd(TEMP)}/shared')\nEOF\npython tidy.py`);

// ---- stop: PowerShell
stop('Remove-Item wildcard', 'Remove-Item "$env:TEMP/r*.txt"', PS);
stop('Remove-Item -Recurse', 'Remove-Item -Recurse -Force "$env:TEMP/shared"', PS);
stop('path first, flags after', 'Remove-Item $env:TEMP/shared -Recurse -Force -ErrorAction SilentlyContinue', PS);
stop('folder without -Recurse', 'Remove-Item "$env:TEMP/shared"', PS);
stop('aliases', 'ri $env:TEMP/r*.txt; del $env:TEMP/r*.txt', PS);
stop('rm -r in PowerShell', 'rm -r $env:TEMP/shared', PS);
stop('Set-Location first', 'Set-Location $env:TEMP; Remove-Item r*.txt', PS);
stop('Get-ChildItem | Remove-Item', 'Get-ChildItem $env:TEMP -Filter r*.txt | Remove-Item -Force', PS);
stop('with Where-Object', "Get-ChildItem $env:TEMP | Where-Object { $_.Name -like 'r*' } | Remove-Item", PS);
stop('ForEach-Object', 'gci $env:TEMP | % { Remove-Item $_.FullName }', PS);
stop('foreach over a variable', '$old = Get-ChildItem $env:TEMP -Filter r*.txt\nforeach ($f in $old) { Remove-Item $f.FullName }', PS);
stop('variable folder', '$t = "$env:TEMP/shared"; Remove-Item $t -Recurse', PS);
stop('Join-Path', "Remove-Item (Join-Path $env:TEMP 'shared') -Recurse -Force", PS);
stop('Join-Path in a variable', "$t = Join-Path $env:TEMP 'shared'\nif (Test-Path $t) { Remove-Item -LiteralPath $t -Recurse }", PS);
stop('GetTempPath', "Remove-Item ([IO.Path]::GetTempPath() + 'shared') -Recurse", PS);
stop('[IO.Directory]::Delete', "[System.IO.Directory]::Delete(\"$env:TEMP/shared\", $true)", PS);
stop('.Delete($true)', '(Get-Item "$env:TEMP/shared").Delete($true)', PS);
stop('try block', 'try { Remove-Item $env:TEMP/shared -Recurse } catch {}', PS);
stop('unknown variable', 'Remove-Item $where -Recurse', PS);
stop('block run by the call operator', '& { Remove-Item $env:TEMP/shared -Recurse }', PS);
stop('block run by the call operator, piped on', '& { Remove-Item $env:TEMP/shared -Recurse } 2>$null | Out-Null', PS);
stop('block that takes the folder', '& { param($p) Remove-Item $p -Recurse } $env:TEMP/shared', PS);
stop('block kept in a variable', '$b = { Remove-Item $env:TEMP/shared -Recurse }; & $b', PS);
stop('-Include', 'Remove-Item $env:TEMP -Include *.txt -Recurse', PS);
stop('comma list', 'Remove-Item build, $env:TEMP/shared -Recurse', PS);
stop('Invoke-Expression', 'iex "Remove-Item $env:TEMP/shared -Recurse"', PS);
stop('git clean elsewhere', 'git -C "$HOME/Projects/Other" clean -fd', PS);
stop('encoded command', `powershell -EncodedCommand ${Buffer.from('Remove-Item $env:TEMP/shared -Recurse', 'utf16le').toString('base64')}`, PS);
stop('cmd from PowerShell', 'cmd /c "rd /s /q %TEMP%\\shared"', WINPS);
stop('backslash path', `Remove-Item '${TEMP}\\shared' -Recurse`, WINPS);
stop('\\\\?\\ path', `Remove-Item -LiteralPath '\\\\?\\${TEMP}\\shared' -Recurse`, WINPS);
stop('registry', 'Remove-Item HKCU:\\Software\\Thing -Recurse', WINPS);
stop('Terminal panel, relative path, folder unknown', WIN ? 'Remove-Item r*.txt' : 'rm r*.txt', { tool: TERM });
stop('Terminal panel, full path', WIN ? 'Remove-Item "$env:TEMP\\r*.txt"' : `rm ${T}/r*.txt`, { tool: TERM });

// ---- pass: inside the project, or the session's own
pass('folder in the project', 'rm -rf build');
pass('wildcard in the project', 'rm -f docs/*.tmp *.log');
pass('project by full path', `rm -rf "${P}/build"`);
pass('project from a folder below', 'rm -rf ../../../build', { cwd: join(PROJ, 'docs', 'steam', 'check') });
pass('cd into the project', `cd "${P}" && rm -rf build/*`);
pass('from outside, cd into the project', `cd "${P}/docs"; rm -rf steam`, { cwd: TEMP });
pass('git clean in the project', 'git clean -fdx');
pass('git clean -n elsewhere', `git -C "${H}/Projects/Other" clean -nd`);
pass('find -delete in the project', "find build -name '*.o' -delete");
pass('find without delete', `find ${T} -name 'r*.txt'`);
pass('find | xargs grep', `find ${T} -name 'r*.txt' | xargs grep delete`);
pass('unknown name below a project folder', 'for n in $(seq 3); do rm -rf build/mut$n; done');
pass('scratchpad', `rm -rf ${S}/work`);
pass('scratchpad wildcard', `S=${S}; rm -f $S/*.json "$S"/work/*`);
pass('mktemp folder', 'D=$(mktemp -d); cp a.txt $D; rm -rf "$D"');
pass('mktemp trap', `T=$(mktemp -d)\ntrap 'rm -rf "$T"' EXIT\necho hi > "$T/x"`);
pass('folder made by the same command', `mkdir -p ${T}/dg-9f3 && cp a.txt ${T}/dg-9f3/ && rm -rf ${T}/dg-9f3`);
pass('wildcard in a folder made by the same command', `D=${T}/dg-9f3; mkdir -p $D; rm -f $D/*.txt; rmdir $D`);
pass('name with the process number', `D=${T}/dg-$$; mkdir $D; rm -rf $D`);
pass('folder this session made earlier', `rm -rf ${T}/made-by-this-session`, { transcript: T_MADE });
pass('wildcard in a folder this session made earlier', `rm ${T}/made-by-this-session/*.txt`, { transcript: T_MADE });
pass('trap that uses a folder named further down', `trap 'rm -rf "$D"' EXIT\nD=build; mkdir -p $D`);
pass('short name, made by its full path', `rm -rf ${T}/b1`, { transcript: T_MADE });
pass('empty folder', `rm -rf ${T}/empty`);
pass('rmdir', `rmdir ${T}/shared`);
pass('one named file', `rm -f ${T}/r1.txt ${T}/notes.txt`);
pass('one named file, rm -rf', `rm -rf ${T}/r1.txt`);
pass('one named file in an unknown folder', 'rm -f "$SOMEWHERE/notes.txt"');
pass('quoted star is a plain character', `rm "${T}/r*.txt"`);
pass('python mkdtemp', 'python -c "import tempfile,shutil; d=tempfile.mkdtemp(); shutil.rmtree(d)"');
pass('python in the project', `python -c "import shutil; shutil.rmtree('build')"`);
pass('node in the project', `node -e "require('fs').rmSync('build',{recursive:true})"`);
pass('Remove-Item in the project', 'Remove-Item build -Recurse -Force', PS);
pass('Get-ChildItem in the project', 'Get-ChildItem . -Filter *.tmp -Recurse | Remove-Item', PS);
pass('block run by the call operator, in the project', '& { Remove-Item build -Recurse }', PS);
pass('program held in a variable', '& $exe clean --all', PS);
pass('Remove-Item one file', 'Remove-Item "$env:TEMP/r1.txt" -ErrorAction SilentlyContinue', PS);
pass('Remove-Item -WhatIf', 'Remove-Item $env:TEMP/r*.txt -WhatIf', PS);
pass('New-Item folder of its own', '$d = Join-Path $env:TEMP ([guid]::NewGuid().ToString()); New-Item -ItemType Directory $d | Out-Null; Remove-Item $d -Recurse', PS);
pass('Remove-Item Env:', 'Remove-Item Env:FOO', PS);

// ---- pass: the words as text
pass('echo', 'echo "rm -rf /"');
pass('echo without quotes', 'echo then run rm -rf ~/x');
pass('commit message', 'git commit -m "Delete the old folder; rm -rf /tmp/* is banned"');
pass('commit heredoc', `git commit -m "$(cat <<'EOF'\nIt's a guard: rm -rf ${T}/shared; del *.*\n(don't) delete\nEOF\n)"`);
pass('commit heredoc with one apostrophe', `git commit -m "$(cat <<'EOF'\nThe guard doesn't stop this: (\nrm -rf ${T}/shared\nEOF\n)"`);
pass('commit -F heredoc', `git commit -F - <<EOF\nrm -rf ${T}/shared\nEOF`);
pass('grep pattern', `grep -rn "rm -rf\\|Remove-Item" ${T}`);
pass('comment', `ls # rm -rf ${T}/shared`);
pass('writing a file that mentions it', `cat > notes.md <<'EOF'\nrm -rf ${T}/shared\nEOF`);
pass('python string', `python - <<'EOF'\ns = "shutil.rmtree('/')"\nprint(s) # os.remove(x)\nEOF`);
pass('node string', `node -e "console.log('fs.rmSync(x)')"`);
pass('gh --delete-branch', 'gh pr merge 1 --squash --delete-branch');
pass('git branch -D, git rm --cached', 'git branch -D old; git rm --cached x');
pass('SQL', `psql -c "DELETE FROM t WHERE id = 1"`);
pass('docker --rm', 'docker run --rm -v x:/y image');
pass('dotnet clean', 'dotnet clean && npm run clean');
pass('del as a variable', "node -e \"const del = a => a * 2; del(4)\"");
pass('Write-Output', 'Write-Output "Remove-Item $env:TEMP/* -Recurse"', PS);
pass('here-string commit', "git commit -m @'\nDon't Remove-Item $env:TEMP/* -Recurse\n'@", PS);
pass('Select-String', "Select-String -Path x.ps1 -Pattern 'Remove-Item .* -Recurse'", PS);
pass('no delete at all', 'ls -la && node --version');

// ---- which decision, and what it says
const bypass = { mode: 'bypassPermissions' };
CASES.push({ name: 'denied under bypassPermissions', cmd: `rm ${T}/r*.txt`, want: 'deny', ...bypass });
CASES.push({ name: 'denied under dontAsk', cmd: `rm ${T}/r*.txt`, want: 'deny', mode: 'dontAsk' });
CASES.push({ name: 'denied while an unattended run holds the lease', cmd: `rm ${T}/r*.txt`, want: 'deny', lease: 'DRIVER someone\n' });
CASES.push({ name: 'asked when the lease is free', cmd: `rm ${T}/r*.txt`, want: 'ask', lease: 'DRIVER none\n' });
for (const mode of ['default', 'auto', 'acceptEdits', 'plan', undefined]) CASES.push({ name: `asked under ${mode}`, cmd: `rm ${T}/r*.txt`, want: 'ask', mode });
pass('allowed under bypassPermissions too', 'rm -rf build', bypass);
stop('no project folder known', 'rm -rf build', { project: '' });
stop('session opened on the home folder', `rm -rf "${H}/Projects/Other"`, { project: HOME, cwd: HOME });
stop('session opened on the folder of projects', 'rm -rf Other', { project: join(HOME, 'Projects'), cwd: join(HOME, 'Projects') });

// ---- run -----------------------------------------------------------------------------------
function fire(c) {
  return new Promise((resolve) => {
    const lease = join(ROOT, `lease-${CASES.indexOf(c)}.txt`);
    if (c.lease) writeFileSync(lease, c.lease);
    const env = { ...process.env, TEMP, TMP: TEMP, TMPDIR: TEMP, HOME, USERPROFILE: HOME, CLAUDE_PROJECT_DIR: c.project ?? PROJ, PROPOS_LEASE_FILE: lease };
    const p = spawn(process.execPath, [HOOK], { stdio: ['pipe', 'pipe', 'pipe'], env, windowsHide: true });
    let out = '';
    let err = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    p.on('close', (code) => resolve({ out, err, code }));
    p.stdin.end(
      JSON.stringify({ tool_name: c.tool ?? 'Bash', cwd: c.cwd ?? PROJ, permission_mode: 'mode' in c ? c.mode : 'default', scratchpad_dir: SCRATCH, session_id: 'sess-1', transcript_path: c.transcript, tool_input: { command: c.cmd } }),
    );
  });
}

const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null;
const list = CASES.filter((c) => (WIN || !c.win) && (!only || c.name.includes(only)));
let fails = 0;
const queue = [...list];
await Promise.all(
  Array.from({ length: 6 }, async () => {
    for (let c = queue.shift(); c; c = queue.shift()) {
      const r = await fire(c);
      let got = 'allow';
      let why = '';
      try {
        if (r.out) ({ permissionDecision: got, permissionDecisionReason: why } = JSON.parse(r.out).hookSpecificOutput);
      } catch {
        got = 'bad output';
      }
      const label = `${c.want === 'allow' ? 'pass' : 'stop'}: ${c.name} [${c.tool ?? 'Bash'}]`;
      const lands = !c.where || why.toLowerCase().includes(`lands in: ${fwd(c.where).toLowerCase()}`);
      const says = lands && (c.want === 'allow' || (/^delete-guard: /.test(why) && /Delete: \S/.test(why) && (c.want === 'deny') === /Refused outright/.test(why)));
      if (got === c.want && says && r.code === 0 && !r.err) continue;
      fails++;
      console.log(`FAIL  ${label}: wanted ${c.want}, got ${got}, exit ${r.code}\n      ${c.cmd.slice(0, 160).replace(/\n/g, ' / ')}\n      ${(why || r.err).slice(0, 300).replace(/\n/g, ' / ')}`);
    }
  }),
);
if (!only) {
  // The two event shapes that carry no command must be silent and clean.
  for (const body of ['', '{"tool_name":"Bash","tool_input":{}}']) {
    const p = spawn(process.execPath, [HOOK], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    p.stdin.end(body);
    const code = await new Promise((r) => p.on('close', r));
    if (code !== 0 || out) fails++, console.log(`FAIL  event without a command: exit ${code}, printed ${out.slice(0, 200)}`);
  }
}
rmSync(ROOT, { recursive: true, force: true });
const n = (w) => list.filter((c) => (w === 'allow') === (c.want === 'allow')).length;
console.log(`${fails ? 'FAILED' : 'PASSED'}: ${list.length} commands (${n('stop')} to stop, ${n('allow')} to let through), ${fails} wrong`);
process.exitCode = fails || !list.length ? 1 : 0;
