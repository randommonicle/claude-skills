# Skill proposals: the misses-log sweep of 7 December 2026

The fifth sweep of the misses log, after `SKILL_PROPOSALS_2026-11-23.md`. The weekly count (`lessons-watch`, 7 December) read 11 unswept candidates against a threshold of 10. Nothing here is built. Ben decides which proposals are admitted; each admitted one is built on its own branch with its tests.

This repository is public and most sources are private, so entries are cited by repository and number, and an entry's detail is given only as far as the rule needs it. Per-source counts and baselines stay with the private watch (DECISIONS 2026-11-14).

## Method and sources

- **The candidates.** The 11 entries with a new candidate line that the watch counted, read in full. They come from three sources: ICC, Rimagent and the AI domain.
- **The other half.** The 31 further entries written in those three sources since the last sweep, each closing on a skill that already exists, tallied by the skill named from their closing lines. They were not read in full.
- **Not read:** entries in the other fourteen sources (none added a candidate, and their entries naming an existing skill were not tallied); unmerged branches of any repository; open pull requests #43 and #49.
- **Coverage.** Each candidate rule was grepped across every `SKILL.md`. The rule sections of `lock-at-the-chokepoint`, `measure-per-route`, `substantiate-outward-claims` and `deliverable-integrity` were read; `prove-it-can-fail` and `verify-the-effect` were grepped for exit-code rules. Coverage was checked on `main` at `4d40a61`. A "not covered" against a skill read by grep only is weaker, and the table says which.
- Read in one session by Claude (Opus 5.5), with one advisor pass before writing.

## The other half, tallied

| Skill named | Entries | Of which the skill fired |
|---|---|---|
| verify-the-effect | 5 | 1 (it caught the problem; the miss was trusting a retype) |
| prove-it-can-fail | 4 | 0 |
| commission-the-roster | 3 | 0 |
| live-state-first, enumerate-the-set, findings-are-evidence, enforce-invariants-in-build, one-real-ride | 2 each | 1 (one-real-ride, before the deploy) |
| prove-it-can-pass, measure-per-route, safe-smokes, honest-failure-surfacing, price-the-spend, cross-agent-review, no-silent-data-drop, fixtures-from-reality, secrets-in-output | 1 each | 1 (a test the entry says `prove-it-can-fail` caught; it names `secrets-in-output` as the miss) |

