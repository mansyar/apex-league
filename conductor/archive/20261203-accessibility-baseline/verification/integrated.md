# Integrated verification — 20261203-accessibility-baseline

- Branch: `refactor/20261203-accessibility-baseline`
- Base: `main` @ `34b72649`
- Date: 2026-12-04
- Result: **pass**

## Layers

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| static — types | `bun run check` | 0 | every workspace typechecks |
| static — lint/format | `biome check` | 0 | 0 errors; 7 pre-existing warnings |
| unit | `bun test --timeout 120000` | 0 | 5,050 pass / 1 skip / 0 fail |
| build | `bun run build` | 0 | client bundle built |
| determinism | `bun run gate:determinism` | 0 | 18 GLBs + 5 props byte-identical |
| visual | `bun run test:ui` | 0 | **15/15 cells**, 1,260 rendered pairs, 0 contrast failures |

## Merged audit

1,370 pairs (matrix + five handbook tabs): **1,283 pass, 0 fail**, 87 exempt
(WCAG 1.4.3 disabled), 0 unmeasured, 10 skipped rows (5 named rules × both
evidence files). States: 1,344 default / 6 hover / 20 selected. 633 rows were
measured inside open dialogs, including all four Partner-details tabs
(`.detail-kit` 36, `.detail-growth` 24, `.detail-training` 81, `.detail-stat` 102).

## What the integrated run proves

- The matrix fails a cell on a non-exempt pair under AA: `--ink-dim: #3a342c`
  made the smoke tier fail 0/3 with real ratio messages; the restored token
  passed 3/3.
- The state collector is live: 6 genuine hover rows and 11 selected rows, after
  scoping each state row to the text the rule actually recolours.
- Plate and scrim backgrounds composite correctly: `.dock-head` records
  `rgb(36,33,31)` and the modal scrim `rgb(33,29,25)`, with zero `#app`
  fall-through rows.
- Every production `openModal` call isolates its background; the reset, Hall,
  graduation and give-up roots are named; the live invite uses the helper.
- The corrected measurement found a real defect the old collector missed:
  equipped spar move stats were 1.53:1 on the gold chosen row; `color: inherit`
  takes them to 11.66:1.

## Visual evidence

11 captures at 1440×900, 393×852 and 852×393 under
`.conductor/media/20261203-accessibility-baseline/`; no horizontal overflow at
any viewport, console 0 errors / 0 warnings, and vision inspection confirmed
readable secondary text with the hierarchy intact.

## Known limitation

Eight dialog roots need a champion, a live server or a boot failure
(give-up, Nursery, graduation confirm, recovery, replace-save, live invite,
board, trainer cloud), and the cup bracket is not sampled separately. They are
enumerated in `a11y-audit.md` with their reasons and tests rather than claimed
as rendered. The cup bracket shares the measured `.cup-*` / `.kit-*` components.
