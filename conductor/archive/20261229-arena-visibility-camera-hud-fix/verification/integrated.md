# Integrated verification — Arena visibility, FX scale, camera framing & mobile battle HUD

- **Track:** `20261229-arena-visibility-camera-hud-fix`
- **Date:** 2026-12-29
- **Branch:** `fix/20261229-arena-visibility-camera-hud-fix`
- **Base:** `d7e93d96` (`main`)
- **Result:** **Verified**

## Phase checkpoints

| Phase | Name | Checkpoint | Evidence |
| --- | --- | --- | --- |
| 1 | Visual rescue: scrim, bloom, FX scale, HUD layout | `e4d99752` | `verification/phase-1.md` |
| 2 | Camera readability & anti-clipping | `36990aaa` | `verification/phase-2.md` |
| 3 | Clock integrity, announcer voice & critique doc | `6d972b71` | `verification/phase-3.md` |
| 4 | Regression guards & integrated verification | `5a0a85d2` | `verification/phase-4.md` |

## Acceptance criteria

| Criterion | Result | Evidence |
| --- | --- | --- |
| AC-1 Transparent arena overlays, bloom retune | **Pass** | Phase 1 + `.conductor/evidence/phase-4/after/probe-report.json` (`rgba(0,0,0,0)`, `backdrop-filter: none`); bloom threshold `0.88`, strength `0.26` |
| AC-2 Body-relative FX scale, court-clipped wedges, no >30% white-out | **Pass** | `apps/client/src/fx/fx-data.test.ts` proportionality guard (`SHOT_ORIGIN_Y = 0.36`, `FLASH_SHELL_MAX_RADIUS = 0.42`, `MM_TO_WORLD = 0.0008`), `tellCourtOuter` clipping, max white-out `0.0020` |
| AC-3 Spectator ≥75 px desktop / ≥55 px phone, smooth Broadcast/Cinematic, merged crowd, no clinch interpenetration | **Pass** | Phase 2 `framing.test.ts` + `fighter-driver.test.ts`, `bun run test:ui:pr` 12/12, `arena-evidence.ts` 4/4 |
| AC-4 Zero HUD collisions, ≥44 px touch targets on mobile | **Pass** | Live `run-cell-spar.ts` + `spar-probe.ts` assertions in `bun run test:ui:pr`; `.conductor/evidence/phase-4/after/probe-report.json` 12/12 cells (0 collisions, 0 undersized targets) |
| AC-5 HUD text ≥11 px, announcer wrap/no ellipsis, filler filter, bidirectional rangefinder | **Pass** | Phase 3 `battleHud.test.ts`, 12-cell Phase 4 probe (0 small text, `textOverflow: clip`) |
| AC-6 Reduced-motion flash, pause loop cancellation, hit-stop shader clock, `dt` clamp | **Pass** | Phase 3 `staging.test.ts`, `scene/frame.test.ts`, `dense-playback.test.ts` green in full gate |
| AC-7 UI regression fails on any overlap or <44 px target; FX proportionality guard | **Pass** | `run-cell-spar.ts` + `arena-evidence.test.ts` negative controls; `bun run test:ui:pr` 12/12 |
| AC-8 Critique doc committed, full gate green, caps and invariants preserved | **Pass** | `docs/reviews/2026-12-29-antigravity-neon-arena-critique.md`; `SAVE_VERSION = 27`, `LIVE_PROTOCOL_VERSION = 2`; 543 non-test TS/CSS modules all ≤16 KB; determinism gate green |

## Integrated commands (primary agent, synchronous foreground, exit 0)

| Command | Result |
| --- | --- |
| `bun run verify && bun run build` | tsc clean (2,227 files), Biome 0 errors (25 pre-existing warnings), 6,208 pass / 2 skip / 0 fail, determinism gate OK (32 species stages + 5 props), Vite 521 modules |
| `bun run test:ui:pr` | 12/12 cells pass, 1,038 a11y pairs, live AC-4 collision + 44 px touch-target assertions |
| `bun scripts/ui-regression/arena-evidence.ts --out .conductor/evidence/phase-4/arena-evidence-primary` | 4/4 cells `webgl: true`, 0 console errors, 0 failed requests |
| `git diff --stat d7e93d96 HEAD -- packages/sim packages/voxel` | empty (no sim math/RNG or voxel geometry changes) |

## Evidence paths

- Phase reports: `verification/phase-1.md` … `verification/phase-4.md`.
- Visual probes: `.conductor/evidence/phase-{1,3,4}/after/probe-report.json` + PNGs; `.conductor/evidence/phase-4/arena-evidence-primary`.
- Critique: `docs/reviews/2026-12-29-antigravity-neon-arena-critique.md`; baselines at `C:\Users\Ansyar\AppData\Local\Temp\opencode\arena-critique\`.
