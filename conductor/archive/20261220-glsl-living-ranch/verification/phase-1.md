# Phase 1 verification — Shared Atmosphere Foundation and Custom Sky

- **Track:** `20261220-glsl-living-ranch` — Elevate the ranch with a GLSL sky, moss ground detail, instanced grass wind, and pollen motes
- **Phase:** 1 — Shared Atmosphere Foundation and Custom Sky
- **Date:** 2026-12-20
- **Branch:** `feat/20261220-glsl-living-ranch`
- **Base commit:** `53843293179587dc6e8dfe376810064e02afd221`
- **Head commits:**
  - `dbe2e423` test(atmosphere): add evidence probe and pre-change baseline (P1.T1)
  - `465348e3` feat(atmosphere): shared palette, shader utilities, and time controller (P1.T2)
  - `89dab7b1` feat(atmosphere): bold custom ranch sky shader with seamless horizon (P1.T3)
  - final wiring commit (P1.T4, this commit)
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
|---|---|---|---|
| Unit (atmosphere) | `bun test apps/client/src/atmosphere/` | 0 | 25 pass, 0 fail (4 files) |
| Fast suite | `bun run test:fast` | 0 | 5039 pass, 2 skip, 0 fail across 340 files |
| UI smoke | `bun run test:ui:smoke` | 0 | 3/3 cells pass (`starter-ranch/desktop`, `spar-arena/phone-portrait`, `ranch-accordion/phone-portrait`), a11y 3 cells / 138 pairs |
| Build (pre/post evidence) | `bun run --filter @apex/client build` | 0 | Production build succeeds before baseline capture and after wiring |

## Acceptance

| ID | Requirement | Evidence | Status |
|---|---|---|---|
| AC-1 | Bold custom ranch sky with a seamless ground→sky horizon | Post-change screenshots `.conductor/evidence/phase-1/after/ranch-desktop.png` + `ranch-phone.png`: indigo/violet/rose band over ember horizon, no visible ground-edge seam. Palette test asserts horizon stop `=== RANCH_SKY (0xd98c4a)`; `scene.fog` remains `THREE.Fog(RANCH_SKY, 16, 30)` unchanged. | pass |
| AC-7 | Atmosphere evidence probe exists and a pre-change baseline was captured before sky edits | `scripts/ui-regression/atmosphere-evidence.ts` (+ `.test.ts`, 6 tests) committed in `dbe2e423` *before* any sky edit; baseline artifacts under `.conductor/evidence/phase-1/baseline/` (desktop 1280×800 + phone 393×852 PNGs, `frame-times.json`, 150-frame rAF samples, WebGL present, 0 console errors). | pass |
| FR-1 | Sky shader: indigo zenith → violet/rose → ember horizon, sun disc + halo toward sun direction, two drifting fbm cloud layers, dither | `apps/client/src/atmosphere/sky.ts`: BackSide sphere r=40 named `ranch-sky`; sun uniforms from normalized `(4,6,2)` matching the rig sun; two `atmosphereFbm` layers drift with `uTime`; IGN dither; `sky.test.ts` asserts uniforms/determinism. | pass |
| FR-2 | Horizon haze settles exactly into the fog color at y≈0; fog range kept | Shader mixes to `uHorizon` with factor 1 at `dir.y = 0`; `uHorizon` displays exactly `0xd98c4a` (tested to 4-decimal byte precision). Fog construction untouched `(16, 30)` — no seam visible in after-screenshots, so no range change was justified. | pass |
| FR-8 | Shared atmosphere layer: palette, shader utils, controller | `apps/client/src/atmosphere/{palette,shader-utils,controller,sky}.ts`; controller created in `scene.ts`, driven per-tick from `scene/frame.ts` (also in arena mode, sky hidden, so returning never jumps); `setRanchBlend` drives `atmosphere.setBlend`. | pass |
| FR-9 | Reduced motion freezes sky time bit-identically; toggling is jump-free | `controller.test.ts`: freeze leaves accumulated time `Object.is`-equal across updates; resume adds only the next dt; negative/non-finite dt clamp to no-op. Frame loop passes clamped dt (resume-frame dt=0 preserved) + live `reducedMotion()`. | pass |
| FR-10 | Headless co-located atmosphere tests | `controller.test.ts`, `palette.test.ts`, `shader-utils.test.ts`, `sky.test.ts` under `apps/client/src/atmosphere/` run under `bun run test:fast` with no WebGL context (THREE objects only). 12 KB module cap holds (largest new module `sky.ts` ≈ 4.5 KB; module-size guard green in test:fast). | pass |
| FR-11 | Evidence probe: WebGL presence, ≥120-frame rAF sampler (mean/p50/p95/max), screenshots | Probe reuses the existing harness (`startBuildServer`, `launchChromium`, mature-ranch fixture); pure `summarizeFrameTimes` unit-tested (nearest-rank percentiles, empty/single/non-mutation cases). Baseline captured pre-change, after-capture post-change. | pass |

