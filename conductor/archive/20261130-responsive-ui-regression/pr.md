# Pull request

- **URL:** https://github.com/mansyar/apex-league/pull/106
- **Title:** chore(ui): reusable responsive UI regression harness and CI job
- **Base:** `main`
- **Head:** `chore/20261130-responsive-ui-regression`
- **Opened:** 2026-12-02
- **Merge method:** merge commit (`gh pr merge 106 --merge --delete-branch`)

## What it carries

A committed browser regression harness under `scripts/ui-regression/` (five
scenarios × three viewports, driven through the production build and the scoped
`@playwright/cli` seam), a dedicated `ui-regression` CI job, and the harness
README. No application source, dependency, lockfile, sim or save changes.

## Evidence in the PR body

`report.json` semantics, the 15-cell matrix table, the gate numbers (4857 pass /
1 skip / 0 fail / 686236 expect, Biome 1084 files, build exit 0), the
forced-failure fixture, and four attached stills: spar setup, mature ranch,
phone accordion, forced failure.

## Open item on the PR

The first real GitHub run of the new `ui-regression` job is exercised by this PR
itself (AC-12). Its result is recorded in the completion commit message /
session report rather than in this file.
