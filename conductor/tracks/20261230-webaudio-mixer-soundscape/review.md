# Review: Replace mismatched SFX and music with a Web Audio API mixer, cohesive elemental sound families, ambient beds, and milestone stingers

- **Track:** `20261230-webaudio-mixer-soundscape`
- **Type:** `feature`
- **Branch:** `t3/implement-20261230-webaudio-mixer`
- **Range:** `fb36d69719ec32467495fe6072e266be986bcfa9..ca385081`
- **Date:** `2026-12-30`
- **Verdict:** `PASS`

## Summary

Round 2 delta re-review on `cc913afa` returned **`PASS`** under `review.strict: true`. All actionable Round 1 findings (`F1` High, `F2`/`F3`/`F4` Medium, `F7` Low) are resolved with targeted regression tests and zero new findings or regressions. `F5` and `F6` touch out-of-scope `apps/client/src/app/**` / `main.ts` and remain deferred as follow-up work. All audio modules remain strictly within the `16 KB` cap (`mixer.ts` = `16,271 B`), zero `.ogg` binaries or literals remain, and all checks pass (`check`, `test:fast`, `lint`, `gate:determinism`, `build`).

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| typecheck | `bun run check` | pass | Reused from `verification/integrated.md` (`a7a1466d`): 0 errors across 2,267 files |
| test | `bun run test:fast` | pass | Reused from `verification/integrated.md` (`a7a1466d`): 409 non-fuzz suites, 99/99 audio, 8/8 `app/audio.test.ts` |
| lint | `bun run lint` | pass | Reused from `verification/integrated.md` (`a7a1466d`): 0 errors |
| determinism | `bun run gate:determinism` | pass | Reused from `verification/integrated.md` (`a7a1466d`): 90 GLBs + 5 props byte-identical |
| build | `bun run build` | pass | Reused from `verification/integrated.md` (`a7a1466d`): `dist/audio/` contains only `CREDITS.md` |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1 | `mixer.test.ts` | covered |
| FR-2 | P1.T1, P3.T2 | `mixer.test.ts`, `musicBeds.test.ts` | covered (fix `F2`) |
| FR-3 | P1.T1, P3.T2, R1.T2, R1.T3 | `mixer.test.ts`, `musicBeds.test.ts`, `app/audio.test.ts` | covered |
| FR-4 | P1.T2 | `mixer.test.ts`, `synth-sfx.test.ts` | covered |
| FR-5 | P2.T1–P2.T3 | `synth-sfx.test.ts` | partial (live caller wiring deferred per `F6`) |
| FR-6 | P3.T1, P3.T2, R1.T1 | `synth-beds.test.ts`, `beds.test.ts` | covered (`setReducedMotion` caller wiring deferred per `F6`) |
| FR-7 | P1–P3 | `app/audio.test.ts`, `musicBeds.test.ts` | covered |
| FR-8 | P3.T3, R1.T4 | `cueUrls.test.ts`, `CREDITS.md` | covered |
| NFR-1 | P1–P3 | `package.json`, `bun run build` | covered |
| NFR-2 | P1–P3 | `module-size.test.ts` | covered (`mixer.ts` at 16,323 B / 16,384 B) |
| NFR-3 | P1–P3, R1.T1 | `synth-sfx.test.ts`, `synth-beds.test.ts` | covered |
| NFR-4 | P1–P3 | `mixer.test.ts`, `synth-sfx.test.ts`, `synth-beds.test.ts` | covered |
| AC-1 | P1–P3 | `synth-beds.test.ts` | covered |
| AC-2 | P1.T3, P3.T2 | `mixer.test.ts`, `musicBeds.test.ts`, `duck.test.ts` | covered |
| AC-3 | P1.T3, P3.T2 | `mixer.test.ts`, `musicBeds.test.ts`, `app/audio.test.ts` | covered (strengthen with `F3`) |
| AC-4 | P1.T2, P1.T3 | `mixer.test.ts`, `synth-sfx.test.ts` | covered |
| AC-5 | P2.T1–P2.T3 | `synth-sfx.test.ts` | covered |
| AC-6 | P3.T1 | `synth-beds.test.ts`, `beds.test.ts` | covered |
| AC-7 | P1–P3 | `app/audio.test.ts`, `bun run check`, `bun run build` | covered |
| AC-8 | P3.T3, R1.T4 | `cueUrls.test.ts`, `module-size.test.ts`, `CREDITS.md` | covered |

