# Review: Elevate the ranch with a GLSL sky, moss ground detail, instanced grass wind, and pollen motes

- **Track:** `20261220-glsl-living-ranch`
- **Type:** `feature`
- **Branch:** `feat/20261220-glsl-living-ranch`
- **Range:** `e000c50c279282212d44be44d6b1beeae0f66dd9..503a338089c3960f338311a254d3e4051cf8fe81`
- **Date:** `2026-12-20`
- **Verdict:** `BLOCK`

## Summary

Sky, moss ground, grounding blob, pollen motes, retuned ranch lighting, disposal, module-size caps, and arena/UI/element/creature isolation are clean and verified, but one High shader correctness bug breaks grass wind animation completely (`mvPosition` is mutated after `#include <project_vertex>` without recomputing `gl_Position`), and two Medium issues remain under strict mode (per-frame object allocations in `updateGroundingBlob`; 15 force-committed gitignored `.conductor/evidence/phase-*` files leaking machine-local absolute paths). All findings are validated against HEAD code below and go to the Phase R1 fix round (strict policy: no deferrals).

## Verification

Checks reused from integrated verification (`verification/integrated.md`, code checkpoint `43e913cd`); zero non-`conductor/` files changed since, so no re-run was required (§3.1 freshness reuse).

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| test | `bun test --parallel --timeout 120000` (in `bun run verify`) | pass — 5,456 pass / 2 skip / 0 fail | `verification/integrated.md` |
| lint | `biome check` (in `bun run verify`) | pass — 0 errors (15 pre-existing warnings in untouched base files) | `verification/phase-4.md` |
| typecheck | `bun run check` | pass — 0 errors, 1,897 files | `verification/phase-4.md` |
| build | `bun run build` | pass | `verification/integrated.md` |
| determinism | `bun run gate:determinism` | pass — byte-identical regenerations | `verification/integrated.md` |
| visual/UI | `bun run test:ui:smoke` + atmosphere probe | pass — 3/3 cells, a11y 138 pairs, 0 console errors | `.conductor/evidence/phase-4/after/` (local) |

Reviewer: read-only `antigravity:gemini-4-neon` delegate (round 1), structured report validated by the primary against HEAD (`file:line` confirmed for every finding; tree still clean after review).

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1 (sky/palette/shader-utils) | sky/palette/shader-utils tests, phase-4 screenshots | covered |
| FR-2 | P1 (horizon seam, blend hide) | sky/integration tests, smoke tier | covered |
| FR-3 | P2 (ground.ts) | ground tests, phase-4 screenshots | covered |
| FR-4 | P2 (grounding blob) | ground/integration tests, screenshots | covered |
| FR-5 | P3 (grass.ts) | grass tests — **missed dead wind (F1)** | partial |
| FR-6 | P3 (pollen.ts) | pollen/integration tests, screenshots | covered |
| FR-7 | P2 (ranch rig retune) | ground tests (rig pins), screenshots | covered |
| FR-8 | P1–P3 (controller/palette/utils) | controller/integration tests — **per-frame allocs (F2)** | partial |
| FR-9 | P1+P3 (freeze wiring) | controller/sky/grass/pollen/integration tests | covered |
| FR-10 | P1–P3 (hide threshold, untouched contracts) | integration tests, smoke tier | covered |
| FR-11 | P1–P4 (tests + evidence) | `bun run verify` green — **evidence hygiene (F3), wind test gap (F1)** | partial |
| FR-12 | P4 (README, tech-stack) | diff verified in review | covered |
| NFR-1 | — (no deps changed) | diff name-status | covered |
| NFR-2 | all modules ≤ 12,288 B (grass.ts largest ≈11.6 KB) | `module-size.test.ts` in verify | covered |
| NFR-3 | seeded `makeRng` placements | grass/pollen tests, determinism gate | covered |
| NFR-4 | fixed 3200/900 counts, no viewport branching, no CI timing gate | source-scan tests | covered |
| NFR-5 | reduced-motion freeze; HUD/CSS untouched | smoke/a11y, phone screenshot | covered |
| NFR-6 | `NoToneMapping` kept | console-clean captures | covered |
| AC-1..AC-3, AC-5, AC-6, AC-9 | P1–P4 | per-phase verification files | covered |
| AC-4 | P3 grass wind | **broken (F1)** | partial |
| AC-7 | P1–P3 freeze | **allocs (F2)** | partial |
| AC-8 | P4 integrated evidence | green suite — **blocked by F1/F3** | partial |

## Findings

### Critical

- <none>

### High