All three `commission-the-roster` entries are from one project on one day (ICC L-157, L-159, L-160: sub-agents writing over the lead's files, unable to save reports, and refused by safeguards on one area). They name an existing skill, so they are not candidates, but three in a day is the strongest cluster in this sweep. Read them whole at the next sweep, or before the next fleet in that project.

## Tier 1: a defect in this library's own code

### 1. `run-seat.mjs` drops the seat's own error when a CLI exits non-zero with no reply

**Evidence:** Rimagent 2026-11-26. A DeepSeek seat returned "exited 1 with no reply" through `run-seat.mjs`; the same brief sent straight to the seat script answered. The entry says the cause was not diagnosed.

**What is shown.** `cross-agent-review/scripts/run-seat.mjs` line 284 builds the reason `the CLI exited ${res.status} with no reply` and carries none of `res.stderr`. Across the file, `res.stderr` is only pattern-matched (lines 272 and 275) and never printed, so any failure that matches neither pattern reaches the reader as an exit code alone. **What is not shown:** that this is what happened on 26 November.

**Proposal.** When a seat exits non-zero with an empty reply, append the last line or two of its stderr to the reason, capped, and passed through the same secret-safe handling as other seat output (`secrets-in-output`). Test with a fake CLI that prints a known line to stderr, prints nothing to stdout and exits 1, and assert that the line reaches the `NOT ANSWERED` message. The mutation is the current line 284, which must turn the test red. Until it lands, Rimagent's own rule (retry the seat script directly once before counting the seat absent) stands.

## Tier 2: upgrades to existing skills

The main finding of the 23 November sweep still governs: the skill list is over its listing budget, so the newest skills are listed by name only. Every row below upgrades an existing skill; none proposes a new one. By that document's "Order proposed", they wait with the other unbuilt Tier 2 rows on the four-week fire-log reading of about 22 December.

| Skill | Upgrade | Evidence | Coverage |
|---|---|---|---|
| enumerate-the-set | **Security.** A security check starts from the list of addresses that run the code, read from the host (deploys, previews, branch aliases, old functions, scheduled runs), and only then reads the code. A fix to a guard on a spend or write path is finished when older copies that lack it are gone or cannot reach the keys | ICC L-147 | Not covered: no skill names copies still serving. `guard-the-spend-paths` is the neighbour |
| lock-at-the-chokepoint | Before a row lock is added, list every transaction that takes both rows and the order it takes them, triggers and foreign keys included (a foreign key locks its parent row). One order for all. A race test includes the change the check exists to catch, run through its triggers to commit. A trigger that swallows its failures must be assumed to swallow a deadlock, leaving a wrong state and no error | ICC L-149 | Rules read: none on lock order. The swallowed failure is `honest-failure-surfacing`'s ground; cross-reference it there |
| measure-per-route | The route includes the actor: a probed platform fact names who acted and through which path (the person's own call, an admin API, a service key, a refresh). Before building on a row, ask which actor or path would make it false and probe that one. A client handler for a server answer names the steps that reach it, or is not built | ICC L-150 | Rules read: rule 1 records the route but never names the actor. The entry named `live-state-first`; this is the better home |
| prove-it-can-fail | A gate the next command does not depend on is not a gate. A commit, push or deploy chained after its check must test the exit code first (`&&` in bash, `if ($LASTEXITCODE -eq 0)` in PowerShell). In Windows PowerShell 5.1, `;` runs the next command whatever the last returned | Rimagent 2026-11-26 (lint) | By grep, weak: no exit-code rule found in `prove-it-can-fail` or `verify-the-effect` |
| fixtures-from-reality | A pipeline or test copied from the last run carries that run's constants and blind spots. Before the first build from a copy, grep it for dates, file names and run numbers and move each into per-run config; a copied gate gets one can-fail case built from the new run's real data | Rimagent 2026-11-30 (copied scripts); AI domain L-180 (a copied test, named against `prove-it-can-fail`) | By grep, weak. Two repositories, one class |
| prove-it-can-fail | Before a test pins existing behaviour as correct, write down what that behaviour does to the caller beside the statement it must keep true. A conformance test that records behaviour without asking whether it should be so turns a defect into the specification | AI domain L-177 | By grep, weak: nothing found on pinning existing behaviour |
| flag-deferred-items | Publishing a date or a "we will" puts the duty on the owed list in the same act; a session start that reads the owed list also reads the project's own recent published text for dated promises | AI domain L-179 | Covers code anchors only. Neighbour: the unbuilt `enumerate-the-set` row of 23 November (an owed action held on its object) |
| substantiate-outward-claims | A published count of identities or sources says how many distinct names stand behind it, and the summary is tested against a reader who has only the published text | AI domain L-181 | Rules read: the methodology rule asks for a traceable method, not for concentration. `deliverable-integrity` does not cover it |
| handover | A trap met while working (a dialog whose button does something other than the action started, a check that fails and passes on retry) goes into the project's durable lessons or runbook file the same day, and the handover points at it. A trap that lives only in dated handovers is met fresh by every later run | Rimagent 2026-11-30 (third meeting with one platform trap) | Section 9 of the skill puts traps in the handover itself, which is the failure |

### Fresh evidence for rows already proposed and unbuilt

| Row (23 November) | New evidence |
|---|---|
| verify-the-effect: when the effect is physical or on a screen, "verified" needs someone or something to look at it | Rimagent 2026-11-24 and 2026-12-03: posts scheduled with no caption, twice, the second time with the scheduler's own list showing it. Both name `verify-the-effect` |
| `preflight-unattended` (unbuilt half): an unattended browser call can wait on something only the operator can clear | Rimagent 2026-12-02: an upload control opened the operating system's file picker, which browser tools cannot reach, with the operator away. Rule: look for a file input in the page before clicking an upload control. The vendor browser skill covers page dialogs, not native ones, and is not ours to change |

## Tier 3: project-level, not library

- **ICC:** a launch-check line that expects old preview addresses to fail would hold the previews-off setting (L-147 says it is not built), and production-only keys are its own S-18. That project's session owns both.
- **Rimagent:** the platform posting steps in its 2026-11-30 and 2026-12-02 entries are its own runbook, already in its lessons file.

## Order proposed

1. Tier 1 item 1 on its own branch, with its test. It is a defect in shipped code and does not wait on the fire-log reading.
2. The Tier 2 rows with the 23 November rows, after the reading of about 22 December, with the two recurrences above weighed in that order.
3. After this document merges, reset the watch baselines for the three sources read here to the 7 December "Now" figures.
