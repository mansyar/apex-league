# Phase 3 Verification — 16 KB CSS Guard and Stylesheet Splits

- **Track:** `20261221-ui-harness-structure`
- **Phase:** 3 — 16 KB CSS Guard and Stylesheet Splits
- **Date:** 2026-12-21
- **Branch:** `chore/20261221-ui-harness-structure`
- **Phase base:** `7eec8dc5e74a2be52951d2d52b2b8380897022d9`
- **Code head:** `32c7f0067afd536207bb1e89053850b79d8a05fd`
- **Result:** verified

## Tasks Completed

| Task | Result |
| --- | --- |
| P3.T1 | Added `apps/client/src/css-size.test.ts`: recursive raw-`statSync(...).size` 16 KB cap for non-test client CSS under `apps/client/src` (`*.test.css` exempt), largest-first `path — N B (over ...)` report, exact 16,384 B pass / 16,385 B fail controls, nested temp-dir negative control, `*.test.css` exemption, and real-tree evidence assertions. Existing `module-size.test.ts` TS guards left untouched and passing. |
| P3.T2 | Split `ranch.css` into `ranch-topbar.css`, `ranch-overlays.css`, `ranch.css`, `ranch-responsive.css`; split `graduation.css` into ordered `@import` entry plus `graduation-sheet.css`, `graduation-details.css`, `graduation-handbook.css`, `graduation-ceremony.css`, `graduation-responsive.css`. Every rule/declaration/comment preserved (canonical rule-multiset comparison: 0 missing, 0 extra). |
| P3.T3 | Split `ui/kit.css` into ordered `@import` entry plus `ui/kit-foundation.css`, `ui/kit-controls.css`, `ui/kit-fields.css`, `ui/kit-meters.css`; split `cup.css` into ordered `@import` entry plus `cup-frame.css`, `cup-bracket.css`, `cup-coaching.css`, `cup-results.css`, `cup-battle.css`; split `spar.css` into `spar-setup.css` + `spar.css`. `ui/tokens.css` remains the only token/Espresso hex source and was not modified. `ui/kit.css` retains `@import "./fonts.css"` / `@import "./tokens.css"` before all rules and keeps the `.kit-chip-state` rules inline for existing raw-source tests. |
| P3.T4 | Wired split imports in original cascade order in `main.ts` (`ranch-topbar.css`, `ranch-overlays.css`, `ranch.css`, `ranch-responsive.css`; `spar-setup.css` before `spar.css`; entry files handle kit/cup/graduation). Added ranch split imports to `mock.css` so the dev mock keeps the full ranch surface. Updated `ui/kit-tokens.test.ts` to aggregate kit and ranch split sources while preserving every assertion. Ran kit-tokens, CSS guard, contrast and PR UI tier; captured desktop/phone evidence with clean console. |

## Commands (run synchronously)

| Layer | Command | Exit | Summary |
| --- | --- | ---: | --- |
| Targeted CSS/token/guard tests | `bun test apps/client/src/ui/kit-tokens.test.ts apps/client/src/css-size.test.ts apps/client/src/spar/panel.test.ts apps/client/src/hud/shell.test.ts apps/client/src/gift.test.ts` | 0 | 89 pass, 0 fail, 1387 expect() calls across 5 files (292 ms) |
| Targeted contrast tests | `bun test scripts/ui-regression/contrast.test.ts` | 0 | 15 pass, 0 fail, 78 expect() calls (59 ms) |
| Unit (phase lane) | `bun run test:fast` | 0 | 5144 pass, 2 skip, 0 fail, 647034 expect() calls across 350 files (16.46 s) |
| Build | `bun run build` | 0 | Client production build succeeded (built in 659 ms; CSS bundle `dist/assets/index-BD8NJMof.css` 175.42 kB) |
| Visual (PR tier) | `bun run test:ui:pr` | 0 | RESULT pass 12/12; all 12 desktop/phone-portrait/phone-landscape cells passed with 0 console errors, 0 failed requests; a11y 12 cells, 1031 pairs |
| Verification suite | `bun run test:fast` → `bun run build` → `bun run test:ui:pr` | 0 | Combined phase verification chain passed sequentially in PowerShell |
| Static (types) | `bun run check` | 0 | No type errors in 1,948 files across 6 projects (1.64 s) |
| Static (lint) | `bun run lint` | 0 | 0 errors, 25 warnings (1240 files, ~1.6 s) |
| CSS cap scan | recursive raw `statSync` scan of `apps/client/src/**/*.css` (non-test) | 0 | 34 stylesheets, max 14,188 B (`base.css`), 0 over 16,384 B |

## Split File Inventory (raw bytes, largest first per group)

All paths under `apps/client/src/`.

### Ranch split (from 40,514 B `ranch.css`)

| File | Raw bytes |
| --- | ---: |
| `ranch.css` | 12,368 |
| `ranch-overlays.css` | 11,133 |
| `ranch-topbar.css` | 8,892 |
| `ranch-responsive.css` | 8,150 |

