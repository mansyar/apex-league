## Summary

Replaces legacy `HTMLAudioElement.cloneNode` SFX playback, permanent `100 ms` `setInterval` fade polling, and 32 mismatched CC0 `.ogg` audio files with a zero-dependency, offline Web Audio API synthesis engine. Introduces one shared `WebAudioMixer` (`music`, `ambience`, `sfx`, and `duck` buses feeding a master `DynamicsCompressorNode` limiter), cohesive `D-major` elemental SFX families for all 6 elements, combat/whiff/crowd cues, emotional milestone stingers, and seamlessly looped procedural beds for `ranch`, `arena`, and `cup` (with calm reduced-motion mixes).

## Track

- **ID:** `20261230-webaudio-mixer-soundscape`
- **Type:** `feature`
- **Spec:** [`conductor/archive/20261230-webaudio-mixer-soundscape/spec.md`](conductor/archive/20261230-webaudio-mixer-soundscape/spec.md)
- **Plan:** [`conductor/archive/20261230-webaudio-mixer-soundscape/plan.md`](conductor/archive/20261230-webaudio-mixer-soundscape/plan.md)
- **Review:** [`conductor/archive/20261230-webaudio-mixer-soundscape/review.md`](conductor/archive/20261230-webaudio-mixer-soundscape/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Web Audio API Mixer Core & Lifecycle | Injectable `AudioContext` graph, limiter, sample-accurate gain ramps, ducking, pause/resume, deterministic variation & voice-cap gating | verified | `1b6f43ff` | `mixer.ts` (`16,271 B` after R1), `variation.ts` (`6,444 B`), `mixer.test.ts` |
| 2: Cohesive Elemental SFX Families & Milestone Stingers | Pure synth recipes for all 6 elements, combat/whiff/crowd/care/UI cues, `D-major` motif stingers, and `playCue.ts` migration | verified | `d16cc0f3` | `synth-elements.ts`, `synth-stingers.ts`, `synth-sfx.ts`, `playCue.ts`, `synth-sfx.test.ts` |
| 3: Procedural Musical Beds, Asset Cleanup & Credits Truth | Lookahead-scheduled `ranch`/`arena`/`cup` beds (+ calm), `musicBeds.ts` migration, delete 32 `.ogg` files, update `CREDITS.md` | verified | `a7a1466d` | Zero `.ogg` binaries in `dist/audio/`; legacy `app/audio.test.ts` stub updated to fake `AudioContext` |
| R1: Review Fixes | Resolve Round 1 findings `F1`, `F2`, `F3`, `F4`, and `F7` | verified | `cc913afa` | Node-set cleanup on `onended`, mid-fade `setVolume`/`resume` cancel, `"interrupted"` resume, removed dead `cueUrl` map + `.ogg` literal audit, refreshed JSDoc |

## Requirements

- [x] `FR-1` — Injectable `WebAudioMixer` with `music`, `sfx`, `ambience`, `duck` buses and master limiter (test: `apps/client/src/audio/mixer.test.ts`)
- [x] `FR-2` — Sample-accurate `AudioParam` crossfades with zero `setInterval` fade polling (test: `apps/client/src/audio/musicBeds.test.ts`, `synth-beds.test.ts`)
- [x] `FR-3` — Hidden-tab `suspend()`/`resume()` (including `"interrupted"` state), smooth mute/volume ramps, mid-fade recovery (test: `mixer.test.ts`, `musicBeds.test.ts`, `apps/client/src/app/audio.test.ts`)
- [x] `FR-4` — Deterministic bounded pitch/gain micro-variation and voice-cap gating (test: `variation.ts`, `mixer.test.ts`, `synth-sfx.test.ts`)
- [x] `FR-5` — Distinct synth recipes for all 6 elements, combat/whiff/crowd/care/UI cues, and `D-major` milestone stingers + calm variants (test: `synth-sfx.test.ts`)
- [x] `FR-6` — Cohesive procedural `ranch` (86 BPM), `arena` (124 BPM), and `cup` (132 BPM) beds sharing `MOTIF_KEY = "D-major"` (test: `synth-beds.test.ts`, `beds.test.ts`)
- [x] `FR-7` — Backwards-compatible public exports with silent fallback on missing/throwing `AudioContext`; zero production caller edits outside `apps/client/src/audio/**`
- [x] `FR-8` — Retired all 32 `.ogg` files, removed dead `cueUrl` map, updated `CREDITS.md` (test: `cueUrls.test.ts`, `synth-beds.test.ts`)
- [x] `NFR-1`–`NFR-4` — Zero new dependencies, offline, all 14 non-test modules `<= 16 KB` (`mixer.ts` = `16,271 B`), finite envelopes + `onended` cleanup, fake-`AudioContext` tests
- [x] `AC-1`–`AC-8` — All verified (see `conductor/archive/20261230-webaudio-mixer-soundscape/verification/integrated.md`)

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| typecheck | `bun run check` | pass | `0` errors across `2,267` files (`1.15s`) |
| unit | `bun run test:fast` | pass | `5,924` pass, `0` fail across `409` files (`18.88s`) |
| lint | `bun run lint` | pass | `0` errors (`25` pre-existing warnings in untouched files) |
| determinism | `bun run gate:determinism` | pass | All `90` creature GLBs + `5` props byte-identical |
| build | `bun run build` | pass | `@apex/client` built in `551ms`; `dist/audio/` contains only `CREDITS.md` |

## Review

- **Verdict:** `PASS`
- **Rounds:** 2 (Round 1 `BLOCK` → Phase R1 → Round 2 `PASS`)
- **Fixed:** 5 findings (`F1` High, `F2`/`F3`/`F4` Medium, `F7` Low)
- **Accepted/deferred:** 2 out-of-scope Low findings (`F5` immediate `beds.syncDuck()` call in `app/audio.ts`; `F6` wiring `setReducedMotion`, `step.element`, and whiff cues in `app/audio.ts` / `main.ts`)

## Deviations and risks

- **Test-only edit outside `apps/client/src/audio/**`:** `apps/client/src/app/audio.test.ts` updated from legacy `FakeAudio` (`HTMLAudioElement`) stub to fake `AudioContext` via `setSharedMixer` (zero edits to `apps/client/src/app/audio.ts` or any other production caller).
- **Host contention note:** During Phase 3 verification, an initial parallel `bun run verify` timed out inside untouched `packages/voxel/src/proportion.test.ts` (`256s` vs `240s`) due to sibling worktrees running voxel suites concurrently; Phases 1 and 2 passed full `bun run verify` and zero files under `packages/voxel/` or `packages/sim/` changed. CI runs the uncontended full `bun run verify` gate on the PR branch.

## Follow-ups

- Wire `audio.beds.setReducedMotion(...)` in `main.ts`, immediate `beds.syncDuck()` after `duck.duck(...)` in `apps/client/src/app/audio.ts`, and `step.element` / whiff dispatch in `apps/client/src/app/audio.ts` (`F5`, `F6` from `review.md`).

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>
```

No save-schema changes, migrations, feature flags, or server changes.
