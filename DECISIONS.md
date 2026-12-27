# Decisions

Standing decisions about the library that are not derivable from the code or
the git history. Newest first. Lessons live in LESSONS_LEARNED.md; this file
records choices, with enough of the why that a later session does not
relitigate them.

## 2026-12-27 The Haiku trial is over: Sonnet and Opus only

Ben, 2026-12-27: "i think we stick with sonnet and opus, im not sure how well haiku will work
ultimately". This ends the trial of Haiku for mechanical agent work begun 2026-12-18. Sonnet
takes mechanical work and building; Opus takes judgement and review. `commission-the-roster` and
`committee-review` no longer offer a cheap tier. The 2026-10-11 entry below, which kept the
cheap tier for mechanical work, is superseded on that point. Haiku's prices and cache limits stay
in context-economy's `references/provider-mechanics.md` as reference facts.

## 2026-12-27 Five rules that made Claude stop or narrow safe work are loosened

Ben asked for rules Claude had written for itself without his agreement to be found. The audit
could show none as never agreed; five were unclear, and on a decision card he chose "All five,
as suggested". Each is its own PR, so a rule is changed only once its PR is merged.

- `plan-first`: when the build has already been asked for, state the plan and carry on.
- `handover`: the context bands no longer stop work.
- `confirm-before-push` and `push-gate`: the ask is for protected branches, merges, forced
  pushes and deletions. A plain push of an existing feature branch is free.
- `contract-review`: a view on signing or likely outcome is given when asked, labelled as
  judgement; an unnamed side is assumed and stated.
- `commission-the-roster`: roster approval only above two agents.

**Why it matters:** a rule that stops safe, wanted work is a cost on every session. A new rule
of that kind should say who agreed to it. "Ratified" in the 2026-07-23 sections means a vote of
three Claude reviewers (`docs/REVIEW_2026-07-23_skill_proposals.md`), not Ben's approval.

## 2026-12-18 No skill named `verify` yet, despite Anthropic now recommending one

Ben, on the TLDR review's recommendation 6: "Keep the rule". A personal or project skill named
`verify` or `simplify` is run by Claude Code before each commit, docs and test changes
excepted (Claude Code 2.1.286 or later; the skills docs were unchanged when read on
2026-12-18). An Anthropic post of 16 December now actively recommends writing one.

- **Decided:** no `verify` skill in this library or in any project until its recipe is fast
  and reliable, the rule recorded in the Unslop handover of 2026-11-19 (section 11).
- **Why:** it changes commit behaviour on every repository that loads it, and a slow or flaky
  recipe makes every commit pay for it. The library already carries the run-the-change norm as
  `verify-the-effect` and `one-real-ride`, invoked at the moment they apply.
- **What reopens it:** a project with a recipe measured fast and reliable, proposed one
  repository at a time.

## 2026-11-24 The 23 November sweep: the first items built, and why the skills were not loading

Ben, on the sweep's proposals: "Go ahead and build", in answer to a question naming the two priority
rows and main proposals 1 and 2. Built on `feat/sweep-2026-11-23-first`, not pushed or merged.

- **Built:** the identity row in `blast-radius-grep`, the client-facing row in
  `ai-surface-discipline`, the running-systems section of `enforce-invariants-in-build`, two
  descriptions, and `hooks/record-time-warn.mjs` (warn-only, PostToolUse on `git commit`).
- **Held back from what was approved:** the three norm playbooks' descriptions. The proposal rested
  on reading their zero loads as a fault, and the audit tool documents that zero as expected.
- **The finding that replaced it:** the skill list is over its budget and shows about half the
  library by name only. `docs/SKILL_PROPOSALS_2026-11-23.md` has the measurement.
- **Not decided, Ben's:** raising `skillListingBudgetFraction`, and wiring the new hook into each
  machine's `settings.json`.
- **A description is a cost to every other skill.** A longer one can push another off the list, so a
  rewrite is measured in characters as well as in loads.

## 2026-11-14 A sweep is called by a weekly count, and one push runs unattended

Ben asked whether a weekly scheduled task should update skills and look at what should have
prevented each lesson. Decided: no weekly model run. The library already updates daily by a
deterministic task, and a sweep's bottleneck is Ben's ruling on its proposals, which an
unattended agent cannot supply. What was missing was any signal that a sweep is due, so
`lessons-watch/` counts the candidate lines written since the last sweep, weekly, on GitHub
Actions, and keeps one issue current. No model is involved.

- **It runs in a private repository, `randommonicle/lessons-watch`, never in this one.** This
  repository is public and eight of the nine GitHub sources are private; a count posted here
  would publish their names. The first recommendation put it here and was wrong.
- **Lessons files with no remote are copied there daily from the home machine (`bengr`)** by
  `lessons-watch/mirror.mjs`: eight files on 2026-11-14, four of them in projects with no git
  at all. Only the lessons file travels. **This is a standing exception to the per-push rule**,
  given by Ben on 2026-11-14 ("Ok yes to all") for that one script pushing to that one private
  repository. It covers nothing else. The script refuses any other origin, and a file matching
  a secret shape is not copied and is named in the report.
- **Baselines** are in the private `watch.json`, set per source from the three sweep documents
  and git history, and reset by hand after each sweep.
- **Not done:** the work machine (`ASH-HP-241`) has no mirror config, so lessons files that
  exist only there are not counted and nothing reports their absence.
- **Not decided:** private remotes for Rimagent and the AI domain project, which have no copy
  off the home machine beyond their mirrored lessons files.

## 2026-11-14 The orchestrator-prompt post does not change the tier policy

Checked against a Facebook post telling users to make the strongest model a lead that hands
each task to Haiku, Sonnet or itself. commission-the-roster's allocation stays as it is.
**Why:** Rules 1 and 2 already publish a roster with a model per row, and the post's premise
that tier is the main cost lever is contradicted by the 2026-08-03 table under Rule 3, where
scope and briefing outweighed tier, and by the 2026-10-11 entry below on the cheap tier's price
step. The same change writes down three things it exposed: a lone spawn inherits the session's
model unless the call states one (sub-agents documentation, read 2026-11-14), recorded as
reference only; nothing said what happens after a failed gate, so a step up one tier on the
operator's yes is written as an unmeasured hypothesis; and no Rounds re-run is recorded for
Fable 5.2, carried on NOW.md.

**A lone spawn gets its model from `CLAUDE_CODE_SUBAGENT_MODEL=sonnet`**, set in
`~/.claude/settings.json` on the home machine (`bengr`) on 2026-11-14. The norms line was the
alternative and was not taken: NORMS.md is capped at six and has six, and a harness default
cannot be forgotten where a sentence can. Pins and a per-call model still win over it, and it
does not change the built-in Explore and Plan agents. The accepted cost: an unpinned spawn that
needed the strong tier now runs on Sonnet silently, so strong work states its model on the
call. The work machine (`ASH-HP-241`) is not set and will not report the difference. Its
effect is unverified until a fresh session on the home machine spawns an unpinned agent and
reads the model back from the usage report.