## Evidence artifacts

- `.conductor/evidence/phase-1/baseline/ranch-desktop.png` (1280×800, pre-change)
- `.conductor/evidence/phase-1/baseline/ranch-phone.png` (393×852, pre-change)
- `.conductor/evidence/phase-1/baseline/frame-times.json` — desktop mean 31.22 ms / p50 33.30 / p95 33.40 / max 33.50; phone mean 16.67 / p50 16.70 / p95 16.70 / max 16.80 (150 frames each, SwiftShader software raster)
- `.conductor/evidence/phase-1/after/ranch-desktop.png`, `ranch-phone.png`, `frame-times.json` — post-change (desktop mean 45.22 ms / p50 50.00 / p95 50.10 / max 50.10; phone mean 18.55 / p50 16.70 / p95 33.30 / max 49.90; WebGL present, 0 console errors in both cells)

## Deviations

- `apps/client/src/scene/frame.ts` — the new `SceneFrameHost.atmosphere` / `.sky` fields are optional (guarded in the tick) so lightweight frame hosts and existing mocks keep compiling unchanged; `scene.ts` always passes both. Smallest extension of the host contract, behavior identical for the real scene.
- `apps/client/src/atmosphere/palette.ts` — sky uniforms carry display-space (sRGB-encoded) components via `skyColor()`. The old inline shader wrote linear values raw, which displayed darker than the fogged rim and left a visible seam; fog itself converts linear→sRGB on output. Encoding the horizon in display space makes the dome rim display *exactly* `RANCH_SKY`, preserving the seam contract numerically (`ATMOSPHERE_HORIZON === RANCH_SKY`) and on screen. No arena consumer of `RANCH_SKY` (`arena.ts`) was touched.

## Notes

- RANCH_SKY consumers grepped first: `scene-setup.ts` (fog, kept), `environment.ts` (definition, kept), `arena.ts` (ranch-side fog blend, untouched).
- Headless frame times are SwiftShader software-raster numbers (no GPU); the desktop increase vs baseline reflects CPU fbm cost in software rendering and is not representative of hardware WebGL. Both cells: WebGL available, 0 console errors.
- The unused `SKY_TOP` constant was removed from `scene-setup.ts` when its inline shader moved into `atmosphere/sky.ts`; the fog line and `NoToneMapping` are unchanged.
- A fresh-worktree `bun install` was required before building (no `node_modules`); it changed no lockfile or committed files.
- Pre-existing CRLF-only diffs under `conductor/archive/**` were not touched.

## Primary verification

- **Result:** PASS (2026-12-20, primary agent independent re-run)
- `bun run test:fast` — exit 0, 5039 pass / 2 skip / 0 fail (340 files)
- `bun run test:ui:smoke` — exit 0, 3/3 cells pass, a11y 3 cells / 138 pairs
- Visual check: post-change `.conductor/evidence/phase-1/after/ranch-desktop.png` shows bold violet/rose sky over ember horizon with a seamless ground→sky seam; creature and UI unchanged. Deviations (optional frame-host fields; display-space sky uniforms preserving the `RANCH_SKY` seam) reviewed and accepted.
- Phase guard: clean after state commit (see run log).
