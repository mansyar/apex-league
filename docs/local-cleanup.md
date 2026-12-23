# Safe Local Cleanup

Post-merge hygiene for the local checkout: stale runtime run files, merged
branches, and inactive worktrees. This procedure is **safe by default** — it
removes only work that is already finished and never deletes active, unmerged,
parked, or detached work.

The control tower runs this cleanup after a track merges to `main`. Parked,
detached, and unmerged branches and worktrees are preserved for their owners;
when in doubt, leave the branch or worktree alone and report it.

## Preconditions

- Run from the primary checkout on `main`, with a clean working tree:
  `git status --short` prints nothing (ignored `.conductor/` state is fine).
- Do not run cleanup while a phase run, review, or manual test is using a
  worktree. `conductor-status --doctor` reports active runtime state.

```bash
git checkout main
git pull --ff-only
git status --short
```

## 1. Remove stale `.conductor/runs` files

`.conductor/runs/` holds gitignored runtime state from completed or abandoned
track runs. It is not tracked source; deleting finished run entries loses no
code or history.

- Remove a run file or folder only when its track is no longer running (check
  `.conductor/goal.json` and the status output below) and the file is old enough
  to be finished.
- Leave the active run's files, review state, and `.conductor/evidence/` in
  place unless the owner asks for evidence cleanup.
- Never remove tracked files or use `git clean` on the repository root.

```bash
# List stale run entries first; remove only the finished ones explicitly.
ls .conductor/runs
rm -rf .conductor/runs/<finished-track-id>
```

## 2. Prune merged local branches (ancestor check required)

Only delete a local branch after proving it is already merged into `main` and
is not checked out by any worktree. Branch names matching `main`, a parked or
detached worktree, or an active track are skipped.

```bash
git for-each-ref --format='%(refname:short)' refs/heads
# For each candidate branch (never main, never a checked-out branch):
git merge-base --is-ancestor <branch> main && echo "merged: <branch>"
```

When the ancestor check exits `0` and no `git worktree list` entry is on that
branch, use the safe lowercase delete (it refuses unmerged branches):

```bash
git branch -d <branch>
```

If the remote branch still exists after the PR merge, delete it only after the
same confirmation:

```bash
git push origin --delete <branch>
```

**Never** use `git branch -D`, and never delete an unmerged branch, an active
branch, or a branch checked out in a parked/detached worktree.

## 3. Remove clean inactive worktrees

List worktrees first:

```bash
git worktree list
```

A worktree may be removed only when all of these hold:

- it is **inactive** — not the current checkout, and no running process,
  phase agent, or test session is using it;
- it is **clean** — `git -C <worktree-path> status --porcelain` prints nothing
  (no uncommitted or untracked files);
- its branch is merged into `main` per the ancestor check above (a detached or
  parked worktree is skipped even if clean).

Remove it without `--force`:

```bash
git worktree remove <worktree-path>
git worktree prune
```

If `git worktree remove` refuses (dirty files, locked worktree, or a branch
that is not merged), leave the worktree in place and report it. **Never** use
`git worktree remove --force`, and never delete a worktree directory by hand.

## 4. Verify the result

Run the repository doctor from the repository root and a final status check:

```bash
python C:\Users\Ansyar\.config\opencode\skills\conductor-status\scripts\status.py --doctor
# or, where installed: conductor-status --doctor
git status --short
git worktree list
```

`--doctor` should report zero errors. If it flags a live branch or active
worktree, leave that work in place. A clean tree with no unexpected worktrees
completes the cleanup.

## Prohibited actions

- Do not use `git branch -D`.
- Do not use `git worktree remove --force`.
- Do not delete active worktrees, unmerged branches, or parked/detached
  worktrees.
- Do not run `git reset --hard`, `git clean -fdx`, or history rewrites as part
  of cleanup.
- Do not delete tracked files or curated `docs/mockups/` media; removed
  generated evidence stays out of version control via `.gitignore`.