## Findings

### Critical

- <none>

### High

- **F1 — `BedScheduler.active` retains completed audio source nodes forever** *(resolved in `cc913afa`)*
  - **File:** `apps/client/src/audio/synth-beds.ts:138-151,552,631`
  - **What:** `BedScheduler.active` adds every scheduled oscillator/buffer source via `onNode`, but `wireCleanup`'s `src.onended` never removes `src` from `this.active`. Only `stop()` calls `this.active.clear()`.
  - **Why:** Over prolonged ranch/arena/cup sessions (~13–20 voices/bar, ~22–33 bars/min), thousands of completed nodes stay strongly referenced until scene change, mute, or pause.
  - **Fix:** Add optional `onEnded?: (n: SchedSource) => void` to `wireCleanup` / `BedBarOptions` / `BarEnv`, invoke `onEnded?.(src)` inside `src.onended`, and pass `onEnded: (node) => this.active.delete(node)` from `BedScheduler.tick()`. Add `getActiveCount(): number` if useful for tests.
  - **Requirement:** `NFR-3`, `FR-6`
  - **Test gap:** Assert `BedScheduler`'s active count shrinks to `0` when all scheduled voices invoke `onended`.

### Medium

- **F2 — Raising volume back above `0` (or `resume()`) within `1.2 s` of `setVolume(0)` leaves the bed permanently silent** *(resolved in `cc913afa`)*
  - **File:** `apps/client/src/audio/musicBeds.ts:192,213`
  - **What:** `setVolume(0)` calls `fadeOutSlot(active)` scheduling `active.stopTimer` (`teardownSlot`) in `1200 ms`. When `setVolume(next)` or `resume()` runs before that timer fires, `!this.slots.has(this.current)` is `false`, so `crossfadeTo` is skipped, `stopTimer` is never cancelled, gains ramp to `0`, and `teardownSlot` deletes the slot.
  - **Why:** Users adjusting the music slider from `0` back up quickly lose music until the next scene change.
  - **Fix:** Check `const active = this.slots.get(this.current); if (!active || active.stopTimer !== null) this.crossfadeTo(this.current, null)` in both `resume()` and `setVolume()`.
  - **Requirement:** `FR-2`, `FR-3`
  - **Test gap:** Add test covering `setVolume(0)` → `setVolume(0.5)` within `DEFAULT_FADE_SEC` while unpaused (and confirming the bed stays active and ramps back to `1`).

- **F3 — `WebAudioMixer.unlock()` and `setPaused(false)` ignore `"interrupted"` context state** *(resolved in `cc913afa`)*
  - **File:** `apps/client/src/audio/mixer.ts:346,355`
  - **What:** Both checks test `this.ctx.state === "suspended"`, ignoring `"interrupted"`.
  - **Why:** iOS Safari transitions `AudioContext.state` to `"interrupted"` during backgrounding or phone calls; returning to foreground would never call `resume()`.
  - **Fix:** Add a concise `private needsResume()` helper checking `"suspended" || "interrupted"` and use it in both `unlock()` and `setPaused(false)`. Keep `mixer.ts <= 16,384 B` (currently `16,323 B`).
  - **Requirement:** `FR-3`, `AC-3`, `NFR-2`
  - **Test gap:** Add fake-`AudioContext` test asserting `"interrupted"` resumes cleanly on both `unlock()` and `setPaused(false)`.

