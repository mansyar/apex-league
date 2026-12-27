# Verification — Phase 4: Docs, UI copy, and integrated verification

- **Track:** `20261227-roster-wave-6`
- **Phase:** 4
- **Date:** 2026-12-27
- **Branch:** `feat/20261227-roster-wave-6`
- **Base:** `b6ff97bc86937a43b78cf7ffcf412aac77a17297`
- **Head (phase squash):** `9bb9e88c8544153c009a0c34136e22f692a22169`
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
|---|---|---|---|
| docs/truth | `bun test scripts/doc-truth.test.ts` | 0 | 49 tests; README roster 30, 60 unique signatures, 21 named discovery lines, `SAVE_VERSION` 27 |
| UI copy | `bun test apps/client/src/handbook.test.ts` | 0 | 21 recipe rows; 15 cross-element + 6 mastery coach-voice lines ≤2 sentences, no stat abbreviations |
| full gate | `bun run verify && bun run build` | 0 | 6190 pass, 2 skip, 0 fail; 90 determinism pairs + props; client build green |
| balance | `bun run balance` | 0 | 30/30 species rows ok, unchanged constants |
| fuzz | `bun run test:fuzz` | 0 | 202 pass, 0 fail |
| visual | `bun run test:ui:pr` | 0 | 12/12 cells pass (1440×900, 393×852, 852×393), 1040 a11y pairs, 0 console errors / app warnings |
| visual | `bun run test:ui:mature` | 0 | 3/3 mature v27 fixture cells pass (all three viewports), 187 a11y pairs, 0 console errors / app warnings |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
|---|---|---|---|
| FR-6 / AC-6 | README roster 30, unchanged v27, updated truth pins, `bun run verify && bun run build` and `bun run balance` pass | `README.md`, `scripts/doc-truth.test.ts`, `.conductor/evidence/verify-p3.txt`, `.conductor/evidence/balance-p3.txt` | pass |
| NFR-4 / AC-7 | ≤2-sentence coach-voice mastery copy with non-color cues; clean three-viewport captures with no horizontal scroll or occlusion | `apps/client/src/handbook/discovery.ts`, `handbook.test.ts`, `.conductor/evidence/20261130-responsive-ui-regression/report.json` | pass |

## Screenshots

All 15 captured cells are under `.conductor/evidence/20261130-responsive-ui-regression/` (gitignored), including:

- `starter-ranch__desktop.png` (1440×900), `starter-ranch__phone-portrait.png` (393×852), `starter-ranch__phone-landscape.png` (852×393)
- `ranch-accordion__desktop.png`, `ranch-accordion__phone-portrait.png`, `ranch-accordion__phone-landscape.png`
- `modal-focus__desktop.png`, `modal-focus__phone-portrait.png`, `modal-focus__phone-landscape.png`
- `spar-arena__desktop.png`, `spar-arena__phone-portrait.png`, `spar-arena__phone-landscape.png`
- `mature-ranch__desktop.png`, `mature-ranch__phone-portrait.png`, `mature-ranch__phone-landscape.png`

Console report on every cell: `errors: 0`, `appWarnings: 0` (2 environment noise warnings only).

## Notes and deviations

- Handbook mastery copy uses matching element badges plus explicit element names ("Retire two Fire parents together; the matching element badges mark a mastery hatch."), never color alone, and the section tip teaches the mixed-vs-matching badge distinction in two coach-voice sentences.
