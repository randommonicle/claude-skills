# NOW: claude-skills

template: team-loop NOW v1
updated: 2026-12-26 18:08 GMT, cloud project thread. Diagnoses are unverified unless marked. Nothing on the home PC was read for this note
topic: between sweeps. The library now runs from a Claude Project; the fifth sweep (`docs/SKILL_PROPOSALS_2026-12-07.md`) has its Tier 1 merged and its Tier 2 unbuilt
next: take the FIRE_LOG reading due about 2026-12-22 (home PC, local thread; Ben said yes on 2026-12-26). Then the Tier 2 rows of `docs/SKILL_PROPOSALS_2026-12-07.md` and the rest of `docs/SKILL_PROPOSALS_2026-11-23.md`, in one pass by skill, on Ben's yes
branches: main, claude/project-thread-5gqwde
ask: none (board declared dead 2026-11-09, DECISIONS 2026-11-09)

## Landed since the last NOW.md

- 7415dd1 PR #57, the fifth sweep; 2e9a26e PR #58, its Tier 1: `run-seat` carries the seat's own stderr into the failure note
- 9edef5b PR #59, the command gates cover the desktop Terminal-panel tool; ba5e725 PR #60, lesson 49, the mod install rule, no `verify` skill
- fddecc9 PR #61 and 0b5bc00 PR #62, two `push-gate` exemptions for one folder: a plain push of `main`, and of `claude/project-thread-<id>` branches. Bash and PowerShell only. Verified: four checks green on both merge commits
- 0286093 PR #49, the claude.ai connector source, README section and an `index` job step. Verified before the merge: `connector/test.mjs` passes on the merged tree; four checks green on the merge commit. The merge deploys nothing

## In flight

- PR #63, draft, rebuilds PR #43 (two editable surfaces) on current `main`; close #43 once #63 merges. PR #64 (`delete-guard`, a new hook) is open and unreviewed here

## Deferred, with grep anchors

- `FORWARD(description-budget)` in hooks/check-index.mjs: a CI check on the total length of the descriptions
- A hook for staged deletes and renames, and the rest of Tier 2: docs/SKILL_PROPOSALS_2026-11-23.md
- `FORWARD:` naming `team/INBOX/` in docs/DESIGN_team-loop_2026-10-02.md:512; unpinned agents; `session-recon` prints nothing inside a port, cause unverified
- TLDR review of 2026-12-18, still open: canary strings, REVIEW.md, gate files an agent can edit, and `secret-echo-guard` reads `Read` but not `Grep` over `.env`

## Verification outstanding

- Whether PR #62 is live on the home PC: it began as an uncommitted edit there, and the daily 12:00 update skips while tracked edits remain
- Whether a wider list makes skills load in real sessions: the FIRE_LOG reading above
- The deployed connector: not reached from the cloud. PR #49 says it was built from d3f98d0, so later skill changes are not in it until someone runs `npm run deploy` in `connector/`
- `hooks-windows` failed once on `main` at 9edef5b (`relay-cli-handback.test.mjs`) and passed on later runs; cause unknown

## Traps

- `connector/test.mjs` pins 60 skills, so adding or removing a skill turns `index` red until that number changes too
- Read the newest proposals document and the baseline date in `lessons-watch` before calling a sweep due. Counts stay in that private repository; private projects are cited here as A, B and C
- `hooks-windows` in CI is the only run of the four win32 suites. Never rename or soften it. Never rewrite c58fe69: the private weekly workflow pins it
- A direct push to main is refused, but green checks are the only gate: a merge still needs Ben's yes. Local hooks do not run in cloud threads
