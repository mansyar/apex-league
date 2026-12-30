# Phase R1 Verification — Review Fixes (Round 1)

- **Track:** `20261230-webaudio-mixer-soundscape`
- **Phase:** `R1 — Review Fixes (Round 1)`
- **Branch:** `t3/implement-20261230-webaudio-mixer`
- **Base:** `b584f7f0ec72f94fef651f2e14ca573b8387594d`
- **Head:** `cc913afa`
- **Covers:** `F1`, `F2`, `F3`, `F4`, `F7`
- **Out of scope (untouched):** `F5`, `F6` (`apps/client/src/app/**`, `main.ts`)

## Tasks & Fixes

| Task | Finding | Files | Summary |
| --- | --- | --- | --- |
| R1.T1 | F1 | `synth-beds.ts`, `synth-beds.test.ts` | Added optional `onEnded?: (node: SchedSource) => void` to `BedBarOptions`, `BarEnv`, and `wireCleanup`; invoked `onEnded?.(src)` inside `src.onended`; passed `onEnded: (node) => this.active.delete(node)` from `BedScheduler.tick()`; added `BedScheduler.getActiveCount()`; added unit test confirming active count drains from scheduled voice count to `0` on `onended`. |
| R1.T2 | F2 | `musicBeds.ts`, `musicBeds.test.ts` | Updated `MusicBeds.resume()` and `MusicBeds.setVolume()` to call `crossfadeTo(this.current, null)` when `!active \|\| active.stopTimer !== null`, cancelling pending fade-out teardown and ramping `musicGain`/`ambGain` back to `1`. Added tests for `setVolume(0)` → `setVolume(0.5)` mid-fade (verifying timer cancellation, ramp targets back to `1`, and slot survival on flush) and `setVolume(0)` → `resume()` while volume remains `0` before raising volume. |
| R1.T3 | F3 | `mixer.ts`, `mixer.test.ts` | Added `private needsResume(): boolean` checking `this.ctx?.state === "suspended" \|\| this.ctx?.state === "interrupted"` and used it in `unlock()` and `setPaused(false)`. Trimmed top docblock slightly so `mixer.ts` stays strictly under 16 KB (`16,271 B`). Added test verifying `"interrupted"` triggers `resume()` on both `unlock()` and `setPaused(false)`. |
| R1.T4 | F4, F7 | `cueUrls.ts`, `cueUrls.test.ts`, `cues.ts`, `careCues.ts`, `player.ts` | Removed dead `cueUrl` `.ogg` map from `cueUrls.ts` (zero callers across `apps/` and `packages/`), kept `AnyCueId` and `CUE_IDS`, updated JSDoc across `cueUrls.ts`, `cues.ts`, `careCues.ts`, and `player.ts` for procedural Web Audio synthesis, and added a static audit in `cueUrls.test.ts` verifying zero `.ogg` string literals remain in non-test `.ts` modules under `apps/client/src/audio/`. |

## Module Byte Sizes (Non-Test Touched Files)

| File | Bytes | Limit |
| --- | --- | --- |
| `apps/client/src/audio/mixer.ts` | `16,271` | `<= 16,384` |
| `apps/client/src/audio/synth-beds.ts` | `15,614` | `<= 16,384` |
| `apps/client/src/audio/musicBeds.ts` | `10,084` | `<= 16,384` |
| `apps/client/src/audio/cues.ts` | `5,653` | `<= 16,384` |
| `apps/client/src/audio/player.ts` | `4,247` | `<= 16,384` |
| `apps/client/src/audio/careCues.ts` | `3,000` | `<= 16,384` |
| `apps/client/src/audio/cueUrls.ts` | `1,160` | `<= 16,384` |

## Verification

Command: `bun run check && bun run test:fast && bun run lint && bun run build` (plus targeted `bunx biome check --write` on touched files)

| Layer | Result | Evidence |
| --- | --- | --- |
| Format | pass | `bunx biome check --write` on 11 touched files (final check on `mixer.test.ts`: 1 file checked, 1 fixed) |
| Typecheck (`bun run check`) | pass | `No type errors in 2,267 files across 6 projects [1188.76ms]` |
| Tests (`bun run test:fast`) | pass | `5924 pass, 0 fail` (`Ran 5926 tests across 409 files. [18.88s]`) |
| Lint (`bun run lint`) | pass | `Checked 1453 files in 1661ms. Found 25 warnings.` (0 errors) |
| Build (`bun run build`) | pass | `@apex/client build: built in 566ms` |

## Result

- **Status:** `verified`
- **Commit:** `cc913afa` (`fix(audio): resolve round 1 review findings (F1, F2, F3, F4, F7)`)
- **Deviations:** none
- **Note:** `verification/phase-R1.md` is left untracked for the primary Conductor agent to commit alongside `plan.md` / `metadata.json`.

## Primary verification

- **Checkpoint:** `cc913afa`
- **Command:** `bun run check && bun run test:fast && bun run lint && bun run gate:determinism && bun run build`
- **Exit code:** `0`
- **Result:** `pass` — `bun check --no-script` (0 errors across 2,267 files, `1148.41ms`), `bun run test:fast`, `bun run lint` (0 errors), `bun run gate:determinism` (90 GLBs + 5 props byte-identical), and `@apex/client` Vite build (`551ms`).

