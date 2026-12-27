---
name: confirm-before-push
description: Ask explicitly before pushing to a protected branch, merging into one, force pushing or deleting a remote branch. Per-action authorisation, not standing approval. A plain push of a feature branch needs no ask. Triggers on any git push, merge, or branch fast-forward operation.
---

# Confirm before push or merge

Always ask before pushing to a protected branch, merging or fast-forwarding into one, force pushing, or deleting a remote branch. Each of those needs its own explicit authorisation. Past approvals in the same session do not extend to future ones.

A plain push of a feature branch (not forced, not a tag, not a branch that deploys) needs no ask: push it and say that you did. If that branch's pull request is set to merge itself when green, the push can land on the protected branch, so ask.

## When this applies

This skill fires on:

- Any `git push` to a protected or deploying branch, or of a tag
- Any `git merge` into main, master, or another protected branch
- Any fast-forward of a protected branch (`git push origin HEAD:main`)
- Any history-rewriting push (`--force`, `--force-with-lease`)
- Any merge or rebase that lands work on a protected branch

This skill applies even when the project's convention is direct-to-main solo shipping. The convention defines where work lands; this skill defines the per-action authorisation gate before it lands.

## How to apply

Before a gated action, summarise what's on the branch and ask. Examples:

- "Committed locally as `<sha> <message>`. Three files, plus one migration. Ready to push to main?"
- "Branch pushed, two commits ahead of main. Fast-forward main?"

Wait for explicit confirmation. Words like "yes", "push it", "go ahead", "proceed" are clear authorisations. Ambiguous responses ("looks good", "nice") are not.

Do not push with `--force` or rewrite published history without explicit per-action approval that names the force operation specifically.

## Standard push order

When a multi-step push is authorised, the canonical sequence is:

1. Push the local working branch to its remote tracking branch
2. Verify the push landed (check `git log --oneline <remote>/<branch>`)
3. If a protected branch fast-forward is part of the authorisation, perform it as a separate step
4. Verify the protected branch tip with `git log --oneline <remote>/<protected-branch>`

If any step fails, stop and report rather than continuing to the next.

## What this skill does not do

Local commits and plain feature-branch pushes do not require this gate. The gate is on the moment work lands on a protected branch, or when history or a remote branch can be lost.

Branch creation, worktree setup, and similar local operations are not push events and do not trigger this skill.

## Why

A push to a protected branch is visible to others and hard to reverse: CI, deploy webhooks and anyone watching the repository consume it the moment it lands. Per-action authorisation prevents standing approval from earlier in a session being used to land work the user has not reviewed. A feature branch can be dropped, so asking for each push of one cost more than it protected (Ben, 2026-12-27).

## Remote branch deletion (added 2026-07-23)

The gate extends to deleting any remote branch, including `--delete-branch` on a merge.
Deleting a branch an open PR points at closes the PR unrecoverably (a fresh PR gets a new
number; one deletion left the work's only surviving copy in a local object store). Before
any branch delete, run the mechanical preflight:

```bash
gh pr list --head <branch> --state all
gh pr list --base <branch>
git log main..<branch>
```

In a squash-merge repo, "merged" is a PR fact, never an ancestry fact — `git branch
--merged` lies in both directions. Judge a stale branch by the diff it would apply to main
today. Redundancy means content-on-main AND no open PR — never a name or someone's say-so.

## Merge mechanics (added 2026-07-23)

- Diff a branch with `git diff $(git merge-base main branch) branch`, not `main..branch` —
  the symmetric diff misleads for branches forked before a main-side hotfix. After merging
  onto a hotfixed base, grep the queries the branch introduced (see blast-radius-grep).
- `gh pr merge` from a worktree can error on the local step while the remote merge
  succeeded: verify the real outcome with `gh pr view --json state,mergedAt` and sync main
  separately with `git -C`.

Enforcement note: the push-gate hook (hooks/push-gate.mjs) mechanises this gate by forcing
the permission prompt on pushes, PR merges, and remote ref deletion, letting through a plain
push of an existing feature branch. The hook is the control; this skill is the policy and the
preflight.
