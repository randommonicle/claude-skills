#!/usr/bin/env node
// PreToolUse hook, matcher: Bash|PowerShell|mcp__terminal__run_in_terminal. Stops a wildcard,
// recursive or folder delete that lands outside the session's project folder.
//
// The incident (Dwarf Colony, 2026-12-24, 22:52). A session ran `rm /tmp/r*.txt` to clear its
// own temporary files. In Git Bash /tmp IS C:\Users\<user>\AppData\Local\Temp, the one folder
// every project on the machine shares, so it also deleted another project's files.
//
// Decision. "ask" where a person can answer. "deny" in bypassPermissions and dontAsk, and
// while an unattended driver holds the lease: an ask is auto-approved unseen in the first
// (push-gate.mjs, 2026-09-17 SECOND finding), and nobody is there to answer in the others.
//
// What passes without a word:
//   - anything inside the project folder (CLAUDE_PROJECT_DIR), except the project folder itself,
//     a bare `*` at its top level, and its .git folder;
//   - the session's own scratchpad;
//   - a folder this session made: one that does not exist yet when the command starts, one named
//     with $$, $RANDOM, mktemp and the like, or one an earlier command in this session's
//     transcript created, whose creation date falls inside the session;
//   - one named file at a time, anywhere; an empty folder; -WhatIf and dry runs.
//
// How a command is read. It is parsed, not pattern-matched: quotes, comments, heredocs, `cd`,
// variables, loops, pipes, bash -c / powershell -Command / cmd /c / eval / trap, find, xargs,
// git clean, and python, node, perl and ruby one-liners. Only a delete in command position
// counts, so the word in a message, a search or a file being written does not. A delete whose
// place cannot be worked out is stopped. If the parser itself fails, a crude pattern decides.
//
// Residual, by design: a guard against mistakes, not a boundary. Passes: a delete inside a
// script file (`node tidy.mjs`, `bash x.sh`, `npm run clean`), a program's own clean-up, a
// mirror copy (robocopy /MIR, rsync --delete), an overwrite, `git worktree remove` without
// --force, a delete through an MCP tool, a delete command built at run time, a link to
// elsewhere nested inside a folder being deleted, and a variable that holds `..`.
import { readFileSync, lstatSync, readdirSync, realpathSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir, tmpdir } from 'node:os';

const WIN = process.platform === 'win32';
const LEASE = process.env.PROPOS_LEASE_FILE || join(homedir(), '.claude', 'propos-overnight-heartbeat.txt');
const MAX_DEPTH = 6;
const MAX_VALUES = 64;

// Private-use characters stand for what plain text cannot carry through an expansion.
const G = '\uE000'; // an active wildcard
const HOLE = '\uE001'; // text that cannot be known from the command
const FRESH = '\uE002'; // a name generated as the command runs, so nobody else's
const LB = '\uE003'; // an unquoted {
const RB = '\uE004'; // an unquoted }
const CM = '\uE005'; // an unquoted ,
const SP = '\uE006'; // a space that splits an unquoted expansion
const plain = (s) => s.replaceAll(G, '*').replaceAll(LB, '{').replaceAll(RB, '}').replaceAll(CM, ',').replaceAll(SP, ' ');
const activate = (s) => s.replace(/[*?[]/g, G);

// ---- lexers ---------------------------------------------------------------------------
// Both return tokens: { t:'word', parts, from, to, join }, { t:'op', v }, { t:'redir', kind, ... }.
// Parts: { k:'lit', s, q }, { k:'var', name, op, q, mem }, { k:'sub', src, q, mem }, { k:'block', src },
// { k:'static', type, name, args }.

function skipQuoted(src, i, ps) {
  const q = src[i++];
  while (i < src.length) {
    if (src[i] === q) {
      if (ps && src[i + 1] === q) i += 2;
      else return i + 1;
    } else if (q === '"' && src[i] === (ps ? '`' : '\\')) i += 2;
    else if (q === '"' && src[i] === '$' && src[i + 1] === '(') i = closing(src, i + 2, ')', ps) + 1;
    else i++;
  }
  throw new Error('unterminated quote');
}

const HEREDOC = /^<<(-?)[ \t]*(?:'([^'\n]*)'|"([^"\n]*)"|\\?([A-Za-z_][\w-]*))/;
function heredocEnd(src, from, tag, dash) {
  let next = from;
  while (next < src.length) {
    const nl = src.indexOf('\n', next);
    const stop = nl === -1 ? src.length : nl;
    const line = src.slice(next, stop).replace(/\r$/, '');
    if ((dash ? line.replace(/^\t+/, '') : line) === tag) return { bodyEnd: next, next: Math.min(stop + 1, src.length) };
    next = stop + 1;
  }
  return { bodyEnd: src.length, next: src.length };
}