- **F1 — Grass wind never reaches the screen (dead `gl_Position`)**
  - **File:** `apps/client/src/atmosphere/grass.ts:188` (injection appended at `:231-234`)
  - **What:** `GRASS_WIND_INJECTION` mutates `mvPosition.xyz` after `#include <project_vertex>` without recomputing `gl_Position = projectionMatrix * mvPosition;`. In three 0.186.1 `project_vertex` ends by assigning `gl_Position`, so the wind bend is discarded for rasterization (only fog/view-position see it) and all 3,200 tufts are completely static — FR-5/AC-4 broken on GPU despite green tests.
  - **Why:** The flagship Phase 3 motion feature silently does nothing; the unit test stubbed `#include <project_vertex>` as an unexpanded string and could not catch it.
  - **Fix:** Add `gl_Position = projectionMatrix * mvPosition;` after the `mvPosition.xyz += ...` line inside the `USE_INSTANCING` block (~+48 B, still under cap). Add a grass test that expands the real `THREE.ShaderLib.lambert.vertexShader` + `THREE.ShaderChunk.project_vertex` and asserts the recompute appears after the wind bend.
  - **Requirement:** FR-5 / AC-4
  - **Test gap:** `grass.test.ts` stub-based compile test never verifies `gl_Position` recomputation.

### Medium

- **F2 — Three per-frame allocations in `updateGroundingBlob`**
  - **File:** `apps/client/src/scene.ts:102-110`
  - **What:** Every ranch tick allocates `{ x, z }`, the `computeGrounding` result object, and a spread copy `{ ...placement, visible }`.
  - **Why:** Violates FR-8 ("no per-frame allocation") in the hot render loop; avoidable GC churn.
  - **Fix:** Zero-allocation path: a `computeGroundingInto(out, ...)`-style helper in `ground.ts` (or primitive-values applier) plus one pre-allocated scratch placement in `createScene`; drop the spread by passing the group-visibility into the computation.
  - **Requirement:** FR-8 / AC-7
  - **Test gap:** No test pins zero-allocation tick behavior or helper equivalence with `computeGrounding`.

- **F3 — Gitignored evidence force-committed with machine-local absolute paths**
  - **File:** `scripts/ui-regression/atmosphere-evidence.ts:219` (writes absolute paths); 15 tracked files under `.conductor/evidence/phase-1..4/`
  - **What:** `.gitignore:3` ignores `.conductor/` and `conductor/workflow.md:359-360` keeps `.conductor/evidence/` local-only, but 15 files (~2.7 MB PNG/JSON) were force-added; `frame-times.json` embeds `C:\Users\Ansyar\...` absolute paths (e.g. phase-4 `frame-times.json:10,38`).
  - **Why:** Bloats history, leaks a local username path, unnamespaced dirs collide across tracks, and contradicts the committed evidence policy.
  - **Fix:** `git rm -r --cached` the phase-1..4 evidence dirs (files stay on disk); make the probe serialize repo-relative forward-slash screenshot paths; add a test asserting serialized paths are relative.
  - **Requirement:** FR-11 / AC-8
  - **Test gap:** `atmosphere-evidence.test.ts` does not assert path relativity.

### Low

- **F4 — Hardcoded `0.001` threshold ×4 in `setRanchBlend`** — `apps/client/src/scene.ts:191-194`. Production bypasses the tested `isGrassVisibleForBlend`/`isPollenVisibleForBlend` predicates and `RANCH_BLEND_HIDE_THRESHOLD`; changing the constant would silently desync. Fix: import and use them (FR-10).
- **F5 — Inverted helper name `inExclusions`** — `apps/client/src/atmosphere/grass.ts:53` returns `true` for valid spots; call site `if (!inExclusions(x, z)) continue` reads backwards. Fix: rename to `isValidGrassSpot`.
- **F6 — Stale phase-planning comments** — `apps/client/src/atmosphere/controller.ts:5,18` ("sky now, ground and grass in later phases", "Phase 3 extends this file…") and `apps/client/src/scene.ts:58` are inaccurate post-implementation. Fix: update wording (clock drives sky/grass/pollen; ground detail static).
- **F7 — `GRASS_PILE_POS` vs `PILE_POS` never cross-checked** — `apps/client/src/atmosphere/grass.ts:35` mirrors `scene/dressing.ts:20` by convention only. Fix: assert equality in `integration.test.ts` (FR-5).

## Overrides

- <none>

## Plan compliance

All 4 phases verified with evidence files, primary re-runs, and guards (only flag each time: the primary's own state commit). Every `[x]` task has an implementing commit; deviations were recorded per phase (optional guarded frame hosts, display-space sky colors, `onCreatureMoved` grounding seam, exported ranch light constants, untouched `controller.ts` in P3, explicit grass/pollen disposal). Final diff stays within the union of phase Touches except: (a) Phase 4 biome-mechanical formatting in `scene.ts`/`scene-setup.ts`/probe files (reported in `phase-4.md`), and (b) the force-committed evidence files (F3). Neither hid a functional change.

## Out of scope

- Pre-existing biome **warnings** in byte-identical-to-base files (`battleUI.test.ts` unused variable; `scripts/deploy/workflow.test.ts` template-curly ×13) — present on `main`, not introduced or worsened by this diff; gate passes on warnings.
- Tracked `.conductor/evidence/20261117-polish-showcase/` PNGs pre-date this track (prior merged track); not touched by F3's fix.

## Debt

- <none deferred — strict policy; F1–F7 all assigned to Phase R1>

## Doc sync

`pending` — post-review sync runs after Phase R1 (docs touched only if R1 changes behavior surface; expected `none` or comment-only).

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | BLOCK | 0 | 1 | 2 | 4 | 0 |
