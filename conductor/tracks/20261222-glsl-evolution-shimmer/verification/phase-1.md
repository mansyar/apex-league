# Phase 1 — Evidence Probe and Baseline Capture

- **Track:** 20261222-glsl-evolution-shimmer — Add GLSL evolution dissolve/reconstruct and rare-tier cosmetic shimmer overlays
- **Phase:** 1 — Evidence Probe and Baseline Capture
- **Date:** 2026-12-22
- **Branch:** `t3/glsl-evolution-shimmer`
- **Base commit:** `489e8804e629effb9cb14a60cba1f82eb9463cec`
- **Head commit (tooling):** `86ad5d42` (this report is committed immediately after; production source is unchanged from base)
- **Result:** verified

## Summary

Added deterministic creature-FX evidence tooling and captured the pre-change baseline against the unmodified production build:

- `scripts/ui-regression/creature-fx-fixture.ts` derives a PII-free, byte-stable save v26 variant through the real save writer/loader: active `fire_drake` **Fixture Gilt** (seed `5`, visual seed `1781`, sampled DNA rarity `["gilded"]`), baby at age 10 on day 54, one day from its baby→juvenile growth evolution. A reduced-motion variant is derived through the same loader.
- `scripts/ui-regression/creature-fx-evidence.ts` boots the production build over the in-process server, then for `desktop` (1280×800), `phone` (393×852), `desktop-reduced`, and `phone-reduced` captures: gilded ranch idle, a real `advance-day` growth-evolution ceremony at four beats (`glow` 300 ms, `peak` 650 ms, `swap` 600 ms, `settled` 900 ms), and gilded spar arena idle, with rAF frame-time summaries, WebGL presence, console counts, and failed-request summaries in versioned JSON (`creature-fx-evidence/v1`). It writes only under the `--out` directory (default gitignored `.conductor/evidence/20261222-glsl-evolution-shimmer/baseline/`) and exits non-zero on missing WebGL/canvas, console errors, or failed requests.
- `scripts/ui-regression/creature-fx-evidence.test.ts` pins fixture gilded DNA, loader acceptance, deterministic regeneration, PII-free output, pending growth evolution, reduced-motion variant, schema/viewport/beat constants, frame-time/failed-request summaries, report copying, and probe failure detection without launching a browser.

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Unit tests (targeted) | `bun test scripts/ui-regression/creature-fx-evidence.test.ts scripts/ui-regression/module-size.test.ts` | 0 | 15 pass, 0 fail; includes fixture/evidence tests and 16 KB module cap |
| Probe (baseline) | `bun scripts/ui-regression/creature-fx-evidence.ts` | 0 | 4 cells captured; 6 beats per cell; 0 console errors, 0 failed requests, WebGL present |
| Verification | `bun run verify && bun run build` | 0 | Type check (2,056 files), 5,793 pass / 2 skip / 0 fail, Biome check, determinism gate, client production build |

## Fixture and probe constants

| Item | Value |
| --- | --- |
| Fixture schema / save version | save v26 through `saveGame` + `migrate` + `isValidSaveState` + `loadSave` + `loadBoot` |
| Active creature | `fire_drake`, name `Fixture Gilt`, seed `5`, visual seed `1781`, rarity `gilded`, stage `baby` |
| Growth state | age 10 days, day 54 (`phase: day`), conditions hunger 80 / energy 80 / health 100 / mood 70 / bond 35; next `advanceDay` → day 55, stage `juvenile`, branch present, same gilded visual seed |
| Viewports | `desktop` 1280×800; `phone` 393×852 (`hasTouch/isMobile`); `desktop-reduced` 1280×800 reduced motion; `phone-reduced` 393×852 reduced motion |
| Beats | `ranch-idle`; evolution `glow` (300 ms), `peak` (+650 ms), `swap` (+600 ms), `settled` (+900 ms); `arena-idle` |
| Frame sample | 120 frames per idle window; evolution window sampled continuously by in-page rAF collector |

## Baseline frame-time summary

Software-rendered Playwright Chromium (SwiftShader); compare before/after on the same harness, not as an absolute CI threshold.

