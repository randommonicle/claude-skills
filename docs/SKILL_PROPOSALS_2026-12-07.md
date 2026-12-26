# Skill proposals: the misses-log sweep of 7 December 2026

The fifth sweep of the misses log, after `SKILL_PROPOSALS_2026-11-23.md`. The weekly count (`lessons-watch`, 7 December) read 11 unswept candidates against a threshold of 10. Nothing here is built. Ben decides which proposals are admitted; each admitted one is built on its own branch with its tests.

This repository is public and most sources are private, so entries are cited by repository and number, and an entry's detail is given only as far as the rule needs it. Per-source counts and baselines stay with the private watch (DECISIONS 2026-11-14).

## Method and sources

- **The candidates.** The 11 entries with a new candidate line that the watch counted, read in full. They come from three sources: ICC, Rimagent and the AI domain.
- **The other half.** The 31 further entries written in those three sources since the last sweep, each closing on a skill that already exists, tallied by the skill named from their closing lines. Three were then read in full because rows below cite them (AI domain L-180; Rimagent 2026-11-24 and 2026-12-03); the rest by heading and closing line only.
- **Not read:** entries in the other fourteen sources (none added a candidate, and their entries naming an existing skill were not tallied); unmerged branches of any repository; open pull requests #43 and #49.
- **Coverage.** Each candidate rule was grepped across every `SKILL.md`. The rule sections of `lock-at-the-chokepoint`, `measure-per-route`, `substantiate-outward-claims` and `deliverable-integrity` were read; `prove-it-can-fail` and `verify-the-effect` were grepped for exit-code rules. Coverage was checked on `main` at `4d40a61`. A "not covered" against a skill read by grep only is weaker, and the table says which.
- Read in one session by Claude (Opus 5.5), with one advisor pass before writing, then a cross-agent review (GPT via codex, Gemini Pro via agy, DeepSeek) whose verified findings are applied below; the outcome is in "Cross-agent review" at the end.

## The other half, tallied

| Skill named | Entries | Of which the skill fired |
|---|---|---|
| verify-the-effect | 5 | 1 (it caught the problem; the miss was trusting a retype) |
| prove-it-can-fail | 4 | 0 |
| commission-the-roster | 3 | 0 |
| live-state-first, enumerate-the-set, findings-are-evidence, enforce-invariants-in-build, one-real-ride | 2 each | 1 (one-real-ride, before the deploy) |
| prove-it-can-pass, measure-per-route, safe-smokes, honest-failure-surfacing, price-the-spend, cross-agent-review, no-silent-data-drop, fixtures-from-reality, secrets-in-output | 1 each | 1 (a test the entry says `prove-it-can-fail` caught; it names `secrets-in-output` as the miss) |

All three `commission-the-roster` entries are from one project on one day (ICC L-157, L-159, L-160; read by heading only). They name an existing skill, so they are not candidates, but three in a day is the strongest cluster in this sweep. Read them whole at the next sweep, or before the next fleet in that project.

## Tier 1: a defect in this library's own code

### 1. `run-seat.mjs` drops the seat's own error when a CLI exits non-zero with no reply

**Evidence:** Rimagent 2026-11-26. A DeepSeek seat returned "exited 1 with no reply" through `run-seat.mjs`; the same brief sent straight to the seat script answered. The entry says the cause was not diagnosed.

**What is shown.** `cross-agent-review/scripts/run-seat.mjs` line 284 builds the reason `the CLI exited ${res.status} with no reply` and carries none of `res.stderr`. Across the file, `res.stderr` is only pattern-matched (lines 272 and 275) and never printed, so any failure that matches neither pattern reaches the reader as an exit code alone. **What is not shown:** that this is what happened on 26 November.

**Proposal.** When a seat exits non-zero with an empty reply, append the last line of its stderr to the reason. Stderr is untrusted: redact secret-shaped values first (`secrets-in-output`), then flatten and cap it with the existing `oneLine()` helper (300 characters). Tests: a new `fake-seat.mjs` mode that writes a known stderr line, prints nothing to stdout and exits 1, asserting the line reaches the failure note (no existing mode does this: `exit-127` writes no stderr and `crash` is not exercised); and a hostile-stderr case beside the existing hostile CLI-error test, asserting a secret-shaped value and a forged section header do not reach the file. The mutation is the current line 284, which must turn the first test red. Until it lands, Rimagent's own rule (retry the seat script directly once before counting the seat absent) stands.

