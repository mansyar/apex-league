# Phase 1 Verification — Companion Sim Telemetry Sidecar

- **Track:** `20261230-battle-readability-telemetry`
- **Phase:** 1 — Companion Sim Telemetry Sidecar
- **Date:** 2026-12-30
- **Branch:** `feat/20261230-battle-readability-telemetry`
- **Base Commit:** `a03f4e680ef68516f1a01c538d4fac3d7df3a8d6`
- **Head Commit:** `3a018822` (plus this evidence file commit)
- **Result:** `verified`

## Summary

Added a companion `WeakMap<BattleResult, FightTelemetry>` telemetry sidecar in
`packages/sim/src/battle/continuous/telemetry.ts`, wired it into
`resolveContinuous` alongside the existing `FightStream` recorder without
modifying `FightStream`, `STREAM_FIELDS` (stays `9`), `BattleResult`, or any
RNG draw, re-exported the public telemetry API through `packages/sim/src/battle/index.ts`
and `packages/sim/src/index.ts`, and added unit tests in
`packages/sim/src/battle/continuous/fight-telemetry.test.ts`.

## Commits

- `00a221f9` — `feat(sim): add companion FightTelemetry sidecar and hit metadata` (P1.T1)
- `eacfc7cc` — `feat(sim): record and re-export battle telemetry sidecar` (P1.T2)
- `3a018822` — `test(sim): add FightTelemetry sidecar and classification tests` (P1.T3)

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| setup | `bun install --frozen-lockfile` | 0 | Installed 83 packages in fresh worktree (`node_modules` was absent). |
| unit (TDD red) | `bun test packages/sim/src/battle/continuous/fight-telemetry.test.ts` | 1 | Failed as expected before `telemetry.ts` existed (`Cannot find module './telemetry'`). |
| unit (targeted) | `bun test packages/sim/src/battle/continuous/fight-telemetry.test.ts` | 0 | 10 pass, 0 fail, 6003 expect() calls (202 ms). |
| static (module cap) | `bun test packages/sim/src/module-size.test.ts` | 0 | 7 pass, 0 fail; all sim non-test modules `<= 16 KB`. |
| static (lint/format) | `bun run lint` | 0 | `biome check` across 1446 files: 0 errors, 25 pre-existing warnings. |
| static (typecheck) | `bun run check` | 0 | `bun check --no-script`: no type errors in 2,258 files across 6 projects (2.98 s). |
| unit (phase gate) | `bun run test:fast` | 0 | 5,894 pass, 2 skip, 0 fail, 926,829 expect() calls across 407 files (30.48 s). |
| determinism (trace) | `bun run trace --seed 7 --check` | 0 | All 5 invariants (`y-zero`, `hp-range`, `arena-bounds`, `integers`, `deterministic`) passed across 2066 frames × 2 sides, 213 events. |

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | `telemetryOf(result)` returns valid per-step poise/stamina matching fight step count and fighter `poiseMax`/`staminaMax`, while `STREAM_FIELDS === 9` and fight verdict/hash are unchanged. | `fight-telemetry.test.ts` verifies 5-field layout, `STREAM_FIELDS === 9`, pool bounds, `readTelemetryFrame` clamping & reuse, `BattleResult` JSON keys unchanged, and identical baseline `FightStream` hashes (`seed 7: 7b146c24`, `seed 11: 25e946c4`, `seed 42: 9af89da3`). | pass |
| AC-2 | Effectiveness tier, rear-counter, and guard-break metadata are captured accurately when those mechanics trigger. | `fight-telemetry.test.ts` verifies `super`/`resist`/`neutral` and secondary-affinity cancel (`fire` vs `plant` + `water` affinity), `rearCounter === (position === "rear" && counter)`, move label fallback, shot hit-only filtering, and single `poiseBreak` attribution to the finishing blow on a `0 -> >0` transition. | pass |

## Module Sizes

| File | Bytes | Cap |
| --- | --- | --- |
| `packages/sim/src/battle/continuous/telemetry.ts` | 9,039 | 16,384 |
| `packages/sim/src/battle/continuous/resolve.ts` | 11,540 | 16,384 |
| `packages/sim/src/battle/index.ts` | 2,236 | 16,384 |
| `packages/sim/src/index.ts` | 7,355 | 16,384 |

## Evidence Paths

- `conductor/tracks/20261230-battle-readability-telemetry/verification/phase-1.md`
- `packages/sim/src/battle/continuous/telemetry.ts`
- `packages/sim/src/battle/continuous/fight-telemetry.test.ts`

## Deviations

- `packages/sim/src/battle/continuous/fight-telemetry.test.ts`: Used instead of `packages/sim/src/battle/continuous/telemetry.test.ts` because `telemetry.test.ts` already exists as the 42-fight pacing telemetry gate (and is ignored by `test:fast`).
- `packages/sim/src/battle/index.ts`: Used instead of `packages/sim/src/battle/continuous/index.ts` because no `continuous/index.ts` barrel exists; continuous battle exports go through `packages/sim/src/battle/index.ts` and `packages/sim/src/index.ts`.

## Notes

- `packages/sim/src/battle/continuous/telemetry.test.ts`, `stream.ts`, `strike.ts`, `projectile.ts`, `advance.ts`, `step.ts`, `report.ts`, `BattleResult`, and RNG draws were not modified.
- `packages/sim/src/live/fight.ts` also calls `rememberStream` but was outside Phase 1 `Touches` and left untouched.
- Pre-phase and post-phase `FightStream` hashes matched identically:
  - seed 7: `winner: "Ember"`, `reason: "ko"`, `events: 61`, `steps: 424`, `streamHash: "7b146c24"`
  - seed 11: `winner: "Ember"`, `reason: "ko"`, `events: 46`, `steps: 315`, `streamHash: "25e946c4"`
  - seed 42: `winner: "Ember"`, `reason: "ko"`, `events: 44`, `steps: 303`, `streamHash: "9af89da3"`
- No visual layer applies to Phase 1 (headless sim only).

## Primary verification

- **Checkpoint:** `0c536c06`
- **Result:** `verified`
- **Accepted deviations:**
  - `packages/sim/src/battle/continuous/fight-telemetry.test.ts` used instead of `telemetry.test.ts` (existing 42-fight pacing telemetry gate).
  - `packages/sim/src/battle/index.ts` used instead of `continuous/index.ts` (no barrel exists in `continuous/`).
- **Commands executed by primary:**
  - `bun run check` — exit 0 (0 type errors across 2,258 files).
  - `bun test --parallel --timeout 120000` — 6,335 pass, 2 skip, 1 CPU-contention timeout (`packages/sim/src/cup/gatekeeper-reach.test.ts`).
  - `bun test gatekeeper-reach.test.ts --timeout 120000` — exit 0 (10 pass, 0 fail, 12.69 s).
  - `bun run lint` (`biome check`) — exit 0 (0 errors, pre-existing warnings only).
  - `bun run gate:determinism` — exit 0 (all creature GLBs and 5 prop digests byte-identical).
  - `bun run build` — exit 0 (built in 666 ms).
  - Working tree clean, zero state/secret violations, `STREAM_FIELDS === 9` preserved.