### Graduation split (from 42,737 B `graduation.css`)

| File | Raw bytes |
| --- | ---: |
| `graduation-details.css` | 11,064 |
| `graduation-ceremony.css` | 10,812 |
| `graduation-sheet.css` | 7,973 |
| `graduation-handbook.css` | 7,905 |
| `graduation-responsive.css` | 4,366 |
| `graduation.css` | 796 |

### Cup split (from 32,886 B `cup.css`)

| File | Raw bytes |
| --- | ---: |
| `cup-bracket.css` | 7,807 |
| `cup-coaching.css` | 6,683 |
| `cup-frame.css` | 6,475 |
| `cup-battle.css` | 6,264 |
| `cup-results.css` | 5,446 |
| `cup.css` | 350 |

### Kit split (from 28,607 B `ui/kit.css`)

| File | Raw bytes |
| --- | ---: |
| `ui/kit-fields.css` | 8,374 |
| `ui/kit-meters.css` | 7,498 |
| `ui/kit-controls.css` | 6,824 |
| `ui/kit-foundation.css` | 4,440 |
| `ui/kit.css` | 1,585 |

### Spar split (from 19,182 B `spar.css`)

| File | Raw bytes |
| --- | ---: |
| `spar-setup.css` | 9,653 |
| `spar.css` | 9,528 |

### Guard, wiring and modified stylesheets

| File | Raw bytes | Note |
| --- | ---: | --- |
| `css-size.test.ts` | 6,574 | New 16 KB CSS guard; exempt as test |
| `ui/kit-tokens.test.ts` | 13,206 | Aggregates kit and ranch split sources; assertions preserved |
| `mock.css` | 11,343 | Adds ranch split `@import`s for the dev mock |
| `ui/tokens.css` | 4,175 | Untouched; sole Espresso token source |

## Cascade / Import Order Evidence

- `main.ts` stylesheet order is now: `ui/kit.css` (entry → `fonts.css`, `tokens.css`, `kit-foundation.css`, `kit-controls.css`, `kit-fields.css`, `kit-meters.css`, then inline chip-state rules), `base.css`, `ranch-topbar.css`, `ranch-overlays.css`, `ranch.css`, `ranch-responsive.css`, `graduation.css` (entry → sheet, details, handbook, ceremony, responsive), `nursery.css`, `starter.css`, `cup.css` (entry → frame, bracket, coaching, results, battle), `spar-setup.css`, `spar.css`, `battle-hud.css`, `cloud/cloud.css`, `board/board.css`.
- Every `@import` in `ui/kit.css`, `graduation.css`, and `cup.css` appears before all rules in its entry file; `ui/kit.css` keeps fonts/tokens first as required.
- Order-sensitive moves were audited: kit chip-state rules target only `.kit-chip:has(.kit-chip-state)` / `.kit-chip-state`, with no media override; `ranch-overlays.css` contains only folio/picker/whisper rules disjoint from ribbon selectors; `spar-setup.css` contains no `.spar-panel`/`.spar-overlay` base rules and is loaded before the base entry; ranch phone subsets remain inside `@media (max-width: 767.98px)` in `ranch.css`, before the remaining responsive tiers; landscape/tablet media remain last in `ranch-responsive.css`.
- Canonical rule-multiset comparison of `HEAD` originals vs split outputs (including media context, selector and declaration body): graduation 280/280, cup 204/204, kit 131/131, spar 118/118, ranch 254/254 — 0 missing, 0 extra rules.

## Acceptance Criteria Evidence

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-2 | 16 KB size guards with boundary and negative controls, including client CSS; test exemptions preserved. | `css-size.test.ts` walks real tree (34 non-test CSS, nested paths, known files), asserts exact 16,384 B passes and 16,385 B fails, largest-first ordering, `*.test.css` exemption, nested temp-dir negative control, and deleted-temp cleanup. Existing TS guards untouched and green in `test:fast`. | pass |
| AC-3 | No non-test CSS over 16 KB remains; split inventory recorded. | Raw-byte scan: all 34 non-test client CSS files ≤ 16,384 B; largest is `base.css` 14,188 B; every split file ≤ 12,368 B with ≥ 4,016 B headroom. Inventory tables above. | pass |
| AC-4 | PR UI tier passes with unchanged visuals, desktop/phone evidence and clean console. | `bun run test:ui:pr` 12/12 cells pass (starter-ranch, ranch-accordion, modal-focus, spar-arena × desktop/phone-portrait/phone-landscape), 0 console errors, 0 failed requests; screenshots/report updated under `.conductor/evidence/20261130-responsive-ui-regression/`; contrast tests 15/15 pass. | pass |

## Deviations

