# Phase 3 verification — integrated and visual proof

Track: `20261128-ranch-overflow-dock`
Branch: `fix/20261128-ranch-overflow-dock`
Phase base / head: `8b990858a7d47b8b2672dfd5bf5a8e8e5b9b683c` / `8b990858a7d47b8b2672dfd5bf5a8e8e5b9b683c`
Rework base / head (attempt 1): `321c2f959c884d894e1f14738bb0262cb4e0143a` / `8260b2304d7be6b79eb5fcc35635cec187772335`
Date: 2026-11-29

> This file preserves the failed evidence-only attempt as the baseline. Rework attempt 1 repaired the two diagnosed CSS defects and re-ran every gate; its final verdict and evidence are in the last section.

## Result (initial attempt, preserved)

Evidence-first phase executed with **no source, test, CSS, dependency, save-fixture, or Conductor-state edits**. The full acceptance gate is green and the browser matrix produced 45/45 passing state snapshots across all three required viewports, with zero console errors/warnings and zero horizontal-scroll states. Four explicit browser hit-layer checks failed and three real `.dock-head` clicks were intercepted at `852×393`; these are disclosed as residual source-level findings below. No unscoped repair was attempted.

## Commands and exact results

| Command | Exit | Result |
| --- | --- | --- |
| `bun run verify && bun run build` | 0 | `bun test`: **4737 pass, 1 skip, 0 fail**, 685688 `expect()` calls, `Ran 4738 tests across 448 files [120.58s]`; Biome `Checked 1069 files in 1261ms. No fixes applied.`; determinism gate `OK` for all 21 species/stages plus 5 props, seed 42 digests match; build `✓ 444 modules transformed`, `dist/index.html 2.13 kB`, `index-Cdi1Pg1O.css 73.48 kB`, `index-CWv4byl6.js 1,118.65 kB` (gzip 310.80 kB), `✓ built in 865ms`, only the pre-existing non-fatal `>500 kB` chunk advisory. |
| `bun test --check --parallel=4 --timeout 120000 apps/client/src/hud/panel-accordion.test.ts apps/client/src/hud/shell.test.ts apps/client/src/hud/dock-collapse.test.ts` | 0 | Regression re-run: **74 pass, 0 fail, 263 `expect()` calls**, `Ran 74 tests across 3 files [441.00ms]`. |
| `bun test --check --timeout 120000 apps/client/src/module-size.test.ts` | 0 | **5 pass, 0 fail, 15 `expect()` calls**, `Ran 5 tests across 1 file [392.00ms]`; 12 KB client-module cap still satisfied. |
| `playwright-cli run-code --filename=.conductor/evidence/20261128-ranch-overflow-dock/panel-matrix.js` | 0 | **45 snapshots, 0 failed**; **24 checks, 20 passed, 4 failed**; 3 intercepted-real-click records; 7 screenshots; 0 console errors, 0 console warnings; 0 offscreen interactive elements in captured states; 0 horizontal-scroll states. Full machine report: `.conductor/evidence/20261128-ranch-overflow-dock/panel-matrix-results.json` (gitignored scratch). |

The browser was driven against `bun run dev`, whose output reported `VITE v8.3.4 ready in 528 ms` and `Local: http://localhost:5173/` before navigation. The scratch script is gitignored and is not part of the commit.

## Scope audit

`git diff --stat 46e78d86b1680b649b850610bf8f04d3fe4fb77a..HEAD`: 15 files, 1072 insertions, 114 deletions.

- Code/test files (7): `apps/client/src/hud/dock-collapse.ts`, `dock-collapse.test.ts`, `overflow.ts`, `panel-accordion.ts`, `panel-accordion.test.ts`, `shell.ts`, `shell.test.ts`.
- Conductor docs (8): `roadmap.md`, `tracks.md`, track `index.md`, `metadata.json`, `plan.md`, `spec.md`, `verification/phase-1.md`, `verification/phase-2.md`.
- No sim, save-schema, dependency, lockfile, generated-artifact, copy, action-order, or handler-target change. The source diff audit confirmed the single shared accordion controller wiring and preserved copy/action order.

## Real browser matrix

Ranch state was reached through the real draft flow (chose `Ember Drake`), not a seeded save; the localStorage session survived reloads, so no temporary save fixture and no tracked fixture were added. All assertions use scoped HUD selectors. A captured state is "open" only when the panel is not collapsed/hidden **and** computed `display`, `visibility`, `opacity`, and bounding box make it visible; sampling waits out the 0.16 s delay + 0.5 s fill-both `settle` animation.

