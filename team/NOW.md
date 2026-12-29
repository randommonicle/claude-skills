# NOW: claude-skills

template: team-loop NOW v1
updated: 2026-12-27 19:12 GMT, cloud project thread. Diagnoses are unverified unless marked. Home PC facts were read on 2026-12-26, not since
topic: the Haiku trial is over, Sonnet and Opus only (DECISIONS 2026-12-27)
next: confirm PRs #68 to #72 are live on the home PC. The other Tier 2 rows of `docs/SKILL_PROPOSALS_2026-12-07.md` and `docs/SKILL_PROPOSALS_2026-11-23.md` are held, because the skills they would extend are not loading
branches: main
ask: none (board declared dead 2026-11-09, DECISIONS 2026-11-09)

## Landed since the last NOW.md

- 7415dd1 PR #57, the fifth sweep; 2e9a26e PR #58, its Tier 1: `run-seat` carries the seat's own stderr into the failure note
- 9edef5b PR #59, the command gates cover the desktop Terminal-panel tool; ba5e725 PR #60, lesson 49, the mod install rule, no `verify` skill
- fddecc9 PR #61 and 0b5bc00 PR #62, two `push-gate` exemptions for one folder: a plain push of `main`, and of `claude/project-thread-<id>` branches. Bash and PowerShell only. Verified: four checks green on both merge commits
- 0286093 PR #49, the claude.ai connector source, README section and an `index` job step. Verified before the merge: `connector/test.mjs` passes on the merged tree; four checks green on the merge commit. The merge deploys nothing
- 71849a4 PR #64, `delete-guard`, a hook that stops a wildcard or folder delete outside the project; 89e73bd PR #63, `live-state-first`: compare both copies of a document kept in two places (rebuilds #43, now closed)
- 4e13668 PR #66, the `substantiate-outward-claims` row; e807b64 PR #67, `check-gate-warn` (warn-only), wired on the home PC and seen warning there on 2026-12-26
- 6f71813 PR #68, f162609 PR #69, c16be9c PR #70, c35539d PR #71, 62e7d15 PR #72: the five loosened rules (`plan-first`, `handover`, `contract-review`, `commission-the-roster`, `confirm-before-push` with `push-gate`), merged 2026-12-27 on Ben's yes. Four checks green on 62e7d15

## In flight

- the draft PR that retires the cheap tier from `commission-the-roster` and `committee-review`

## Deferred, with grep anchors

- `FORWARD(description-budget)` in hooks/check-index.mjs: a CI check on the total length of the descriptions; a hook for staged deletes and renames, and the rest of Tier 2: docs/SKILL_PROPOSALS_2026-11-23.md
- `FORWARD:` naming `team/INBOX/` in docs/DESIGN_team-loop_2026-10-02.md:512; unpinned agents; `session-recon` prints nothing inside a port, cause unverified
- TLDR review of 2026-12-18, still open: canary strings, REVIEW.md, gate files an agent can edit, and `secret-echo-guard` reads `Read` but not `Grep` over `.env`

## Verification outstanding

- PR #62 is live on the home PC (library at 0b5bc00, clean tree). Not yet confirmed there: PRs #49, #63 and #64, due at the next 12:00 update. Merged but not confirmed live: PRs #68 to #72
- The FIRE_LOG reading is done: 84 skill loads since 24 November, 36 of them `cross-agent-review`. Most skills in the unbuilt rows show a description and still never loaded; whether an occasion for them arose is unknown
- The deployed connector: not reached from the cloud. PR #49 says it was built from d3f98d0, so later skill changes are not in it until someone runs `npm run deploy` in `connector/`
- `hooks-windows` failed once on `main` at 9edef5b (`relay-cli-handback.test.mjs`) and passed on later runs; cause unknown

## Traps

- `connector/test.mjs` pins 60 skills, so adding or removing a skill turns `index` red until that number changes too
- Read the newest proposals document and the baseline date in `lessons-watch` before calling a sweep due. Counts stay in that private repository; private projects are cited here as A, B and C
- `hooks-windows` is the only CI run of the win32 suites. Never rename or soften it. Never rewrite c58fe69: the private weekly workflow pins it
- A direct push to main is refused, but green checks are the only gate: a merge still needs Ben's yes. Local hooks do not run in cloud threads