Ben, 2026-11-14, on the session's recommendations for this entry and the lone spawn: "Yes to
all, go with your recommendations for rulings and fix the lone spawn". Revisit on our own
ledger, never on a third party's post.

## 2026-11-09 Ben's rulings on the seven questions left open by the build-out

Ben, 2026-11-09, answering each in turn. Six of these close items that have been carried on the
deferred list, two of them since September.

- **The branch ships.** "Yes do all of them" to push, PR and merge, as three authorisations
  given together. Eleven commits, taking the library to 60 skills, land on `main` once the four
  required checks pass.
- **The Avast moratorium of 2026-09-21 stands.** "Keep it". The four win32 suites
  (`watchdog-unattended`, `watchdog-network`, `relay-cli-takeover`, `relay-cli-handback`) are
  not run locally on this machine. **CI is therefore their only coverage**, which makes the
  `hooks-windows` job load-bearing rather than a convenience: if it is ever removed, renamed or
  allowed to go advisory, those four suites stop being run anywhere. The 2026-10-04 ruleset
  entry already forbids a rename without updating the ruleset; this is the reason it matters.
- **The Codex port stays hand-maintained and unmanaged.** Option (a) of the 2026-11-06 entry,
  "as it's not often used". `~/.agents/skills` stays out of `checkouts` and out of `ports`
  permanently, not pending a later decision. No transform step will be built, so LESSONS 48's
  constraint is advice for anyone who revisits it rather than a requirement on anything that
  exists. **The consequence, accepted:** that tree drifts, as it did to 295 commits behind, and
  nothing will report it. The `claude-api`-to-`Codex-api` rewrites stay in the backup patch at
  `~/.claude/agents-skills-backup-2026-11-05` and are not ported into `ports/`.
- **The em-dash gate stays at three files.** "Don't expand it to the whole repo". It covers the
  `SKILL.md` of `unslop-text`, `unslop-code` and `unslop-ui`, which is library 43's own scope.
  The 6 em dashes in `live-state-first/SKILL.md` and 8 in `README.md` stay as they are, and
  this is settled rather than deferred.
- **The Occam read asks about the three weeks since, not the trial's second week.** "Over the
  three weeks I guess". DECISIONS 2026-10-09 ordered the second trial week; that window closed
  on 2026-10-16 and is now out of reach of any sensible `--days` value, so the question is
  changed rather than answered. `docs/OCCAM_second-read_2026-11-05.md` is updated to say what
  that costs: there is no comparable baseline for the new window, so the result is a reading of
  the present rather than a before-and-after, and the keep-or-remove decision rests on it
  accordingly.
- **The Ask board is dead.** "Declare it dead". The artifact at
  `claude.ai/artifact/Kqqm4sFUJLD4VAg6Tz14SH` returned "artifact not found" on three attempts
  across 2026-11-05 to 2026-11-09. ASK-0010 (the Occam read, which decision 5 above has now
  taken) and ASK-0011 (port-only skills) are dropped unanswered; neither was ever read by any
  session, so nothing is known to be lost, and that is a statement about what is known rather
  than a reassurance. `team/NOW.md` carries `ask: none`, which is the value `session-recon.mjs`
  checks for at line 267, so it stops being reported at every session start.
- **The live-state-first clock resolution is ratified.** "Ratified". The reading substitutes
  into the write in the same command, PowerShell `Get-Date` on Windows, with the separate-call
  form kept only where substitution is impossible. It was taken for Ben on 2026-11-05 in his
  absence and is now his, not a default left standing.

## 2026-11-06 `~/.agents/skills` is a Codex port, not a checkout, and is out of the updater

Not Ben's decision: taken by a session on 2026-11-06 while he was away, from evidence, and
reversible by one edit of a machine-local file. **It needs his ruling**, which is why it is
here rather than only in a commit message.

The 05:30 scheduled run failed: `ff-only merge failed: untracked working tree files would be
overwritten by merge: spawn-from-declared-state/SKILL.md`. Four skill directories had appeared
in `~/.agents/skills` at 21:32 on 2026-11-05, all four untracked, all four created in one
operation: `enumerate-the-set`, `instrument-reports-itself`, `prove-it-can-pass` and
`spawn-from-declared-state`. The first three are byte-identical to the library. The fourth
carries `claude`-to-`Codex` and `CLAUDE.md`-to-`AGENTS.md` substitutions, which is the same
hand-maintenance LESSONS 46 found on that tree in August (the `claude-api`-to-`Codex-api`
rewrites). No script in this repository copies into that path; `update-skills.mjs` is the only
file that names it, and it fast-forwards rather than copies.

So the tree is a **Codex port maintained by hand**, and listing it under `checkouts` was wrong
in both directions: the updater fails against it every run, and on the one run where it had
succeeded it would have overwritten the rewrites. It is out of `checkouts` as of 2026-11-06,
with the reason carried in the config's new `note` field so it reaches the report rather than
living only here. The four copies are backed up at
`~/.claude/agents-skills-codex-port-2026-11-06`, with the substitutions as `codex-rewrites.patch`.

**For Ben, three ways forward, none taken:** leave it unmanaged and hand-maintained, which is
how it reached 295 commits behind; make it a real port with a transform step, which is what it
actually is and which `sync-port.mjs` cannot do today because it copies HEAD verbatim; or drop
it and let Codex read the library directly.

**A defect in the rewrite, whichever way that goes.** The substitution was applied to the
skill's Provenance section, turning "a headless `claude -p` ran the operator's SessionStart
hook and loaded 131 skills" into "a headless `Codex -p` ...". That incident happened on Claude.
A blanket rename over an evidence section converts a true record into a false one, and a reader
of the port now has a citation that never happened. A transform step must exempt Provenance,
LESSONS references and anything else that reports what occurred. LESSONS 48.

## 2026-11-05 The 1 November sweep is built out: 60 skills, and four standing choices

Ben, 2026-11-05, "agree to all your proposals". All four Tier 1 proposals and the whole Tier 2
table of `docs/SKILL_PROPOSALS_2026-11-01.md` are now in the library. `spawn-from-declared-state`
landed in PR #41; `instrument-reports-itself`, `prove-it-can-pass` and `enumerate-the-set`
follow here, taking the count to 60. Four choices inside that work are decisions rather than
mechanics:

- **The live-state-first clock contradiction is resolved in favour of library 34.** The sweep
  flagged it as needing Ben's decision and "agree to all" did not reach it, so it was taken for
  him and is reversible by one edit. The reading is substituted into the write by the shell, in
  the same command, on Windows from PowerShell `Get-Date`; the separate-call form survives only
  where substitution is impossible, and then the printed value is copied verbatim. Library 34 is
  the tested half: a separate call leaves a hand carrying the value across the gap, which is
  where both 2026-10-04 slips happened. The superseded wording and the reason are in the skill.