### Passing state evidence (45/45 snapshots)

- **393×852 portrait:** creature alone, More alone, Actions alone; all six directed conflict orders (More→Actions, Actions→More, More→creature, creature→More, creature→Actions, Actions→creature) and a three-panel order (More→creature→Actions); the original More→Actions state; More Escape; picker open/Escape; Actions close clears `pickerOpen`; programmatic close from dock and from More; rotation/reload states. Every single-open state had exactly one panel open with matching `aria-expanded` and the other two `false`; `documentElement.scrollWidth == body.scrollWidth == innerWidth == 393`; `offscreen: []`.
- **852×393 short landscape:** direct load reconciled to **Actions only**; creature alone, More alone, Actions alone; all six directed conflict orders and a three-panel order; More Escape; phone↔short preservation of open Actions and of open More. All single-open snapshots had matching ARIA, `scrollWidth == innerWidth == 852`, and `offscreen: []` after the dock's own scroll surface was scrolled to bring its CTA into the captured state.
- **1440×900 desktop:** initial defaults remained creature + More + Actions all open; each panel could be independently closed and reopened; `scrollWidth == innerWidth == 1440`, `offscreen: []`. Returning from phone restored independence without forcing closures.

### Passing behavioural checks (20/24)

`desktop-defaults-all-open`, `desktop-independence`, `desktop-to-phone-actions-preserved`, `phone-more-focus-first-chip`, `phone-more-escape-returns-focus`, `phone-all-conflict-orders-single-open`, `phone-picker-opens`, `phone-picker-escape-unchanged`, `phone-closing-actions-clears-picker`, `phone-programmatic-close-focus-out-of-hidden-dock`, `phone-programmatic-close-focus-out-of-hidden-more`, `short-landscape-direct-init-actions-only`, `short-all-conflict-orders-single-open`, `phone-short-phone-preserves-actions`, `phone-short-phone-preserves-more`, `phone-to-desktop-restores-independence`, `hit-portrait Actions feed control`, `hit-portrait creature control`, `hit-portrait More stable chip after dismissing callout`, `hit-short landscape More first chip`.

Concrete hit-test results: portrait Feed at center `[110,321]` and portrait creature control at `[156,264]` both resolved to the intended element with `trial: "pass"`; portrait More `Stable` chip at `[93,313]` resolved to `kit-chip is-dim stable-chip` with `trial: "pass"`; short-landscape More first chip at `[81,271]` also received its own click. More focuses `BUTTON.kit-chip … Handbook` on open and Escape returns focus to `.overflow-toggle`. Picker Escape leaves `pickerOpen=false` and focus on the train button; closing Actions while the picker is open leaves `display:none` and `data-picking="false"`. Programmatic closes left focus on `.overflow-toggle` / `.dock-head`, never inside the hidden panel.

### Failed checks and hit-layer findings (4/24) — source-level, not repaired

1. `hit-portrait More first chip with day-1 callout` — center `[77,260]`, `document.elementFromPoint` returned `Ember Drake` / `.creature-name`, `receives:false`.
2. `hit-portrait More first chip after dismissing callout` — same center and same `.creature-name` interception after the `Got it` callout was dismissed. The second More chip (`Stable`) is reachable, so at least one actionable control in the More panel is proven clickable; the first chip overlap remains.
3. `short-landscape-dock-hit-layer` — `getComputedStyle(.command-dock).pointerEvents === "none"` (parent `.hud-stack` also `none`); at `.dock-head` rect `[493,22,821,43]`, `elementFromPoint` returned `BUTTON.spar-button kit-chip`. `git show 46e78d86b1680b649b850610bf8f04d3fe4fb77a:apps/client/src/ranch.css` shows the same base/short-landscape pointer-events rules, so this is **pre-existing**, not introduced by this track.
4. `hit-short landscape Actions feed control` — center `[573,82]`, `elementFromPoint` returned an element with empty text/class (the three.js canvas), `receives:false`.

Related real-click records: three `locator.click` timeouts on `.dock-head` at `852×393` (5 s each) were recorded with `which:"dock"`; the script used a programmatic click fallback so the remaining accordion matrix could be measured, and each interception is preserved in `pointerFailures`. Earlier sampling before scrolling the short-landscape dock showed the `.kit-cta` "Advance Day" rect `[493,360,821,404]` at `852×393`; the CTA is reachable by scrolling the dock's existing internal scroll surface (`max-height: calc(100dvh - 146px); overflow-y:auto`), which is pre-existing behaviour.

