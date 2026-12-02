# UI regression harness

Drives the **production client build** in real Chromium and checks responsive
layout, console noise, failed requests and touch behaviour. Each cell is one
scenario in one viewport, in its own browser session with empty storage, so no
run can inherit a previous cell's state.

## Run it

```sh
bun run test:ui
```

From the repository root. The script builds the client
(`bun run --filter @apex/client build`), serves `apps/client/dist` on an
ephemeral port, runs the matrix and writes its evidence under
`.conductor/evidence/20261130-responsive-ui-regression/`. Exit code 0 means
every cell passed; 1 means any cell or the build setup failed.

Prerequisites:

```sh
bun install --frozen-lockfile
bun install --global @playwright/cli@0.1.22
playwright-cli install-browser chromium --with-deps
```

`playwright-cli` is the **command**; the package is `@playwright/cli`. The
unscoped `playwright-cli` on npm is an unrelated 2020 prototype with no 0.1.22
release, so installing that name fails and the browser never installs.

## Matrix

Five scenarios × three viewports = 15 cells.

| Scenario         | What it drives                                                                 |
| ---------------- | ------------------------------------------------------------------------------ |
| `starter-ranch`  | A fresh save's first ranch: board, roster and opening actions                   |
| `mature-ranch`   | A mature stable with a Silver league: days advance and cups play via the UI     |
| `ranch-accordion`| Ranch panels open, close, and advance through their step order                  |
| `modal-focus`    | A modal opens, traps focus, and closes without losing the page                  |
| `spar-arena`     | Spar setup, a bout, and the return to the ranch                                 |

| Viewport         | Size    | Touch |
| ---------------- | ------- | ----- |
| `desktop`        | 1440×900 | no    |
| `phone-portrait` | 393×852  | yes   |
| `phone-landscape`| 852×393  | yes   |

## Tiers and filters

`--tier <name>` selects a named cell set, and the three local scripts wrap the
common ones (each builds the client first, like `test:ui`):

| Tier             | Cells                                                                                          | Use                                              |
| ---------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `smoke`          | 3: `starter-ranch/desktop`, `ranch-accordion/phone-portrait`, `spar-arena/phone-portrait`       | inner loop, `bun run test:ui:smoke`              |
| `pr`             | 12: every scenario except `mature-ranch`, in all three viewports                                | pull-request CI, `bun run test:ui:pr`            |
| `mature`         | 3: `mature-ranch` in all three viewports                                                        | `main` and nightly, `bun run test:ui:mature`     |
| `all` (default)  | 15: the full matrix                                                                             | pre-merge, `bun run test:ui`                     |

The smoke tier is a fast proxy for end-to-end health, not exhaustive coverage:
three cells finish in minutes, where the full matrix takes tens of minutes. It
is not a release gate; the full matrix stays the pre-merge check on `main`.

`UI_SCENARIO` and `UI_VIEWPORT` accept comma-separated lists. Each entry is
trimmed, duplicates are dropped, and the selection is always the tier's cells
intersected with the selected scenarios and viewports: a filter can narrow a
tier, never widen it. Order in the report stays scenario-major, then the
viewport order above.

```sh
UI_SCENARIO=modal-focus,spar-arena bun run test:ui
UI_VIEWPORT=desktop,phone-portrait bun run test:ui
UI_SCENARIO=ranch-accordion,modal-focus bun run test:ui:pr
```

An unknown `--tier`, an unknown list token, or an empty list entry (`"a,,b"`,
`","`, `" "`) is a **setup error**: the run fails every cell with the accepted
values named and exits 1. A tier/filter intersection that selects no cells is
also an error naming the tier and both filters, and a `UI_FORCE_FAIL` target
outside the final selection is rejected the same way. A run never reports
`pass 0/0`, and the matrix can never be empty.

`UI_FORCE_FAIL=<scenario>/<viewport>` marks one cell failed without breaking it,
to prove the failure path (report entry, screenshot and CI artifact upload)
still works:

```sh
UI_FORCE_FAIL=starter-ranch/phone-portrait bun run test:ui
```

The value is ignored unless it is exactly two non-empty segments. The forced
cell carries the violation `forced failure for evidence`.

## Reading a failure

The terminal prints one line per cell:

```text
ui: starter-ranch/phone-portrait: pass 28.2s
ui: mature-ranch/desktop: fail 654.5s
ui: mature-ranch/desktop: <violations joined by "; ">
ui: RESULT fail 14/15
```

Then a JSON summary naming the report path. Start from `report.json`
(`schema: ui-regression/v1`): each result carries `violations`, `screenshot`,
`console` counts, failed `requests`, `layout` (width/height/overflow) and
`touch`. Open the per-cell PNG (`<scenario>__<viewport>.png`) to see what the
assertion measured; mid-flow stills (`<label>__<viewport>.png`) show the step
that failed.

In CI the same directory is uploaded as the `ui-regression-failure` artifact
when the job fails, so the report and screenshots survive the red run.

## Runtime

This is a slow check by design, not a smoke test. Measured on the track's
development machine: **15/15 cells in about 47.9 minutes of cell time**, plus
~25 s to build the client. `mature-ranch` is the bulk of it — roughly 654 s per
viewport, ~33 minutes total — because it needs a real Silver league played
through the in-game controls. The other four scenarios total about ten minutes
across all three viewports.

The track's ten-minute target (NFR-4, on the GitHub Actions runner) is **not
met**; the measured deviation is recorded in the track's phase evidence rather
than bought by weakening an assertion or skipping cells. For that reason CI runs
this as its own `ui-regression` job, separate from `Verify`: a long browser
matrix must never delay the fast type/test gate, and a failing `Verify` must not
hide the browser result.