- `ui/kit.css` keeps the two chip-state rules (`~20 lines`) inline after its split `@import`s instead of moving them to `kit-controls.css`, because `apps/client/src/spar/panel.test.ts` (outside Phase 3 Touches) reads `ui/kit.css` raw; the chip-state selectors have no conflicting later/media rules, so the effective cascade is unchanged for the `.kit-chip-state` properties.
- `ranch.css` remains a physical file holding the base shell header, compass ribbon, folio base, launchers and three phone rules because `hud/shell.test.ts` and `gift.test.ts` (outside Touches) read `ranch.css` raw; the other ranch layers load as ordered sibling imports from `main.ts`.
- `spar.css` and `spar-setup.css` place the setup sheet in its own file imported before `spar.css`; `spar.css` retains panel/footer/battle/responsive rules so `spar/panel.test.ts` raw assertions keep passing without edits.
- `mock.css` adds `@import`s for the ranch splits so the dev-only mock (which imports `ranch.css` via `mock.ts`) still receives the full ranch surface; the mock is not part of the production app or PR UI tier.
- No new dependencies, lockfiles, DOM/UX/copy, gameplay, save, sim, voxel or server changes. Only allowed Phase 3 paths plus `conductor/tracks/20261221-ui-harness-structure/verification/phase-3.md` changed.

## Evidence Paths

- `apps/client/src/css-size.test.ts`
- `apps/client/src/ui/kit-tokens.test.ts`
- `apps/client/src/main.ts`
- `apps/client/src/ranch*.css`, `apps/client/src/graduation*.css`, `apps/client/src/cup*.css`, `apps/client/src/spar*.css`, `apps/client/src/ui/kit*.css`
- `.conductor/evidence/20261130-responsive-ui-regression/report.json`
- `.conductor/evidence/20261130-responsive-ui-regression/a11y.json`
- `.conductor/evidence/20261130-responsive-ui-regression/starter-ranch__desktop.png`
- `.conductor/evidence/20261130-responsive-ui-regression/starter-ranch__phone-portrait.png`
- `.conductor/evidence/20261130-responsive-ui-regression/ranch-accordion__phone-portrait.png`
- `.conductor/evidence/20261130-responsive-ui-regression/spar-arena__phone-portrait.png`

## Primary verification

- **Command:** `bun run test:fast && bun run build && bun run test:ui:pr` (run sequentially in PowerShell)
- **Exit code:** 0
- **Result:** `test:fast` 5144 pass / 2 skip / 0 fail across 350 files; `build` succeeded; `test:ui:pr` 12/12 cells pass, 0 console errors, 0 failed requests, 1031 a11y pairs.
- **Additional checks:** targeted CSS/token/guard tests 89 pass / 0 fail; contrast tests 15 pass / 0 fail; `bun run check` no type errors; `bun run lint` 0 errors (25 warnings); raw CSS scan 34 files, 0 over 16,384 B.

### Independent primary replay

- **Exact tree:** `test:fast` 5144 pass / 2 skip / 0 fail across 350 files; `build` succeeded; first full `test:ui:pr` run had one transient timeout (`modal-focus/desktop`, 3000ms waitForFunction) under heavy shared-host load, with the other 11 cells passing.
- **Retry 1 of 2:** single-cell retry `UI_SCENARIO=modal-focus UI_VIEWPORT=desktop bun run test:ui:pr` passed (1/1), then full `bun run test:ui:pr` replay passed 12/12 cells (0 failures, 1031 a11y pairs, 0 console errors, 0 failed requests).
- **Guard:** `phase_guard.py --phase 3` reported `ok: true`, clean tree, no state/secret violations, `can_squash: true`; `css-size.test.ts` is within the plan's explicit allowed touch.
- **Review:** Verified stylesheet imports/cascade order in `main.ts`, ordered `@import` entries for `kit.css`/`graduation.css`/`cup.css`/`spar-setup.css`, untouched single token source `ui/tokens.css`, preserved raw-source assertions via aggregation, and 16 KB raw-byte guard boundary/negative controls.

### Phase 3 correction after full-matrix verification

- **Finding:** The full 15-cell `bun run test:ui` run in Phase 4 exposed a ranch split cascade regression: `ranch-overlays.css` (`.hud-whisper { pointer-events: none }`) loaded before `ranch.css` (`.compass-wrap > * { pointer-events: auto }`), flipping the original order and making the invisible whisper toast intercept pointer events.
- **Fix:** Reordered `main.ts` to load `ranch-topbar.css` -> `ranch.css` -> `ranch-overlays.css` -> `ranch-responsive.css`, and moved the base `.picker, .train-picker` rule into `ranch.css` before the phone tier override so the split keeps compass/folio/picker/whisper/launcher/responsive cascade semantics while preserving raw-source assertions in `hud/shell.test.ts` and `gift.test.ts`.
- **Re-verification:** targeted tests (`hud/shell.test.ts`, `gift.test.ts`, `spar/panel.test.ts`, `ui/kit-tokens.test.ts`, `css-size.test.ts`) 89 pass / 0 fail; build succeeded (484 modules, 175.42 kB CSS); isolated mature cells `mature-ranch/desktop` (1/1, 60 a11y pairs) and `mature-ranch/phone-portrait` (1/1, 60 a11y pairs) passed. Full matrix re-run recorded in `phase-4.md` and `integrated.md`.