- **The em-dash gate covers three files, not the library.** `enforce-invariants-in-build`'s row
  says a skill that ships a scanner has the scanner run over its own text, so the `index` job
  now scans `unslop-text/SKILL.md`, `unslop-code/SKILL.md` and `unslop-ui/SKILL.md`, behind a
  step that plants an em dash and fails if the scanner calls it clean. It is not widened past
  those three: `UPSTREAM.md` uses the library's own bold lead-in format and `unslop-ui`'s
  generated reference index is vendor text carrying 293 em dashes, so a library-wide gate would
  red on house style and on upstream content. **Open for Ben:** six em dashes in
  `live-state-first/SKILL.md` and eight in `README.md` predate today and were left alone rather
  than rewritten quietly. Whether the gate should eventually cover all prose in the repository
  is his call.
- **`pack-skill.mjs` wrote a wrong CRC-32 into every archive, and the gate now reads the
  field.** One character (`>>> 1` for `>>> 8`), deterministic, so all five archives and all
  twenty-one members were refused by any standard zip reader while `check-archives.mjs` called
  them current. Fixed at the source, every archive re-packed with the real tool, a CRC check
  added to the gate with a case that reds on a member whose content is current and whose CRC is
  not. LESSONS 47. The re-pack also normalised the archives' stored line endings to LF, which
  the gate has always tolerated deliberately (`check-archives.mjs:77`) and `.gitattributes` now
  pins for `*.json` as well as `*.md`.
- **The Occam second read is a home-machine task, not an overdue one here.** It has sat on the
  deferred list since 2026-10-16. This session established that it cannot be run from the work
  machine at all, and `docs/OCCAM_second-read_2026-11-05.md` records the evidence, the commands
  for the home machine, and the fact that a `--days 7` window no longer reaches the trial
  fortnight. Nothing of Occam has entered the library, so either decision is free here.

## 2026-11-05 This work machine holds no port, no vendor packs and no Occam, and that is correct

Three items had been carried as "verification outstanding" on the assumption that something was
missing from this machine. It was established on 2026-11-05 that the sessions which recorded
them ran on the **home** machine (`C:\Users\bengr`), and that this machine (`ASH-HP-241`,
`C:\Users\ben`) is the work machine named in `docs/REVIEW_occam_2026-09-29.md:5` and
`docs/HANDOVER_secret-guard_2026-09-24.md:84`.