- **F4 — Dead `cueUrl` export retains deleted `.ogg` paths** *(resolved in `cc913afa`)*
  - **File:** `apps/client/src/audio/cueUrls.ts:1-6,46-74`
  - **What:** `cueUrl` still maps all 26 cues to deleted `/audio/sfx/*.ogg` and `/audio/jingles/*.ogg` files, and JSDoc claims every entry points at a bundled CC0 file.
  - **Why:** Contradicts `FR-8`/`AC-8` cleanup; zero runtime callers import `cueUrl`.
  - **Fix:** Remove the obsolete `cueUrl` export (keeping `AnyCueId` and `CUE_IDS`), update JSDoc in `cueUrls.ts`, and add a static check in `cueUrls.test.ts` verifying no non-test `.ts` module under `apps/client/src/audio/` contains `.ogg` string literals.
  - **Requirement:** `FR-8`, `AC-8`
  - **Test gap:** Static audit for `.ogg` string literals across `apps/client/src/audio/` non-test `.ts` files.

### Low

- **F5 — Duck attack lag up to `120 ms` + `80 ms` ramp** *(out of scope — `apps/client/src/app/audio.ts`)*
  - **File:** `apps/client/src/audio/musicBeds.ts:84-105`, caller `apps/client/src/app/audio.ts:44`
  - **What:** `app/audio.ts` calls `duck.duck(Date.now())` without calling `beds.syncDuck()`, so detection waits up to one `120 ms` scheduler tick.
  - **Requirement:** `FR-2`, `AC-2`
  - **Fix:** Defer to follow-up caller-wiring track (`app/audio.ts`).

- **F6 — `setReducedMotion`, non-fire `step.element`, and whiff cues not yet wired from `app/` / `main.ts`** *(out of scope — `spec.md` excludes `app/**` and `main.ts`)*
  - **File:** `apps/client/src/audio/musicBeds.ts:70-76`, `apps/client/src/audio/cues.ts:59,74`
  - **What:** All synthesis recipes and APIs exist and are unit-tested; caller propagation belongs to a follow-up wiring track.
  - **Requirement:** `FR-5`, `FR-6`

- **F7 — Stale JSDoc comments reference retired `.ogg` files and `Audio` elements** *(resolved in `cc913afa`)*
  - **File:** `apps/client/src/audio/cues.ts:13-16,59,94`, `apps/client/src/audio/careCues.ts:10-16`, `apps/client/src/audio/player.ts:11`
  - **What:** Comments still describe bundled `public/audio/sfx` `.ogg` files, `Audio` elements, and missing whoosh assets.
  - **Fix:** Update JSDoc comments to describe procedural Web Audio synthesis. (Include in Phase R1.)
  - **Requirement:** `FR-8`

## Overrides

- <none>

## Plan compliance

All 3 phases are verified with checkpoints (`1b6f43ff`, `d16cc0f3`, `a7a1466d`) and evidence files. One documented test-only deviation outside `Touches` (`apps/client/src/app/audio.test.ts` updated from legacy `FakeAudio` to fake `AudioContext` via `setSharedMixer`). Zero production caller edits outside `apps/client/src/audio/**`.

## Out of scope

- `F5` (immediate `beds.syncDuck()` call in `apps/client/src/app/audio.ts`)
- `F6` (wiring `audio.beds.setReducedMotion(...)` in `main.ts` and `step.element` / whiff dispatch in `apps/client/src/app/audio.ts`)

## Debt

- `F5` and `F6` are deferred out-of-scope follow-ups for wiring the new Web Audio APIs into `apps/client/src/app/audio.ts` and `main.ts`.

## Doc sync

`none` — `conductor/tech-stack.md` updated in `ca385081` already matches the final `cc913afa` architecture and contracts.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | BLOCK | 0 | 1 | 3 | 3 | 0 |
| 2 | PASS | 0 | 0 | 0 | 0 | 5 |
