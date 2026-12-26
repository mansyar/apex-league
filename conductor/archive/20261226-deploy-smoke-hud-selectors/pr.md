## Summary

Fixes the stale `.hud-stack` selector in `scripts/smoke/probe.js` that has failed every production `Deploy` smoke check on `main` since PR #117 (`20261220-espresso-trailkeeper-ui`). The probe now matches `scripts/ui-regression/probe.ts` (checking `.compass-ribbon` + `.hud-rail` and deduplicating visible descendants across `.hud-identity, .hud-day-meter, .hud-rail, .compass-wrap`), updates the HUD violation message in `scripts/smoke/smoke.ts`, and adds deterministic regression tests guarding against future HUD selector drift.

## Track

- **ID:** `20261226-deploy-smoke-hud-selectors`
- **Type:** `bug`
- **Spec:** [`conductor/archive/20261226-deploy-smoke-hud-selectors/spec.md`](conductor/archive/20261226-deploy-smoke-hud-selectors/spec.md)
- **Plan:** [`conductor/archive/20261226-deploy-smoke-hud-selectors/plan.md`](conductor/archive/20261226-deploy-smoke-hud-selectors/plan.md)
- **Review:** [`conductor/archive/20261226-deploy-smoke-hud-selectors/review.md`](conductor/archive/20261226-deploy-smoke-hud-selectors/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Align deploy smoke probe with Espresso Trailkeeper HUD & add regression tests | Match `scripts/ui-regression/probe.ts`, drop `.hud-stack` copy, add deterministic tests | verified | `bcb6078e` | TDD red run failed 8/41 before fix; local `playwright-cli.exe` smoke passed (100 HUD nodes, 0 errors/warnings). |
| R1: Review Fixes | Resolve Low findings `F1`–`F4` in `scripts/smoke/smoke.test.ts` | verified | `520ec93a` | Hyphen-aware boundary regex, `runInNewContext` cast comment, full `Probe` shape assertion, removed dead `graduation-overlay` filter. |

## Requirements

- [x] `FR-1` — `scripts/smoke/probe.js` matches `scripts/ui-regression/probe.ts` Espresso HUD detection while preserving `Probe` field names (`scripts/smoke/probe.js`, `scripts/smoke/smoke.test.ts`)
- [x] `FR-2` — HUD violation copy in `scripts/smoke/smoke.ts` and assertion in `scripts/smoke/smoke.test.ts` drop `.hud-stack`
- [x] `FR-3` — Regression tests evaluate `probe.js` against mock DOMs and verify every HUD selector exists in `apps/client/src/` with hyphen-aware boundary matching (`scripts/smoke/smoke.test.ts`)
- [x] `NFR-1` — `scripts/smoke/probe.js` remains a single bare async expression with `biome-ignore format` and no leading semicolon
- [x] `NFR-2` — Zero new dependencies; no edits to `apps/client/**`, `scripts/ui-regression/**`, or `.github/workflows/deploy.yml`
- [x] `AC-1` — Espresso shell returns `hudStack: true` and deduplicated `hudNodes > 0`; missing `.compass-ribbon` or `.hud-rail` returns `hudStack: false`
- [x] `AC-2` — Violation text no longer mentions `.hud-stack`
- [x] `AC-3` — New tests failed against old `probe.js` (8/41) and pass after fix (41/41)
- [x] `AC-4` — `bun run verify && bun run build` passed; local `playwright-cli.exe` smoke against `apps/client/dist` passed (`RESULT pass`)

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| unit | `bun test scripts/smoke/smoke.test.ts` & `bun test --parallel --timeout 120000` | pass | `conductor/archive/20261226-deploy-smoke-hud-selectors/verification/integrated.md` (41/41 smoke; 6,076/6,076 full suite) |
| typecheck | `bun run check` | pass | 0 type errors in 2,147 files (re-verified post-R1) |
| lint | `bun run lint` (`biome check`) | pass | 1,368 files checked, 0 errors; `smoke.test.ts` 0 warnings |
| determinism | `bun run gate:determinism` | pass | Seed-42 GLBs and 5 props byte-identical |
| build | `bun run build` | pass | `@apex/client build` succeeded in 414ms (post-R1) |
| visual / smoke | `scripts/smoke/serve.ts --port 4173` + `bun scripts/smoke/smoke.ts --url http://127.0.0.1:4173` | pass | `canvas 1280x720 · hud 100 nodes`, 0 console errors/warnings, 7 requests / 0 failed, `RESULT pass` |

## Review

- **Verdict:** `PASS`
- **Rounds:** 1 (+ R1 trivial-fix fast path)
- **Fixed:** 4 Low findings (`F1`–`F4` in `scripts/smoke/smoke.test.ts`)
- **Accepted/deferred:** 0

## Deviations and risks

- None. Changes are strictly limited to `scripts/smoke/probe.js`, `scripts/smoke/smoke.ts`, and `scripts/smoke/smoke.test.ts`.
- Post-merge `Deploy` workflow on `main` will confirm live production smoke against `https://apex-league.pages.dev`.

## Follow-ups

- none

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>

# Squash commit
git revert --no-edit <squash-commit>
```