- **The Antigravity port.** `sync-port.mjs` refreshes "the Antigravity port in the AI domain
  project" (DECISIONS 2026-11-01). That project is `C:\Users\bengr\Projects\AI domain and social
  network`, which does not exist here. `ports: []` in this machine's `skills-mirrors.json` is
  therefore right, and `sync-port.mjs` having nothing to do here is right. The port's source of
  truth is `ports/antigravity/` in this repository, which is present and tracked.
- **The Cloudflare and marketing vendor packs.** Installed into the home machine's two roots.
  Neither `~/.claude/skills-vendor-backup-2026-11-01` nor `~/.agents/skills-vendor-backup-2026-11-01`
  exists here, and `~/.agents/skills` has no reflog entry between 2026-08-17 and today, so the
  1 November session did not touch this machine. The packs are gitignored by design, so their
  absence from a second machine is expected rather than drift.

What follows: a machine-local fact must say which machine it is about. The three items above
cost a session each because the records named a path and not a host.

## 2026-11-01 The Cloudflare pack reinstalled at 1a33048, with cf-cli added

Ben, 2026-11-01, "Yes, add cf-cli too". **Reinstall:** the 13 skills in `~/.claude/skills` and
`~/.agents/skills` were replaced wholesale (deleted, then copied) from `cloudflare/skills` at
`1a33048` (2026-10-31), byte-identical to that commit. The previous copies (`c430dd9`, checked
identical to that commit first) are in `~/.claude/skills-vendor-backup-2026-11-01` and
`~/.agents/skills-vendor-backup-2026-11-01`. **cf-cli added:** upstream's `wrangler` now applies
only where a Wrangler configuration file exists and hands every other project to `cf-cli`, so
`cf-cli` joins the VENDOR sets in `hooks/check-index.mjs`, `hooks/audit-fires.mjs` and
`.gitignore` in this change. It is copied into both roots once this change is on main, so no
checkout ever holds it unlisted. `gateway-workers`, `basin`, `k2`, `nextjs-on-cloudflare` and
`workers-profiling` stay uninstalled. **What changed upstream:** about 8,350 lines of
references that copied Cloudflare's docs were deleted in favour of links; the examples the
2026-10-12 review flagged are gone except `wrangler email sending enable` and `scheduleEvery`;
every skill gained `references/skill-feedback.md`, which files a public issue on
cloudflare/skills after a shown-text yes. The 2026-10-12 precedence entry still governs: a
feedback issue is an outward post under confirm-before-push, and `cf-cli`'s
`npm install --global cf` is the vendor's description, never a step taken unasked.

## 2026-11-01 The marketing pack reinstalled at 88c79f6

Ben, 2026-11-01, same answer. `hooks/install-marketing-pack.mjs` pins
`coreyhaines31/marketingskills` at `88c79f6` (2026-10-30), and the installer was rerun into
ICC (`icc-site`), 1f916 (`society`) and PropOS, each recording the pin in its
`.claude/skills/UPSTREAM.md`. Same 14 skills, same strip rules, 79 lines cut. Two vendor texts
are overruled, not edited: `copywriting/references/ai-tells.md` allows one or two em dashes per
page of long copy, where Ben's global rule allows none; and
`ai-seo/references/agent-readiness.md` suggests running `npx` audit packages, which is product
description, never a step to run. Known gap, unchanged: Related Skills rows are stripped from
`SKILL.md` only, so `cro/references/form.md` still names three skills that are not installed.

## 2026-11-01 The updater keeps a machine's other copies current; ports have a source in the repo

Ben, 2026-11-01 ("yes, build it"). The scheduled `update-skills.mjs` run now also keeps the
copies a machine-local `skills-mirrors.json` lists. Extra checkouts, such as
`~/.agents/skills`, are fast-forwarded under the library's own rules. Ports, such as an
Antigravity plugin, are refreshed by `hooks/sync-port.mjs` from the committed HEAD. This
amends the 2026-10-12 entry below, which said nothing compared `~/.agents/skills`.

The port's own files (`plugin.json`, `hooks.json`, `agy-wrapper.mjs`) live in
`ports/antigravity/` and are changed there, never in a port. **Why:** the Antigravity port in
the AI domain project was a hand copy with no update path. It was found on 2026-11-01 two
months stale, with a push gate that let `git -C <path> push` through. The DECISIONS entry
of 2026-10-12 had already named the same gap for `~/.agents/skills`.

**Rejected:** a directory junction from the port's `skills` folder onto a checkout. It would
leave the hooks stale, because the wrapper was not in the repo. It would expose the vendor
packs and the repo's non-skill folders. And LESSONS 21 records a junction that made one
checkout look like two.

## 2026-11-01 Outside skills are mined for ideas, never text; what is rejected is written down

Ben, 2026-11-01 ("yes to all"). When another skill covers ground a library skill already holds
(today blader/humanizer and SalZaki/antislop against unslop-text), the library takes the pattern
ideas and writes every entry and example itself. Nothing is synced from such a source, so it is
recorded in UPSTREAM.md under "Pattern sources" with its commit, not as a fork base, and its
copyright line is appended to the skill's LICENSE as credit. **Why:** an MIT notice covers only
what its author owns. humanizer's examples are rewrites of Wikipedia text (CC BY-SA), the same
trap as the harvested Reddit quotes of 2026-10-11 (entry below); writing fresh removes the
question instead of arguing it. **Rejections are part of the record.** What was seen and not
adopted is listed in the receiving skill (unslop-text: Part C of references/tells.md, "Seen in
other skills on 2026-11-01 and not adopted"), with the reason, so the next cross-check reads the
list instead of re-arguing it. For unslop-text that list holds curly quotes and passive voice,
both correct in UK formal and regulated drafting.

## 2026-10-12 This library's guardrails outrank a vendor skill's examples; the Cloudflare pack reinstalled at c430dd9

Ben, 2026-10-12, "yes to both". **Precedence:** where a vendor skill (today the Cloudflare pack)
shows or instructs something a library guardrail forbids, the guardrail wins: secrets-in-output,
confirm-before-push, live-data-surgery, guard-the-spend-paths, constant-time-secret-compare,
verify-the-effect and price-the-spend among them. A vendor example is a description of the
product, never permission. **Why:** vendor packs are neither the maintainer's content nor
committee-ratified (2026-08-10), and the review found examples that echo secrets, deploy or
delete remote data without an ask, and compare an HMAC with `===`
(`docs/REVIEW_cloudflare-pack_2026-10-12.md`). This entry does not load into a session on its
own; until a norm line carries it, it binds whoever reads DECISIONS.

**Reinstall:** the 13 skills in `~/.claude/skills` and `~/.agents/skills` were replaced
wholesale (deleted, then copied, so files removed upstream went too) from `cloudflare/skills` at
`c430dd9` (2026-10-10), byte-identical to that commit. The previous copies (`f96bff7`) are in
`~/.claude/skills-vendor-backup-2026-10-12` and `~/.agents/skills-vendor-backup-2026-10-12`. The
four skills new upstream (`basin`, `k2`, `nextjs-on-cloudflare`, `workers-profiling`) were not
installed: adding one means adding it to the VENDOR sets in `hooks/check-index.mjs`,
`hooks/audit-fires.mjs` and `.gitignore` in the same change, or the index gate reds.

## 2026-10-12 Fork licences are gated, and the unslop forks carry no verbatim Reddit text

Ben, 2026-10-11 ("agree to all"), on the repo and upstream check. Three parts:

- Every fork carries its upstream's notice, and `hooks/check-licences.mjs` (run in the
  `archives` job) fails the build when one does not. A fork that ships a `.skill` archive keeps
  the notice in a `LICENSE` file, the only place it can reach the archive. **Why:** the README
  asserted it and nothing enforced it, and three of seven forks had no notice (LESSONS_LEARNED 41).
- The unslop forks' 36 Reddit quotes are paraphrased, subreddit kept. **Why:** the upstream's
  LICENSE excludes "the harvested Reddit text in the data files" from its MIT grant and names a
  `DATA_NOTE.md` that does not exist, while its own skill text quoted Reddit posts verbatim. A
  paraphrase keeps every tell's evidence without relying on a grant that may not reach the
  text. An upstream refresh brings the quotes back, so each `UPSTREAM.md` lists the paraphrase
  as a patch to re-apply.
- The legal forks' upstream moved and rebranded; seven of the nine forked files are unchanged
  and the two changes depend on upstream tools we do not ship. Nothing adopted; each
  `UPSTREAM.md` has a Last checked line.

## 2026-10-12 ~/.agents/skills is kept as a clean checkout of this repo

`~/.agents/skills` was created on 2026-08-09 by the Codex app's import of the Claude setup: a
copy of this clone at `bea30c9` with `.git` included, rewritten word for word, so "CLAUDE.md"
became "AGENTS.md" but also "claude.ai" became "Codex.ai" and `.claude/` became `.Codex/`. By
2026-10-11 it was 249 commits behind, and later skills had been copied in untracked with the
same rewrite. On Ben's word it was backed up to `~/.agents/skills-backup-2026-10-12` and reset to
`origin/main` with no rewrite; the vendor packs and `synced/` beside it are ignored and stayed.
**Why:** the rewrite corrupted references, and a clean checkout can be kept current with
`git -C ~/.agents/skills pull --ff-only`. The Codex app may import again and rewrite; if
`git -C ~/.agents/skills status` shows modified files, that is what happened. Nothing compares
it automatically yet.

## 2026-10-12 The Cloudflare pack's source is recorded

The 2026-08-10 rule says each machine reinstalls a vendor pack from its own source, and no source
was written down. It is `https://github.com/cloudflare/skills`: every local file hash-matches its
commit `f96bff7` (2026-08-07, "Add stable and @next Sandbox agent skills"). On 2026-10-12 upstream
was at `c430dd9`, 210 commits ahead, with all 13 skills changed and four new ones. The pack stays
machine-local and unedited. Its conflicts with this library's guardrails are in
`docs/REVIEW_cloudflare-pack_2026-10-12.md`.

## 2026-10-11 Haiku 5.5 does not change the tier policy

