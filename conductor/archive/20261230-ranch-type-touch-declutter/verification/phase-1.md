# Phase 1 Verification — Enforce 11px+ Font Floor, 44px Mobile Targets, and Safe Popover Heights

- **Track:** `20261230-ranch-type-touch-declutter` — Enforce 11px+ typography, 44px mobile touch targets, and declutter ranch Compass Ribbon and button-state copy
- **Phase:** 1 — Enforce 11px+ Font Floor, 44px Mobile Targets, and Safe Popover Heights
- **Date:** 2026-12-30
- **Branch:** `t3/implement-20261230-ranch-type-touch`
- **Base commit:** `e5e75564a6be9ee3ad7989e5a33f7441373b4d08`
- **Head commit:** `cf08c5c8` (task commits: `6c990d72`, `71bfe555`, `cf08c5c8`)
- **Result:** `verified`

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| setup | `bun install --frozen-lockfile` | 0 | Installed 83 dependencies in fresh worktree (`node_modules` was absent). |
| static | `bun run lint` | 0 | `biome check` checked 1,445 files in 4s — 0 errors, 25 pre-existing warnings. |
| static | `bun run check` | 0 | Strict root typecheck checked 2,253 files across 6 projects — 0 errors. |
| unit | `bun run test:fast` | 0 | `5890 pass, 2 skip, 0 fail` (`920911 expect() calls`) across 407 files in 39.52s, including `apps/client/src/typography-floor.test.ts` and `apps/client/src/css-size.test.ts`. |

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | A unit test scanning all 17 in-scope CSS files asserts zero `font-size` declarations below `11px` (or `0.6875rem`). | `apps/client/src/typography-floor.test.ts` (`non-arena typography floor` suite, including negative-control parser check for `px`, `rem`, `em`, and `clamp(...)` minimums) passed inside `bun run test:fast`. | verified |
| AC-2 | CSS rules for `.rename-button`, `.folio-close`, `.hud-rail > .kit-chip`, and mobile ribbon controls guarantee `min-width >= 44px` and `min-height >= 44px` at phone/short-landscape breakpoints. | Updated `apps/client/src/ranch-responsive.css` (both `@media (max-width: 767.98px)` and `@media (orientation: landscape) and (max-height: 500px)`), `apps/client/src/ranch-topbar.css`, and `apps/client/src/base.css` (`button.folio-close` alongside `button.rename-button` at `<= 479.98px`). Guarded by `apps/client/src/typography-floor.test.ts`. | verified |
| AC-3 | Mobile `.pet-folio` and `.picker`/`.train-picker` rules no longer use `calc(100dvh - 540px)` and remain scrollable within available safe height. | Updated `apps/client/src/ranch.css` phone tier to `max-height: calc(100dvh - 300px - var(--kit-safe-top))` with `overflow-y: auto`. Guarded by `apps/client/src/typography-floor.test.ts` across all 17 stylesheets. | verified |
| NFR-1 | Every edited client TS and CSS module remains within the repository's `16 KB` raw-byte size cap. | `apps/client/src/css-size.test.ts` passed inside `bun run test:fast`; largest edited stylesheet is `base.css` at `14,332 B` (`2,052 B` headroom) and `ranch.css` at `13,499 B` (`2,885 B` headroom). | verified |

## Evidence Paths

- Guard test: `apps/client/src/typography-floor.test.ts`
- Size cap guard: `apps/client/src/css-size.test.ts`
- Phase report: `conductor/tracks/20261230-ranch-type-touch-declutter/verification/phase-1.md`

### Raw Byte Sizes (16,384 B cap)

| File | Bytes | Headroom |
| --- | ---: | ---: |
| `base.css` | 14,332 B | 2,052 B |
| `ranch.css` | 13,499 B | 2,885 B |
| `mock.css` | 11,343 B | 5,041 B |
| `graduation-details.css` | 11,062 B | 5,322 B |
| `graduation-ceremony.css` | 10,837 B | 5,547 B |
| `spar.css` | 10,642 B | 5,742 B |
| `ranch-overlays.css` | 10,267 B | 6,117 B |
| `spar-setup.css` | 9,645 B | 6,739 B |
| `typography-floor.test.ts` | 9,069 B | 7,315 B |
| `ranch-responsive.css` | 9,024 B | 7,360 B |
| `ranch-topbar.css` | 8,992 B | 7,392 B |
| `nursery.css` | 8,632 B | 7,752 B |
| `graduation-handbook.css` | 7,908 B | 8,476 B |
| `graduation-sheet.css` | 7,881 B | 8,503 B |
| `cup-bracket.css` | 7,647 B | 8,737 B |
| `cup-coaching.css` | 6,681 B | 9,703 B |
| `cup-results.css` | 5,450 B | 10,934 B |
| `graduation-responsive.css` | 4,371 B | 12,013 B |

## Deviations

None. All edits stayed strictly within Phase 1 `Touches`.

## Notes

- Short-landscape `.kit-button-state { display: none; }` and Compass Ribbon button-state decluttering were intentionally left untouched for Phase 2 (`P2.T1` / `P2.T2`).
- `starter.css`, `battle-hud.css`, and `arena-hud-lanes.css` were not touched.
- `bun install --frozen-lockfile` was run once to install `node_modules` in this fresh worktree after the first `bun run lint` / `bun run check` / `bun run test:fast` failed on missing dependencies.

## Primary verification

- **Guard check:** clean working tree, all 18 changed files strictly inside `Touches`, zero state/secret violations, all task commits accounted for (`6c990d72`, `71bfe555`, `cf08c5c8`).
- **Command:** `bun run test:fast` — exit `0` (`5890 pass, 2 skip, 0 fail`, `920911 expect() calls` across 407 files in 56.45s).
- **Diff spot-check:** Confirmed `base.css`, `ranch-responsive.css`, and `ranch.css` raise sub-11px rules to `11px`, enforce `min-width`/`min-height: 44px` on `.rename-button`, `.folio-close`, `.hud-rail > .kit-chip`, and Compass Ribbon controls at both phone portrait and short-landscape breakpoints, and replace `calc(100dvh - 540px)` with `calc(100dvh - 300px - var(--kit-safe-top))` with `overflow-y: auto`.
- **Result:** accepted and squashed to checkpoint `298c4b6a`.