## Tier 2: upgrades to existing skills

The main finding of the 23 November sweep still governs: the skill list is over its listing budget, so the newest skills are listed by name only. Every row below upgrades an existing skill; none proposes a new one. By that document's "Order proposed", they wait with the other unbuilt Tier 2 rows on the four-week fire-log reading of about 22 December.

| Skill | Upgrade | Evidence | Coverage |
|---|---|---|---|
| enumerate-the-set, guard-the-spend-paths | **Security.** A security check starts from the list of addresses that run the code, read from the host (deploys, previews, branch aliases, old functions, scheduled runs), and only then reads the code; `enumerate-the-set`'s description gains a security-audit trigger. A fix to a guard on a spend or write path is finished when older copies that lack it are gone or cannot reach the keys; that sentence goes in `guard-the-spend-paths`, whose description fires on reviewing any control on a money or shared-state path | ICC L-147 | Read by a seat: `enumerate-the-set` names code, schema and type sets only, and its description does not fire on a security audit. `guard-the-spend-paths`: description read, no rule on older copies (by grep) |
| lock-at-the-chokepoint | Before a row lock is added, list every transaction that takes both rows and the order it takes them, triggers and foreign keys included (a foreign key locks its parent row). One order for all. A race test includes the change the check exists to catch, run through its triggers to commit. A trigger that swallows its failures must be assumed to swallow a deadlock, leaving a wrong state and no error | ICC L-149 | Rules read: none on lock order. The swallowed failure is `honest-failure-surfacing`'s ground; cross-reference it there |
| measure-per-route | The route includes the actor: a probed platform fact names who acted and through which path (the person's own call, an admin API, a service key, a refresh). A claim about another actor or path is a separate row, probed or marked "not probed". Before building on a row, ask which actor or path would make it false and probe that one | ICC L-150 | Read: rules 1 and 2 record and re-measure the route but never name the actor. The entry named `live-state-first`; `measure-per-route` is the better home, and the actor clause extends its rule 1. The entry's third rule (no client handler for an answer no client can reach) is left with the project: it is broader than this skill |
| prove-it-can-fail | A gate the next command does not depend on is not a gate. A commit, push or deploy chained after its check must test the exit code first (`&&` in bash, `if ($LASTEXITCODE -eq 0)` in PowerShell). In Windows PowerShell 5.1, `;` runs the next command whatever the last returned. Build it in one pass with the unbuilt 23 November rows on a non-zero scan exit (`prove-it-can-fail`) and PowerShell 5.1 (`tool-layer-bytes`). **Built 2026-12-26 as a warn-only hook, `hooks/check-gate-warn.mjs`, in place of the skill text** (the two 23 November rows stay unbuilt) | Rimagent 2026-11-26 (lint) | Read by a seat: rules 6 and 10 do not require a dependent command to test the exit status |
| fixtures-from-reality | Scripts copied from the last run carry that run's constants. Before the first build from a copy, grep it for dates, file names and run numbers and move each into per-run config; the copied gate's can-fail cases include a real input from the wrong run, which the gate must reject. The description gains a trigger on copying a pipeline from an earlier run | Rimagent 2026-11-30 | Read by a seat: not covered, and the description fires on fixtures and fakes only. Neighbour: AI domain L-180 (a test copied with its script passed and missed two mutations; its rule is "mutate the copy"), which names `prove-it-can-fail` and is already its ground |
| prove-it-can-fail | Sharpens rule 9 ("a passing test can encode the bug"): before a test pins existing behaviour as correct, write what that behaviour does to the caller beside the statement it must keep true | AI domain L-177 | Read by a seat: rule 9 covers the subject for bug fixes; this extends it to conformance tests written from served behaviour |
| enumerate-the-set (the unbuilt 23 November owed-action row) | **Fold into that row, not a new one.** The combined rule: an owed action is held on the object it is owed for, and something named re-requests it (23 November, passive income L-105); a published date or "we will" is such an owed action, recorded in the same act as the publishing, and a session start reads the project's own pinned and recent published text for dated promises. The description gains triggers on publishing a dated or "we will" statement and on session start. One home for owed duties: `flag-deferred-items` is scoped to engineering deferrals and has no owed list | AI domain L-179 | Read by a seat: `flag-deferred-items` anchors code, migrations, decision logs and handovers (rules 1 to 4), none of them published text, and its triggers would not fire on a public promise |
| substantiate-outward-claims | When a published figure counts identities, say how many distinct names or sources stand behind it, and test the summary against a reader who has only the published text. Reference the existing "a qualified claim is the contradiction restated" addition | AI domain L-181 | Read: the methodology rule passes when the raw data exists, as it did here. `deliverable-integrity` does not cover it |

### Fresh evidence for rows already proposed and unbuilt

| Row (23 November) | New evidence |
|---|---|
| verify-the-effect: when the effect is physical or on a screen, "verified" needs someone or something to look at it | Rimagent 2026-11-24: seven posts saved with an empty caption although the composer read the text back and the platform said "scheduled", found only by reading the scheduled list; one was scheduled twice after a lost connection. Rimagent 2026-12-03: three more saved with no caption by a different field, again shown by the scheduled list. Both name `verify-the-effect` |
| `preflight-unattended` (unbuilt half): a built-in-browser call to a new site can wait on a permission prompt | Rimagent 2026-12-02: an upload control opened the operating system's file picker, which browser tools cannot reach, with the operator away. This widens the row from a permission prompt to any dialog only the operator can clear. Rule: look for a file input in the page before clicking an upload control; when there is none, override the page's file-input click before clicking, so the input the page creates stays in the page, then attach the file to that input; never click through to the operating system's picker, and if neither works stop rather than leave a picker open. The vendor browser skill covers page dialogs, not native ones, and is not ours to change |

### Withdrawn after review

- **handover: write a recurring trap into the project's durable file.** Already covered: the skill's "Step 4: promote before closing" requires exactly this. Rimagent 2026-11-30 (the third meeting with one platform trap) is a covered rule that did not fire. `handover` is one of the skills that do load (23 November, "Order proposed"), so this is not the listing budget; it is a step skipped at close.

## Tier 3: project-level, not library

- **ICC L-147:** the project's own deploy-check and environment-scoping follow-ups stay with that project's session.
- **Rimagent:** the platform posting steps in its 2026-11-30 and 2026-12-02 entries are its own runbook, already in its lessons file.

## Order proposed

1. Tier 1 item 1 on its own branch, with its test. It is a defect in shipped code and does not wait on the fire-log reading.
2. The Tier 2 rows with the 23 November rows, after the reading of about 22 December, with the two recurrences above weighed in that order.
3. After this document merges, reset the watch baselines for the three sources read here to the 7 December "Now" figures.

## Cross-agent review

Run on 7 December 2026 on Ben's request, three rounds, with `cross-agent-review`'s CLI transport. GPT (codex) checked Tier 1 and the code-facing rows against the skills; Gemini Pro (agy) checked the prose rows, the 23 November overlaps and public disclosure; DeepSeek checked each row against its source entry, with no repository access. Every load-bearing citation was re-read at source before a change was made. The transcripts stay in the gitignored `exchange/` folder.

- **Withdrawn:** the `handover` row (already covered by its Step 4).
- **Moved:** L-179 from `flag-deferred-items` into the unbuilt 23 November `enumerate-the-set` owed-action row, keeping both rules.
- **Recast or narrowed:** L-177 as a sharpening of `prove-it-can-fail` rule 9; `fixtures-from-reality` to copied scripts, with L-180 as a neighbour; `measure-per-route` gains the separate-row clause and drops the client-handler rule.
- **Restored from source:** "names or sources" (L-181), "pinned" (L-179), and the click override, in the right order, in the `preflight-unattended` recurrence.
- **Tier 1:** redaction before the cap, a new fake-seat mode and a hostile-stderr test.
- **Public disclosure:** Tier 3 no longer names a project's open security items.
- **Refuted:** that L-180 does not exist (it names an existing skill, so it was not in the candidates file), and that the `fixtures-from-reality` can-fail sentence was inverted.

**Outcome.** DeepSeek and Gemini Pro wrote `[[CONVERGED]]` in round 3. GPT held a position on two points, both applied afterwards: this section, and a clearer sentence in the `measure-per-route` coverage note. Those two edits came after the round cap and no seat has read them. Spend: DeepSeek $0.08 over three calls; GPT and Gemini Pro run on subscription CLIs.
