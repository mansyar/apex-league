# UI regression harness

Drives the **production client build** in real Chromium and checks responsive
layout, console noise, failed requests and touch behaviour. Each cell is one
scenario in one viewport, in its own browser context, so no run can inherit a
previous cell's state. Scenarios start from empty storage, except
`mature-ranch` and `ranch-accordion`, which seed a fresh copy of a committed
v27 fixture (see Seeding).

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
bunx playwright install chromium
```

The harness uses the local `playwright` library from the root dev dependencies
and serves `apps/client/dist` from an in-process loopback server. Chromium must
match that Playwright version; a missing browser fails setup with the install
command above as guidance.

## Module layout and callout hardening

The harness is split into cohesive modules under the 16 KB raw-byte cap enforced
by `scripts/ui-regression/module-size.test.ts` (test files are exempt). `run.ts` remains the CLI entry (`--tier`, `UI_SCENARIO`, `UI_VIEWPORT`)
and re-exports its test-facing helpers; matrix/selection/violation logic lives
in `run-matrix.ts`, `run-selection.ts`, `run-violations.ts` and per-scenario
`run-cell-*.ts` modules. `actions.ts` keeps the public action surface while
action families live in `action-*.ts`; `callout.ts` owns callout dismissal,
`action-outcome.ts` owns shared outcome types, `cloud-error-*.ts` own the local
fake cloud API, scenario support/seeding helpers, and evidence reporting, and
`a11y-probe*.ts` own the injected contrast probe plus its helper/style modules.

`dismissCallout` in `callout.ts` follows a bounded retry budget (up to five
dismissals with a 2 s settle wait) and treats a changed callout text as a
repainted next hint rather than failing on an intermediate visible state.
Already-hidden or button-less callouts return immediately. Deterministic
fake-`PageLike` tests in `callout.test.ts` cover hidden/absent paths, click →
repainted hint → eventual hide, and exhausted-budget behavior without sleeps,
timers or network.

## Matrix

Five scenarios × three viewports = 15 cells.

| Scenario         | What it drives                                                                 |
| ---------------- | ------------------------------------------------------------------------------ |
| `starter-ranch`  | A fresh save's first ranch: board, roster and opening actions                   |
| `mature-ranch`   | A mature stable with a Silver league (seeded fixture): days advance and cups play via the UI |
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

The smoke tier is a fast proxy for end-to-end health, not exhaustive coverage.
It is not a release gate; the full matrix stays the pre-merge check on `main`.

Measured on the development workstation during the DX track (2026-12-18,
in-process harness + seeded fixture): the smoke tier finished 3/3 in **~23 s
wall-clock including the client build** (cells 4.8–22.6 s); one PR shard
(`UI_SCENARIO=spar-arena`) finished 3/3 in **~32 s including build**; mature
cells ran **54–100 s** each; and the full 15-cell matrix finished 15/15 in
**~225 s including build**. The seeding change is what brought a mature cell
down from ~11 minutes.

CI splits the tiers across jobs instead of running the matrix as one job:

- **Pull request** — the 12 non-mature cells as four scenario shards
  (`starter-ranch`, `ranch-accordion`, `modal-focus`, `spar-arena`), one job
  each, `bun run test:ui:pr` plus `UI_SCENARIO`.
- **`push: main` and the nightly schedule** — the 3 mature cells as three
  viewport shards, one job each, `bun run test:ui:mature` plus `UI_VIEWPORT`.
- **`UI regression (browser matrix)`** — an aggregator job that keeps the
  branch-protection check name. A bare matrix reports `... (1)`, `... (2)` and
  so on, which would leave the required context unsatisfied forever.
- **Browser install** — UI jobs install the repo Playwright Chromium
  (`bunx playwright install --with-deps chromium`) with the browser binaries cached via
  `actions/cache` keyed on `bun.lock`. There is no global `@playwright/cli`
  install in CI UI jobs; the pinned Bun version and frozen installs are
  unchanged.

The browser jobs are skipped only when every changed path is `conductor/**`,
`docs/**` or a top-level `*.md`; any other path — including a workflow or script
change - runs the matrix. `Verify` runs on every pull request that touches a path
outside `conductor/`; a conductor-only pull request skips its gate steps while the
job still concludes.

`UI_SCENARIO` and `UI_VIEWPORT` accept comma-separated lists. Each entry is
trimmed, duplicates are dropped, and the selection is always the tier's cells
intersected with the selected scenarios and viewports: a filter can narrow a
tier, never widen it. Order in the report stays scenario-major, then the
viewport order above.

`UI_CONCURRENCY` bounds how many cells run in parallel (default `2`, ceiling
`8`). Every cell has its own browser context; scenarios other than
`mature-ranch` and `ranch-accordion` start from empty storage, and those two
start from a fresh copy of the seeded fixture. The report and `a11y.json` stay
in matrix order regardless of completion order.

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

## Seeding

`mature-ranch` does not play a fresh save up to Silver through the UI. It
seeds a committed, deterministic fixture — PII-free synthetic save data at
schema v27, Silver-capable — into the cell's fresh browser context before the
app boots, through the same storage the real save loader reads:

- Fixture: `fixtures/mature-ranch-v27.json` (1,434 bytes,
  sha256 `b2acf27775dfd949f858b77010b60b7d20ba9635f822e07cd7e9c5793547b21d`).
  It carries the fresh `arenaCamera: "spectator"` default.
- Generator: `bun scripts/ui-regression/fixture.ts` rebuilds the fixture
  byte-identically (asserted by `fixture.test.ts`) and validates it through
  the real `loadSave` schema path before writing.
- Every run seeds a fresh copy; the committed fixture is never mutated by a
  cell. A version mismatch or corrupt fixture fails setup with a clear error
  and exit 1 — never a partial pass.
- `starter-ranch` intentionally stays on fresh-save progression, so the
  first-run flow keeps real coverage. All mature assertions are unchanged;
  only the starting state is seeded.
- `ranch-accordion` seeds the same validated fixture through
  `accordionSeedPayload`, adding one pending league reward and marking the two
  boss hints seen so the Gift, More and picker panels stay available across the
  panel-order matrix.

### Arena camera evidence probe

`bun scripts/ui-regression/spectator-evidence.ts` (after a client build) seeds
the same v27 fixture, captures the always-visible Settings Arena camera control
at desktop 1280×800 and phone 393×852, cycles Spectator -> Cinematic ->
Broadcast -> Spectator, verifies each mode persists across reloads, and enters
seeded Spar bouts in all three modes with idle/impact Spectator screenshots,
rAF frame-time summaries, WebGL probes, console and failed-request counts. Mid-bout
it opens Settings from the docked arena rail, asserts the 44 px Settings opener
is visible, hit-testable and clear of both battle plates, cycles the camera while
the modal stays open, proves the live arena behind the sheet changes by PNG
pixel diff (masking the sheet, against a baseline of battle motion), saves
`spectator-<viewport>-arena-settings.png`, and closes without new console errors.
It repeats the mid-battle Settings pass inside a Cup bout (`cupArenaSettings`,
saving `spectator-<viewport>-cup-arena-settings.png`) and checks that the Cup
overlay is still battling (`.cup-overlay.cup-battling`) when the rail is
measured.
It writes `spectator-evidence.json` (`spectator-evidence/v1`) and PNGs under
`.conductor/evidence/20261222-arena-spectator-view/`, then exits non-zero on
any console error or failed request (an `ERR_ABORTED` range-request cancel on
`/audio/music/` during reload/crossfade is media transport noise, not a failed
asset, and is ignored). `spectator-evidence-model.ts` holds the
pure labels/order/seed/report helpers, covered by `spectator-evidence.test.ts`;
`spectator-evidence-arena.ts` drives the mid-bout Settings pass and
`spectator-evidence-png.ts` compares screenshots.

## Espresso DOM seams

The harness drives the Espresso Trailkeeper DOM (`apps/client/src/ui/tokens.css`
as the single token source plus the ordered `ui/kit*.css` primitive modules;
track `20261220-espresso-trailkeeper-ui`). Client stylesheets are split along
screen/primitive seams and guarded at 16 KB raw bytes by
`apps/client/src/css-size.test.ts`, with import/cascade order pinned in
`main.ts`. Selectors the probes and actions depend on:

| Surface | Selectors driven by the harness |
| --- | --- |
| Ranch shell | `.hud-identity`, `.hud-day-meter`, `.hud-rail`, `.compass-ribbon`, `.overflow-toggle` / `.hud-overflow` |
| Partner folio | `.pet-segment` (toggle), `.pet-folio` (panel), `.rename-button`, `.folio-close` |
| Training picker | `.ribbon-train` (trigger), `.picker` (panel) |
| Settings modal | `.settings-chip` (open), `.settings-modal`, `.settings-camera-row`, `.camera-chip`, `.settings-close` |
| Shared kit | `.kit-modal-box`, `.kit-tab`, `.kit-chip`, `.kit-button`, sheet header/footer classes |

The `ranch-accordion` panel mapping keeps the three-panel six-order matrix:
`creature` → folio, `overflow` → More, `dock` → training picker, and
`dock.expanded` reports the Compass Ribbon visible. Contrast probes measure the
Espresso tokens rendered in the built client; update this table when the shell
selectors change.

## Reading a failure

The terminal prints one line per cell:

```text
ui: starter-ranch/phone-portrait: pass 9.4s
ui: mature-ranch/desktop: fail 96.2s
ui: mature-ranch/desktop: <violations joined by "; ">
ui: RESULT fail 14/15
```

Then a JSON summary naming the report path. Start from `report.json`
(`schema: ui-regression/v1`): each result carries `violations`, `screenshot`,
`console` counts, failed `requests`, `layout` (width/height/overflow) and
`touch`. Open the per-cell PNG (`<scenario>__<viewport>.png`) to see what the
assertion measured; mid-flow stills (`<label>__<viewport>.png`) show the step
that failed.

In CI the same directory is uploaded as the failure artifact when a browser job
fails — `ui-regression-failure-<scenario>` for a pull-request shard and
`ui-regression-mature-failure-<viewport>` for a mature one — so the report and
screenshots survive the red run, per shard.

## Accessibility assertion

Every cell also samples the rendered text pairs in the DOM and checks them
against WCAG AA. The probe writes `a11y.json` next to `report.json` (same
schema `ui-regression/a11y/v1`), and `run.ts` merges the result into the cell:
one non-exempt pair below its threshold makes the cell fail, with a violation
of the form

```text
<selector> [default] 3.90:1 < 4.5:1
```

Selector, interaction state (`default`, `hover`, `focus`, `focus-visible`,
`selected`), measured ratio and threshold. Messages are sorted and
de-duplicated, so the same DOM always produces the same violation list. Body
text is asserted at **4.5:1**; text the probe classified as large (≥ 24 px, or
≥ 18.66 px bold) at **3:1**. A failing cell still writes its screenshot and
report normally, and `UI_FORCE_FAIL` is applied after the contrast check so a
forced failure cannot mask a real one.

Two rows are deliberately not asserted:

- **Disabled controls** are exempt under WCAG 1.4.3, which does not require
  contrast for inactive components. The probe marks a row disabled when it
  matches `[disabled]`, `[aria-disabled="true"]` or `.is-disabled`; the cell
  assertion skips it, so the audit reports `exempt` instead of `fail`.
- **Visually hidden text** is excluded at collection time. The standard
  clipped recipe (`position: absolute`, ≤ 1 px box, `overflow: hidden` plus
  `clip`/`clip-path`) is not presented visually, so measuring its colour would
  invent a failure. `aria-hidden`, `inert`, `display: none`,
  `visibility: hidden`, `opacity: 0` and `content-visibility: hidden` are
  excluded the same way.

Rows whose colour or background could not be resolved are reported as
`unmeasured`, not failures; the same is true of a non-finite or zero ratio.

The modal scenario additionally asserts the dialog contract in
`ranch.ts`/`ranch.test.ts`: the opened dialog has a non-empty accessible label
and `aria-modal`, focus enters it and stays on a visible control, the scrim
intercepts the hit test, every real background sibling is `inert` *and*
`aria-hidden`, and on close the background is restored and focus returns to
the invoker with the label normalised.

### Seed a contrast failure

The assertion is falsifiable on the smoke tier without editing app code. Pick
one token used on `starter-ranch/desktop`, set it to a failing colour, run the
smoke tier, read the failure, then revert:

```sh
# 1. Edit one token, e.g. lower the contrast of --espresso-mist in
#    apps/client/src/ui/tokens.css (the starter ranch's body copy).
# 2. Run the tier the primary owns:
bun run test:ui:smoke
# 3. The affected cell must fail with a message like:
#    ui: starter-ranch/desktop: <selector> [default] 3.00:1 < 4.5:1
# 4. Revert the token and confirm the tier passes again.
```

The unit-level equivalent is the seeded pair in `a11y-report.test.ts`
(`ratio: 3, large: false`), which asserts that `a11yViolations` returns the
message for a 3.0 ratio on the 4.5 body threshold.

## Runtime

Measured on the development workstation during the DX track (2026-12-18,
in-process harness, seeded fixture): **15/15 cells in ~225 s wall-clock
including the client build** (1,267 a11y pairs). Smoke is ~23 s, a PR shard
~32 s, and mature cells 54–100 s each. Before seeding, a mature cell took
~11 minutes because it played a fresh save to a Silver league through the
in-game controls; the committed v27 fixture replaced that progression cost
without weakening any assertion.

Targets: local smoke ≤ ~60 s, PR shard ≤ ~5 min, mature cell ≤ ~5 min — all
met locally with headroom. CI shard timings vary with runner size. The tier
split remains the shape of CI: no pull-request shard carries a mature cell.
The browser jobs remain separate from `Verify` regardless: a long browser
matrix must never delay the fast type/test gate, and a failing `Verify` must
not hide the browser result.