function hereString(src, i) {
  const m = /^@(['"])[ \t]*\r?\n/.exec(src.slice(i, i + 80));
  if (!m) return null;
  const end = src.indexOf(`\n${m[1]}@`, i + m[0].length - 1);
  if (end === -1) throw new Error('unterminated here-string');
  return { q: m[1], body: src.slice(i + m[0].length, end), next: end + 3 };
}

// Index of the bracket that closes the one opened just before `i`.
function closing(src, i, close, ps) {
  const open = close === ')' ? '(' : '{';
  let depth = 1;
  const docs = [];
  while (i < src.length) {
    const c = src[i];
    if (c === (ps ? '`' : '\\')) i += 2;
    else if (ps && c === '@' && hereString(src, i)) i = hereString(src, i).next;
    else if (c === "'" || c === '"') i = skipQuoted(src, i, ps);
    else if (c === '#' && /[\s;(]/.test(src[i - 1] ?? ' ')) while (i < src.length && src[i] !== '\n') i++;
    else if (!ps && c === '<' && src.startsWith('<<', i) && src[i + 2] !== '<' && HEREDOC.test(src.slice(i, i + 200))) {
      const m = HEREDOC.exec(src.slice(i, i + 200));
      docs.push({ tag: m[2] ?? m[3] ?? m[4], dash: m[1] === '-' });
      i += m[0].length;
    } else if (c === '\n') {
      i++;
      while (docs.length) {
        const d = docs.shift();
        i = heredocEnd(src, i, d.tag, d.dash).next;
      }
    } else if (c === open) depth++, i++;
    else if (c === close) {
      if (--depth === 0) return i;
      i++;
    } else i++;
  }
  throw new Error(`no closing ${close}`);
}

class Builder {
  constructor() {
    this.toks = [];
    this.parts = null;
    this.redir = null;
    this.join = false;
  }
  add(part, at) {
    if (!this.parts) (this.parts = []), (this.from = at);
    const last = this.parts[this.parts.length - 1];
    if (part.k === 'lit' && last?.k === 'lit' && last.q === part.q) last.s += part.s;
    else this.parts.push(part);
  }
  end(at) {
    if (!this.parts) return;
    const w = { t: 'word', parts: this.parts, from: this.from, to: at, join: this.join };
    this.toks.push(this.redir ? { t: 'redir', kind: this.redir, w, from: this.from, to: at } : w);
    this.parts = null;
    this.redir = null;
    this.join = false;
  }
  op(v, at, len) {
    this.end(at);
    this.toks.push({ t: 'op', v, from: at, to: at + len });
  }
}

const SH_VAR = /^\$(?:([A-Za-z_]\w*)|([0-9@*#?$!-]))/;
function dollarSh(src, i, q) {
  if (src.startsWith('$((', i)) {
    const end = src.indexOf('))', i);
    if (end !== -1) return { part: { k: 'lit', s: HOLE, q }, next: end + 2 };
  }
  if (src[i + 1] === '(') {
    const end = closing(src, i + 2, ')', false);
    return { part: { k: 'sub', src: src.slice(i + 2, end), q }, next: end + 1 };
  }
  if (src[i + 1] === '{') {
    const end = closing(src, i + 2, '}', false);
    const m = /^([!#]?)([A-Za-z_]\w*|[0-9@*#?$!-])(?:\[[^\]]*\])?([\s\S]*)$/.exec(src.slice(i + 2, end));
    return { part: m && !m[1] ? { k: 'var', name: m[2], op: m[3], q } : { k: 'lit', s: HOLE, q }, next: end + 1 };
  }
  const m = SH_VAR.exec(src.slice(i, i + 200));
  if (!m) return { part: { k: 'lit', s: '$', q: true }, next: i + 1 };
  return { part: { k: 'var', name: m[1] ?? m[2], op: '', q }, next: i + m[0].length };
}

function dquoteSh(src, i, b, at) {
  i++;
  b.add({ k: 'lit', s: '', q: true }, at);
  while (src[i] !== '"') {
    if (i >= src.length) throw new Error('unterminated quote');
    if (src[i] === '\\') {
      const n = src[i + 1] ?? '';
      if (n !== '\n') b.add({ k: 'lit', s: '$`"\\'.includes(n) ? n : `\\${n}`, q: true }, at);
      i += 2;
    } else if (src[i] === '$') {
      const d = dollarSh(src, i, true);
      b.add(d.part, at);
      i = d.next;
    } else if (src[i] === '`') {
      const end = src.indexOf('`', i + 1);
      if (end === -1) throw new Error('unterminated backtick');
      b.add({ k: 'sub', src: src.slice(i + 1, end), q: true }, at);
      i = end + 1;
    } else b.add({ k: 'lit', s: src[i++], q: true }, at);
  }
  return i + 1;
}

const SH_ACTIVE = { '*': G, '?': G, '[': G, '{': LB, '}': RB, ',': CM };
function lexSh(src) {
  const b = new Builder();
  const docs = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    const at = b.parts ? b.from : i;
    if (c === '\\') {
      if (src[i + 1] === '\n') i += 2;
      else if (src[i + 1] === '\r' && src[i + 2] === '\n') i += 3;
      else b.add({ k: 'lit', s: src[i + 1] ?? '', q: true }, at), (i += 2);
    } else if (c === ' ' || c === '\t' || c === '\r') b.end(i), i++;
    else if (c === '\n') {
      b.op('\n', i, 1);
      i++;
      while (docs.length) {
        const d = docs.shift();
        const e = heredocEnd(src, i, d.tag, d.dash);
        d.tok.text = src.slice(i, e.bodyEnd);
        i = e.next;
      }
    } else if (c === '#' && !b.parts) while (i < src.length && src[i] !== '\n') i++;
    else if (c === "'") {
      const end = src.indexOf("'", i + 1);
      if (end === -1) throw new Error('unterminated quote');
      b.add({ k: 'lit', s: src.slice(i + 1, end), q: true }, at);
      i = end + 1;
    } else if (c === '"') i = dquoteSh(src, i, b, at);
    else if (c === '$' && src[i + 1] === "'") {
      let k = i + 2;
      let s = '';
      while (k < src.length && src[k] !== "'") {
        if (src[k] === '\\') s += { n: '\n', t: '\t' }[src[k + 1]] ?? src[k + 1], (k += 2);
        else s += src[k++];
      }
      b.add({ k: 'lit', s, q: true }, at);
      i = k + 1;
    } else if (c === '$') {
      const d = dollarSh(src, i, false);
      b.add(d.part, at);
      i = d.next;
    } else if (c === '`') {
      const end = src.indexOf('`', i + 1);
      if (end === -1) throw new Error('unterminated backtick');
      b.add({ k: 'sub', src: src.slice(i + 1, end), q: false }, at);
      i = end + 1;
    } else if ((c === '<' || c === '>') && src[i + 1] === '(') {
      const end = closing(src, i + 2, ')', false);
      b.add({ k: 'sub', src: src.slice(i + 2, end), q: true, proc: true }, at);
      i = end + 1;
    } else if (c === '<' || c === '>') {
      // `2>` and `&>`: the digits belong to the redirect.
      if (b.parts?.length === 1 && b.parts[0].k === 'lit' && /^\d+$/.test(b.parts[0].s)) b.parts = null;
      b.end(i);
      const doc = c === '<' && src[i + 1] === '<' && src[i + 2] !== '<' ? HEREDOC.exec(src.slice(i, i + 200)) : null;
      if (doc) {
        const tok = { t: 'redir', kind: 'doc', text: '', raw: doc[4] === undefined, from: i, to: i + doc[0].length };
        b.toks.push(tok);
        docs.push({ tag: doc[2] ?? doc[3] ?? doc[4], dash: doc[1] === '-', tok });
        i += doc[0].length;
      } else {
        const m = /^(?:<<<|>>|>\||>&|<&|<>|>|<)/.exec(src.slice(i, i + 3));
        b.redir = m[0] === '<<<' ? 'str' : c === '<' ? 'in' : 'out';
        i += m[0].length;
      }
    } else if (c === '&' && src[i + 1] === '>') b.end(i), i++;
    else if (c === ';' || c === '&' || c === '|') {
      const two = src.slice(i, i + 2);
      const v = two === '&&' || two === '||' || two === ';;' || two === '|&' ? two : c;
      b.op(v === '|&' ? '|' : v === ';;' ? ';' : v, i, v.length);
      i += v.length;
    } else if (c === '(' && src[i + 1] === '(' && !b.parts) {
      const end = src.indexOf('))', i);
      if (end === -1) b.op('(', i++, 1);
      else i = end + 2;
    } else if (c === '(' && b.parts?.length === 1 && b.parts[0].k === 'lit' && /^\w+\+?=$/.test(b.parts[0].s)) {
      const end = closing(src, i + 1, ')', false); // an array: X=(a b)
      b.add({ k: 'array', src: src.slice(i + 1, end) }, at);
      i = end + 1;
    } else if (c === '(' || c === ')') b.op(c, i, 1), i++;
    else if (c === '~' && !b.parts && /^~(?:[\\/\s;&|)]|$)/.test(src.slice(i, i + 2))) b.add({ k: 'var', name: 'HOME', op: '', q: true }, i), i++;
    else b.add({ k: 'lit', s: SH_ACTIVE[c] ?? c, q: false }, at), i++;
  }
  b.end(src.length);
  return b.toks;
}

// Member access after a PowerShell value: .FullName, .Delete(), [0].
function members(src, i) {
  const mem = [];
  for (;;) {
    const m = /^\.([A-Za-z_]\w*)/.exec(src.slice(i, i + 100));
    if (m) {
      i += m[0].length;
      if (src[i] === '(') {
        const end = closing(src, i + 1, ')', true);
        mem.push({ name: m[1].toLowerCase(), args: src.slice(i + 1, end) });
        i = end + 1;
      } else mem.push({ name: m[1].toLowerCase() });
    } else if (src[i] === '[' && src.indexOf(']', i) !== -1) i = src.indexOf(']', i) + 1;
    else return { mem, next: i };
  }
}

const PS_VAR = /^\$(?:\{([^}]+)\}|((?:[A-Za-z]+:)?[A-Za-z_]\w*|[_?$^]))/;
function dollarPs(src, i, q) {
  if (src[i + 1] === '(') {
    const end = closing(src, i + 2, ')', true);
    const m = q ? { mem: [], next: end + 1 } : members(src, end + 1);
    return { part: { k: 'sub', src: src.slice(i + 2, end), q, mem: m.mem }, next: m.next };
  }
  const v = PS_VAR.exec(src.slice(i, i + 200));
  if (!v) return { part: { k: 'lit', s: '$', q: true }, next: i + 1 };
  const name = (v[1] ?? v[2]).toLowerCase().replace(/^(?:script|global|local|private|using):/, '');
  const m = q ? { mem: [], next: i + v[0].length } : members(src, i + v[0].length);
  return { part: { k: 'var', name, op: '', q, mem: m.mem }, next: m.next };
}

function expandPs(text, b, at, stop) {
  let i = 0;
  b.add({ k: 'lit', s: '', q: true }, at);
  while (i < text.length) {
    if (stop && text[i] === '"') {
      if (text[i + 1] !== '"') return i + 1;
      b.add({ k: 'lit', s: '"', q: true }, at);
      i += 2;
    } else if (text[i] === '`') b.add({ k: 'lit', s: { n: '\n', t: '\t', r: '\r' }[text[i + 1]] ?? text[i + 1] ?? '', q: true }, at), (i += 2);
    else if (text[i] === '$') {
      const d = dollarPs(text, i, true);
      b.add(d.part, at);
      i = d.next;
    } else b.add({ k: 'lit', s: text[i++], q: true }, at);
  }
  if (stop) throw new Error('unterminated quote');
  return i;
}

function lexPs(src) {
  const b = new Builder();
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    const at = b.parts ? b.from : i;
    const hs = c === '@' ? hereString(src, i) : null;
    if (c === '`') {
      const nl = /^`\r?\n/.exec(src.slice(i, i + 3));
      if (nl) i += nl[0].length;
      else b.add({ k: 'lit', s: src[i + 1] ?? '', q: true }, at), (i += 2);
    } else if (c === ' ' || c === '\t' || c === '\r') b.end(i), i++;
    else if (c === '\n') b.op('\n', i, 1), i++;
    else if (src.startsWith('<#', i)) i = src.indexOf('#>', i) === -1 ? src.length : src.indexOf('#>', i) + 2;
    else if (c === '#' && !b.parts) while (i < src.length && src[i] !== '\n') i++;
    else if (hs) {
      if (hs.q === "'") b.add({ k: 'lit', s: hs.body, q: true }, at);
      else expandPs(hs.body, b, at, false);
      i = hs.next;
    } else if (c === "'") {
      const end = skipQuoted(src, i, true);
      b.add({ k: 'lit', s: src.slice(i + 1, end - 1).replaceAll("''", "'"), q: true }, at);
      i = end;
    } else if (c === '"') i += 1 + expandPs(src.slice(i + 1), b, at, true);
    else if (c === '$') {
      const d = dollarPs(src, i, false);
      b.add(d.part, at);
      i = d.next;
      if (/^(?:[+]?=)(?!=)/.test(src.slice(i, i + 3)) && b.parts.length === 1) b.end(i);
    } else if ((c === '=' || src.startsWith('+=', i)) && !b.parts) {
      const len = c === '=' ? 1 : 2;
      b.add({ k: 'lit', s: src.slice(i, i + len), q: false }, i);
      i += len;
      b.end(i);
    } else if (c === '(' || src.startsWith('@(', i)) {
      const from = c === '(' ? i + 1 : i + 2;
      const end = closing(src, from, ')', true);
      const m = members(src, end + 1);
      b.add({ k: 'sub', src: src.slice(from, end), q: true, mem: m.mem }, at);
      i = m.next;
    } else if (src.startsWith('@{', i)) {
      i = closing(src, i + 2, '}', true) + 1;
      b.add({ k: 'lit', s: HOLE, q: true }, at);
    } else if (c === '{') {
      const end = closing(src, i + 1, '}', true);
      b.end(i);
      b.add({ k: 'block', src: src.slice(i + 1, end) }, i);
      i = end + 1;
      b.end(i);
    } else if (c === '[' && !b.parts) {
      const m = /^\[([\w.]+(?:\[\])?)\](::([A-Za-z_]\w*))?/.exec(src.slice(i, i + 200));
      if (!m) b.add({ k: 'lit', s: c, q: false }, i++);
      else if (!m[2]) i += m[0].length; // a cast
      else {
        i += m[0].length;
        let args = null;
        if (src[i] === '(') {
          const end = closing(src, i + 1, ')', true);
          args = src.slice(i + 1, end);
          i = end + 1;
        }
        const mm = members(src, i);
        b.add({ k: 'static', type: m[1].toLowerCase(), name: m[3].toLowerCase(), args, mem: mm.mem }, at);
        i = mm.next;
      }
    } else if (c === '>' || (/[\d*]/.test(c) && !b.parts && src[i + 1] === '>')) {
      b.end(i);
      const m = /^[\d*]?>>?(?:&\d)?/.exec(src.slice(i, i + 5));
      i += m[0].length;
      if (!m[0].includes('&')) b.redir = 'out';
    } else if (c === ',') b.end(i), (b.join = true), i++;
    else if (c === ';' || c === '&' || c === '|') {
      const two = src.slice(i, i + 2);
      const v = two === '&&' || two === '||' ? two : c;
      b.op(v, i, v.length);
      i += v.length;
    } else if (c === ')' || c === '}') throw new Error(`unexpected ${c}`);
    else b.add({ k: 'lit', s: c, q: false }, at), i++;
  }
  b.end(src.length);
  return b.toks;
}

// cmd.exe: double quotes only, ^ escapes, %VAR%, & | && || separate.
function lexCmd(src) {
  const b = new Builder();
  let i = 0;
  let inq = false;
  while (i < src.length) {
    const c = src[i];
    const at = b.parts ? b.from : i;
    const v = c === '%' ? /^%(?:~\w*)?(?:([A-Za-z_]\w*)%|%?([A-Za-z]))/.exec(src.slice(i, i + 100)) : null;
    if (c === '"') (inq = !inq), b.add({ k: 'lit', s: '', q: true }, at), i++;
    else if (v) b.add({ k: 'var', name: v[1] ?? v[2], op: '', q: true }, at), (i += v[0].length);
    else if (inq) b.add({ k: 'lit', s: c, q: true }, at), i++;
    else if (c === '^') b.add({ k: 'lit', s: src[i + 1] ?? '', q: true }, at), (i += 2);
    else if (/[ \t\r,=]/.test(c)) b.end(i), i++;
    else if (c === '\n' || c === '(' || c === ')') b.op(c === '\n' ? c : ';', i, 1), i++;
    else if (c === '>' || c === '<') b.end(i), (b.redir = 'out'), (i += src[i + 1] === c ? 2 : 1);
    else if (c === '&' || c === '|') {
      const t = src[i + 1] === c ? c + c : c;
      b.op(t === '&' ? ';' : t, i, t.length);
      i += t.length;
    } else b.add({ k: 'lit', s: c, q: false }, at), i++;
  }
  b.end(src.length);
  return b.toks;
}

// ---- values ---------------------------------------------------------------------------

function product(lists) {
  let out = [''];
  for (const l of lists) {
    const next = [];
    for (const a of out) for (const v of l) next.push(a + v);
    if (next.length > MAX_VALUES) return [HOLE];
    out = next;
  }
  return out;
}

function expandBraces(s) {
  const open = s.lastIndexOf(LB);
  const close = open === -1 ? -1 : s.indexOf(RB, open);
  if (close === -1) return [plainBraces(s)];
  const inner = s.slice(open + 1, close);
  const seq = /^(\d+)\.\.(\d+)$/.exec(inner);
  let items = null;
  if (inner.includes(CM)) items = inner.split(CM);
  else if (seq && Math.abs(seq[2] - seq[1]) < MAX_VALUES) {
    const [a, z] = [Number(seq[1]), Number(seq[2])];
    items = Array.from({ length: Math.abs(z - a) + 1 }, (_, k) => String(a < z ? a + k : a - k));
  }
  if (!items) return expandBraces(`${s.slice(0, open)}{${inner}}${s.slice(close + 1)}`);
  return items.flatMap((x) => expandBraces(s.slice(0, open) + x + s.slice(close + 1)));
}
const plainBraces = (s) => s.replaceAll(LB, '{').replaceAll(RB, '}').replaceAll(CM, ',');

// Only variables that hold a folder are read from the environment, so no other value can
// reach the prompt or the transcript.
const PATH_VARS = new Set(['TEMP', 'TMP', 'TMPDIR', 'HOME', 'USERPROFILE', 'LOCALAPPDATA', 'APPDATA', 'PROGRAMDATA', 'PROGRAMFILES', 'SYSTEMROOT', 'WINDIR', 'PUBLIC', 'ONEDRIVE', 'CLAUDE_PROJECT_DIR', 'CLAUDE_CONFIG_DIR']);
const GENERATED = new Set(['$', 'RANDOM', 'SRANDOM', 'BASHPID', 'EPOCHREALTIME', 'EPOCHSECONDS']);

function lookup(ctx, name) {
  const key = ctx.ps ? name.toLowerCase() : name;
  if (ctx.env.has(key)) return ctx.env.get(key);
  if (!ctx.ps && GENERATED.has(name)) return [FRESH];
  if (ctx.ps && key === 'pid') return [FRESH];
  if (/^(?:PWD|pwd)$/.test(name) || (ctx.lang === 'cmd' && /^cd$/i.test(name))) return ctx.cwd;
  if (/^[0-9@*]$/.test(name)) return ctx.pos ?? [HOLE];
  if (ctx.later.has(key)) return ctx.later.get(key);
  let env = ctx.ps ? (/^env:(\w+)$/.exec(key)?.[1] ?? (key === 'home' ? 'home' : key === 'null' ? '' : null)) : name;
  if (key === 'null' && ctx.ps) return [''];
  if (key === 'true' || key === 'false') return [key];
  env = env?.toUpperCase();
  if (env && PATH_VARS.has(env)) {
    const v = env === 'HOME' ? ctx.host.home : /^(?:TEMP|TMP|TMPDIR)$/.test(env) ? ctx.host.temp : ctx.host.env[env];
    if (v) return [v];
  }
  return [HOLE];
}

const dirOf = (v) => v.replace(/[\\/]+$/, '').replace(/[\\/][^\\/]*$/, '');
const baseOf = (v) => v.replace(/[\\/]+$/, '').replace(/^.*[\\/]/, '');

function throughMembers(vals, mem, ctx, raw) {
  for (const m of mem ?? []) {
    if (m.name === 'delete') {
      const rec = m.args !== undefined && /true/i.test(m.args);
      for (const v of vals) judge(ctx, raw, v, { rec: rec || !!v.dir, dirToo: true });
      vals = [''];
    } else if (/^(?:fullname|path|providerpath|tostring|trim|trimend|guid|value|psPath)$/i.test(m.name)) continue;
    else if (/^(?:parent|directory|directoryname)$/.test(m.name)) vals = vals.map((v) => (v.includes(HOLE) ? HOLE : dirOf(v)));
    else if (m.name === 'name' || m.name === 'basename') vals = vals.map((v) => (v.includes(HOLE) || v.includes(G) ? HOLE : baseOf(v)));
    else vals = vals.map((v) => (v === FRESH ? FRESH : HOLE));
  }
  return vals;
}

function partValues(p, ctx, raw) {
  if (p.k === 'lit') return [p.s];
  if (p.k === 'array') return evalWords(lexSh(p.src).filter((t) => t.t === 'word'), ctx, raw);
  if (p.k === 'block') return [HOLE];
  if (p.k === 'static') return staticCall(p, ctx, raw);
  if (p.k === 'sub') {
    const out = run(p.src, ctx.lang, child(ctx));
    const vals = p.proc || !out.length ? [HOLE] : out;
    return throughMembers(vals, p.mem, ctx, raw);
  }
  let vals = lookup(ctx, p.name);
  const op = p.op;
  if (op) {
    const def = /^:?[-=](.*)$/s.exec(op);
    if (def) {
      const d = evalWords(lexSh(def[1]).filter((t) => t.t === 'word'), ctx, raw);
      vals = vals.includes(HOLE) ? [...(d.length ? d : ['']), HOLE] : [...vals, ...d];
      if (vals.length === 2 && vals[1] === HOLE && ctx.host.env[p.name] === undefined && !ctx.env.has(p.name)) vals = [vals[0]];
    } else if (/^%%?\/\*$/.test(op)) vals = vals.map((v) => (v.includes(HOLE) ? HOLE : dirOf(v)));
    else if (/^##\*\/$/.test(op)) vals = vals.map((v) => (v.includes(HOLE) || v.includes(G) ? HOLE : baseOf(v)));
    else if (!/^:?\?/.test(op)) vals = [HOLE];
  }
  if (p.mem) vals = throughMembers(vals, p.mem, ctx, raw);
  return vals;
}

function evalWord(w, ctx, raw) {
  const lists = w.parts.map((p) => {
    const vals = partValues(p, ctx, raw);
    if (ctx.ps || ctx.lang === 'cmd' || p.k === 'lit' || p.k === 'array' || p.q) return vals;
    return vals.map((v) => activate(v).replace(/\s+/g, SP)); // unquoted in bash: it splits and globs
  });
  if (ctx.lang !== 'sh') return product(lists);
  const quoted = w.parts.some((p) => p.q || p.k === 'array');
  return product(lists)
    .flatMap((s) => s.split(SP))
    .filter((s) => s || quoted)
    .flatMap(expandBraces);
}
const evalWords = (words, ctx, raw) => words.flatMap((w) => evalWord(w, ctx, raw));

const join2 = (a, b) => (/^(?:[A-Za-z]:|[\\/])/.test(b) || !a ? b : `${a.replace(/[\\/]+$/, '')}/${b}`);
const joinAll = (lists) => lists.reduce((acc, l) => product([acc, ['\uE00F'], l]).map((s) => (s === HOLE ? s : join2(...s.split('\uE00F')))));

function argLists(src, ctx, raw) {
  const words = lexPs(src).filter((t) => t.t === 'word');
  const groups = [];
  for (const w of words) {
    if (w.join || !groups.length) groups.push([w]);
    else groups[groups.length - 1].push(w);
  }
  return groups.map((g) => psExpression(g, ctx, raw));
}

function staticCall(p, ctx, raw) {
  const type = p.type.replace(/^system\./, '');
  const args = p.args === null ? [] : argLists(p.args, ctx, raw);
  let vals = [HOLE];
  if (p.name === 'delete' || p.name === 'deletefile' || p.name === 'deletedirectory') {
    const dir = type === 'io.directory' || p.name === 'deletedirectory';
    const rec = dir && (p.name === 'deletedirectory' || args[1]?.some((a) => a !== 'false'));
    if (dir || type === 'io.file' || p.name === 'deletefile') for (const v of args[0] ?? [HOLE]) judge(ctx, raw, v, { rec, literal: true });
    vals = [''];
  } else if (type === 'io.path') {
    if (p.name === 'gettemppath') vals = [ctx.host.temp];
    else if (p.name === 'getrandomfilename') vals = [FRESH];
    else if (p.name === 'gettempfilename') vals = [`${ctx.host.temp}/${FRESH}`];
    else if (p.name === 'combine' || p.name === 'join') vals = joinAll(args);
    else if (p.name === 'getfullpath') vals = args[0] ?? [HOLE];
  } else if (type === 'guid' && p.name === 'newguid') vals = [FRESH];
  return throughMembers(vals, p.mem, ctx, raw);
}

// 'a' + $b, or a comma list. Anything cleverer is unknown.
function psExpression(words, ctx, raw) {
  if (!words.length) return [''];
  const lits = words.map((w) => (w.parts.length === 1 && w.parts[0].k === 'lit' && !w.parts[0].q ? w.parts[0].s : null));
  if (words.length === 1 || words.slice(1).every((w) => w.join)) return evalWords(words, ctx, raw);
  if (words.length % 2 === 1 && words.every((_, k) => k % 2 === 0 || lits[k] === '+')) {
    return product(words.filter((_, k) => k % 2 === 0).map((w) => evalWord(w, ctx, raw)));
  }
  evalWords(words, ctx, raw);
  return [HOLE];
}

// ---- where a path lands -----------------------------------------------------------------

const slash = (s) => (WIN ? s.replaceAll('\\', '/') : s);
const fold = (s) => (WIN ? s.toLowerCase() : s);

// An absolute path in one form (c:/x/y on Windows), or a reason there is none.
function absolute(v, cwd, ctx) {
  let s = slash(v);
  if (/^(?:hk(?:cu|lm|cr|u|cc)|registry|cert):/i.test(s) || /^microsoft\.powershell\.core\/registry/i.test(s)) return { provider: 'registry' };
  if (/^(?:env|variable|function|alias):/i.test(s)) return { provider: 'session' };
  s = s.replace(/^\/\/[?.]\//, '').replace(/^filesystem::/i, '');
  if (s === '~' || s.startsWith('~/')) s = slash(ctx.host.home) + s.slice(1);
  if (WIN && !ctx.ps && ctx.lang !== 'cmd') {
    s = s.replace(/^\/(?:cygdrive\/)?([A-Za-z])(?=\/|$)/, (_, d) => `${d}:`);
    if (s === '/tmp' || s.startsWith('/tmp/')) s = slash(ctx.host.temp) + s.slice(4);
  }
  if (WIN && /^[A-Za-z]:(?!\/|$)/.test(s)) return { unknown: true };
  const rooted = WIN ? /^(?:[A-Za-z]:(?:\/|$)|\/)/.test(s) : s.startsWith('/');
  if (!rooted) {
    if (s.startsWith(HOLE) || cwd.includes(HOLE)) return { unknown: true };
    s = `${slash(cwd)}/${s}`;
  } else if (WIN && s.startsWith('/') && !s.startsWith('//') && (ctx.ps || ctx.lang === 'cmd')) s = slash(cwd).slice(0, 2) + s;
  const unc = WIN && s.startsWith('//');
  const comps = [];
  for (const c of s.split('/')) {
    if (c === '' || c === '.') continue;
    if (c === '..') comps.length > (WIN && !unc ? 1 : 0) && comps.pop();
    else comps.push(c);
  }
  return { comps, lead: unc ? '//' : WIN && /^[A-Za-z]:/.test(comps[0] ?? '') ? '' : '/' };
}
const text = (lead, comps) => {
  const s = lead + comps.join('/');
  return /^[A-Za-z]:$/.test(s) ? `${s}/` : s || '/';
};
const within = (p, root) => p === root || p.startsWith(root.endsWith('/') ? root : `${root}/`);

// The real location, following links and 8.3 names as far as the path exists.
function real(p, host) {
  let head = p;
  const tail = [];
  for (;;) {
    const r = host.real(head);
    if (r) return fold([slash(r).replace(/\/$/, ''), ...tail].join('/')) || '/';
    const k = head.lastIndexOf('/');
    if (k <= 0 || /^[A-Za-z]:\/?$/.test(head)) return fold(p);
    tail.unshift(head.slice(k + 1));
    head = head.slice(0, k);
    if (/^[A-Za-z]:$/.test(head)) head += '/';
  }
}

function place(host) {
  if (host.placed) return host.placed;
  const home = real(slash(host.home), host);
  const temp = real(slash(host.temp), host);
  let project = host.project ? real(slash(host.project), host) : null;
  // A session opened on the home folder, a drive, Temp, or the folder that holds all the
  // projects has no project folder of its own: "inside it" would cover everyone's work.
  if (project && (within(home, project) || within(temp, project) || /^(?:[a-z]:)?\/?$/.test(project) || host.holdsProjects(project))) project = null;
  const scratch = host.scratch ? real(slash(host.scratch), host) : null;
  return (host.placed = { home, temp, project, scratch });
}

// Which free zone holds this real path, if any.
function zone(p, host) {
  const at = place(host);
  if (at.project && within(p, at.project)) return 'project';
  if (at.scratch && within(p, at.scratch)) return 'own';
  if (host.session && within(p, at.temp) && p.slice(at.temp.length).split('/').includes(fold(host.session))) return 'own';
  return null;
}

// Did this session make the folder, or one it sits in?
function madeHere(p, ctx) {
  const { host } = ctx;
  const at = place(host);
  for (let a = p; a.lastIndexOf('/') > 2; a = a.slice(0, a.lastIndexOf('/'))) {
    if (within(at.temp, a) || within(at.home, a)) return false;
    const st = host.stat(a);
    if (st?.dir && st.born >= host.started() - 2000 && host.created(a)) return true;
  }
  return false;
}

function stop(ctx, raw, why, where) {
  ctx.found.push({ why, where, raw: raw.replace(/\s+/g, ' ').trim() });
}

// opts: rec (takes folders and what is in them), dirToo (a folder is taken even without
// rec), literal (wildcards are ordinary characters), clean (git clean: the whole of its own
// folder is what it is for).
function judge(ctx, raw, value, opts) {
  let v = String(value);
  if (WIN) v = v.replace(/^[/\\]{2}[?.][/\\]/, ''); // the long-path prefix is not a wildcard
  if (v === '') return;
  if (opts.literal) v = v.replaceAll(G, '*');
  else if (ctx.ps || ctx.lang !== 'sh') v = activate(v);
  if (ctx.remote) {
    if (opts.rec || v.includes(G) || v.includes(HOLE)) stop(ctx, raw, 'it runs on another machine or inside Linux, where this check cannot see', null);
    return;
  }
  for (const cwd of ctx.cwd) {
    if (judgeAt(ctx, raw, v, opts, cwd)) return;
  }
}

function judgeAt(ctx, raw, v, opts, cwd) {
  const { host } = ctx;
  const say = (why, where) => (stop(ctx, raw, why, where), true);
  const a = absolute(v, cwd, ctx);
  if (a.provider === 'session') return false;
  if (a.provider) return opts.rec ? say('it removes part of the Windows registry', null) : false;
  // One named file is allowed wherever it is, so an unknown folder in front of it is no worse.
  const leaf = baseOf(slash(v));
  if (a.unknown && !opts.rec && leaf && !/[\uE000-\uE002]/.test(leaf) && !/^\.\.?$/.test(leaf) && (!opts.dirToo || /\.\w+$/.test(leaf))) return false;
  if (a.unknown) return say('it cannot be told where this delete lands', null);
  const k = a.comps.findIndex((c) => /[\uE000-\uE002]/.test(c));

  if (k === -1) {
    const full = text(a.lead, a.comps);
    const st = host.stat(full);
    const parent = a.comps.length > 1 ? real(text(a.lead, a.comps.slice(0, -1)), host) : '';
    const takesFolder = opts.rec || (opts.dirToo && st?.dir);
    // One named file removes the name itself; a recursive delete may go through a link.
    const p = takesFolder ? real(full, host) : `${parent}/${fold(a.comps.at(-1) ?? '')}`;
    const z = zone(p, host);
    if (!takesFolder) return false;
    if (z === 'project') {
      if (p === place(host).project) return say('it deletes the whole project folder', full);
      if (p === `${place(host).project}/.git`) return say("it deletes the project's git history", full);
      return false;
    }
    if (z) return false;
    if (!st) return ctx.shared.moved ? say('it deletes a folder that something was moved or linked into by the same command', full) : false;
    if (!st.dir || (st.empty && !st.link)) return false;
    if (!st.link && madeHere(p, ctx)) return false;
    if (st.link || zone(`${parent}/${fold(a.comps.at(-1))}`, host)) return say('it deletes through a link to a folder outside the project', full);
    return say('it deletes a whole folder outside the project folder', full);
  }

  const c = a.comps[k];
  if (c.includes(FRESH) && !c.includes(G) && !c.includes(HOLE)) return false;
  const base = text(a.lead, a.comps.slice(0, k));
  const p = real(base, host);
  const z = zone(p, host);
  const bare = /^[.\uE000\uE001]*$/.test(c);
  if (z === 'project') {
    const root = place(host).project;
    if (within(p, `${root}/.git`)) return say("it deletes from the project's git history", base);
    if (p === root && bare && !opts.clean && (c.includes(G) || opts.rec)) return say('it could empty the whole project folder', base);
    return false;
  }
  if (z) return false;
  if (!host.stat(base) && !ctx.shared.moved) return false;
  if (madeHere(p, ctx)) return false;
  if (c.includes(G)) return say(opts.clean ? 'it clears untracked files outside the project folder' : 'it deletes by wildcard outside the project folder', base);
  return say('part of the name cannot be worked out, and it lands outside the project folder', base);
}

// ---- commands -----------------------------------------------------------------------------

const child = (ctx, over = {}) => ({ ...ctx, env: new Map(ctx.env), cwd: [...ctx.cwd], depth: ctx.depth + 1, ...over });
const under = (v) => (v.includes(G) ? v : `${v.replace(/[\\/]+$/, '')}/${G}`);
// A search narrowed by name or age is not the same as everything in the folder.
const narrowed = (v) => `${under(v)}~`;
const PREFIX = new Set(['sudo', 'env', 'command', 'time', 'nice', 'nohup', 'exec', 'builtin', 'call', 'winpty', 'stdbuf', 'shx', 'busybox', 'npx', 'bunx', 'pnpx']);
const KEYWORDS = new Set(['then', 'do', 'else', 'elif', 'if', 'while', 'until', '!', LB, '{', 'time', RB, '}', 'fi', 'done', 'esac']);
const REMOVE_ITEM = new Set(['remove-item', 'ri', 'rm', 'rmdir', 'del', 'erase', 'rd']);
const LISTING = new Set(['get-childitem', 'gci', 'ls', 'dir', 'get-item', 'gi', 'resolve-path', 'rvpa', 'convert-path', 'cvpa']);
const PASS_ON = new Set(['sort', 'uniq', 'head', 'tail', 'grep', 'tee', 'where-object', 'where', '?', G, 'select-object', 'select', 'sort-object', 'tee-object']);
const MOVES = new Set(['mv', 'move', 'move-item', 'mi', 'ln', 'mklink', 'rename-item', 'ren', 'rni']);
const nameOf = (s) => plain(s).replace(/^.*[\\/]/, '').replace(/\.(?:exe|cmd|bat)$/i, '').toLowerCase();

// PowerShell parameters, by unambiguous prefix. Returns { values: {path:[..]}, flags:Set, loose:[..] }.
const PS_PARAMS = {
  value: ['path', 'literalpath', 'lp', 'pspath', 'filter', 'include', 'exclude', 'erroraction', 'ea', 'stream', 'childpath', 'additionalchildpath', 'itemtype', 'type', 'name', 'value', 'target', 'expandproperty', 'property', 'first', 'last', 'skip', 'depth', 'filepath', 'argumentlist', 'args', 'warningaction', 'errorvariable', 'attributes'],
  flag: ['recurse', 'force', 'confirm', 'whatif', 'wi', 'verbose', 'file', 'directory', 'unique', 'wait', 'nonewwindow', 'passthru', 'resolve'],
};
function psArgs(words, ctx, raw) {
  const out = { values: {}, flags: new Set(), loose: [] };
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const lit = w.parts[0]?.k === 'lit' && !w.parts[0].q ? w.parts[0].s : '';
    const m = /^-([A-Za-z]+)(:?)/.exec(lit);
    if (!m) {
      out.loose.push(...evalWord(w, ctx, raw));
      continue;
    }
    const key = m[1].toLowerCase();
    const hit = (list) => list.find((n) => n === key) ?? list.find((n) => n.startsWith(key));
    const name = PS_PARAMS.flag.find((n) => n === key) ? key : (hit(PS_PARAMS.value) ?? hit(PS_PARAMS.flag) ?? key);
    if (key === 'r' || key === 'rf' || key === 'fr' || 'recurse'.startsWith(key)) out.flags.add('recurse');
    else if (PS_PARAMS.value.includes(name)) {
      const list = (out.values[name] ??= []);
      if (m[2] && lit.length > m[0].length) list.push(lit.slice(m[0].length));
      while (words[i + 1] && (list.length === 0 || words[i + 1].join)) list.push(...evalWord(words[++i], ctx, raw));
    } else if (!(m[2] && /false/i.test(raw.slice(raw.toLowerCase().indexOf(`-${key}:`))))) out.flags.add(name);
  }
  return out;
}

function removeItem(words, ctx, raw, piped) {
  const a = psArgs(words, ctx, raw);
  if (a.flags.has('whatif') || a.flags.has('wi') || a.values.stream) return [];
  const rec = a.flags.has('recurse');
  const lits = [...(a.values.literalpath ?? []), ...(a.values.lp ?? []), ...(a.values.pspath ?? [])];
  let paths = [...(a.values.path ?? []), ...a.loose];
  const picked = a.values.include || a.values.filter;
  if (picked) paths = (paths.length ? paths : ['.']).map(narrowed);
  if (!paths.length && !lits.length) paths = piped ?? [HOLE];
  for (const v of paths) judge(ctx, raw, v, { rec, dirToo: true });
  for (const v of lits) judge(ctx, raw, v, { rec, dirToo: true, literal: true });
  return [];
}

function rmPosix(args, ctx, raw, extra) {
  let rec = false;
  let ended = false;
  const targets = [...(extra ?? [])];
  for (const s of args) {
    if (!ended && s === '--') ended = true;
    else if (!ended && /^--/.test(s)) rec ||= '--recursive'.startsWith(s);
    else if (!ended && /^-\w/.test(s)) rec ||= /[rR]/.test(s);
    else targets.push(s);
  }
  for (const v of targets) judge(ctx, raw, v, { rec });
  return [];
}

function removeCmd(name, args, ctx, raw) {
  const flags = args.filter((s) => /^\/{1,2}[a-z](?::\S*)?$/i.test(s)).map((s) => s.replace(/^\/+/, '').toLowerCase());
  const paths = args.filter((s) => !/^\/{1,2}[a-z](?::\S*)?$/i.test(s));
  const dir = name === 'rd' || name === 'rmdir';
  const rec = flags.includes('s');
  if (dir && !rec) return []; // refuses a folder with anything in it
  for (const v of paths) {
    // `del folder` empties the folder; `del /s name` hunts for the name in every folder below.
    const st = !v.includes(HOLE) && ctx.host.stat(text('', absolute(v, ctx.cwd[0], ctx).comps ?? ['?']));
    judge(ctx, raw, dir ? v : rec || st?.dir ? under(st?.dir ? v : dirOf(`./${v}`)) : v, { rec });
  }
  return [];
}

function find(args, words, ctx, raw) {
  const cut = args.findIndex((s) => /^[-(!]/.test(s));
  const roots = cut === -1 ? args : args.slice(0, cut);
  const some = args.some((s) => /^-(?:i?name|i?path|i?regex|newer\w*|[acm]min|[acm]time|size|empty)$/.test(s));
  const hits = (roots.length ? roots : ['.']).map(some ? narrowed : under);
  for (let i = Math.max(cut, 0); i < args.length; i++) {
    if (args[i] === '-delete') for (const h of hits) judge(ctx, raw, h, { rec: true });
    if (/^-(?:exec|execdir|ok|okdir)$/.test(args[i])) {
      const end = args.findIndex((s, k) => k > i && (s === ';' || s === '+'));
      const cmd = args.slice(i + 1, end === -1 ? undefined : end);
      command(cmd.flatMap((s) => (s === LB + RB || s === '{}' ? hits : [s])), [], child(ctx, { pos: hits }), raw, null, []);
      i = end === -1 ? args.length : end;
    }
  }
  return hits;
}

function xargs(args, ctx, raw, piped) {
  let i = 0;
  let mark = null;
  while (i < args.length && args[i].startsWith('-')) {
    if (/^-[I]$/.test(args[i])) mark = args[++i];
    else if (/^-I./.test(args[i])) mark = args[i].slice(2);
    else if (/^-[nPdLsE]$/.test(args[i])) i++;
    i++;
  }
  const cmd = args.slice(i);
  const vals = piped ?? [HOLE];
  if (mark) return command(cmd.flatMap((s) => (s.includes(mark) ? vals.map((v) => s.replace(mark, v)) : [s])), [], child(ctx), raw, null, []);
  return command([...cmd, ...vals], [], child(ctx, { pos: vals }), raw, null, []);
}

function git(args, ctx, raw) {
  const at = child(ctx, { found: ctx.found });
  let i = 0;
  let noForce = false;
  while (i < args.length && args[i].startsWith('-')) {
    if (args[i] === '-C') changeDir([args[i + 1] ?? HOLE], at, true);
    if (/^clean\.requireForce=(?:false|0|no|off)$/i.test(args[i + 1] ?? '')) noForce = true;
    i += /^(?:-C|-c|--git-dir|--work-tree|--namespace)$/.test(args[i]) ? 2 : 1;
  }
  const rest = args.slice(i + 1);
  const flags = rest.filter((s) => /^-/.test(s));
  const force = flags.some((s) => /^-[a-z]*f/i.test(s) || s === '--force');
  if (args[i] === 'clean') {
    if ((!force && !noForce) || flags.some((s) => /^-[a-z]*n/i.test(s) || s === '--dry-run')) return [];
    const paths = rest.filter((s, k) => !/^-/.test(s) && rest[k - 1] !== '-e');
    for (const v of paths.length ? paths : ['.']) judge(at, raw, under(v), { rec: true, clean: true });
  } else if (args[i] === 'worktree' && rest[0] === 'remove' && force) {
    for (const v of rest.slice(1).filter((s) => !/^-/.test(s))) judge(at, raw, v, { rec: true });
  } else if (args[i] === 'rev-parse' && rest.includes('--show-toplevel')) {
    for (let d = slash(at.cwd[0]); d.includes('/') && !d.includes(HOLE); d = d.slice(0, d.lastIndexOf('/'))) if (ctx.host.stat(`${d}/.git`)) return [d];
    return [HOLE];
  }
  return [HOLE];
}

function changeDir(vals, ctx, sure) {
  const target = vals.filter((v) => !/^(?:-|\/d$)/i.test(v) || v === '-');
  if (target[0] === '-') return void ([ctx.cwd, ctx.old] = [ctx.old ?? [HOLE], ctx.cwd]);
  const next = [];
  let exists = true;
  for (const v of target.length ? target : [ctx.host.home]) {
    for (const c of ctx.cwd) {
      const a = absolute(v.replaceAll(G, HOLE), c, ctx);
      const full = a.comps && !a.comps.some((x) => x.includes(HOLE)) ? text(a.lead, a.comps) : a.comps?.some((x) => x.includes(FRESH)) ? text(a.lead, a.comps) : HOLE;
      if (!full.includes(FRESH) && full !== HOLE && !ctx.host.stat(full)?.dir) exists = false;
      next.push(full);
    }
  }
  ctx.old = ctx.cwd;
  ctx.cwd = [...new Set(next)].slice(0, 4);
  ctx.cdDoubt = !exists && !sure;
}

// Code handed to a shell: bash -c "...", powershell -Command ..., cmd /c ..., eval, trap.
function nested(srcs, lang, ctx, over = {}) {
  let out = [];
  for (const s of srcs) out = run(plain(s), lang, child(ctx, { lang, ps: lang === 'ps', ...over }));
  return out;
}

// args: evaluated strings. words: the same as tokens, for PowerShell parameters and blocks.
function command(args, words, ctx, raw, piped, docs) {
  while (args.length) {
    const n = nameOf(args[0]);
    if (/^\w+=/.test(args[0]) && ctx.lang === 'sh') args = args.slice(1);
    else if (PREFIX.has(n) || (ctx.ps && args[0] === '&')) {
      args = args.slice(1);
      while (args[0]?.startsWith('-')) args = args.slice(1);
      words = words.slice(1);
    } else if (n === 'timeout' && ctx.lang === 'sh') {
      args = args.slice(1);
      while (args[0] && /^(?:-|\d)/.test(args[0])) args = args.slice(1);
    } else break;
  }
  if (!args.length) return [];
  const name = nameOf(args[0]);
  const rest = args.slice(1);
  const posix = ctx.lang === 'sh';
  if (MOVES.has(name) || (/^(?:new-item|ni)$/.test(name) && /junction|symboliclink/i.test(raw))) ctx.shared.moved = true;

  if (ctx.ps && REMOVE_ITEM.has(name)) return removeItem(words.slice(1), ctx, raw, piped);
  if (ctx.lang === 'cmd' && /^(?:del|erase|rd|rmdir)$/.test(name)) return removeCmd(name, rest, ctx, raw);
  if (name === 'rm' || name === 'shred' || name === 'unlink') return rmPosix(rest, ctx, raw, null);
  if (name === 'rimraf') return rmPosix(['-r', ...rest.map(activate)], ctx, raw, null);
  if (posix && REMOVE_ITEM.has(name) && name.includes('-')) return []; // no such command in bash
  if (name.includes(HOLE) && rest.some((s) => /^-(?:rf|fr|Recurse)$/i.test(s))) {
    stop(ctx, raw, 'the command itself is held in a variable, and its options look like a folder delete', null);
    return [];
  }
  if (/[\\/]/.test(args[0]) && ctx.shared.files.has(baseOf(args[0]))) return nested([ctx.shared.files.get(baseOf(args[0]))], 'sh', ctx, { pos: rest });
  if (name === 'git') return git(rest, ctx, raw);
  if (name === 'find' && (posix || ctx.lang === 'sh')) return find(rest, words, ctx, raw);
  if (name === 'xargs') return xargs(rest, ctx, raw, piped);
  if (/^(?:cd|chdir|pushd|set-location|sl|push-location)$/.test(name)) return changeDir(rest.filter((s) => !/^-(?:Path|LiteralPath)$/i.test(s)), ctx, false), [];
  if (/^(?:popd|pop-location)$/.test(name)) return (ctx.cwd = ctx.old ?? [HOLE]), [];

  if (/^(?:ba|z|da|k)?sh$/.test(name)) {
    const c = rest.findIndex((s) => /^-[a-z]*c[a-z]*$/.test(s));
    if (c !== -1) return nested([rest[c + 1] ?? ''], 'sh', ctx, { pos: rest.length > c + 3 ? rest.slice(c + 3) : ctx.pos });
    const at = rest.findIndex((s) => !s.startsWith('-'));
    if (at === -1) return nested(docs, 'sh', ctx);
    const script = ctx.shared.files.get(baseOf(rest[at])); // written by this same command
    if (script) return nested([script], 'sh', ctx, { pos: rest.slice(at + 1) });
    return [HOLE];
  }
  if (name === 'eval') return nested([rest.join(' ')], 'sh', ctx);
  if (name === 'trap') return nested(rest.slice(0, 1), 'sh', ctx);
  if (name === 'iex' || name === 'invoke-expression') return nested(rest.filter((s) => !/^-command$/i.test(s)), 'ps', ctx);
  if (name === 'powershell' || name === 'pwsh') {
    const e = rest.findIndex((s) => /^-e(?:c|nc\w*)?$/i.test(s));
    if (e !== -1) return nested([Buffer.from(rest[e + 1] ?? '', 'base64').toString('utf16le')], 'ps', ctx);
    const c = rest.findIndex((s) => /^-c(?:ommand)?$/i.test(s));
    if (c !== -1) return nested([rest.slice(c + 1).join(' ')], 'ps', ctx);
    if (rest.some((s) => /^-f(?:ile)?$/i.test(s))) return [HOLE];
    const first = rest.findIndex((s, k) => !s.startsWith('-') && !/^-(?:ExecutionPolicy|ep|ex|Version|WindowStyle|w)$/i.test(rest[k - 1] ?? ''));
    return first === -1 ? [HOLE] : nested([rest.slice(first).join(' ')], 'ps', ctx);
  }
  if (name === 'cmd') {
    const c = rest.findIndex((s) => /^\/{1,2}[ck]$/i.test(s));
    return c === -1 ? [HOLE] : nested([rest.slice(c + 1).join(' ')], 'cmd', ctx);
  }
  if (name === 'ssh' || name === 'wsl') {
    const cmd = rest.filter((s) => s !== '--').join(' ');
    const at = cmd.search(/\b(?:rm|find|sudo|cd|bash|sh)\b/);
    return at === -1 ? [HOLE] : nested([cmd.slice(at)], 'sh', ctx, { remote: true });
  }
  if (name === 'start-process' || name === 'saps' || name === 'start') {
    const a = psArgs(words.slice(1), ctx, raw);
    const all = [...(a.values.filepath ?? []), ...a.loose, ...(a.values.argumentlist ?? a.values.args ?? [])];
    return command(all.flatMap((s) => s.split(/\s+/)), [], child(ctx, { lang: 'sh', ps: false }), raw, null, []);
  }
  const lang = /^(?:python[\d.]*|py|pypy3?)$/.test(name) ? 'py' : /^(?:node|bun|deno|tsx)$/.test(name) ? 'js' : name === 'perl' ? 'pl' : name === 'ruby' ? 'rb' : null;
  if (lang) return oneLiner(lang, rest, ctx, raw, docs);
  if (name === 'uv' || name === 'poetry') return rest[0] === 'run' ? command(rest.slice(1), [], ctx, raw, piped, docs) : [HOLE];

  // What a command prints, where that can become a path.
  const free = rest.filter((s) => !s.startsWith('-'));
  if (name === 'mktemp') {
    const p = rest.findIndex((s) => s === '-p' || s === '--tmpdir');
    const named = free.at(-1);
    if (named && /X{3,}/.test(named)) return [named.replace(/X{3,}/, FRESH)];
    return [`${p !== -1 && rest[p + 1] ? rest[p + 1] : ctx.host.temp}/${FRESH}`];
  }
  if (name === 'pwd' || name === 'get-location' || name === 'gl') return ctx.cwd;
  if (name === 'new-guid' || (name === 'date' && /%[sN]/.test(rest.join(' ')))) return [FRESH];
  if (name === 'new-temporaryfile') return [`${ctx.host.temp}/${FRESH}`];
  if (/^(?:cygpath|realpath|readlink|wslpath)$/.test(name)) return free.length ? free : [HOLE];
  if (name === 'dirname') return free.map(dirOf);
  if (name === 'basename') return free.slice(0, 1).map((v) => (/[\uE000\uE001]/.test(v) ? HOLE : baseOf(v)));
  if (name === 'echo' || name === 'write-output') return free.length ? free : [''];
  if (name === 'printf') return free.length > 1 ? free.slice(1) : free;
  if (name === 'join-path') {
    const a = psArgs(words.slice(1), ctx, raw);
    const lists = [a.values.path, a.values.childpath, ...a.loose.map((v) => [v])].filter(Boolean);
    return lists.length ? joinAll(lists) : [HOLE];
  }
  if (name === 'new-item' || name === 'ni' || name === 'mkdir' || name === 'md') {
    if (posix) return [''];
    const a = psArgs(words.slice(1), ctx, raw);
    const p = [...(a.values.path ?? []), ...a.loose];
    return a.values.name ? joinAll([p.length ? p : ctx.cwd, a.values.name]) : p.length ? p : [HOLE];
  }
  if (LISTING.has(name) && ctx.ps) {
    const a = psArgs(words.slice(1), ctx, raw);
    const p = [...(a.values.path ?? []), ...(a.values.literalpath ?? []), ...a.loose];
    const lists = /^(?:get-childitem|gci|ls|dir)$/.test(name);
    const base = p.length ? p : (piped ?? ctx.cwd);
    const some = a.values.filter || a.values.include;
    return lists ? base.map((v) => (some ? narrowed : under)(activate(v))) : base.map(activate);
  }
  if (posix && name === 'ls') {
    const p = free.length ? free : ['.'];
    // `ls dir` prints bare names, whatever folder they came from.
    return p.map((v) => (v.includes(G) || rest.some((s) => /^-\w*d/.test(s)) ? v : HOLE));
  }
  if (name === 'seq') return [HOLE];
  if (PASS_ON.has(name)) return /-(?:e|expand\w*)\b/i.test(raw) && name.startsWith('select') && !/fullname/i.test(raw) ? [HOLE] : (piped ?? [HOLE]);
  return [HOLE];
}

// ---- statements ---------------------------------------------------------------------------

function run(src, lang, ctx) {
  if (ctx.depth > MAX_DEPTH) throw new Error('nested too deeply');
  ctx.lang = lang;
  ctx.ps = lang === 'ps';
  const toks = lang === 'ps' ? lexPs(src) : lang === 'cmd' ? lexCmd(src) : lexSh(src);
  const out = [];
  const scopes = [];
  let stage = { words: [], redirs: [] };
  let piped = null;
  let prev = ';';
  let nest = 0;
  let start = [...ctx.cwd];
  let doubt = false;

  const flush = (op, next) => {
    if (stage.words.length || stage.redirs.length) {
      const from = Math.min(...[...stage.words, ...stage.redirs].map((w) => w.from));
      const to = Math.max(...[...stage.words, ...stage.redirs].map((w) => w.to));
      const before = ctx.cwd;
      ctx.cdDoubt = false;
      const cond = nest > 0 || prev === '&&' || prev === '||';
      const r = statement(stage, ctx, src.slice(from, to), piped, cond, (d) => (nest = Math.max(0, nest + d)));
      if (ctx.cwd !== before) {
        const exits = op === '||' && /^(?:exit|return)$/.test(next?.parts?.[0]?.s ?? '');
        doubt ||= !exits && (ctx.cdDoubt || (cond && prev !== '&&' ? true : prev === '&&'));
        if (exits) doubt = false;
      }
      piped = op === '|' ? r : null;
      if (op !== '|') out.push(...r);
    } else if (op !== '|') piped = null;
    // `[ -d x ] && cd x; rm *`: past the end of the chain the cd may not have happened.
    if (op !== '&&' && op !== '|') {
      if (doubt) ctx.cwd = [...new Set([...ctx.cwd, ...start])].slice(0, 6);
      doubt = false;
      start = [...ctx.cwd];
    }
    prev = op;
    stage = { words: [], redirs: [] };
  };

  toks.forEach((t, i) => {
    if (t.t === 'word') stage.words.push(t);
    else if (t.t === 'redir') stage.redirs.push(t);
    else if (t.v === '\n' && (toks[i - 1]?.v === '|' || toks[i - 1]?.v === '&&' || toks[i - 1]?.v === '||')) return;
    else if (t.v === '&' && lang === 'ps' && !stage.words.length) return; // the call operator
    else if (t.v === '(') {
      const carried = piped;
      flush(';', null);
      piped = carried;
      scopes.push({ cwd: ctx.cwd, env: new Map(ctx.env), old: ctx.old });
    } else if (t.v === ')') {
      flush(';', null);
      if (scopes.length) Object.assign(ctx, scopes.pop());
    } else flush(t.v === '\n' ? ';' : t.v, toks[i + 1]);
  });
  flush(';', null);
  return out;
}

function assign(ctx, name, vals, add) {
  const old = ctx.env.get(name);
  const next = add && old ? [...new Set([...old, ...vals])].slice(0, MAX_VALUES) : vals;
  ctx.env.set(name, next);
  ctx.shared.assigned.set(name, [...new Set([...(ctx.shared.assigned.get(name) ?? []), ...next])].slice(0, MAX_VALUES));
}

function statement({ words, redirs }, ctx, raw, piped, cond, nest) {
  const docs = [];
  let wrote = null;
  for (const r of redirs) {
    if (r.kind === 'doc') docs.push(r.text);
    else {
      const v = evalWord(r.w, ctx, raw);
      if (r.kind === 'str') docs.push(...v);
      else if (r.kind === 'out') wrote = v[0];
    }
  }
  if (wrote && docs.length) ctx.shared.files.set(baseOf(wrote), docs.join('\n')); // cat > tidy.sh <<EOF
  const lit = (w) => (w?.parts.length === 1 && w.parts[0].k === 'lit' && !w.parts[0].q ? w.parts[0].s : null);
  if (ctx.ps) return psStatement(words, ctx, raw, piped, cond, docs, lit);

  while (words.length && KEYWORDS.has(lit(words[0]))) {
    const k = lit(words[0]);
    if (/^(?:if|while|until)$/.test(k)) nest(1);
    if (/^(?:fi|done|esac)$/.test(k)) nest(-1);
    words = words.slice(1);
  }
  if (!words.length) return [HOLE];
  const head = lit(words[0]);
  if (head === 'for' && ctx.lang === 'sh') {
    nest(1);
    const vals = lit(words[2]) === 'in' ? evalWords(words.slice(3), ctx, raw) : [HOLE];
    assign(ctx, lit(words[1]) ?? '', vals.length ? vals : [''], false);
    return [];
  }
  if (head === 'for' && ctx.lang === 'cmd') {
    const at = words.findIndex((w) => /^do$/i.test(lit(w) ?? ''));
    const inn = words.findIndex((w) => /^in$/i.test(lit(w) ?? ''));
    const v = words.slice(1, inn).at(-1)?.parts[0];
    const set = inn === -1 ? [HOLE] : evalWords(words.slice(inn + 1, at === -1 ? undefined : at), ctx, raw).map(activate);
    if (v?.k === 'var') assign(ctx, v.name, /\/f/i.test(raw) || !set.length ? [HOLE] : set, false);
    return at === -1 ? [] : statement({ words: words.slice(at + 1), redirs: [] }, ctx, raw, null, true, nest);
  }
  if (head === 'case') return nest(1), [];
  if (head === 'read') {
    for (const w of words.slice(1)) if (/^[A-Za-z_]\w*$/.test(lit(w) ?? '')) assign(ctx, lit(w), piped ?? [HOLE], false);
    return [];
  }
  let list = words;
  if (/^(?:export|local|readonly|declare|typeset|set)$/i.test(head ?? '')) list = words.slice(1);
  let k = 0;
  const first = [];
  for (; k < list.length; k++) {
    const p = list[k].parts[0];
    const m = p.k === 'lit' && !p.q ? /^([A-Za-z_]\w*)(\+?)=/.exec(p.s) : null;
    if (!m) break;
    first.push([m[1], { ...list[k], parts: [{ ...p, s: p.s.slice(m[0].length) }, ...list[k].parts.slice(1)] }, m[2]]);
  }
  for (const [name, w, plus] of first) {
    const array = w.parts.some((p) => p.k === 'array');
    // An assignment neither splits nor globs; the wildcard wakes when the variable is used bare.
    const vals = array ? evalWord(w, ctx, raw) : product(w.parts.map((p) => partValues(p, ctx, raw))).map(plain);
    assign(ctx, name, plus && !array ? product([ctx.env.get(name) ?? [''], vals]) : vals, cond || !!plus);
  }
  if (k === list.length || list !== words) return [];
  words = list.slice(k);
  const args = evalWords(words, ctx, raw);
  return command(args, words, ctx, raw, piped, docs);
}

function psStatement(words, ctx, raw, piped, cond, docs, lit) {
  if (!words.length) return [];
  const p0 = words[0].parts[0];
  const op = lit(words[1]);
  if (p0.k === 'var' && words[0].parts.length === 1 && (op === '=' || op === '+=')) {
    const rhs = words.slice(2);
    const vals = rhs.length ? psStatement(rhs, ctx, raw, null, cond, docs, lit) : [HOLE];
    assign(ctx, p0.name, vals.length ? vals : [HOLE], cond || op === '+=');
    return []; // `$x = a | b` keeps only a: see below
  }
  const head = lit(words[0])?.toLowerCase();
  const blocks = words.filter((w) => w.parts[0].k === 'block').map((w) => w.parts[0].src);
  const runBlocks = (over) => blocks.flatMap((b) => run(b, 'ps', Object.assign(child(ctx), over)));
  if (head === 'foreach' && words[1]?.parts[0].k === 'sub') {
    const m = /^\s*\$(\w+)\s+in\s+([\s\S]*)$/i.exec(words[1].parts[0].src);
    if (m) assign(ctx, m[1].toLowerCase(), run(m[2], 'ps', child(ctx)), false);
    return runBlocks();
  }
  if (head === 'foreach-object' || head === '%' || head === 'foreach') {
    const env = new Map(ctx.env).set('_', piped ?? [HOLE]).set('psitem', piped ?? [HOLE]);
    if (!blocks.length) return /fullname/i.test(raw) ? (piped ?? [HOLE]) : [HOLE];
    return runBlocks({ env });
  }
  if (/^(?:if|elseif|else|while|do|try|catch|finally|switch|function|for|until|param|process|begin|end)$/.test(head ?? '')) {
    for (const w of words) if (w.parts[0].k === 'sub') evalWord(w, ctx, raw);
    // Blocks share the variables and folder of the code round them.
    return blocks.flatMap((b) => {
      const inner = { ...ctx, depth: ctx.depth + 1 };
      const r = run(b, 'ps', inner);
      ctx.cwd = [...new Set([...inner.cwd, ...ctx.cwd])].slice(0, 6);
      return r;
    });
  }
  if (p0.k === 'block') return runBlocks(); // `& { ... }`, or a block kept in a variable
  if (head === undefined) {
    if (p0.k === 'lit' && p0.q) {
      const called = words.length > 1 && !words[1].join && lit(words[1]) !== '+';
      if (!called) return psExpression(words, ctx, raw);
    } else if (words.length === 1) return evalWord(words[0], ctx, raw);
  }
  const env = PASS_ON.has(head) ? new Map(ctx.env).set('_', piped ?? [HOLE]) : null;
  if (blocks.length) runBlocks(env ? { env } : {});
  const bare = words.filter((w) => w.parts[0].k !== 'block');
  return command([evalWord(bare[0], ctx, raw)[0] ?? '', ...evalWords(bare.slice(1), ctx, raw)], bare, ctx, raw, piped, docs);
}

// ---- one-line scripts -------------------------------------------------------------------------

const CODE_DELETE = {
  py: /\b(?:shutil\s*\.\s*)?(rmtree)\s*\(|\bos\s*\.\s*(remove|unlink|rmdir|removedirs)\s*\(|\.\s*(unlink|rmdir)\s*\(/g,
  js: /(?<![\w$])(?:[\w$]+\s*\.\s*)*(rmSync|rmdirSync|unlinkSync|rimraf(?:Sync)?)\s*\(|\b(?:fs|fsp|promises)\s*\.\s*(rm|rmdir|unlink)\s*\(/g,
  pl: /\b(unlink|rmtree|remove_tree)\b/g,
  rb: /\b(?:FileUtils\s*\.\s*(rm_rf|rm_r|rm|remove_dir|remove_entry)|(?:File|Dir)\s*\.\s*(delete|unlink|rmdir))\b/g,
};
const CODE_SHELL = /\b(?:os\s*\.\s*(?:system|popen)|subprocess\s*\.\s*\w+|exec|execSync|spawn|spawnSync|execFile|execFileSync|system)\s*\(/g;

// Strings become \u0001<n>\u0001 so that no word inside one can look like a call.
function blankCode(code, lang) {
  const strings = [];
  let out = '';
  let i = 0;
  while (i < code.length) {
    const c = code[i];
    if ((c === '#' && lang !== 'js') || (lang === 'js' && code.startsWith('//', i))) while (i < code.length && code[i] !== '\n') i++;
    else if (lang === 'js' && code.startsWith('/*', i)) i = code.indexOf('*/', i) === -1 ? code.length : code.indexOf('*/', i) + 2;
    else if (c === '"' || c === "'" || (c === '`' && lang === 'js')) {
      const q = lang === 'py' && code.startsWith(c.repeat(3), i) ? c.repeat(3) : c;
      const pre = /[A-Za-z]{0,2}$/.exec(out)[0].toLowerCase();
      const isPre = lang === 'py' && pre && /^[rbfu]+$/.test(pre) && !/\w$/.test(out.slice(0, -pre.length));
      let k = i + q.length;
      let s = '';
      while (k < code.length && !code.startsWith(q, k)) {
        if (code[k] === '\\' && !(isPre && pre.includes('r'))) s += { n: '\n', t: '\t', '\\': '\\' }[code[k + 1]] ?? code[k + 1] ?? '', (k += 2);
        else s += code[k++];
      }
      if (isPre) out = out.slice(0, -pre.length);
      out += `\u0001${strings.length}\u0001`;
      strings.push({ s, f: c === '`' || (isPre && pre.includes('f')) });
      i = k + q.length;
    } else out += code[i++];
  }
  return { out, strings };
}

function splitTop(s, sep) {
  const parts = [''];
  let d = 0;
  for (const c of s) {
    if ('([{'.includes(c)) d++;
    if (')]}'.includes(c)) d--;
    if (d === 0 && c === sep) parts.push('');
    else parts[parts.length - 1] += c;
  }
  return parts;
}
const callArgs = (code, open) => {
  let d = 0;
  for (let k = open; k < code.length; k++) {
    if (code[k] === '(') d++;
    if (code[k] === ')' && --d === 0) return code.slice(open + 1, k);
  }
  return code.slice(open + 1);
};

function codeValue(expr, s, depth = 0) {
  const e = expr.trim();
  const again = (x) => codeValue(x, s, depth + 1);
  if (depth > 8 || !e) return [HOLE];
  const str = /^\u0001(\d+)\u0001$/.exec(e);
  if (str) {
    const { s: t, f } = s.strings[str[1]];
    if (!f) return [t];
    const bits = t.split(s.lang === 'js' ? /\$\{([^}]*)\}/ : /\{([^}]*)\}/);
    return product(bits.map((b, k) => (k % 2 ? again(b) : [b])));
  }
  if (/^\(.*\)$/s.test(e) && callArgs(e, 0).length === e.length - 2) return again(e.slice(1, -1));
  const plus = splitTop(e, '+');
  if (plus.length > 1) return product(plus.map(again));
  if (s.lang === 'py' && splitTop(e, '/').length > 1) return joinAll(splitTop(e, '/').map(again));
  let m = /^([\w$.]*\b(?:join|resolve|Path|PurePath|WindowsPath|str|fspath|normalize|abspath|realpath))\s*\(/.exec(e);
  if (m && callArgs(e, m[0].length - 1).length + m[0].length + 1 === e.length) {
    const args = splitTop(callArgs(e, m[0].length - 1), ',').filter((x) => x.trim());
    return args.length ? joinAll(args.map(again)) : s.ctx.cwd;
  }
  if (/\b(?:gettempdir|tmpdir)\s*\(\s*\)$/.test(e)) return [s.ctx.host.temp];
  if (/\b(?:mkdtemp|mkdtempSync|TemporaryDirectory|mkstemp)\s*\(/.test(e)) return [`${s.ctx.host.temp}/${FRESH}`];
  if (/^(?:process\.cwd|os\.getcwd|Path\.cwd|pathlib\.Path\.cwd)\s*\(\s*\)$/.test(e)) return s.ctx.cwd;
  if (/^(?:(?:pathlib\.)?Path\.home|os\.homedir|homedir)\s*\(\s*\)$/.test(e)) return [s.ctx.host.home];
  m = /^(?:process\.env\.(\w+)|process\.env\[\u0001(\d+)\u0001\]|os\.environ\[\u0001(\d+)\u0001\]|os\.(?:getenv|environ\.get)\(\u0001(\d+)\u0001\))$/.exec(e);
  if (m) return lookup({ ...s.ctx, ps: false }, m[1] ?? s.strings[m[2] ?? m[3] ?? m[4]].s);
  m = /^(?:process|sys)\.argv\[(\d+)\]$/.exec(e);
  if (m) return [s.argv[Number(m[1])] ?? HOLE];
  m = /^(.+)\.(?:r?glob|iterdir)\s*\(/s.exec(e);
  if (m && !/^i?glob$/.test(m[1])) return again(m[1]).map(under);
  if (/^(?:glob\.)?i?glob\s*\(/.test(e) || /^(?:fs\.)?globSync\s*\(/.test(e)) return again(splitTop(callArgs(e, e.indexOf('(')), ',')[0]).map(activate);
  if (/^[A-Za-z_$][\w$]*$/.test(e)) {
    if (s.busy.has(e)) return [HOLE];
    s.busy.add(e);
    const name = e.replace(/\$/g, '\\$');
    const vals = [];
    for (const a of s.code.matchAll(new RegExp(`(?<![\\w$.])${name}\\s*=(?![=>])([^;\\n]*)`, 'g'))) vals.push(...again(splitTop(a[1], ',')[0]));
    for (const a of s.code.matchAll(new RegExp(`\\bfor\\s*\\(?\\s*(?:const|let|var)?\\s*${name}\\s+(?:in|of)\\s+([^\\n]*)`, 'g'))) {
      const src = s.lang === 'js' ? callArgs(`(${a[1]}`, 0) : splitTop(a[1], ':')[0].replace(/\s+if\s.*$/, '');
      const list = /^\s*[[(](.*)[\])]\s*$/s.exec(src);
      vals.push(...(list ? splitTop(list[1], ',').filter((x) => x.trim()).flatMap(again) : again(src)));
    }
    s.busy.delete(e);
    return vals.length ? vals.slice(0, MAX_VALUES) : [HOLE];
  }
  return [HOLE];
}

function oneLiner(lang, args, ctx, raw, docs) {
  const flag = { py: /^-\w*c$/, js: /^(?:-e|-p|-pe|--eval|--print|eval)$/, pl: /^-\w*[eE]$/, rb: /^-\w*e$/ }[lang];
  const at = args.findIndex((s) => flag.test(s));
  let code;
  let argv;
  if (at !== -1) (code = plain(args[at + 1] ?? '')), (argv = [lang === 'py' ? '-c' : 'node', ...args.slice(at + 2)]);
  else {
    const file = args.findIndex((s) => !s.startsWith('-'));
    const dash = args.indexOf('-');
    const script = file === -1 || args[file] === '-' ? null : ctx.shared.files.get(baseOf(args[file]));
    if (!script && (!docs.length || (file !== -1 && (dash === -1 || dash > file)))) return [HOLE];
    code = script ?? docs.join('\n');
    argv = [...(lang === 'js' ? ['node', '-'] : ['-']), ...args.slice((script ? file : dash) + 1)];
  }
  const { out, strings } = blankCode(code, lang);
  const s = { code: out, strings, lang, ctx: { ...ctx, lang: 'sh', ps: false }, argv, busy: new Set() };
  if (/\bos\s*\.\s*chdir\s*\(|\bprocess\s*\.\s*chdir\s*\(/.test(out)) s.ctx.cwd = [HOLE];
  for (const m of out.matchAll(CODE_DELETE[lang])) {
    const word = m[1] ?? m[2] ?? m[3];
    const call = (m[0].endsWith('(') ? callArgs(out, m.index + m[0].length - 1) : out.slice(m.index + m[0].length).split(/[;\n]/)[0]).trim();
    if (/\bdef\s+$|\bfunction\s+$/.test(out.slice(0, m.index))) continue;
    const parts = splitTop(call, ',');
    const rec = /rmtree|remove_tree|rm_r|remove_dir|remove_entry|rimraf/.test(word) || /recursive\s*:\s*true/.test(call);
    if (/^(?:rmdir|rmdirSync|removedirs)$/.test(word) && !rec) continue; // empty folders only
    let vals;
    if (m[3]) {
      // p.unlink(): the path is whatever stands before the dot.
      let k = m.index;
      let d = 0;
      while (k > 0) {
        const c = out[k - 1];
        if (c === ')' || c === ']') d++;
        else if (c === '(' || c === '[') {
          if (d === 0) break;
          d--;
        } else if (d === 0 && !/[\w.$\u0001]/.test(c)) break;
        k--;
      }
      const before = out.slice(k, m.index);
      if (before === 'os') continue;
      vals = codeValue(before, s);
    } else {
      const glob = lang === 'pl' && /^\(?\s*(?:glob\b|<)/.test(call);
      vals = glob ? [HOLE] : codeValue(parts[0].replace(/^\(|\)$/g, (x) => (lang === 'pl' || lang === 'rb' ? '' : x)), s);
    }
    const line = `${word}(${call.replace(/\u0001(\d+)\u0001/g, (_, n) => `'${strings[n].s}'`)})`;
    for (const v of vals) judge(s.ctx, line, v, { rec });
  }
  for (const m of out.matchAll(CODE_SHELL)) {
    const call = callArgs(out, m.index + m[0].length - 1);
    const words = splitTop(call.replace(/[[\]]/g, ','), ',').map((x) => x.trim()).filter((x) => /^\u0001\d+\u0001$|^[\w$]+$/.test(x));
    const vals = words.map((w) => codeValue(w, s)[0]);
    if (!vals.length || vals[0] === HOLE) continue;
    if (/\s/.test(vals[0])) nested([vals[0]], 'sh', s.ctx);
    else command(vals, [], child(s.ctx), raw, null, []);
  }
  return [HOLE];
}

// ---- entry ------------------------------------------------------------------------------------

const WORDS = /\b(?:rm|del|erase|rd|ri|rmdir|unlink|shred|rimraf|rmtree|removedirs|rm_rf?|remove_\w+|remove-item|rmSync|unlinkSync|rmdirSync)\b|delete|\bclean\b|worktree|-e(?:nc?|c)\w*\s+[A-Za-z0-9+/]{12}/i;
// Used only when the parser fails: a delete at the start of a command, with a wildcard or a recursive flag.
const CRUDE = /(?:^|[\n;&|({]|\b(?:then|do|else|sudo)\s)\s*(?:rm|rd|rmdir|del|erase|ri|remove-item)(?=\s)[^\n;&|]*?(?:\*|\s-\w*r|\s\/s\b)|\bfind\s[^\n;|]*\s-delete\b|\bgit\s[^\n;&|]*\bclean\s+-\w*f/i;

export function analyse(command, lang, host, cwd) {
  if (!WORDS.test(command) && !WORDS.test(command.replace(/["'\\`^]/g, ''))) return [];
  try {
    // Two passes: a function or trap may use a variable that is only set further down.
    let later = new Map();
    let found = [];
    for (let pass = 0; pass < 2; pass++) {
      const shared = { moved: false, assigned: new Map(), files: new Map() };
      const ctx = { env: new Map(), later, cwd: [cwd || HOLE], depth: 0, found: [], shared, host, pos: null, lang, ps: lang === 'ps' };
      run(command, lang, ctx);
      found = ctx.found;
      if (!found.length) return [];
      later = shared.assigned;
    }
    return found;
  } catch (e) {
    return CRUDE.test(command) ? [{ why: 'this command could not be read, and it looks like a wildcard or folder delete', where: null, raw: CRUDE.exec(command)[0].trim(), error: e.message }] : [];
  }
}

const CREATES = /\b(?:mkdir|md|new-item|ni|mktemp|mkdtemp\w*|makedirs|mkdirSync|createdirectory|clone|expand-archive|unzip)\b|worktree\s+add|\bcp\s+-\w*[rRa]|\bcopy-item\b|\btar\s+-?\w*x/i;

export function realHost(evt) {
  const env = {};
  for (const [k, v] of Object.entries(process.env)) if (PATH_VARS.has(k.toUpperCase())) env[k.toUpperCase()] = v;
  let past = null;
  // Earlier commands of this session, and of this subagent, read only when a folder needs them.
  const history = () => {
    if (past) return past;
    past = { started: Infinity, lines: [] };
    const main = evt.transcript_path;
    const files = [main, evt.agent_id && main && join(main.replace(/\.jsonl$/, ''), 'subagents', `agent-${evt.agent_id}.jsonl`)];
    for (const f of files) {
      if (!f || !existsSync(f)) continue;
      const body = readFileSync(f, 'utf8');
      const first = /"timestamp":"([^"]+)"/.exec(body);
      if (first) past.started = Math.min(past.started, Date.parse(first[1]) || Infinity);
      for (const l of body.split('\n')) if (l.includes('"tool_use"') && !(evt.tool_use_id && l.includes(evt.tool_use_id))) past.lines.push(l);
    }
    return past;
  };
  return {
    env,
    home: homedir(),
    temp: tmpdir(),
    project: process.env.CLAUDE_PROJECT_DIR || null,
    scratch: evt.scratchpad_dir || null,
    session: evt.session_id || null,
    stat(p) {
      try {
        const s = lstatSync(p);
        const dir = s.isDirectory() || (s.isSymbolicLink() && existsSync(`${p}/.`));
        return { dir, link: s.isSymbolicLink(), born: s.birthtimeMs, empty: dir && !readdirSync(p).length };
      } catch (e) {
        return e.code === 'ENOENT' || e.code === 'ENOTDIR' ? null : { dir: true, link: false, born: 0, empty: false };
      }
    },
    real(p) {
      try {
        return realpathSync.native(p);
      } catch {
        return null;
      }
    },
    holdsProjects(p) {
      try {
        if (existsSync(join(p, '.git'))) return false;
        return readdirSync(p).filter((n) => existsSync(join(p, n, '.git'))).length > 1;
      } catch {
        return false;
      }
    },
    started: () => history().started,
    created: (p) => createdIn(history().lines, p, tmpdir()),
  };
}

// Does an earlier command name this folder as one it made? A short name must appear with its
// whole path, because "out" or "test" could be anybody's.
export function createdIn(lines, p, temp) {
  const leaf = baseOf(p);
  // "scratchpad" or "node_modules" is everybody's; "steam-check-2" is somebody's in particular.
  const telling = leaf.length >= 8 && /[\d.-]/.test(leaf);
  // In Git Bash /tmp is the Temp folder and /c/ is a drive. Elsewhere both are plain paths.
  const native = (s) => (WIN ? s.replace(/(^|[\s"'=(])\/tmp(?=\/)/g, `$1${slash(temp)}`).replace(/(^|[\s"'=(])\/([a-z])\//gi, '$1$2:/') : s);
  const tidy = (s) => fold(native(slash(s.replace(/\$\{?(?:env:)?(?:TEMP|TMP|TMPDIR)\b\}?|%TE?MP%/gi, () => temp)).replace(/\/+/g, '/')));
  const edge = (s, needle) => {
    for (let k = s.indexOf(needle); k !== -1; k = s.indexOf(needle, k + 1)) {
      if (!/[\w.-]/.test(s[k - 1] ?? ' ') && !/[\w.-]/.test(s[k + needle.length] ?? ' ')) return true;
    }
    return false;
  };
  for (const l of lines) {
    if (!fold(l).includes(leaf)) continue;
    let j;
    try {
      j = JSON.parse(l);
    } catch {
      continue;
    }
    for (const c of Array.isArray(j.message?.content) ? j.message.content : []) {
      if (c.type !== 'tool_use') continue;
      if (c.name === 'Write' && within(tidy(String(c.input?.file_path ?? '')), p)) return true;
      const cmd = c.input?.command;
      if (typeof cmd !== 'string' || !CREATES.test(cmd)) continue;
      const t = tidy(cmd);
      if (edge(t, p) || (telling && edge(t, leaf))) return true;
    }
  }
  return false;
}

function unattendedDriver() {
  try {
    const driver = /^DRIVER\s+(\S+)/m.exec(readFileSync(LEASE, 'utf8'))?.[1];
    return !driver || driver === 'none' || driver === 'pending' ? null : driver;
  } catch {
    return null;
  }
}

const show = (s) => plain(s).replaceAll(HOLE, '?').replaceAll(FRESH, '?').slice(0, 300);

export function verdict(found, mode, driver) {
  const f = found[0];
  const silent = mode === 'bypassPermissions' || mode === 'dontAsk';
  const decision = silent || driver ? 'deny' : 'ask';
  const more = found.length > 1 ? `\n(${found.length - 1} more like it in the same command.)` : '';
  let reason = `delete-guard: stopped because ${f.why}.\n\nDelete: ${show(f.raw)}${f.where ? `\nLands in: ${show(f.where)}` : ''}${more}`;
  if (decision === 'deny') {
    reason +=
      `\n\nRefused outright, because ${driver ? `an unattended run holds the lease (driver ${driver})` : `this session runs in ${mode} mode`} and nobody would see a question.` +
      ' Other projects share folders such as Temp. List the files first, then delete only the ones you made, each by its exact name.' +
      ' Next time keep temporary files in the scratchpad or in a new folder of your own, which can be removed whole.' +
      ' If this delete really is wanted, give the user the command to run themselves; do not look for another way to run it.';
  }
  return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: decision, permissionDecisionReason: reason } };
}

let input = '';
process.stdin.on('data', (c) => (input += c));
process.stdin.on('end', () => {
  let evt;
  try {
    evt = JSON.parse(input);
  } catch {
    return; // no command to judge
  }
  const cmd = evt.tool_input?.command;
  if (typeof cmd !== 'string') return;
  const terminal = evt.tool_name === 'mcp__terminal__run_in_terminal';
  const lang = evt.tool_name === 'PowerShell' || (terminal && WIN) ? 'ps' : 'sh';
  // The Terminal panel has its own current folder, which the event does not carry.
  const cwd = terminal ? evt.tool_input.cwd : evt.cwd;
  let found;
  try {
    found = analyse(cmd, lang, realHost(evt), cwd);
  } catch {
    found = CRUDE.test(cmd) ? [{ why: 'this check failed while reading a command that looks like a wildcard or folder delete', where: null, raw: cmd }] : [];
  }
  if (found.length) process.stdout.write(JSON.stringify(verdict(found, evt.permission_mode, unattendedDriver())));
});
