#!/usr/bin/env node
// PreToolUse hook, matcher: Bash|PowerShell|mcp__terminal__run_in_terminal. A gate the next command
// does not depend on is not a gate: warns when one command runs a check (tests, lint, type check,
// build) and then commits, pushes or deploys whether or not that check passed.
// `npm run lint; git commit` commits after a red lint, and in Windows PowerShell 5.1 `;` runs the
// next command whatever the last returned. docs/SKILL_PROPOSALS_2026-12-07.md, Tier 2,
// prove-it-can-fail row; built as a hook rather than skill text (2026-12-26).
//
// Counts as gated, so quiet: `check && commit`; `check || exit 1` (or return/throw, bare or in a
// { } block); a test of $?, $LASTEXITCODE or PIPESTATUS straight after the check, directly or
// through a variable; `set -e` before the check; the check as an `if` condition.
// Warns: `;` or a newline between them; `|| true` or `|| echo`; and in POSIX shells a piped check
// (`npm test | tail && git commit` commits on tail's status) without `pipefail`.
//
// NOT caught: a check that failed in an EARLIER tool call (this reads one command and keeps no
// state); a check or commit inside `bash -c`, a script file or a function; a check this file does
// not name; a PowerShell pipeline followed by `&&`; an `if` whose failing branch does not stop.
// Warn-only (R-21). Fail-open: any error exits 0 silently.

import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PREFIX = 'check-gate-warn:';
const TERM = 'mcp__terminal__run_in_terminal';