| Viewport | Ranch idle mean / p95 (ms) | Evolution mean / p95 (ms, frames) | Arena idle mean / p95 (ms) |
| --- | --- | --- | --- |
| desktop | 111.9 / 116.7 | 112.7 / 116.8 (72) | 149.4 / 166.7 |
| phone | 61.0 / 66.7 | 62.7 / 66.8 (88) | 60.6 / 66.7 |
| desktop-reduced | 109.9 / 116.7 | 111.9 / 116.7 (74) | 143.6 / 150.1 |
| phone-reduced | 62.6 / 66.7 | 63.5 / 66.8 (89) | 67.1 / 83.4 |

## Console / WebGL / request results

| Viewport | Canvas + WebGL | Console errors / app warnings | Failed requests |
| --- | --- | --- | --- |
| desktop | present / available | 0 / 0 (4 total messages, all non-error) | 0 |
| phone | present / available | 0 / 0 | 0 |
| desktop-reduced | present / available | 0 / 0 | 0 |
| phone-reduced | present / available | 0 / 0 | 0 |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| FR-8 (Phase 1 scope) | Dedicated deterministic evidence probe for growth evolution and gilded shimmer on desktop, phone, reduced-motion states | `creature-fx-evidence.ts`, `creature-fx-fixture.ts`, baseline JSON + 24 screenshots; docs sync remains Phase 4 scope | verified for Phase 1 |
| NFR-5 | Non-test UI-regression modules ≤ 16 KB raw bytes; probe deterministic, credential-free, gitignored output | `creature-fx-fixture.ts` 5,818 B; `creature-fx-evidence.ts` 14,644 B; `module-size.test.ts` pass; output under gitignored `.conductor/` | verified |
| AC-8 (Phase 1 portion) | Probe produces before screenshots + frame-time JSON under gitignored `.conductor/evidence/20261222-glsl-evolution-shimmer/`; `bun run verify && bun run build` and module-size checks pass | Baseline artifacts listed below; verification command exit 0 | verified for Phase 1 (after-evidence + docs sync are Phase 4) |

## Baseline artifacts

- JSON: `.conductor/evidence/20261222-glsl-evolution-shimmer/baseline/creature-fx-evidence.json`
- Screenshots: `.conductor/evidence/20261222-glsl-evolution-shimmer/baseline/creature-fx-<viewport>-<beat>.png` for each of the 4 viewports × 6 beats (24 PNGs):
  - `ranch-idle`
  - `evolution-glow`, `evolution-peak`, `evolution-swap`, `evolution-settled`
  - `arena-idle`

## Notes

- Expected baseline behavior is visible in the captures: the current evolution ceremony is the existing glow/scale/pose swap (no dissolve/reconstruct shader yet); peak/swap show the glow and larger juvenile form, and the gilded palette appears as the warm gold body tint in both ranch and arena. The four reduced-motion cells swap immediately and settle without the stagger.
- Future after-evidence should run the same probe with `--out .conductor/evidence/20261222-glsl-evolution-shimmer/after` (or another gitignored subdirectory) and compare silhouette, color, and timing against this baseline qualitatively/diagnostically; the baseline is not a hard CI threshold.
- Probe failure policy is enforced in `main()`: missing WebGL/canvas, any console error, or any failed/4xx/5xx request causes exit 1 after writing the report.
- No production shader, visual, save-schema, or documentation files were changed in this phase.

## Deviations

None. Changes stayed within the Phase 1 Touches (plus this committed verification report and gitignored baseline artifacts).

## Primary verification

- **Date:** 2026-12-22
- **Command:** `bun run verify && bun run build`
- **Exit code:** 0
- **Result:** Type check OK (2,056 files across 6 projects); 5,793 pass / 2 skip / 0 fail across 526 files; Biome check clean (0 errors, 25 pre-existing warnings); determinism gate OK; `@apex/client` production build OK.
- **Independently confirmed:** phase base `489e8804e629effb9cb14a60cba1f82eb9463cec`, reported commits `86ad5d42`, `4c1e1df5`; working tree clean; all changed files within Touches; no state or secret violations; baseline artifacts present (`creature-fx-evidence.json` + 24 PNGs under `.conductor/evidence/20261222-glsl-evolution-shimmer/baseline/`); non-test probe modules 5,818 B / 14,644 B (within 16 KB cap).
