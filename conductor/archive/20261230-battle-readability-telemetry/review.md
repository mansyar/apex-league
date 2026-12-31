# Review: Add battle readability telemetry: projected floating damage/effectiveness numbers, move cut-in banners, and poise/stamina bars

- **Track:** `20261230-battle-readability-telemetry`
- **Type:** `feature`
- **Branch:** `feat/20261230-battle-readability-telemetry`
- **Range:** `fb36d69719ec32467495fe6072e266be986bcfa9..da278c56`
- **Date:** `2026-12-30`
- **Verdict:** `PASS WITH FINDINGS`

## Summary

Core architecture across the companion `WeakMap` sim sidecar, client 3D-to-2D
projection / popup / cut-in overlay, HUD poise/stamina micro-bars, and mobile
range chip is clean, well-factored, and verified (`bun run verify`, `bun run build`,
and `bun run test:ui:smoke` all passed). All four Round 1 Medium defects (`F1`–`F4`)
and regression test gap `F7` were resolved and verified in Phase R1
(`verification/phase-R1.md`), leaving zero Critical, High, or Medium findings.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| typecheck | `bun run check` | pass | Reused from `verification/integrated.md` (`0116f5e3`, 0 errors in 2,263 files). |
| unit + fuzz | `bun test --parallel --timeout 120000` | pass | Reused from `verification/integrated.md` (`0116f5e3`, 6,361 pass, 2 skip, 0 fail). |
| lint | `biome check` | pass | Reused from `verification/integrated.md` (`0116f5e3`, 1,450 files, 0 errors). |
| determinism | `bun run gate:determinism` | pass | Reused from `verification/integrated.md` (`0116f5e3`). |
| build | `bun run build` | pass | Reused from `verification/integrated.md` (`0116f5e3`, 527 modules). |
| visual | `bun run test:ui:smoke` | pass | `verification/integrated.md` (3/3 pass, 159 a11y contrast pairs). |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1, P1.T2 | `packages/sim/src/battle/continuous/fight-telemetry.test.ts` | covered |
| FR-2 | P1.T1, P1.T2 | `packages/sim/src/battle/continuous/fight-telemetry.test.ts` | covered |
| FR-3 | P2.T1 | `apps/client/src/battle-telemetry.test.ts` | covered |
| FR-4 | P2.T1, P2.T2, P3.T2, R1 | `apps/client/src/battle-telemetry.test.ts`, `battleHud.test.ts` | covered |
| FR-5 | P2.T1, P2.T2, P3.T2, R1 | `apps/client/src/battle-telemetry.test.ts`, `battleHud.test.ts` | covered |
| FR-6 | P3.T1, P3.T2 | `apps/client/src/battleHud.test.ts` | covered |
| FR-7 | P3.T1 | `apps/client/src/battleHud.test.ts`, `spar-bout__phone-portrait.png` | covered |
| NFR-1 | P1.T2, P1.T3 | `fight-telemetry.test.ts`, `gate:determinism` | covered |
| NFR-2 | P3.T2, P3.T3 | `apps/client/src/battle-timing.test.ts` | covered |
| NFR-3 | P1–P3 | `module-size.test.ts`, `css-size.test.ts` | covered |
| NFR-4 | P2.T2, P3.T1, R1 | `battle-telemetry.test.ts`, `battleHud.test.ts` | covered |
| AC-1 | P1.T3 | `fight-telemetry.test.ts` | covered |
| AC-2 | P1.T3 | `fight-telemetry.test.ts` | covered |
| AC-3 | P2.T3 | `battle-telemetry.test.ts` | covered |
| AC-4 | P2.T3 | `battle-telemetry.test.ts` | covered |
| AC-5 | P2.T3 | `battle-telemetry.test.ts` | covered |
| AC-6 | P3.T3 | `battleHud.test.ts` | covered |
| AC-7 | P3.T3 | `battleHud.test.ts`, `battle-telemetry.test.ts` | covered |
| AC-8 | P3.T3 | `verification/integrated.md` | covered |

## Findings

### Critical

- none

### High

- none

### Medium

- none (F1–F4 resolved in Phase R1; see `verification/phase-R1.md`)

### Low

- **F5 — Unused `ariaLabel` field in `formatPopup`** (`apps/client/src/battle-telemetry-parts.ts:132,188`). Left as formatter-only metadata for future non-hidden consumers.
- **F6 — Fixed world anchor heights (`y: 0.9` / `y: 1.35`) float high above shorter species** (`apps/client/src/battle-session.ts:288,313`). Out-of-scope polish follow-up.
- **F7 — Missing unit tests for `session.replay()` telemetry reset and legacy `onStep` fallback** (`apps/client/src/battleHud.test.ts`). Will be added alongside F3/F4 fixes.
- **F8 — Micro-bars omit `role="progressbar"`** (`apps/client/src/battleHud.ts:229-250`). Matches existing `.battle-hp-bar` convention; `"BROKEN"` tag remains visible text.

## Overrides

- none

## Plan compliance

All 3 phases are `verified` with checkpoints (`0c536c06`, `6614c59f`, `0116f5e3`) and evidence files (`phase-1.md`, `phase-2.md`, `phase-3.md`, `integrated.md`). Accepted deviations are documented accurately. Zero edits to `stream.ts`, `battle-timing.test.ts`, `staging.ts`, `dense-playback.ts`, `dense-runner.ts`, `battleUI.ts`, or `apps/client/src/audio/**`.

## Out of scope

- Pre-existing giant overlapping Ember Drake artifact visible in `.conductor/evidence/20261130-responsive-ui-regression/spar-bout__phone-portrait.png` (unrelated to this diff; none of our files touch fighter scale, `MM_TO_WORLD`, `staging.ts`, or `setRanchCreatureVisible`).
- `packages/sim/src/live/fight.ts` does not attach `FightTelemetry` (Live PvP falls back cleanly with hidden micro-bars).

## Debt

- none (`F1`–`F4` + `F7` fixed in Phase R1; `F5`, `F6`, `F8` noted as low/non-blocking nits).

## Doc sync

`updated` — `conductor/tech-stack.md` synced pre-review (`da278c56`); Phase R1 fixes (`F1`–`F4`, `F7`) match the documented contract without API or schema changes.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS WITH FINDINGS | 0 | 0 | 4 | 4 | 0 |
| 2 | PASS WITH FINDINGS | 0 | 0 | 0 | 3 | 5 |
