# Integrated verification — 20261203-accessibility-baseline

- Branch: `refactor/20261203-accessibility-baseline`
- Base: `f236abf2` (main @ `34b72649`)
- Date: 2026-12-03
- Result: **pass**

## Layers

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| static — types | `bun run check` | 0 | every workspace typechecks |
| static — lint/format | `biome check` | 0 | 0 errors; 7 pre-existing warnings |
| unit | `bun test --timeout 120000` | 0 | 5,042 pass / 1 skip / 0 fail |
| build | `bun run build` | 0 | client bundle built |
| determinism | `bun run gate:determinism` | 0 | 18 GLBs + 5 props byte-identical |
| visual | `bun run test:ui` | 0 | **15/15 cells**, 555 rendered pairs, 0 contrast failures |

## What the integrated run proves

- The full matrix is green with the contrast assertion live; a non-exempt pair
  under AA now fails the cell (falsified with `--ink-dim: #3a342c` → smoke 0/3,
  restored → 3/3).
- The visually-hidden announcer no longer contributes a pair: 558 audited pairs
  became 555, exactly the three-cell announcer row.
- `modalBackground` isolation is asserted on the rendered spar cell in all three
  viewports after the probe was aligned with visible-sibling isolation.
- The handbook keyboard contract, the reset/Hall/give-up names, and the live
  invite on the shared helper are covered by unit tests and the source guard.

## Visual evidence

11 captures at 1440×900, 393×852 and 852×393 under
`.conductor/media/20261203-accessibility-baseline/`; no horizontal overflow at
any viewport, console 0 errors / 0 warnings, and vision inspection confirmed
readable secondary text with the hierarchy intact.

## Known limitation

The graduation confirm, Hall of Fame, and Nursery need a full-career champion;
they are covered by DOM tests (`graduation/modal.test.ts`, `flow.ts`, `hall.ts`,
`nursery.ts`) and the Phase 3 source guard rather than a live browser run. This
is stated, not hidden.