/** Drop heredoc bodies and here-strings: their lines are data. */
function dropBodies(command, ps) {
  if (ps) return command.replace(/@(['"])\r?\n[\s\S]*?\r?\n\1@/g, 'q');
  const out = [];
  const waiting = [];
  for (const line of command.split(/\r?\n/)) {
    if (waiting.length) {
      if (line.replace(/^\t+/, '') === waiting[0]) waiting.shift();
      continue;
    }
    out.push(line);
    for (const m of line.matchAll(/(?<!<)<<(?!<)-?\s*\\?(['"]?)([A-Za-z_]\w*)\1/g)) waiting.push(m[2]);
  }
  return out.join('\n');
}

/**
 * Split a command into statements. Each is { text, piped, op, brace }: `text` holds the pipeline
 * with quoted prose replaced by `q`, `op` is what joins it to the next statement (&&, ||, ;, &).
 */
export function statements(command, ps) {
  const src = dropBodies(command, ps);
  const esc = ps ? '`' : '\\';
  const out = [];
  let text = '';
  let piped = false;
  const parens = []; // true where `(` opened a group, not `$(` or an argument
  const flush = (op) => {
    if (text.trim()) out.push({ text: text.trim(), piped, op, brace: null });
    else if (op !== ';' && out.length && out[out.length - 1].brace === '}') out[out.length - 1].op = op;
    else return; // an empty statement (a newline after &&) keeps the operator already recorded
    text = '';
    piped = false;
  };
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    const next = src[i + 1] ?? '';
    const prev = src[i - 1] ?? '';
    if (c === esc) {
      if (next !== '\n' && next !== '\r') text += next;
      else if (next === '\r') i++;
      i++;
      continue;
    }
    if (c === '"' || c === "'") {
      let body = '';
      let j = i + 1;
      for (; j < src.length && src[j] !== c; j++) {
        if (c === '"' && src[j] === esc) j++;
        body += src[j] ?? '';
      }
      // A word-like string (a path, "$?", "$f") is kept; anything else is prose.
      text += /^[^\s;&|<>{}()#'"]*$/.test(body) ? body : `q${/\.(?:test|spec)\.\w+$/.exec(body)?.[0] ?? ''}`;
      i = j;
      continue;
    }
    if (c === '#' && /^$|[\s;&|()]/.test(prev)) {
      while (i + 1 < src.length && src[i + 1] !== '\n') i++;
      continue;
    }
    if (c === '$' && next === '{') {
      const end = src.indexOf('}', i);
      if (end > 0) { text += src.slice(i, end + 1); i = end; continue; }
    }
    if (c === '&' && next === '&') { flush('&&'); i++; continue; }
    if (c === '|' && next === '|') { flush('||'); i++; continue; }
    if (c === '|') { piped = true; text += ' | '; if (next === '&') i++; continue; }
    if (c === '&' && prev !== '>' && prev !== '<' && next !== '>') { flush('&'); continue; }
    if (c === ';' || c === '\n') { flush(';'); continue; }
    let brace = c === '{' || c === '}' ? c : null;
    if (c === '(') {
      parens.push(!text.trim());
      if (parens.at(-1)) brace = '{';
    } else if (c === ')' && parens.pop()) brace = '}';
    if (brace) {
      flush(';');
      text = '';
      out.push({ text: '', piped: false, op: ';', brace });
      continue;
    }
    text += c === '(' || c === ')' ? ' ' : c;
  }
  flush('');
  // A group exits with its last statement's status, so that statement takes the group's operator.
  for (let k = 1; k < out.length; k++) if (out[k].brace === '}' && !out[k - 1].brace) out[k - 1].op = out[k].op;
  return out;
}

const LEAD = /^(?:(?:if|elif|while|until|then|do|else|time|sudo|nohup|env|!)\s+|timeout\s+(?:-\S+\s+)*\d\S*\s+|(?:[A-Za-z_]\w*|\$env:\w+)\s*=\s*[^\s$]*\s+)+/;
const bare = (stage) => stage.trim().replace(LEAD, '');

const RUNNER = String.raw`(?:(?:npx|bunx|pnpm\s+(?:exec|dlx)|yarn\s+dlx|poetry\s+run|uv\s+run)\s+(?:-\S+\s+)*)?`;
const SCRIPT = String.raw`(?:test|lint|check|typecheck|type-check|tsc|build|verify|validate|ci)(?:[:_-][\w:.-]*)?`;
const CHECK = new RegExp(
  '^' + RUNNER + '(?:' + [
    String.raw`(?:npm|pnpm|yarn|bun)(?:\.cmd)?\s+(?:(?:--prefix|--filter|-C|-w|--workspace)\s+\S+\s+)*(?:run(?:-script)?\s+)?(?:${SCRIPT}|t)`,
    String.raw`node(?:\.exe)?\s+(?:-\S+\s+)*(?:--test|\S*\.(?:test|spec)\.[cm]?[jt]s|\S*(?<![\w-])check-[\w-]+\.[cm]?js)`,
    String.raw`(?:python3?|py)(?:\.exe)?\s+(?:-[IuB]+\s+)*-m\s+(?:pytest|unittest|mypy|ruff|flake8)`,
    'pytest', 'vitest', 'jest', 'mocha', 'tsc', 'eslint', 'pyright', 'mypy', 'flake8', 'ruff',
    String.raw`biome\s+(?:check|lint|ci)`,
    String.raw`playwright\s+test`,
    String.raw`cargo\s+(?:test|check|clippy|build)`,
    String.raw`go\s+(?:test|vet|build)`,
    String.raw`dotnet\s+(?:test|build)`,
    String.raw`deno\s+(?:test|lint|check)`,
    String.raw`(?:make|mvn|gradle|\./gradlew)\s+(?:test|check|lint|verify|build)`,
    String.raw`(?:(?:bash|sh|pwsh|powershell)\s+(?:-\S+\s+)*)?\S*(?<![\w-])(?:test|lint|check)[\w-]*\.(?:sh|ps1)`,
  ].join('|') + String.raw`)(?![\w./:=-])`,
);
const HARMLESS = /\s--?(?:version|help|watch)(?![\w-])/;

const GIT = String.raw`git(?:\.exe)?\s+(?:(?:-C|-c)\s+\S+\s+|--[\w-]+(?:=\S+)?\s+)*`;
const ACTION = new RegExp(
  '^' + RUNNER + '(?:' + [
    GIT + '(?:commit|push)',
    String.raw`gh\s+pr\s+merge`,
    String.raw`vercel\s+(?:deploy|--prod)`,
    String.raw`wrangler\s+(?:pages\s+)?(?:deploy|publish)`,
    String.raw`(?:netlify|firebase|fly|flyctl)\s+deploy`,
    String.raw`supabase\s+(?:db\s+push|functions\s+deploy|migration\s+up)`,
    String.raw`(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?deploy(?:[:_-][\w:.-]*)?`,
    String.raw`npm\s+publish`,
  ].join('|') + String.raw`)(?![\w./:=-])`,
);

const STATUS = /\$\?|\$LASTEXITCODE\b|PIPESTATUS/i;
const STOPS = /^(?:exit|return|throw)(?![\w-])/i;
const escapeRe = (s) => s.replace(/[$.*+?^{}()|[\]\\]/g, '\\$&');

/** Index of the brace closing the group opened at k. */
function closing(list, k) {
  let depth = 0;
  for (let e = k; e < list.length; e++) {
    if (list[e].brace === '{') depth++;
    if (list[e].brace === '}' && --depth === 0) return e;
  }
  return list.length;
}

/** Statements that run when the `||` before index k fires: one statement, or a { } block. */
function branch(list, k) {
  if (list[k]?.brace !== '{') return list[k] ? [list[k]] : [];
  return list.slice(k + 1, closing(list, k));
}

/** Is `variable` tested between `from` and the action in a way the action depends on? */
function tested(list, from, action, variable) {
  const use = new RegExp(`\\$\\{?${escapeRe(variable)}(?!\\w)`, 'i');
  for (let k = from; k < action; k++) if (!list[k].brace && use.test(list[k].text) && decides(list, k)) return true;
  return false;
}

/** Does the test at k decide what runs next: an `if`, or a test joined by && or `|| exit`? */
function decides(list, k) {
  const s = list[k];
  if (/^(?:if|elif|case|switch|exit|return)\b/i.test(s.text)) return true;
  if (!/^(?:test\s|\[)/.test(s.text)) return false; // `echo $? && commit` tests nothing
  if (s.op === '&&') return true;
  return s.op === '||' && branch(list, k + 1).some((b) => STOPS.test(bare(b.text)));
}

/** Does the command from `action` on depend on the check at statement i having passed? */
function gated(list, i, action, { ps, errexit, pipefail }) {
  const check = list[i];
  if (/^(?:if|elif|while|until)\s/.test(check.text)) return true; // the check is a condition
  const masked = !ps && check.piped && !pipefail;
  if (errexit && !masked && check.op === ';') return true;
  let chained = true; // only && so far, so a later || still answers for this check
  for (let k = i; k < action; k++) {
    const s = list[k];
    // `check && { ...; commit; }`: everything in the group depends on the check.
    if (s.brace === '{' && k > i && chained && !masked && list[k - 1].op === '&&' && closing(list, k) > action) return true;
    if (s.brace) continue;
    if (k > i && STATUS.test(s.text) && (!masked || /PIPESTATUS/.test(s.text))) {
      // Only the status of what ran immediately before is still the check's.
      const straight = list.slice(i + 1, k).every((b) => b.brace) || chained;
      const kept = /^\$?([A-Za-z_]\w*)\s*=/.exec(s.text);
      if (straight && (kept ? tested(list, k + 1, action, kept[1]) : decides(list, k))) return true;
    }
    if (s.op === '||' && chained && !masked) {
      const run = branch(list, k + 1);
      if (run.some((b) => STOPS.test(bare(b.text)))) return true;
      const flag = /^\$?([A-Za-z_]\w*)\s*=/.exec(run[0]?.text ?? '');
      if (flag && tested(list, k + 2, action, flag[1])) return true;
    }
    if (s.op !== '&&') chained = false;
  }
  return chained && !masked;
}

/** The first check the command's commit, push or deploy does not depend on, or null. */
export function ungated(command, ps = false) {
  const list = statements(command, ps);
  const opts = { ps, errexit: false, pipefail: false };
  const checks = [];
  let loopVar = null; // `for f in <test files>`: what runs $f inside it is a check
  for (let j = 0; j < list.length; j++) {
    const s = list[j];
    if (s.brace) continue;
    const loop = /^for\s+(\w+)\s+in\s.*\.(?:test|spec)\./.exec(s.text);
    if (loop) loopVar = loop[1];
    if (/^done\b/.test(s.text)) loopVar = null;
    if (!ps && /^set\s/.test(s.text)) {
      if (/\s-[a-zA-Z]*e|errexit/.test(s.text)) opts.errexit = true;
      if (/pipefail/.test(s.text)) opts.pipefail = true;
    }
    if (ps && /^\$PSNativeCommandUseErrorActionPreference\s*=\s*\$true/i.test(s.text)) opts.errexit = true;
    const stages = s.text.split(' | ').map(bare);
    const action = stages.map((t) => !/\s--dry-run\b/.test(t) && ACTION.exec(t)).find(Boolean);
    if (action) {
      const open = checks.find((c) => !gated(list, c.i, j, { ...opts, errexit: c.errexit }));
      if (open) return { check: open.name, action: action[0] };
    }
    const found = CHECK.exec(stages[0]);
    const looped = loopVar && new RegExp(`^(?:node|python3?|bash|sh)\\s.*\\$\\{?${loopVar}\\b`).exec(stages[0]);
    if ((found && !HARMLESS.test(stages[0])) || looped) checks.push({ i: j, name: (found || looped)[0], errexit: opts.errexit });
  }
  return null;
}

function main(raw) {
  const evt = JSON.parse(raw);
  const command = typeof evt.tool_input?.command === 'string' ? evt.tool_input.command : '';
  const ps = evt.tool_name === 'PowerShell' || (evt.tool_name === TERM && process.platform === 'win32');
  const hit = ungated(command, ps);
  if (!hit) return;
  const safe = ps
    ? `Run the check, then \`if ($LASTEXITCODE -eq 0) { ${hit.action} ... }\`; in Windows PowerShell 5.1, \`;\` runs the next command whatever the last returned.`
    : `Join them with \`&&\`, or put \`|| exit 1\` after the check; a piped check also needs \`set -o pipefail\`.`;
  const message = `${PREFIX} \`${hit.action}\` runs here whether or not \`${hit.check}\` passes, so the check gates nothing. ${safe} If the check's result is already known to be good, carry on (prove-it-can-fail).`;
  process.stdout.write(JSON.stringify({ systemMessage: message, hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: message } }));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let raw = '';
  process.stdin.on('data', (c) => (raw += c));
  process.stdin.on('end', () => {
    try { main(raw); } catch {}
    process.exit(0);
  });
}