All 45 captured states reported 0 console errors, 0 console warnings, `horizontalScrollStates: []`, and `offscreenTotal: 0` after the scroll normalization described above.

## Screenshot inventory

All seven committed PNGs are under `conductor/tracks/20261128-ranch-overflow-dock/verification/`:

- `phase-3-desktop-independent.png` — `1440×900`, all three panels independently open.
- `phase-3-portrait-actions.png` — `393×852`, Actions open.
- `phase-3-portrait-creature.png` — `393×852`, creature plate open.
- `phase-3-portrait-more.png` — `393×852`, More open after the grid-seat repair, with the collapsed creature head and Actions header clear of the sheet.
- `phase-3-portrait-more-to-actions.png` — `393×852`, after More→Actions, proving the original conflict is closed.
- `phase-3-short-actions.png` — `852×393`, direct-load Actions only.
- `phase-3-short-more.png` — `852×393`, More open with Actions closed.

## Deviations

- No source/CSS/test/dependency/fixture edits; no deviation from the evidence-only boundary.
- The gitignored scratch script and JSON report live under `.conductor/evidence/20261128-ranch-overflow-dock/` and are not committed. No root-level screenshots were added.

## Residual risk / required primary decision

- **R1 (new observation, unfixed):** at `393×852`, the collapsed creature head overlaps the first More chip (`Handbook`) at `[77,260]`; the `Stable` chip below is clickable. Root cause was not bisected against the base and no CSS repair was attempted.
- **R2 (pre-existing, confirmed against base):** at `852×393`, the dock inherits `pointer-events:none`, so real pointer clicks on `.dock-head` and care buttons are intercepted by the canvas; accordion state still changes via programmatic activation, but real-user hit behavior is broken.
- **R3 (pre-existing):** short-landscape "Advance Day" requires scrolling the dock's internal scroll surface to be on-screen.
- **R4 (pre-existing):** build emits the non-fatal `>500 kB` chunk advisory.

Because R1/R2 violate the no-occlusion mobile bar despite green state exclusivity, this phase reports **failed** for full browser acceptance and hands the diagnostics back for a scoped source decision. No unscoped source edit was made.

## Rework attempt 1 (CSS hit-layer repair) — final result

### Diagnosis and smallest repair

Both initial hit-layer findings were real CSS defects and were repaired under the rework brief; neither is waived as a pre-existing residual.

- **R1 — phone More chips occluded (393×852):** the phone `.hud-ranch` grid declares `grid-template-areas: "motion" "lineage" "callout" "stack"`, but the static flex `.hud-stack` had no `grid-area`, so it auto-placed under More and the collapsed creature head covered the More sheet. Repair: add `grid-area: stack;` to the phone `.hud-stack` rule in `apps/client/src/ranch.css`.
- **R2 — short-landscape dock unclickable (852×393):** `.hud-ranch` and `.hud-motion` are `pointer-events:none`, and `.command-dock` never re-enabled hits (unlike `.creature-plate`), so the canvas intercepted `.dock-head` and the Feed control. Repair: add `pointer-events: auto;` to the base `.command-dock` rule in `apps/client/src/ranch.css`.

### TDD source assertions (red → green)

Two source-seam tests were added to `apps/client/src/hud/shell.test.ts` before the CSS edit:

- `expect(style).toMatch(/\.hud-stack \{[^}]*grid-area: stack/)`
- `expect(style).toMatch(/\.command-dock \{[^}]*pointer-events: auto/)`