Checked against a Reddit claim that Haiku 5.5 at medium effort can be the main coding agent at
about a twentieth of Sonnet 5.5's cost. commission-the-roster's allocation stays as it is: the
cheap tier for mechanical work only. **Why:** the twentieth holds only below 100,000 prompt
tokens, above which every Haiku 5.5 rate rises fivefold (a quarter of Sonnet per token, half on
cache reads), and this library's agents pass that line during orientation. Anthropic's launch page
keeps Sonnet 5.5 and Opus 5.5 for complex agentic coding (Terminal-Bench 4.0: 39.2% against
70.6%). The price step and an effort trap went into commission-the-roster (PR #20). Revisit on
our own measurement, never on a third party's single run.

## 2026-10-09 The Occam trial runs a second week, to 2026-10-16

Ben, 2026-10-09, after the first read (`docs/REVIEW_occam_2026-09-29.md`, "Trial read,
2026-10-09"): both counts Occam targets fell, so it stays installed at `lite`, pinned at
`244c2fc`, for a second week. On or after 2026-10-16, read again the same way (`audit.py --days 7
--top 0` from the pinned clone, with and without the RimWorld ride's transcripts) and decide:
keep, or remove by the three steps in the 2026-09-29 entry. **Why:** `rerun-before-verdict`; one
week of a different mix of work is a candidate result. Everything else in the 2026-09-29 entry
stands, including that nothing of Occam enters the library during the trial.

## 2026-10-09 kill-guard denies a kill chosen by name or pattern; a kill by PID is never judged

Built on Ben's brief. The incident text (a `pytest` sweep that could reach other sessions' runs,
and a `*director.py run*` sweep that hit the session's own monitor probes, both 2026-10-03) is as
relayed in that brief; Rimagent's `LESSONS_LEARNED.md` was not read when this was written.

- **A deny, not an ask,** for the reason of 2026-09-20 below: an ask is auto-approved and shown to
  nobody in a bypass-permissions session, and a deny reaches the model with the rewrite whatever the
  mode.
- **The unit judged is the selection of the target set,** not the kill word. `Stop-Process -Id 12`,
  `taskkill /PID 12`, `kill 12` pass; `Stop-Process -Name`, `taskkill /IM`, `pkill`, and any process
  listing not limited to explicit PIDs that feeds a kill are denied. A list of bad strings would
  miss the third form, which is how the second incident happened.
- **The absolute-path exemption is syntactic,** as the brief's rule is: a drive or POSIX path of at
  least two segments in the same statement. It cannot tell this checkout's path from a shared one
  (`C:\Python312\...`, `C:\Users\bengr`). The event does carry `cwd`, and the hook does not read it:
  a prefix check against `cwd` is the tightening to add if a shared path is ever seen passing. A
  sweep of 24,263 historical commands on this machine showed none, so it was not built. The reason
  says to write the path out literally.
- **`pkill -f <absolute path>` passes;** `killall`, `Stop-Process -Name` and `taskkill /IM` never do.
  The brief lists `pkill` as a deny but also names a path-scoped command line as the safe form, and
  `pkill -f` is the one pkill form that can express it.
- **Residuals accepted, with the skill as the backstop:** a PID list assigned outside the command,
  a script run by name, kills selected by port (`lsof -ti:N | xargs kill`, `Get-NetTCPConnection`,
  `npx kill-port`), `Stop-Service`, `kill -9 -1`. Port kills are the same class (a shared resource
  chosen by pattern) and are the first thing to add if a second incident names one.
- **Plugin wiring ships with it** (`hooks/hooks.json`, and the `commandGates` assertion in
  `hooks/check-index.test.mjs`), as its own commit so it can be dropped without losing the
  direct-clone hook. `~/.claude/settings.json` is per machine and was not touched.

## 2026-10-04 main takes changes by PR only, after the four CI checks pass

Ben, in the session on 2026-10-04 at about 18:00 BST: "yes turn on auto merge", then "yes add the
require rules". Two repository settings changed, neither visible in the tree:

- **`allow_auto_merge` is on.** GitHub merges a PR by itself once it can, so "merge when green"
  needs no session watching CI.
- **Ruleset 24461308, "main: the four CI checks must pass",** on the default branch, active:
  `index`, `archives`, `hooks` and `hooks-windows` from the GitHub Actions app (15368) must
  pass. Without it auto-merge had nothing to wait for: no check was required, so every PR read
  as ready the moment it opened.
- **No bypass actors.** A direct push to main is refused for everyone, the maintainer included,
  because its commit has no passing checks. Every change lands by PR, as each one since #4
  (2026-09-28) already had; the last direct pushes, `f3efb60` and `c96341f` on 2026-09-25, would
  now be refused.
- **Not strict.** A PR need not be up to date with main before it merges, since stacked branches
  merge with merge commits here. The cost: a PR whose checks ran on an old base can merge
  untested against the new one. #3 (opened 2026-09-26) was merged locally onto main, and its
  index and archive gates were run on the result, before it was merged on GitHub; do the same
  for any PR whose base is well behind main.

The job names in `.github/workflows/check-index.yml` are now load-bearing: a renamed or removed
job leaves its required check "Expected" forever and nothing merges, so a rename updates the
ruleset in the same change. The workflow stays unfiltered by path for the same reason (its own
header). If a merge is ever stuck on an "Expected" check, the fixing PR is blocked by the same
check and a direct push is refused, so the exit is to edit the ruleset as the repo admin (the
repository's Rules settings, or `gh api -X PUT repos/randommonicle/claude-skills/rulesets/24461308`
with the corrected check list), then merge. How to read the live rule:
`gh api repos/randommonicle/claude-skills/rules/branches/main`.

## 2026-10-03 Team loop: the gate judges by exit code; the pilot is set up today (ASK-0007, ASK-0006)

Answered by Ben in the session at 12:47 BST, not on the board.

- **ASK-0007, "commands": a brief's JUDGED BY lines are commands judged by exit code,** red
  at T and green on the merge, not per-test ids read from JUnit results as the design had it.
  It fits the pilot, whose proofs are Python scripts, and any normal test suite. Two rides
  tested it (`docs/RIDE_team-loop-stage2_2026-10-03.md`). The guarantee that no check is
  skipped moves to red-at-T plus check 3, and the gate prints each check's red-at-T reason
  because it cannot judge a wrong reason.
- **ASK-0006, "today-branch": the passive income pilot is set up today on its own branch,**
  a `team/` folder, the worktree setting and `gate.json`, without touching the work of the
  sessions active in that repo.

## 2026-10-03 Team loop: the first Ask board's answers (ASK-0002 to ASK-0005)

Answered by Ben on the Ask board between 09:58Z and 09:59Z on 2026-10-03, from the page, with
no notes unless quoted. These are the four decision-log candidates of
`docs/HANDOVER_team-loop_2026-10-02.md` section 7, plus the two design choices that section
10 of `docs/DESIGN_team-loop_2026-10-02.md` left open.

- **ASK-0002, "board": one private Ask board for all unregulated projects; regulated
  projects, PropOS included, use `team/ASK.md`.** One link to check from a phone. The board
  is steering only: an answer there never authorises a push, merge, release or spend, which
  stay per-action in the session. Privacy is enforced by the board's owner-only `db` access
  rule, not by prose (`docs/PROBE_ask-board_2026-10-03.md`).
- **ASK-0005, "accepted", item 1: subagents in worktrees, not the experimental agent-teams
  feature,** for the four reasons in the design's section 5.4: teammates inherit the lead's
  effort, are not restored on resume, message each other directly, and cost more tokens with
  the `skills` field ignored. Revisit if agent teams leave experimental status and gain
  per-teammate effort and resume.
- **ASK-0005, item 2: the Ask board is steering only, and regulated projects stay off cloud
  pages.** As above; recorded separately because it binds stage 2's spec-review pages too.
- **ASK-0005, item 3: `commission-the-roster` gains `maxTurns` as a harness-enforced
  ceiling.** It lands with the stage 2 agents, which are the first to use it.
- **ASK-0005, item 4: PropOS `backend` moves to the strong tier for regulated work, or
  splits.** Made through PropOS's own change control, never from this library; until then
  `team/NOW.md` lists it as unpinned.
- **ASK-0003, "build-now": stage 2's plugin pieces are built now,** on a local branch, inert
  until a project opts in. The question did not cover when the pilot milestone starts.
- **ASK-0004, "passive-income": the passive income (MT5) project pilots stage 2.** It is not
  RICS-regulated work. Its own sessions are active, so the pilot's setup in that repo
  follows `parallel-work-recon` and waits for its own branch.

## 2026-10-03 Porting a foreign-jurisdiction skill library (the legal fork)

Planned 2026-09-11 (`docs/HANDOVER_legal-fork_2026-09-11.md`, section 12), built 2026-10-03 on
Ben's in-session yes to re-clone, reviewed 2026-10-04, and landed here on his "Yes to all" in
the session of 2026-10-04.

Forked four skills from `rohasnagpal/legal-ai-skills` (MIT, commit a5c00ec) into this library:
`contract-review`, `legal-citation-integrity`, `statute-to-obligations-register` and
`legal-notice-handling`. Admission rule for a foreign-jurisdiction source: keep a skill only where
the foreign statute is merely an example and the method is jurisdiction-neutral; drop any skill
whose subject is the foreign statute. Port as house-style guardrails (a check that can go red
first), never as persona-drafting skills. The notice trio is consolidated into one skill to
respect the no-shared-trigger-vocabulary rule. `contract-review` keeps all three upstream
references verbatim (neutral, integral to its routing), bound to its own checks by a mapping
paragraph so they cannot displace them. Provenance and the MIT notice live in each skill's
`UPSTREAM.md` and in `NOTICE`.

The England and Wales worked examples cite statute read as legislation.gov.uk `/data.xml` with
the date read; a summarising fetch is not a source. Review: GEMPRO, GPT and a fresh GPT seat
(`docs/REVIEW_legal-fork_2026-10-04.md`), and property-reg-reviewer twice, 0 Critical, 0 High.

## 2026-09-29 Occam runs as a machine-local, pinned, time-boxed trial

Third-party rule text injected at session start is new ground. The 2026-08-10 and 2026-09-14
entries cover skill packs, which load only when a description matches. `quisbaum-prog/occam` is
a plugin whose SessionStart hook puts its working rules into every session, and its SubagentStart
hook adds a shorter block to every subagent. The review is `docs/REVIEW_occam_2026-09-29.md`.

Decided on Ben's word, 2026-09-29:

- **Trial, not fork.** Occam is installed as its own plugin at user scope on the home machine
  only, at `OCCAM_LEVEL=lite`, for one week, to 2026-10-06. Nothing of it enters this library
  during the trial, and the `VENDOR` sets are untouched, because a plugin does not live in
  `~/.claude/skills`.
- **Pinned.** The marketplace source is a local clone fixed at `244c2fc`
  (`C:\Users\bengr\Projects\vendor\occam`), not the GitHub repository, so an upstream push
  cannot change the rules under the measurement. Upstream made 17 commits in its first two days.
- **PropOS is not excluded on this machine**, by Ben's choice: PropOS work runs on the work
  computer, which has no Occam install. The exclusion (`OCCAM_LEVEL=off` in a project's
  `.claude/settings.json`) is proven and recorded in the review for the day it is needed.
- **Read at the end** from the two per-1,000-call counts in the review's trial plan, against the
  2026-09-29 baseline. One good week is a candidate result, not a verdict
  (`rerun-before-verdict`).

What the trial does not decide. Forking the rules into the library would put a second always-on
block beside the six norms, which R-19 caps. That needs its own entry saying what it displaces
or why the cap does not apply, and it must first rewrite `rules.md:21` (verify once, then stop)
and `rules.md:23` (subagents only for broad searches), which conflict with library norms and
both survive `lite`. Vendoring `plugin/tools/audit.py` (MIT) is a separate choice; until it is
made, the audit runs from the vendor clone with `--top 0`, because its default prints 70
characters of past command text into the transcript.

To end the trial early: `claude plugin uninstall occam@occam`, then
`claude plugin marketplace remove occam`, then delete `OCCAM_LEVEL` from the `env` block of
`~/.claude/settings.json`.

## 2026-09-28 Agents ship from agents/, and the repo copy is canonical

Two subagent definitions joined the library on Ben's instruction ("it should BE in the
public repo"): `property-reg-reviewer`, the statutory-aware reviewer for UK
property-management changes, and `code-reviewer`, the generic reviewer its description
tells Claude to run alongside it. The other two user-level agents, `debugger` and
`refactorer`, stay machine-local.

They live in `agents/` at the plugin root, which is the plugin's default agent location,
and `plugin.json` deliberately has no `agents` key. That key replaces the default scan and
accepts only file paths, so every agent would be listed twice, once on disk and once in the
manifest, with nothing checking the two agree. Installed as a plugin they load namespaced,
as `ash:code-reviewer` and `ash:property-reg-reviewer`.

They are not skills and are not counted. The index gate counts directories holding a
`SKILL.md`, so `agents/` is invisible to it, and the README's agent rows open with a link
because the gate reads every bold first cell in the README as a skill: a bold agent row reds
with "no property-reg-reviewer/SKILL.md exists". Nothing yet checks the agent files against
the README's Agents table. When that lands, extend `check-index.mjs` to assert the agent set
in both directions, each agent's frontmatter `name` against its file name, and a non-empty
description; the `FORWARD` anchor in that file marks the spot. Until then the check is
`claude plugin validate --strict ./agents`, which reds on frontmatter that does not parse
and on a missing description, and runs locally only because CI installs nothing.

The repo copy is canonical. A direct-clone machine reads user agents from
`~/.claude/agents/`, not from the clone, so it copies them there, as it copies the NORMS.md
block into `CLAUDE.md`, and a copy can drift. `session-recon` therefore compares each
library agent with its copy at every session start and names a missing or different one to
Claude and to the person: the control LESSONS_LEARNED 23 put on the norm block, which the
first draft of this change left out (LESSONS_LEARNED 26). The Codex twin (`~/.codex/agents/*.toml`, the
same body in Codex's format) stays machine-local, as the Antigravity port does
(hooks/HOOKS.md).

The public `property-reg-reviewer` differs from the copy that lived at user level in three
respects, each at Ben's direction on 2026-09-28. The private PropOS migration number behind
a known RLS false positive is gone; the general `WITH CHECK` semantics stay. Twelve-year
retention and staff-only dual signing are labelled as the platform's own policy, stricter
than the RICS professional statement *Client money handling* (1st edition, effective 1
January 2020): its section 3.5.1 suggests keeping records for at least six years, and
section 3.5.2 allows a sole signatory who is a principal or a senior person remote from the
account's day-to-day operation. The pounds-not-pence rule is scoped to the platform it was
written for, with an instruction to confirm the unit in the schema under review.

## 2026-09-21 A suite that needs an interpreter declares it, and runs where it exists

A suite driving a `.ps1` script cannot run on a Linux runner. Three did anyway and
`main` was red for eight consecutive runs while every suite passed on the
maintainer's machine. The standing shape, so this is not relitigated:

A win32-only suite carries `// @win32-only` at the start of a comment line, skips
loudly off win32 with a second line saying "not a pass", and exits 0. The
`hooks-windows` job discovers suites by that anchored marker and runs them for
real. A bare-substring grep is not acceptable discovery: two drafts silently
selected the wrong set, one of them returning the right count so a count guard
passed, and the second matching a file whose comment merely *explained* the marker.
Prose about a marker is not a marker.

Every powershell spawn in such a suite checks `spawnSync`'s `error` and exits **2**.
Exit 1 stays "the thing under test decided wrongly" and 2 means "the harness could
not run", because conflating them is what turned one missing interpreter into
fifteen reported logic failures.

A suite only goes in that job if every side effect is suppressed or stubbed, and a
test never borrows a hazardous condition from the OS when it can manufacture a safe
one. `relay-cli-takeover` case 3 wanted "a live victim that cannot be killed" and got
it by pointing the launcher at `wininit.exe`, relying on the account being unable to
terminate it. That was unsafe on an elevated runner, where the launcher's real
`taskkill /T /F` would have hit a critical system process — and it was useless on the
maintainer's non-admin machine, where `Get-Process` could not read wininit's
`StartTime`, so the case printed "skip". It therefore ran nowhere.

The condition is now produced, not borrowed: `relay-cli-fire.ps1` takes a `-Taskkill`
parameter defaulting to `taskkill`, and the suite passes a stub that reports success
and kills nothing, against a victim it started itself. The case is exercised for the
first time, on any machine, and the suite carries the marker. It also asserts its own
premise — that the stub really did leave the victim alive — because without that the
two assertions behind it would pass for the wrong reason.

The launcher's *other* `taskkill` call, which kills the driver it just started when
that driver's pid could not be recorded, is deliberately NOT parameterised. It only
ever kills its own child, so the "killing a stranger" hazard that motivated this does
not apply to it.

Anything the alert or notification path needs is a **parameter**, not a read of
`$env:USERPROFILE`. The recipient config was hardcoded, so two cases passed on one
machine and failed the first time they ran anywhere else. `-ConfigFile` defaults to
the previous expression, so the scheduled task is unaffected.

## 2026-09-21 The claude.ai skill-sync cache is ignored, and is not a VENDOR member

`synced/` is written by the desktop app: a `<orgId>_<userId>` bucket holding the
anthropic-example skills and a manifest, 222 files. Same rule as the vendor packs
(2026-08-10): not this library's content, so never committed, indexed or counted.

It is **not** added to the `VENDOR` sets in `check-index.mjs` and `audit-fires.mjs`.
Those count top-level directories holding a `SKILL.md`, and this one's skills are
nested a level down, so the index gate never sees it — it reports 46 and passes with
`synced/` on disk. Adding it there would assert a collision that does not exist.
The `.gitignore` entry stands alone with a comment saying so, and the kept-in-step
test is unaffected because it asserts VENDOR members have a `.gitignore` line, not
the converse.

## 2026-09-20 The secret-echo guard is a deny from its first day, not a warn promoted later

`hooks/secret-echo-guard.mjs` denies a command whose output would carry a secret
value (a fallback expansion or print of a secret-named variable, an environment
listing, a `.env` read, a bare `supabase status`, a verbose curl with an
`Authorization` header, and the Read tool on `.env`) and hands back the safe form
in the reason. The library's own path for a command gate is warn-and-log first,
promote on evidence (the sql-surgery row in HOOKS.md). This one skips that step.

Why. The evidence the promotion clause waits for already existed before the hook
was written: two incidents in two days, both routine checks by an agent (a Sonnet
verification agent's bare `npx supabase status` on 2026-09-18; the main
session's `${X:-unset}` loop over `SUPABASE_*` names on 2026-09-19, which put an
account-wide personal access token and another project's service-role key in the
transcript, ICC L-045). And a warn cannot do the job here at all: in a
bypass-permissions session an `ask` is auto-approved and its reason reaches
nobody, and `additionalContext` arrives after the value has already landed; only
a deny stops the output before it exists, and the reason still reaches the model
so the rewrite is one retry. The false-positive cost is bounded by the same
mechanism: the command set is six shapes that print a value and never one that
only uses it, the prescribed presence-and-length form is a green case in the
hook's own suite, and a denied command is rewritten from the reason, not
abandoned. What the hook cannot see (a value copied to another variable and
printed, a script printing `process.env` from its own source, an API response
returning a credential) stays with the `secrets-in-output` skill, which routes
from `context-economy`. Both incident commands are the first two deny cases in
`hooks/secret-echo-guard.test.mjs`.

## 2026-09-15 A seat_turns divergence is recorded with a warning, never refused, never retried

`run-seat.mjs` records two counts in each section's metadata: `seat_turns`, the
CLI's own count of turns on the thread (`num_turns` in the agy envelope; `-`
for codex, whose events carry none), and `file_turns`, the sections this file
holds for that seat. When they differ, a turn happened that the record never
received, a kill or a timeout after the seat had already advanced its history,
and a resume carries it.

The section is still appended. Beside it go both counts in the metadata, a
visible `> **[transport] ... recorded with a warning**` line under the
terminator naming them and what they mean, and `ANSWERED ... WARNING` on
stdout with exit 0. Nothing is retried and no thread is reset by the script.

Why record rather than refuse: by the time the counts can be compared the
reply's temporary file is already unlinked, so refusing the section destroys
the only copy of an answer the operator paid for (78,000 to 93,000 input
tokens a turn on the agy seat), over a fact about the thread rather than the
reply. Recording keeps the answer and states the provenance doubt where a
reader will meet it. Why no retry: the script formats one requested turn and
decides neither when a seat speaks nor what it is asked; reset versus resume
belongs to the operator. Both seats of the 2026-09-15 cross-agent review first
argued for refusal and conceded on this reasoning. Measured before building:
`num_turns` counts conversation turns, not model steps (1 on a tool-using
start, 2 after one resume). Landed in `d329385`.

## 2026-09-15 A pre-flight refusal writes nothing to the exchange file

`run-seat.mjs` refuses with exit 2 and a reason on stderr, and appends nothing,
when the configuration or the invocation is wrong: no open round, a seat that
already answered, a missing or malformed template, a bad `promptVia`, a prompt
over the argv budget. Only a seat that was actually spawned and did not answer
gets the visible `> **[transport] ... did not complete**` note.

Why: LESSONS_LEARNED 13 separates "the seat was never asked" from "the seat
had nothing to add". A pre-flight refusal IS never asked, and the file says
exactly that: round open, no section, no note. The process that ran the
command holds the reason. A note here would also fire on the double-turn
refusal and record a failure against a round already answered, and would fill
the shared transcript with the operator's config typos. A caller that runs the
script unattended and ignores exit codes has a caller bug, not a transport
gap. Argued in the 2026-09-15 cross-agent review (GPT proposed the note and
conceded).

## 2026-09-15 A CLI seat gets its prompt by exactly one channel, refused at pre-flight

`cross-agent-review/scripts/run-seat.mjs` composes the prompt for a headless
seat and hands it over either on stdin (`promptVia: "stdin"`, the codex shape)
or on argv through a `{prompt}` placeholder in the seat's template (`promptVia:
"argv"`, the agy shape). The channel is resolved once (`cfg.promptVia ??
"argv"`), must be exactly one of those two strings, and that one value drives
the guard, the argv budget check and the spawn. The script refuses, with exit
2 and a message naming the seat and the template, before it spawns anything
and before `--dry-run` prints anything, when:

- `promptVia` is any other value, since the old guard treated it as stdin and
  the spawn treated it as not-stdin, and the seat received no prompt at all;
- a template element is not a string;
- an argv seat's `start` or `continue` template has `{prompt}` any number of
  times other than exactly one: none and the seat never receives the prompt,
  two and it receives the prompt twice (or once plus a literal placeholder when
  both are in one element);
- a stdin seat's template has one, since the prompt would go by two channels.

Both templates are checked at every turn, not only the active one. They are
static config, so a `continue` template that would be refused at round 2 is
refused before round 1 is paid for.

Why a refusal rather than a warning or a default: the failure this guards
against is silent. On 2026-09-15 the shipped script substituted every
placeholder except `{prompt}`, the agy seat was handed the literal string
`{prompt}` as its whole prompt, spent 73,030 input tokens on it, and the
transport recorded an honest "did not complete" that was read as "slow". A
seat that cannot receive its prompt must fail loudly and cost nothing. Why
before `--dry-run`: a dry run that prints a prompt for a seat that could never
be invoked is false assurance. Why not the `ARGV_BUDGET` check too: seeing an
over-long prompt is what a dry run is for, so that one stays after it.

The substitution is one regex pass over the five placeholders with a function
on the right: each is replaced once from a fixed table, an inserted value is
never re-scanned, and no `$&` or `$1` inside the prompt is interpreted. Chained
replaces re-scanned each inserted value, so a thread id of `{prompt}` read
from the exchange file (untrusted material, by the protocol's own framing)
expanded into the whole prompt as the `--conversation` argument.
`run-seat.test.mjs` holds a case for each clause (`64871d5`, `738c872`,
`e440365`); LESSONS_LEARNED 16 has the history and the 2026-09-15 cross-agent
review (`docs/REVIEW_run-seat-guards_2026-09-15.md`) the argument.

## 2026-09-14 Domain skill packs install per project, stripped

The 2026-08-10 entry gives third-party material two doors: vendor pack
(machine-local, never committed) or proper fork with `UPSTREAM.md`. A domain
pack such as `coreyhaines31/marketingskills` (50 skills, MIT) fits neither.
It is not a guardrail and has no cross-repo recurrence, so it fails the
library's admission rule; and it is not a machine-local vendor tool, because
the repos that do marketing need it committed and synced between machines.
Installing it user-level would put roughly 9k tokens of trigger text into
every session, including regulated PropOS work.

Third door: a domain pack installs into `.claude/skills/` of each repo that
does the work, as a stripped subset, with an `UPSTREAM.md` pinning the
commit and listing every cut, and the upstream licence beside it. Never
user-level, never into this library, never indexed or counted here. The
installer is `hooks/install-marketing-pack.mjs` (keep list, pin, and cuts
in one place; idempotent; refuses foreign same-named directories) and
`docs/REVIEW_marketingskills_2026-09-14.md` records why the subset is what
it is. Two library skills stand in front of the pack in every target repo's
CLAUDE.md: `unslop-text` as the final pass on its copy, and
`substantiate-outward-claims` on any customer-facing claim.

The pack installs into the repo, even where sessions launch from outside it
(1f916: sessions run from the non-git parent folder). A session's opening
listing is built from the `.claude/skills/` of the directory it launched
in, plus the user level; nothing below the launch directory is in it. So
from that parent folder the pack is reached through a directory junction,
`<parent>\.claude\skills` to `society\.claude\skills` (`mklink /J`, once
per machine, command in `society/CLAUDE.md`), and the callable names are
the bare ones (`seo-audit`, `pricing`), which is what the two 1f916 test
sessions of 2026-09-14 opened with (98 skills, pack unscoped) and invoked.

**This paragraph was written three times on 2026-09-14, and the second
version was wrong.** `2bb59bc` said the harness never reaches a
subdirectory and prescribed the junction. `40fc7e4` said it does, by path
scope, and removed the junction, citing a listing of all 14 as
`society:ai-seo` and so on (transcript `2ee45744`, line 148). That line is
real and was captured mid-session: a `dynamic_skill` event at 20:13:18Z,
in the second after a `Write` under `society/`, with the junction still in
place. The twin session `df64a87c` made the same kind of `Write` and got
no such event, and the first fresh parent-folder session without the
junction (`57894514`, 21:22Z) listed none of the pack and was refused
`Unknown skill: society:seo-audit`. The junction went back at 21:31Z.
Subdirectory discovery therefore exists, is lazy, fired in one of two like
cases, and is not relied on; expect a session that touches `society/`
files to list the pack a second time as `society:*`. LESSONS 14.

Two further observations, recorded as observations. A skill directory that
appears at the launch directory mid-session can be picked up: after the
junction was recreated, the stale session `57894514` loaded bare
`seo-audit` (21:34Z) although its opening listing had none of the pack.
And `change_directory` did not rebuild the listing, twice: the two icc-site test
sessions launched in a stub folder with no `.claude/skills/`, switched to
the real repo mid-session, and were refused before and after the switch;
the "installed mid-session" account of those refusals in `40fc7e4` was
wrong, the pack had been on disk 44 minutes before they started. The safe
practice is unchanged, launch in the directory whose skills you need and
use a fresh session, but it is practice, not a harness rule. LESSONS 13
(corrected) and 14.

## 2026-08-10 Vendor skill packs are machine-local

Third-party skill packs installed beside the library in `~/.claude/skills`
(today that is the Cloudflare pack: agents-sdk, cloudflare,
cloudflare-email-service, cloudflare-one, cloudflare-one-migrations,
durable-objects, sandbox-migrate-to-next, sandbox-next, sandbox-stable,
turnstile-spin, web-perf, workers-best-practices, wrangler) are never
committed, indexed, or counted. They are not the maintainer's content, they
are not committee-ratified guardrails, and committing them would make the
`ash` plugin redistribute someone else's material. Each machine reinstalls
them from their own source instead.

The Anthropic built-ins already followed this pattern via the `BUILTINS` set
in the gate scripts. Vendor packs get the same treatment via a `VENDOR` set,
stated in three kept-in-step sites: `hooks/check-index.mjs`,
`hooks/audit-fires.mjs`, and the vendor block in `.gitignore`.
`check-index.test.mjs` asserts all three agree, so adding a fourteenth vendor
skill to one site and not the others goes red in CI.

Third-party material the library does adopt is forked properly instead, with
an `UPSTREAM.md` recording provenance and local patches, as the three
`unslop-*` skills do.
