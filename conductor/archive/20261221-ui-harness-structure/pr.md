## Summary

Hardens the UI regression harness callout dismissal against repainted next-hint callouts and brings the oversized client/sim/harness TypeScript and client CSS modules under a uniform 16 KB raw-byte cap without changing player-facing behavior. The oversized harness modules (`run.ts`, `actions.ts`, `a11y-probe.ts`, `cloud-error.ts`) and stylesheets (`ranch.css`, `graduation.css`, `cup.css`, `ui/kit.css`, `spar.css`) are split along cohesive seams with exports/CLI, cascade order, `@media` order, and `ui/tokens.css` as sole token source preserved.

## Track

- **ID:** `20261221-ui-harness-structure`
- **Type:** `chore`
- **Spec:** [`conductor/archive/20261221-ui-harness-structure/spec.md`](conductor/archive/20261221-ui-harness-structure/spec.md)
- **Plan:** [`conductor/archive/20261221-ui-harness-structure/plan.md`](conductor/archive/20261221-ui-harness-structure/plan.md)
- **Review:** [`conductor/archive/20261221-ui-harness-structure/review.md`](conductor/archive/20261221-ui-harness-structure/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Harden the UI Regression Callout Dismissal | Bounded retry loop in `dismissCallout` + deterministic fake-`PageLike` tests | verified | `ce0ee407` | 5-dismissal budget, 2 s settle wait, changed callout text detects repainted next hint; intermediate timeouts swallowed; starter-ranch PR cells green |
| 2: 16 KB TS Guards and Harness Module Splits | Raise client/sim TS caps to 16 KB, add 16 KB harness guard, split oversized harness modules | verified | `11b189bb` | Voxel stays 24 KB; tests + client `vite-env.d.ts` exempt; CLI/API exports and raw-source assertions preserved; 0 import cycles |
| 3: 16 KB CSS Guard and Stylesheet Splits | Add client CSS 16 KB raw-byte guard and split oversized stylesheets | verified | `d3f6979e` | All split files ≤ 13,452 B; canonical rule counts preserved; `ui/tokens.css` unchanged; PR tier 12/12; correction `2d8348fd` restored ranch cascade order exposed by full matrix |
| 4: Docs Sync and Integrated Parity Verification | Update cap/layout docs and run full verify/build/15-cell UI matrix | verified | `800fad16` | Docs `406e2555`; full `verify` 5,509 pass / 0 fail, build green, `test:ui` 15/15, 1,206 a11y pairs; no runtime/dependency diff |

## Requirements

- [x] `FR-1` — Callout dismissal tolerates a repainted next hint with bounded retries and deterministic tests (`scripts/ui-regression/callout.test.ts`)
- [x] `FR-2` — Client/sim TypeScript guards enforce 16 KB raw bytes, voxel keeps 24 KB, tests + `vite-env.d.ts` exempt (`apps/client/src/module-size.test.ts`, `packages/sim/src/module-size.test.ts`)
- [x] `FR-3` — Client CSS 16 KB raw-byte guard and stylesheet splits preserve cascade/`@media`/token source (`apps/client/src/css-size.test.ts`, `apps/client/src/ui/kit-tokens.test.ts`)
- [x] `FR-4` — Non-test harness TypeScript 16 KB guard and split modules preserve APIs/CLI/test imports (`scripts/ui-regression/module-size.test.ts`)
- [x] `FR-5` — Cap/module-layout docs synced (`conductor/workflow.md`, `conductor/tech-stack.md`, `scripts/ui-regression/README.md`) and full verification passes
- [x] `NFR-1` — Behavior parity: no DOM/copy/computed-style/gameplay/save/sim/voxel/server change; full 15-cell matrix green
- [x] `NFR-2` — Deterministic fast tests with no sleeps/timers/network; no new dependencies or lockfile changes
- [x] `NFR-3` — Exports, CLI entry, and test imports preserved across split harness modules
- [x] `NFR-4` — Cascade/`@media` order preserved and `ui/tokens.css` remains the sole token source
- [x] `NFR-5` — Raw-byte governance enforced across all five guarded scopes
- [x] `AC-1` — Callout tests and starter-ranch PR cells pass
- [x] `AC-2` — Exact-cap pass / cap + 1 B fail boundary controls exist for every applicable guard
- [x] `AC-3` — Zero offenders remain under 16 KB in all scopes; inventories recorded in phase evidence
- [x] `AC-4` — Full `test:ui` 15/15 with clean console/overflow, kit-tokens/contrast green, desktop/phone visual evidence
- [x] `AC-5` — Docs updated and `bun run verify && bun run build && bun run test:ui` exit 0

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| typecheck | `bun run check` | pass | `conductor/archive/20261221-ui-harness-structure/verification/integrated.md` |
| unit / full suite | `bun test --parallel --timeout 120000` | pass | `conductor/archive/20261221-ui-harness-structure/verification/integrated.md` (5,509 pass, 2 skip, 0 fail) |
| lint | `biome check` | pass | `conductor/archive/20261221-ui-harness-structure/verification/integrated.md` (0 errors, 25 pre-existing warnings) |
| determinism | `bun run gate:determinism` | pass | `conductor/archive/20261221-ui-harness-structure/verification/integrated.md` |
| build | `bun run build` | pass | `conductor/archive/20261221-ui-harness-structure/verification/integrated.md` (484 modules) |
| visual / a11y | `bun run test:ui` | pass | `conductor/archive/20261221-ui-harness-structure/verification/integrated.md` (15/15 cells, 1,206 a11y pairs) |

Post-review F1 documentation fix was re-checked with `bun run check`, `bun run lint`, `bun run test:fast` (5,144 pass, 0 fail), and `bun run build`; no code/test/style changed, so the integrated matrix above remains applicable (`verification/phase-R1.md`).

## Media

Captured on branch `chore/20261221-ui-harness-structure` during the final 15-cell `bun run test:ui` run at code commit `2d8348fd` (only docs/state commits followed; the UI tree is unchanged through `aa84ebaa`).

Starter ranch desktop layout after stylesheet split:

![Starter ranch desktop layout](https://github.com/user-attachments/assets/ff74a388-69e7-4030-abf7-a350b6c9ee5d)

Starter ranch phone-portrait layout after stylesheet split:

![Starter ranch phone portrait layout](https://github.com/user-attachments/assets/ce111b96-76bd-4af3-af37-acc3f064ab2b)

## Review

- **Verdict:** `PASS`
- **Rounds:** 1
- **Fixed:** 1 finding
- **Accepted/deferred:** 0 (see `review.md`)

## Deviations and risks

- Phase 2 commit `5dc798d4` originally mixed P2.T1 guard changes with the P2.T3 action split due to concurrent staging; Phase 2 was squashed into `11b189bb`.
- Extra cohesive helper modules (`callout.ts`, `action-*.ts`, `run-cell-*.ts`, `cloud-error-*.ts`, `a11y-probe-*.ts`) were extracted to keep every split module comfortably under 16 KB.
- Raw-source assertions in `a11y-probe.test.ts`, `ranch.test.ts`, and `spar.test.ts` now aggregate split module sources without weakening assertions; `ui/kit.css` keeps its chip-state rules inline for `spar/panel.test.ts`.
- `ranch.css` retains the raw-asserted base/launcher/phone-start rules, with `ranch-topbar.css` → `ranch.css` → `ranch-overlays.css` → `ranch-responsive.css` order and base `.picker,.train-picker` in `ranch.css` to preserve cascade exactly (correction `2d8348fd` after the full matrix exposed a `.hud-whisper` pointer-events interception regression).
- `mock.css` adds ordered imports for the ranch split files to keep dev mock completeness.
- Review finding F1 (Low documentation accuracy) was fixed in `8e574eff`; no runtime behavior, dependencies, or lockfile changed.

## Follow-ups

- none

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>

# Squash commit
git revert --no-edit <squash-commit>
```

No migrations, feature flags, or persisted-data changes; reverting restores the previous stylesheet/harness modules and guards.
