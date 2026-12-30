# Integrated Verification — 20261230-dense-battle-hitstop-camera

- **Track:** `20261230-dense-battle-hitstop-camera`
- **Branch:** `feat/20261230-dense-battle-hitstop-camera`
- **Base commit:** `fa3d3e5cbb0a67e44787e6b93f67c6d66f63ac05`
- **Code head commit:** `eefc35a7` (Phase 1 `60da6853`, Phase 2 `4ec51991`, barrel test fix `c431f99e`, Phase R1 `eefc35a7`)
- **Date:** 2026-12-30
- **Result:** `pass`

## Verification Layers

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| static (typecheck) | `bun run check` | 0 | No type errors in 2,232 files across 6 projects (1.83s) |
| static (lint/format) | `bun run lint` | 0 | Biome checked 1,436 files in 2s; 0 errors, 25 pre-existing warnings |
| static (build) | `bun run build` | 0 | `@apex/client` Vite production build succeeded in 975ms |
| unit (fast lane) | `bun run test:fast` | 1 → fixed (`c431f99e`) | 5,830 pass, 2 skip, 1 fail (`apps/client/src/scene-logic.test.ts` missing pinned export `safeSpectatorKoZoom`) |
| unit (barrel fix) | `bun test apps/client/src/scene-logic.test.ts` | 0 | 1 pass, 0 fail after adding `safeSpectatorKoZoom` to `EXPECTED_EXPORTS` (`c431f99e`) |
| unit (slow/heavy suites) | Reused from Phase 1/2 primary verification (zero sim/voxel edits after Phase 1/2) | 0 | `stage.test.ts` 11/11 pass (95.31s), `falcon.test.ts` 24/24 pass (30.77s), `proportion.test.ts` pass (213.88s), `gatekeeper-reach.test.ts` 10/10 pass |
| determinism | `bun run gate:determinism` (reused from Phase 2 primary verification at `4ec51991`; zero voxel edits since) | 0 | All committed seed-42 creature GLBs and 5 prop digests match byte-identically |
| visual | `spar-arena` Playwright UI regression (reused from Phase 2 `verification/phase-2.md`) | 0 | `desktop`, `phone-portrait`, `phone-landscape` all pass (73 a11y pairs, 0 violations); bout screenshots inspected and confirm zero fighter cropping |

## Integrated Fix Recorded

Integrated verification caught one real cross-file regression missed by targeted Phase 2 tests:

- `apps/client/src/scene-logic/framing.ts` exported `safeSpectatorKoZoom`, which is re-exported by the `scene-logic.ts` barrel and asserted against `EXPECTED_EXPORTS` in `apps/client/src/scene-logic.test.ts`.
- Fixed in `c431f99e` (`fix(camera): include safeSpectatorKoZoom in scene-logic barrel test`).

## Scope & NFR Check

- Track diff volume (excluding `conductor/`): `19 files changed, 943 insertions(+), 44 deletions(-)`.
- NFR-1 (16 KB client module-size cap): passed via `apps/client/src/module-size.test.ts` inside `bun run test:fast` (`rig.ts`: 16,102 B, `framing.ts`: 15,833 B, `staging.ts`: 14,917 B).
- NFR-2 (parallel-track isolation): zero edits to `apps/client/src/audio/**`, `apps/client/src/app/runtime.ts`, `apps/client/src/starter.*`, `apps/client/src/main.ts`, or `packages/sim/src/state.ts`.
- Default `arenaCamera` remains `"spectator"`.
- Zero per-frame allocations added in `dense-runner.ts`, `dense-playback.ts`, `camera/rig.ts`, or `scene-logic/framing.ts`.

## Visual Evidence

Under `.conductor/evidence/20261130-responsive-ui-regression/` (gitignored):

- `spar-bout__desktop.png`
- `spar-bout__phone-portrait.png`
- `spar-bout__phone-landscape.png`
- `report.json`, `a11y.json`