| Command | Exit | Result |
| --- | --- | --- |
| `bun test --check --timeout 120000 apps/client/src/hud/shell.test.ts` (before CSS edit) | 1 | **13 pass, 2 fail**, 57 `expect()` calls, `Ran 15 tests across 1 file`; both new assertions failed as intended. |
| `bun test --check --timeout 120000 apps/client/src/hud/shell.test.ts` (after CSS edit) | 0 | **15 pass, 0 fail**, 57 `expect()` calls, `Ran 15 tests across 1 file [261.00ms]`. |
| `bun test --check --parallel=4 --timeout 120000 apps/client/src/hud/panel-accordion.test.ts apps/client/src/hud/shell.test.ts apps/client/src/hud/dock-collapse.test.ts` | 0 | **76 pass, 0 fail**, 265 `expect()` calls, `Ran 76 tests across 3 files [432.00ms]`. |
| `bunx biome check apps/client/src/hud/panel-accordion.ts apps/client/src/hud/panel-accordion.test.ts apps/client/src/hud/shell.ts apps/client/src/hud/shell.test.ts apps/client/src/hud/overflow.ts apps/client/src/hud/dock-collapse.ts apps/client/src/hud/dock-collapse.test.ts apps/client/src/ranch.css` | 0 | **Primary re-run:** `Checked 8 files in 49ms. No fixes applied.` The subagent's shell denial is closed by this exact primary invocation. |
| `bun test --check --timeout 120000 apps/client/src/module-size.test.ts` | 0 | **5 pass, 0 fail**, 15 `expect()` calls, `Ran 5 tests across 1 file [406.00ms]`; 12 KB cap still satisfied. |
| `bun run verify && bun run build` | 0 | **4739 pass, 1 skip, 0 fail**, 685690 `expect()` calls, `Ran 4740 tests across 448 files [139.34s]` on the primary acceptance re-run; Biome `Checked 1069 files in 1651ms. No fixes applied.`; voxel determinism gate OK for 21 species/stages plus 5 props, seed 42 digests match; build `✓ 444 modules transformed`, `index-CtZsKuxw.css 73.51 kB` (gzip 14.20 kB), `index-BHwO1pYU.js 1,118.65 kB` (gzip 310.80 kB), `✓ built in 799ms`, only the pre-existing non-fatal `>500 kB` advisory. The two additional passes over the initial 4737 are the new source-seam assertions. |
| `playwright-cli run-code --filename=.conductor/evidence/20261128-ranch-overflow-dock/panel-matrix.js` | 0 | **47 snapshots, 0 failed; 32 checks, 32 passed, 0 failed; 0 real-click failures; 7 screenshots; 0 console errors, 0 console warnings; 0 offscreen interactive elements; 0 horizontal-scroll states.** Final machine report: `.conductor/evidence/20261128-ranch-overflow-dock/panel-matrix-results.json` (gitignored scratch). |

### Strengthened browser proof

The gitignored scratch script was strengthened before the final run, without changing source:

- `hit()` calls `scrollIntoViewIfNeeded()` and settles before sampling, so the short-landscape scroll surface is measured where Playwright would actually click.
- More-panel proof sweeps **every visible enabled chip** (`.hud-overflow button:not([disabled]):visible`) with the day-1 callout present and after dismissing it, and checks the More panel's rects no longer intersect the collapsed creature head or dock head (`phone-more-panel-clears-collapsed-plates`).
- Short-landscape proof checks `.command-dock` pointer-events, hit-tests `.dock-head` and the Feed control, then performs **real** `.dock-head` clicks to close and reopen Actions (`short-actions-real-click-closed`, `short-actions-real-click-reopened`, `short-landscape-dock-head-real-click`). `no-real-click-fallbacks` fails the matrix if any click needed a programmatic fallback.

Final hit receipt: portrait More chips 1/2 with and without the callout and the `Stable` chip all resolved to their intended `.kit-chip` elements with `trial:"pass"`; short-landscape `.dock-head` at center `[657,124]` resolved to `dock-head`, and Feed at `[573,173]` resolved to `kit-button`, both with `trial:"pass"`. All 47 snapshots kept matching ARIA, `scrollWidth == innerWidth`, `offscreen: []`, and a clean console. The seven committed PNGs were recaptured from the repaired build; paths are unchanged from the inventory above.

### Rework scope and residual risk

Source repair commit `298f87bddf0a40e0ec4de22d5dfc6dadc3920bb2` touches only `apps/client/src/ranch.css` (two declarations) and `apps/client/src/hud/shell.test.ts` (two assertions); evidence commit `8260b2304d7be6b79eb5fcc35635cec187772335` refreshes the verification files and screenshots. No sim, save-schema, dependency, lockfile, Conductor-state, or generated-file change. The only remaining risks are the pre-existing non-fatal `>500 kB` chunk advisory and the short-landscape `Advance Day` CTA requiring the dock's existing internal scroll surface; R1 and R2 are closed. The primary independently re-ran the exact scoped Biome command clean, the scoped HUD suite at 76/0, module-size at 5/0, and the full gate/build at 4739/1/0 and exit 0. A primary pixel/DOM spot-check also confirmed the portrait lineage detail ends above the More sheet (`bottom 223 < top 229`) and the Hall of Fame control receives its own hit; the apparent screenshot overlap was not an interactive occlusion. With all required gates and the strengthened browser matrix green, rework attempt 1 changes this phase's verdict to **verified**.
