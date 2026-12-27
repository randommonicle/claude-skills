# Layer 0 hooks — definitions and per-machine install

The deterministic layer of the orchestration architecture (see
docs/SKILL_PROPOSALS_2026-07-23.md). The scripts live in this directory and are tracked;
the wiring lives in each machine's `~/.claude/settings.json`, which is not tracked — so
install on every machine, per below. All mechanics verified against the Claude Code docs
on 2026-07-23 (see the proposal doc's mechanics table).

## The hooks

| Script | Event / matcher | Behaviour | Failure mode |
|---|---|---|---|
| `push-gate.mjs` | PreToolUse / Bash\|PowerShell\|mcp__terminal__run_in_terminal | `git push` (with any global options between the words: `git -C <path> push`, `--git-dir=`, `-c k=v`), `gh pr merge`, remote ref deletion → `permissionDecision: "ask"` (forces the per-action prompt; mechanises confirm-before-push), with a best-effort `git fetch` + `status -sb` freshness block appended to the reason, so the prompt carries live remote state rather than the session-start snapshot (parallel-work-recon's pre-push half). Three exemptions. The widest (Ben, 2026-12-27): `git push [-u] [-q] origin <branch>` as the whole command, optionally after `cd "<folder>" &&` or with `git -C <folder>`, from any repository, when `<branch>` is an existing local branch that is not also a tag, is not the remote's default branch or a protected or deploying name (`main`, `master`, `trunk`, `develop`, `staging`, `production`, `prod`, `live`, `gh-pages`, `release*`, `deploy*`), and no git setting redirects the push (`push-gate-feature-branch.test.mjs`). The first (Ben, 2026-12-24): a plain `git push origin main` from the Dwarf Colony folder passes without a prompt, matched as a whole command against an exact form, so any flag, other branch, other folder or chained command still asks and an unattended lease still denies (`push-gate-free-folder.test.mjs`). A second (Ben, 2026-12-26): from the same folder, `git push [-u] [-q] origin claude/project-thread-<id>` as the whole command, unless a git setting would redirect the push or add to it (`push.default=upstream`, `push.followTags`, `remote.origin.push`/`pushurl`/`mirror`, `url.*.insteadOf`) (`push-gate-thread-branch.test.mjs`). All three apply to Bash and PowerShell only: a push from the Terminal panel always asks, because its tab can sit in a folder the event does not name | fail-closed for matched commands; exits 0 on script error (skill is the backstop); freshness degrades to the original reason on non-repo cwd, missing git or timeout, and the fetch runs only on matched commands |
| `skill-fire-log.mjs` | PostToolUse / Skill | appends one JSONL line per `Skill` tool invocation to `~/.claude/skills/FIRE_LOG.jsonl` (the rating system's measurement arm); any other event shape (a loosened matcher, a foreign harness's wrapper) or a Skill event carrying no name is captured once per shape to `FIRE_LOG_DEBUG.jsonl`, keys only, never the loaded skill text | fail-open; an unreadable input is recorded, never a silent `'unknown'` (LESSONS_LEARNED 11) |
| `sql-surgery-warn.mjs` | PreToolUse / Bash\|PowerShell\|mcp__terminal__run_in_terminal | destructive SQL in an EXECUTION context (`psql -c`/`-f`, `supabase db ...`, `sh -c`, heredoc, SQL as a quoted flag value) → logs to `~/.claude/skills/SURGERY_LOG.jsonl`, then `permissionDecision: "ask"` carrying the matched statement, the live-data-surgery protocol in one line, and the named `.sql` script's own header comments. A leading-binary denylist (grep, rg, cat, echo, sed, awk, head, tail, less, git) runs first, so searching the repo or committing a message that mentions the words stays silent and unlogged; a denylisted binary piping or chaining into a SQL client is execution after all | fail-closed for matched commands; exits 0 on script error; `node scripts/cleanup.mjs` carries no SQL in the command string and stays invisible (skill is the backstop). Promoted from warn-and-log on the evidence this row's promotion clause always reserved (2026-07: a destructive delete pre-authorised without the script's own constraints being read) |
| `secret-echo-guard.mjs` | PreToolUse / Bash\|PowerShell\|mcp__terminal__run_in_terminal, and Read | a command whose OUTPUT would carry a secret value → `permissionDecision: "deny"` with the safe form in the reason (mechanises secrets-in-output). Reads the command with a quote-aware scanner (single quotes literal; double quotes and `@"..."@` expanding; backslash, or the backtick under the PowerShell tool, escaping; `$(`/backtick/`<(` depth; `${}` braces), so a `;` or `\|` inside a commit message is text and a `'$X'` is a literal. Six shapes, each one that prints a value and never one that only uses it: a fallback or indirect expansion of a secret-named variable inside a print; a print of one (echo, printf, the Write-*/Out-*/Format-* cmdlets, console.log, process.stdout.write, print(), a heredoc or here-string to a printing filter, a bare PowerShell expression, `set -x` tracing), judged per occurrence with only `${#X}`, a `${X:+word}` without a `$` and `$env:X.Length` safe inside a print, and a stdout that reaches a file or a digest/count consumer not a print; an environment listing (printenv, env, set, declare -p, Get-ChildItem Env:, Get-Variable, GetEnvironmentVariable, /proc/*/environ) unless piped into a field-exact names-only sink with no tee before it; a secret file (`.env*`, `*.env`, `.envrc`, `*.pem`, `id_rsa`, `*.key`, `.credentials.json`, `.npmrc`, `.netrc`, `.pgpass`, ...) read whole by a reader or encoder, or grepped without a quiet flag of its own or keys-only `-o` (quiet flags are read from that grep's own pipe segment and per tool, so a later `head -c` is not grep's, `rg -L` follows symlinks, Select-String counts only `-Quiet`, and a grep feeding a quiet grep passes; every grep in the statement is judged, 2026-09-24; the `.example`/`.sample`/`.template`/`.dist` variants pass; a grep's pattern is text, not a file: only a token proven to be the pattern is exempt, so a secret file as an operand, an option's value, via xargs or `<`, or after an option the parser does not know still counts, 2026-09-24); a provider command that prints secrets (supabase status, aws ssm --with-decryption and secretsmanager, az keyvault, gcloud secrets, vault, op, doppler, netlify env, heroku config, stripe config) in command position at any depth unless captured, projected or publishable; `curl -v` with an auth header. Redirects are read left to right (`1>file` captures, a later `>&2` undoes it); wrappers (`sh -c`/`-xc`, `pwsh -Command`, `cmd /c`, `eval`, `Invoke-Expression`, `sudo`/`env` prefixes) are analysed inside. A deny, not an ask, from the first day (DECISIONS.md 2026-09-20): both incidents were routine checks by an agent and an ask is invisible in a bypass-permissions session. Pattern set attacked in a two-round cross-agent review (GPT via codex, 2026-09-20): 76 false negatives and 21 false positives reproduced and fixed, all in the sibling suite (199 cases) | fail-closed for matched commands (the reason carries the rewrite, so a false positive costs one retry); exits 0 on script error; about 90-100 ms per call at 100 KB and about 320 ms on a 1 MB `echo`, node start included (re-measured 2026-09-24 with that day's rule 4 changes, median of seven; the previous hook measured 94-98 ms and 279 ms on the same inputs). No override switch: removing its two `settings.json` entries is the off. Residual, by design: a routine-slip guard judged from the command string, not an exfiltration boundary. A value copied into another variable and printed, any script file run by name (its contents are never read, so an `echo $KEY` inside `bash phase.sh` passes, measured 2026-09-24), a recursive grep over a folder holding a secret file (`grep -rn TOKEN .`: only a file named in the command counts), a secret under an unrecognised name, an encoder the reader set does not name, an API response returning a credential, and the `Grep` tool over `.env` (only `Read` is gated) all pass: the skill is the control for them. Known false positives: fixture files named `credentials.json` or `*.key`, and a grep pattern after an option the parser's tables do not list (`rg --no-config "process.env" src`; the short-option tables match the --help of GNU grep 3.0 (plus its obsolete -y) and of ripgrep 14.1.1, the long ones cover only the common options) |
| `kill-guard.mjs` | PreToolUse / Bash\|PowerShell\|mcp__terminal__run_in_terminal | a process kill whose targets are chosen by name or pattern → `permissionDecision: "deny"` with the PID form in the reason (mechanises the Rimagent rule of 2026-10-03: several sessions share the machine, so kill by PID, or by a command line holding this checkout's absolute path, never by a bare pattern). Denies `Stop-Process`/`spps`/`kill` with `-Name` or `-ProcessName` (abbreviations too); `taskkill` with `/IM` or any `/FI` that is not `PID eq <digits>`; `wmic process ... delete`/`call terminate` unless the where-clause is `ProcessId=<digits>` or holds an absolute path; `pkill`, `killall`; and a process listing not limited to explicit PIDs (`Get-Process`, `gps`, `ps`, `Get-CimInstance`/`Get-WmiObject` `Win32_Process`, `GetProcessesByName`, `pgrep`, `pidof`, `tasklist`) in the same statement as a kill (`Stop-Process`, `kill`, `taskkill`, `.Kill()`, `.Terminate()`, `Invoke-CimMethod ... Terminate`, `xargs kill`), through `$(...)`, a `ForEach-Object` block, or a variable the listing was assigned to in the same command (`$p = Get-Process x; $p \| Stop-Process`, `for p in $(pgrep x); do kill $p`). Allowed: a kill by literal PID, `Stop-Job`, and a filter holding an absolute path of at least two segments (`C:\a\b`, `C:/a/b`, `/c/a/b`); `pkill` takes that exemption only with `-f` (a deliberate reading: the rule's own safe form is a path-scoped command line), `killall`, `-Name` and `/IM` never. The kill words as text stay silent: inside quotes, comments, heredoc bodies, and after a leading-binary denylist command (grep, rg, cat, echo, git, Select-String, ...), judged per pipeline stage, so `git pull && pkill x` is still judged. A quote-aware scanner reads the command; `bash -c`, `sh -c`, `pwsh`/`powershell -Command` and `-EncodedCommand`, `cmd /c`, `eval` and `iex` are unwrapped four deep. A deny, not an ask, for the reason secret-echo-guard is (DECISIONS.md 2026-10-09) | fail-closed for matched commands (the reason carries the rewrite, so a false positive costs one retry); exits 0 on script error. No override switch: removing its `settings.json` entry is the off. Residual, by design, a routine-slip guard and not a boundary: a PID list assigned outside the command (`Stop-Process -Id $ids`), a script run by name, kills selected by port (`lsof -ti:N \| xargs kill`, `Get-NetTCPConnection`, `npx kill-port`), `Stop-Service`, `kill -9 -1`, a kill word built at run time, cmd `for /f` over `tasklist`, a listing written to a file and killed from it in the same command, `echo $(pkill x)`. Known false positive, one retry: `Where-Object { $_.Id -eq $x.Id }`, which the pass cannot prove literal. The absolute-path test is syntactic: it cannot tell this checkout's path from a shared one (`C:\Python312\python.exe`), and the path may sit anywhere in the statement bar a redirect target or the program's own path; the event's `cwd` is not read, and a prefix check against it is the tightening. Measured on 24,263 historical Bash/PowerShell commands from this machine's transcripts: 23 denied, every one a name or pattern kill, none a false positive. Suite: `kill-guard.test.mjs`, 254 cases, node only, so it runs on the Linux CI job |
| `delete-guard.mjs` | PreToolUse / Bash\|PowerShell\|mcp__terminal__run_in_terminal | a wildcard, recursive or folder delete that lands outside the project folder (`CLAUDE_PROJECT_DIR`), or takes the project folder itself, a bare `*` at its top level or its `.git` → `permissionDecision: "ask"`, or `"deny"` in `bypassPermissions` and `dontAsk` modes and while an unattended driver holds the lease, where nobody would see an ask. Written after a session ran `rm /tmp/r*.txt` on 2026-12-24: in Git Bash `/tmp` is the Temp folder every project shares. The command is parsed, not pattern-matched: `cd`, variables, loops, pipes, links, nested shells, `find`, `xargs`, `git clean`, `git worktree remove --force`, PowerShell script blocks, and python, node, perl and ruby one-liners. A delete whose place cannot be worked out is stopped. Allowed: anything else inside the project, the session's own scratchpad, a folder this session made, one named file at a time anywhere, an empty folder, dry runs, and the delete words as text | fail-closed for matched commands (if the parser fails, a crude pattern decides); a crash, a missing file or the 20s timeout lets the command run. Residual, by design, a guard against mistakes and not a boundary: a delete inside a script file run by a separate command (`node tidy.mjs`), mirror copies (`robocopy /MIR`, `rsync --delete`), overwrites and moves, `Clear-RecycleBin`, deletes through an MCP tool, a delete command built at run time. Measured on 77,793 historical commands from one machine: 154 stopped over 60 days. Suite: `delete-guard.test.mjs`; its Windows-only cases run in the hooks-windows job as a named step |
| `byte-layer-warn.mjs` | PreToolUse / Bash\|PowerShell\|mcp__terminal__run_in_terminal | a heredoc or inline `-e`/`-c` code string carrying a backslash (a `git commit` message exempt); `sed -i` or `perl -pi`; a heredoc with a later `<` redirect | warns, never blocks, naming the Write or Edit tool and the byte checks of the `tool-layer-bytes` skill; fail-open (2026-10-22, the misses-log sweep's Tier 1 item 1) |
| `check-gate-warn.mjs` | PreToolUse / Bash\|PowerShell\|mcp__terminal__run_in_terminal | one command that runs a check (tests, lint, type check, build) and then commits, pushes or deploys whether or not it passed: `;` or a newline between them, `\|\| true` or `\|\| echo`, or in a POSIX shell a piped check without `pipefail`. Quiet on `&&`, `\|\| exit`, a test of `$?`/`$LASTEXITCODE`/`PIPESTATUS`, `set -e` before the check, and the check as an `if` condition | warns, never blocks; fail-open. Not caught: a check that failed in an earlier tool call, anything inside `bash -c`, a script file or a function, a check it does not name, a PowerShell pipeline followed by `&&`, an `if` whose failing branch does not stop (2026-12-07 sweep, Tier 2, `prove-it-can-fail` row) |
| `record-time-warn.mjs` | PostToolUse / Bash\|PowerShell\|mcp__terminal__run_in_terminal | after a `git commit`, reads the commit that landed: a date-and-time stamp in its subject (unless it speaks of a correction), or in a heading or `updated:` line it added to a record file (HANDOVER, DECISIONS, LESSONS, NOW, REPORTED, WORKLOG, CHECKPOINT, NEXT_SESSION, REVIEW), that is two minutes to four hours later than the commit itself, so was typed ahead of the write (mechanises live-state-first's clock rule). Replayed over 6,401 real commits of eight repositories: 56 flagged of 257 stamped. The four over ten minutes ahead were read and are real; the rest were not read one by one | warns, never blocks; fail-open. Not caught: a stamp that went stale before its commit, or that carries yesterday's date (2026-11-23, the misses-log sweep's Tier 1 item 1) |
| `session-recon.mjs` | SessionStart | in a git repo: fetch, `status -sb`, all-refs log, open PRs → injected as `additionalContext` (parallel-work-recon's session-start half). Also reports this library's own update health from `../skills-update.json`, read BEFORE the repo check so it reaches a session opened outside a repo: silent while the state is `current`, one line when the updater refused or errored, when a fast-forward changed `hooks/` or a `SKILL.md` (so this session is the first to load them), or when no run has completed in 36h — a scheduled task that stopped is the failure that last branch exists to make visible. On a direct-clone machine (the library at `<config>/skills`, no `CLAUDE_PLUGIN_ROOT`) it also compares the norm block in `<config>/CLAUDE.md` with `NORMS.md`, line endings aside: silent when they match, and one line to the model plus a `systemMessage` to the person when the file is missing, the block is missing, or its text or marker differs (2026-09-24, LESSONS_LEARNED 23). It checks each `agents/*.md` against its copy in `<config>/agents` the same way, naming a missing copy (the agent does not load) and a different one (an old version runs) in separate clauses, and ignoring agents kept only at user level (2026-09-28, LESSONS_LEARNED 26). A plugin install or any other layout is skipped for both. In a repo with a team-loop resume board (`team/NOW.md`, team-loop skill) it says how far HEAD has moved since NOW.md was committed, flags an uncommitted NOW.md or uncommitted edits to it, names branches on its `branches:` line that exist neither locally nor on origin (one `for-each-ref` listing, so no entry reaches git), and surfaces its `ask:` line: a board link with the rule that an unreadable queue is never reported empty, or a `team/ASK.md` queue with its open-item count (2026-10-03). Under a plugin install, where the agent check is skipped, it names any project or user agent whose frontmatter name starts `tl-`, to the model and the person, since such an agent silently replaces the plugin's team-loop role (2026-10-03) | fail-open, silent on timeout/offline; a MISSING status file is silence by design (the scheduler is per-machine and may never have been installed), a STALE one is not |
| `schedule-cost-warn.mjs` | PreToolUse / Write\|Edit | a payload landing a schedule (`.github/workflows/*.yml` carrying `schedule:`/`cron:`, or `vercel.json`/`wrangler.toml`/`netlify.toml`/crontab carrying `cron`) → pricing reminder as `systemMessage` + `additionalContext` (mechanises price-the-spend, whose description cannot match "add a cron job") | fail-open, warn-only, never blocks |
| `migration-write-warn.mjs` | PreToolUse / Write\|Edit | a payload writing a `.sql` file under a `migrations` path segment → migration discipline as `systemMessage` + `additionalContext`: derive the guard predicate from the actual write, probe the target's environmental premises, execute against a throwaway container first, ship the catalog query; an invariant asserted in SQL comment prose appends the enforce-invariants-in-build clause (mechanises the moment db-migration-verification, live-state-first and prove-it-can-fail cannot description-match: a bare `.sql` write has no trigger vocabulary) | fail-open, warn-only, never blocks |
| `test-write-warn.mjs` | PreToolUse / Write\|Edit | a test-shaped path (`.spec.`/`.test.`, or a `tests`/`test`/`smoke`/`smokes`/`e2e` segment) whose payload carries a DB-context delete, a service-role credential, or an error-existence-only assertion → the matching rule lines as `systemMessage` + `additionalContext` (mechanises safe-smokes and prove-it-can-fail, whose descriptions cannot match "write me a smoke") | fail-open, warn-only, never blocks |
| `lint-after-edit.mjs` | PostToolUse / Write\|Edit | an edited `.js/.jsx/.ts/.tsx/.mjs/.cjs` file outside `node_modules`/`dist`/`build`/`.git`: walks up to the nearest `package.json`, picks Biome (`biome.json`/`biome.jsonc`) else ESLint (`eslint.config.*`, `.eslintrc*`, or an `eslintConfig` key), resolves the binary strictly from that project's `node_modules/.bin` (never npx, never an install; on Windows that is npm's `.cmd` shim, run through `cmd.exe` with metacharacter paths skipped, since Node will not spawn a `.cmd` bare and the hook was silent on every Windows project until 2026-09-15), lints the single edited file and reports up to 30 lines as `systemMessage` + `additionalContext` (retires the lint-after-edit skill, whose moment is the edit itself and which no prompt names) | fail-open, warn-only, never blocks; silent on no config, no binary, crash or the 15s internal timeout |
| `audit-fires.mjs` | none: CLI, run by hand (`node hooks/audit-fires.mjs --repo <path>...`) | scores the rating system on this machine's data: fires per skill (count, first and last ts, distinct cwds), never-fired skills each tagged with the layer that explains the zero (norms and hook-backed skills are invisible to the fire log by construction), misses per skill from each repo's `docs/LESSONS_LEARNED.md` (or its root `LESSONS_LEARNED.md` when `docs/` has none, as in this library), and a loads-vs-misses cross-reference, the promotion and prune signal | fail-open per line, fail-loud per file: a malformed JSONL line is skipped and counted, a missing log prints a notice and the run continues; never registered as a hook, so it cannot affect a session |
| `update-skills.mjs` | none: CLI, run unattended by the OS scheduler (`node hooks/update-skills.mjs [--repo <path>] [--dry-run]`) | fast-forwards this library so the live install never runs month-old hooks (LESSONS_LEARNED 11 ran a broken fire-log hook for a month; on 2026-09-15 the live clone was 22 commits behind while a working copy was 20). Decides from git state alone and asks no model anything: fetch, then `current` \| `updated` \| `skipped-dirty` \| `skipped-ahead` \| `skipped-diverged` \| `error`, written to `../skills-update.json` beside the repo — never inside it, so there is nothing to gitignore and nothing to commit by accident. Fast-forwards only when clean, behind, and not ahead; re-reads HEAD afterwards rather than trusting `git merge`'s exit code (verify-the-effect). Untracked files do not count as dirty, since this clone always carries machine-local logs. `session-recon.mjs` surfaces the result at the next session start, which is what stops an unattended failure from rotting | fail-loud into the status file, one distinct state per failure mode; exit 0 only on `current`/`updated`. Refuses any repo whose `origin` is not a `claude-skills` remote, so pointing it at a client repo cannot fast-forward it. `realpath` resolves a junction to the one real path, so entering by either name is the same repo. Never registered as a hook |
| `sync-port.mjs` | none: CLI, and the port step of `update-skills.mjs` (`node hooks/sync-port.mjs <port-dir> [--repo <path>] [--dry-run]`) | refreshes a port, a copy of this library in another agent's plugin layout (today an Antigravity plugin, `.agents/plugins/<name>`), from the committed HEAD, never the working tree: every skill whose `SKILL.md` is tracked (so the gitignored vendor packs drop out), each skill folder made to hold exactly its tracked files; `ports/antigravity/` (plugin.json, hooks.json, the wrapper); only the hooks `hooks.json` wires; `NORMS.md` as `rules/NORMS.md`. A skill the port has and the library does not is left alone. Re-hashes every file it wrote against the blob it came from (verify-the-effect). Built 2026-11-01 after the AI domain port was found two months stale with a push gate that let `git -C <path> push` through | fail-loud, one record: `current` \| `synced` \| `error`. Refuses a folder with no `plugin.json`, a folder inside the library, and a `hooks.json` that wires a hook the library does not have; never registered as a hook |
| `install-marketing-pack.mjs` | none: CLI, run by hand (`node hooks/install-marketing-pack.mjs <target-repo> [--source <clone>] [--dry-run]`) | installs the stripped 14-skill subset of `coreyhaines31/marketingskills` into a target repo's `.claude/skills/`, pinned to one upstream commit (DECISIONS 2026-09-14, the third door): drops `evals/` and non-markdown, deletes the `## Tool Integrations` section and every `tools/integrations/` or `tools/REGISTRY.md` link (four live in `references/`), drops Related Skills rows naming an uninstalled skill in all three upstream row forms, writes `UPSTREAM.md` (pin, commit date, installed list, every cut by file and upstream line) and `LICENSE.marketingskills`; a re-run removes what its own `UPSTREAM.md` lists and reinstalls, so a changed keep list converges and the output is byte-identical across machines | fail-loud before any write: refuses a `--source` whose HEAD is not the pin, a target that is not a directory, and a same-named skill directory its `UPSTREAM.md` did not install; never registered as a hook |

All three `.jsonl` logs (fire, fire-debug, surgery) are machine-local and gitignored. The `Write|Edit` matcher is an unanchored
regex, so it also covers `MultiEdit` and `NotebookEdit`; `schedule-cost-warn.mjs`,
`migration-write-warn.mjs` and `test-write-warn.mjs` read `content`, `new_string` and
`edits[].new_string` for that reason. Every hook with fire-and-quiet behaviour ships its
asserted cases as a sibling suite in this directory (`node hooks/<name>.test.mjs`, prints
PASS/FAIL per case); `push-gate.test.mjs` builds throwaway git fixtures so the freshness
block is proven against a genuinely stale clone, offline.

## Install (per machine)

Merge into `~/.claude/settings.json` (create the `hooks` key if absent; if a matcher
already has entries, append to its `hooks` array rather than replacing it). Hook commands
run in Git Bash by default on Windows (PowerShell only where Git Bash is absent), so the
block uses `$USERPROFILE` with forward slashes, which bash expands and node accepts, and
states `"shell": "bash"` on each entry so the assumption lives in the config. The earlier
form of this block used `%USERPROFILE%`, which is cmd.exe syntax and expands in neither
shell, so it silently ran nothing. On macOS/Linux replace `$USERPROFILE` with `$HOME`.
The command hooks match `Bash|PowerShell|mcp__terminal__run_in_terminal` because the Windows
desktop harness also exposes a `PowerShell` tool, and the desktop app a Terminal-panel tool
(`mcp__terminal__run_in_terminal`), each carrying the same `tool_input.command`; a matcher
without one of them lets a `git push` run through that tool walk past the push gate. The
terminal tool types into the user's own shell, which is PowerShell on Windows, so
`secret-echo-guard.mjs`, `kill-guard.mjs` and `delete-guard.mjs` read its command with PowerShell quoting there
and with POSIX quoting elsewhere (an SSH host's shell). `terminal-tool.test.mjs` fails if a
command matcher here or in `hooks.json` drops one of the three names (2026-12-18).

```json
{
  "hooks": {
    "SessionStart": [
      { "hooks": [ { "type": "command", "command": "node \"$USERPROFILE/.claude/skills/hooks/session-recon.mjs\"", "shell": "bash", "timeout": 20 } ] }
    ],
    "PreToolUse": [
      { "matcher": "Bash|PowerShell|mcp__terminal__run_in_terminal", "hooks": [
        { "type": "command", "command": "node \"$USERPROFILE/.claude/skills/hooks/push-gate.mjs\"", "shell": "bash" },
        { "type": "command", "command": "node \"$USERPROFILE/.claude/skills/hooks/sql-surgery-warn.mjs\"", "shell": "bash" },
        { "type": "command", "command": "node \"$USERPROFILE/.claude/skills/hooks/secret-echo-guard.mjs\"", "shell": "bash" },
        { "type": "command", "command": "node \"$USERPROFILE/.claude/skills/hooks/kill-guard.mjs\"", "shell": "bash" },
        { "type": "command", "command": "node \"$USERPROFILE/.claude/skills/hooks/delete-guard.mjs\"", "shell": "bash", "timeout": 20 },
        { "type": "command", "command": "node \"$USERPROFILE/.claude/skills/hooks/byte-layer-warn.mjs\"", "shell": "bash" },
        { "type": "command", "command": "node \"$USERPROFILE/.claude/skills/hooks/check-gate-warn.mjs\"", "shell": "bash" }
      ] },
      { "matcher": "Read", "hooks": [
        { "type": "command", "command": "node \"$USERPROFILE/.claude/skills/hooks/secret-echo-guard.mjs\"", "shell": "bash" }
      ] },
      { "matcher": "Write|Edit", "hooks": [
        { "type": "command", "command": "node \"$USERPROFILE/.claude/skills/hooks/schedule-cost-warn.mjs\"", "shell": "bash" },
        { "type": "command", "command": "node \"$USERPROFILE/.claude/skills/hooks/migration-write-warn.mjs\"", "shell": "bash" },
        { "type": "command", "command": "node \"$USERPROFILE/.claude/skills/hooks/test-write-warn.mjs\"", "shell": "bash" }
      ] }
    ],
    "PostToolUse": [
      { "matcher": "Bash|PowerShell|mcp__terminal__run_in_terminal", "hooks": [
        { "type": "command", "command": "node \"$USERPROFILE/.claude/skills/hooks/record-time-warn.mjs\"", "shell": "bash", "timeout": 20 }
      ] },
      { "matcher": "Skill", "hooks": [
        { "type": "command", "command": "node \"$USERPROFILE/.claude/skills/hooks/skill-fire-log.mjs\"", "shell": "bash" }
      ] },
      { "matcher": "Write|Edit", "hooks": [
        { "type": "command", "command": "node \"$USERPROFILE/.claude/skills/hooks/lint-after-edit.mjs\"", "shell": "bash", "timeout": 20 }
      ] }
    ]
  }
}
```

Requires `node` on PATH (true on both dev machines). Verify after install: invoke any skill
and check `FIRE_LOG.jsonl` gained a line naming it and no `FIRE_LOG_DEBUG.jsonl` appeared;
run `git push --dry-run` (sends nothing) and confirm the prompt carries the confirm-before-push
reason; under the PowerShell tool run `Stop-Process -Name no-such-process-kill-guard-probe` (harmless
without the hook, which only reports that no such process exists) and confirm kill-guard denies it. In a bypass-permissions session the "ask" is auto-approved and never shown; the
proof there is a `hook_success PreToolUse:Bash` record in the session transcript
(`~/.claude/projects/<project>/<session>.jsonl`). Settings edits are picked up by a file
watcher, so the check can run in the same session.

Every gate here covers only the tool calls Claude makes. A Claude Code mod or plugin runs its
own code with your permissions, outside the sandbox, and "can approve many tool calls that
your deny or ask rules or your PreToolUse hooks would stop" (code.claude.com mods overview,
read 2026-12-18; a built-in guard blocks that by default). So read a third-party mod's or
plugin's source before installing it, `hooks/hooks.json`, `.mcp.json` and `bin/` included, as
Anthropic's plugin security page advises, and run `claude plugin validate` on it. No gate in
this directory can stop a mod you have installed.

### The unattended updater (per machine, separate from the hooks above)

`update-skills.mjs` is not wired into `settings.json` — it is a scheduled job, because a
SessionStart pull races the skill listing this library's own LESSONS 13 and 14 argue about
in both directions. Running it between sessions removes the question rather than answering
it. On Windows, per user, no elevation:

```powershell
$node   = (Get-Command node).Source          # full path: a scheduled task's PATH is not the shell's
$script = "$env:USERPROFILE\.claude\skills\hooks\update-skills.mjs"
$action   = New-ScheduledTaskAction -Execute $node -Argument ('"' + $script + '"')
$trigger  = New-ScheduledTaskTrigger -Daily -At '12:00'
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 10)
Register-ScheduledTask -TaskName 'claude-skills update' -Action $action -Trigger $trigger -Settings $settings -Force
```

This is the form that was run and proven on 2026-09-15, not a `schtasks /create` line — the
`/tr` form wants `%USERPROFILE%` and this file already records what that costs elsewhere.

Pick a time the machine is awake. The trigger was 06:30 until 2026-11-26. On the home machine
that fell inside the nightly sleep every day, so every run depended on `-StartWhenAvailable`
catching up after the wake, and it did not: the task caught up on 24 November and then missed
25 and 26 November (`NumberOfMissedRuns` 2) with the machine awake from 07:39. Why is not
known; the Task Scheduler operational log is off by default, so there was nothing to read.
`-StartWhenAvailable` stays as a fallback, not as the plan. Moving an existing task needs no
re-registration: `Set-ScheduledTask -TaskName 'claude-skills update' -Trigger (New-ScheduledTaskTrigger -Daily -At '12:00')`.
The time is stored with the offset in force when it is set, so 12:00 set in GMT runs at 13:00
in BST. A daytime run can land while sessions are open; a running session keeps the skill
listing it started with.

Remove with `Unregister-ScheduledTask -TaskName 'claude-skills update' -Confirm:$false`
(without `-Confirm:$false` it prompts, and hangs in a non-interactive shell); inspect with
`Get-ScheduledTaskInfo -TaskName 'claude-skills update'`.

Verify by DELETING `~/.claude/skills-update.json` first, then `Start-ScheduledTask`, then
confirming the file reappears with a fresh `at` — a status file left in place proves
nothing, since the task failing to run looks identical. Then confirm the negative path:
a session opened with that file aged past 36h must report the staleness, which is the
branch that catches the task dying quietly. `node hooks/session-recon.test.mjs` asserts it.

#### Mirrors: other checkouts and ports on the same machine

The same run keeps the machine's other copies of this library current, if
`~/.claude/skills-mirrors.json` (beside the repo, never inside it) lists them:

```json
{
  "checkouts": ["C:\\Users\\<you>\\.agents\\skills"],
  "ports": ["C:\\Users\\<you>\\Projects\\<project>\\.agents\\plugins\\ash"]
}
```

A checkout is fast-forwarded under exactly the library's rules (same origin guard, same
refusals). A port is refreshed by `sync-port.mjs`, and only when the library itself read
`current` or `updated`, so a port never receives a HEAD that differs from origin. Results
land in the status file's `mirrors` list; session-recon names any mirror that wants a
human, with the time of the run that saw it, and is silent otherwise. A failed checkout
whose HEAD now equals the target in the record was cleared since, and is silent too. No
file, no mirrors: the status file keeps its old shape.

A new port starts as a folder holding a `plugin.json` (the guard refuses anything else);
the first run fills it. `ports/antigravity/` in this repo is the port's source of truth, so
change the wrapper or `hooks.json` there, never in a port.

## Deferred hook rows

- `lint-after-edit` shipped 2026-07-29 as the `lint-after-edit.mjs` row above: detection
  walks up to the nearest `package.json`, and the speed guards are extension, path
  segment, on-disk existence, installed-binary-only resolution and a 15 second internal
  cap (the 20s harness timeout sits deliberately above it, so the internal cap fires and
  the skip stays silent). The skill is deleted rather than kept as a backstop. It reads
  the file from disk after the write, not the payload, which is why it is PostToolUse.
- Banned-character gate — per-project scope by convention (R-39), so it installs as a
  project pre-commit hook or project-level PostToolUse hook, not globally from here.
  FORWARD: banned-character gate per-project template, see docs/SKILL_PROPOSALS_2026-07-23.md Layer 0.

## Plugin machines: none of the above applies

Machines that installed the `ash` plugin (see the README's install section) get every hook
in this directory automatically via `hooks/hooks.json`, plus `norms-inject.mjs` (which
injects the NORMS.md block at session start — plugin machines skip the manual CLAUDE.md
copy too). The manual settings.json install above is ONLY for the direct-clone dev machine.
Never do both on one machine: the hooks would fire twice per event.

One project also carries a hand-made **Antigravity** port of the plugin
(`<project>/.agents/plugins/ash/`, 2026-08-10, not tracked here), which maps Antigravity's
tool names onto snapshot copies of these scripts through a wrapper. Antigravity has no
`Skill` tool, so `skill-fire-log.mjs` has nothing to measure there and must not be wired:
its wiring to `view_file` wrote 508 `'unknown'` lines over a month (LESSONS_LEARNED 11).
The port's copies do not follow this directory; re-copy after any hook change you want it
to carry.
