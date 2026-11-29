# Integrated verification — ranch overflow dock

Track: `20261128-ranch-overflow-dock`
Branch: `fix/20261128-ranch-overflow-dock`
Phase: 3 (integrated and visual proof)
Date: 2026-11-29
Base / head: `46e78d86b1680b649b850610bf8f04d3fe4fb77a` (diff audit) / `8b990858a7d47b8b2672dfd5bf5a8e8e5b9b683c` (initial phase base and HEAD)
Rework base / head: `321c2f959c884d894e1f14738bb0262cb4e0143a` / `8260b2304d7be6b79eb5fcc35635cec187772335`
Review-fix R1 base / head: `11ba962070553e91f580851f8e76bbb9ccf1c2bc` / `2e5c6eeb2b28f729f7c62a5c8e404b65546ed3c2`
Review-fix R2 base / code head: `dbbb7441a8cb351f47e15dafce147bd3fd7c7e82` / `4694415f418d281c202f4ffaf56ecb1caf939abd`
Detailed evidence: `conductor/tracks/20261128-ranch-overflow-dock/verification/{phase-3.md,phase-R1.md}`

## Verdict

The initial evidence-only attempt below failed browser hit acceptance and is preserved for history. Rework attempt 1 repaired both diagnosed CSS defects with two declarations and two source-seam assertions. Review fix R1 closed the desktop visible-toggle focus regression; Round 2 then found and R2 fixed the complementary hidden-toggle case by gating the exemption on current layout visibility. Final primary gates are green: 4741 pass / 1 skip / 0 fail, exact scoped Biome clean across eight HUD/CSS files, and the real-browser matrix fully green (47/47 snapshots, 38/38 checks, zero real-click fallbacks, zero console errors/warnings, zero horizontal-scroll states). Exclusivity, ARIA agreement, focus contracts, viewport reconciliation, and no-occlusion hit receipt are proven at `393×852`, `852×393`, and `1440×900`. The integrated result is **verified** after both reworks.

## Requirement coverage

| ID | Coverage | Evidence |
| --- | --- | --- |
| FR-1 | Met | 45/45 browser snapshots: in both mobile tiers each of creature / More / Actions opens alone; all six directed pair orders and a three-panel order leave exactly one panel open with matching `aria-expanded`. |
| FR-2 | Met | Direct short-landscape load reconciles to Actions only; phone↔short↔desktop transitions never leave two mobile panels open; closing Actions clears the picker (`display:none`, `data-picking="false"`). |
| FR-3 | Met (after R2) | More focuses its first chip on open; Escape closes More and returns focus to `.overflow-toggle`; picker Escape keeps its behavior and train-button focus; desktop creature/Actions closes retain focus on their still-visible `.collapse-toggle`/`.dock-head`; phone-hidden controls and descendants move focus to a surviving control after programmatic close or desktop-to-phone reconciliation, never a hidden subtree. |
| FR-4 | Met | Source diff audit: one `createPanelAccordion` controller in `shell.ts`; `overflow.ts` routes toggle/Escape through injected actions; `dock-collapse.ts` exposes the explicit session seam. Unit tests cover the seams (74 pass / 263 expects). |
| FR-5 | Met | Desktop `1440×900` initial defaults unchanged and all three panels independently toggle; leaving mobile preserves session state (Actions open returns with the pair, independence restored at desktop). |
| NFR-1 | Met | Full gate green; module-size check 5 pass / 15 expects; diff audit found no sim, save-schema, dependency, lockfile, or generated-artifact change. |
| NFR-2 | Met (after rework) | Initial attempt was partial: first More chip intercepted at `393×852`, short-landscape dock inherited `pointer-events:none`. Rework added `grid-area: stack` to the phone stack and `pointer-events: auto` to the base dock; final matrix sweeps every visible More chip with/without the callout, hit-tests the short-landscape header and Feed control, and proves real `.dock-head` clicks. No h-scroll, no offscreen interactive, zero console errors/warnings in all 47 states. |
| AC-1 | Met | Every opening direction and closing Actions with the picker open verified in the browser matrix. |
| AC-2 | Met | Direct short-landscape init and all rotation/reload states verified, including Actions preserved when entering mobile and no multi-open mobile state. |
| AC-3 | Met | Focus and Escape checks listed under FR-3; hit-test controls and console checks recorded. |
| AC-4 | Met | Desktop independent-panel screenshot and snapshots. |
| AC-5 | Met (after rework) | All panels exercised alone and in every opening order at both mobile viewports; no h-scroll, clean console, and every probed interactive receives its intended click after the two CSS repairs. |
| AC-6 | Met | `bun run verify && bun run build` exit 0 and module-size check exit 0 with no out-of-scope diff. Primary re-ran the exact scoped Biome invocation clean across the eight HUD/CSS files; full `verify` checked all 1069 files clean. |

## Full gate

`bun run verify && bun run build` → exit 0 on the primary final-code re-run at `4694415f418d281c202f4ffaf56ecb1caf939abd`: 4741 pass, 1 skip, 0 fail, 685696 `expect()` calls across 448 files [138.37s]; Biome clean across 1069 files; voxel determinism gate OK for 21 species/stages and 5 props (seed 42); client build transformed 444 modules in 818 ms with only the pre-existing >500 kB chunk advisory. Regression re-runs: HUD scoped tests 78 pass / 271 expects; module-size test 5 pass / 15 expects; exact scoped Biome check clean across eight HUD/CSS files. Log: `.conductor/evidence/20261128-ranch-overflow-dock/phase-R2-primary-verify.log` (`verify-exit=0`, `build-exit=0`).

## Scope audit

`git diff --stat 46e78d86b1680b649b850610bf8f04d3fe4fb77a..HEAD` = 25 files, 1281 insertions, 114 deletions: eight HUD source/test files plus 17 Conductor roadmap/registry/spec/plan/metadata/evidence files. No sim, save schema, dependency/lockfile, action order, copy, handler target, or generated artifact changed. Phase 3's scoped source repair is limited to the two declarations in `apps/client/src/ranch.css` and two source-seam assertions in `apps/client/src/hud/shell.test.ts`.

## Responsive and focus proof

- **393×852:** creature, More, and Actions each open alone; More→Actions (the original conflict) leaves Actions open with More hidden; every directed pair order plus a three-panel order measured. Feed and creature controls hit-tested with the intended element receiving the click; More's `Stable` chip also hit-tested successfully. More first-chip focus and Escape/focus return measured. Picker Escape and picker clearing measured.
- **852×393:** direct load reconciles to Actions only; all three panels alone and all conflict orders measured; phone↔short preserves open Actions or open More as applicable; short-landscape More chip hit-tested successfully. The dock is an internal scroll surface; after scrolling, captured states have no offscreen interactive.
- **1440×900:** all three panels independently open by default and via toggles; real click and keyboard closes retain focus on `.collapse-toggle`/`.dock-head`; focusing the creature toggle before resizing to phone moves focus to the surviving dock after the plate becomes hidden; no h-scroll, clean console.
- Initial 45 captured states: `documentElement.scrollWidth == body.scrollWidth == innerWidth`, zero console errors/warnings, `offscreen: []`; `aria-expanded` agrees with visible state in every single-open state. The final rework matrix expands this to 47 snapshots/32 checks; R1 adds four focus regressions and R2 adds two hidden-toggle regressions, bringing the final matrix to 38/38 checks.

## Screenshots

`phase-3-desktop-independent.png`, `phase-3-portrait-actions.png`, `phase-3-portrait-creature.png`, `phase-3-portrait-more.png`, `phase-3-portrait-more-to-actions.png`, `phase-3-short-actions.png`, `phase-3-short-more.png` — all under `conductor/tracks/20261128-ranch-overflow-dock/verification/`. The scratch browser script and its JSON report are gitignored under `.conductor/evidence/20261128-ranch-overflow-dock/` and are not committed.

## Initial failure findings (superseded by rework)

1. Portrait `393×852`: the collapsed creature head intercepts clicks at the More sheet's first chip center `[77,260]` even after the day-1 callout is dismissed; the second chip (`Stable`) remains reachable. Root cause not bisected against base.
2. Short landscape `852×393`: `.command-dock` and its parent inherit `pointer-events:none`; `.dock-head` clicks time out and the feed control's center resolves to the canvas. Confirmed pre-existing by `git show 46e78d86b1680b649b850610bf8f04d3fe4fb77a:apps/client/src/ranch.css`.
3. Short-landscape `Advance Day` CTA requires scrolling the dock's existing internal scroll surface (pre-existing).
4. Build's >500 kB chunk advisory is pre-existing and non-fatal.

At the initial phase verdict, no source or CSS repair had been made because fixing R1/R2 required a scoped source change outside the evidence-only phase. The primary then authorized rework attempt 1, which closes both defects as recorded below.

## Rework attempt 1 (final)

The primary authorized a scoped repair of the two diagnosed CSS defects. Rework base was `321c2f959c884d894e1f14738bb0262cb4e0143a`; repair commit is `298f87bddf0a40e0ec4de22d5dfc6dadc3920bb2` and evidence commit is `8260b2304d7be6b79eb5fcc35635cec187772335`. Changes: `grid-area: stack;` on the phone `.hud-stack` rule and `pointer-events: auto;` on the base `.command-dock` rule in `apps/client/src/ranch.css`, plus two source-seam assertions in `apps/client/src/hud/shell.test.ts` added first and proven red (`13 pass / 2 fail`) before the CSS edit and green (`15 pass / 0 fail`) after it. The primary rework diff from the rework base is 11 files, 75 insertions, 6 deletions, confined to the expanded Phase 3 touches and evidence.

Re-verification: scoped HUD regression `76 pass / 0 fail / 265 expects`; module-size `5 pass / 0 fail / 15 expects`; primary `bun run verify && bun run build` exit 0 with `4739 pass / 1 skip / 0 fail` and 685690 expectations, Biome `1069 files` clean, determinism gate OK, build green with only the pre-existing chunk advisory. The primary re-ran the exact scoped `bunx biome check …` command over the eight HUD/CSS files: `Checked 8 files in 49ms. No fixes applied.` The subagent's shell-permission blocker is therefore closed.

Browser rework proof: `playwright-cli run-code --filename=.conductor/evidence/20261128-ranch-overflow-dock/panel-matrix.js` exit 0 — **47/47 snapshots, 32/32 checks, 0 real-click failures, 7 screenshots, 0 console messages, 0 offscreen interactives, 0 horizontal-scroll states**. The matrix now sweeps all visible enabled More chips with the day-1 callout present and dismissed, checks More-panel rects no longer intersect collapsed plates, hit-tests the short-landscape dock header and Feed control, and performs real close/reopen clicks on `.dock-head` with a check that forbids fallback clicks. All seven committed PNGs were recaptured. A primary DOM/pixel spot-check confirmed the portrait lineage detail ends at `y=223` while More begins at `y=229`, and both the lineage Hall of Fame control and More chips receive their intended hits after the callout is dismissed; the apparent PNG overlap was not an interactive occlusion. Full details and residual risks are in `phase-3.md`.

## Review fix R1 (history; predicate refined by R2)

Review F1 found that `keepFocusVisible()` moved focus away from still-visible desktop `.collapse-toggle` and `.dock-head` controls because they are descendants of the panel they close. Fix commit `2e5c6eeb2b28f729f7c62a5c8e404b65546ed3c2` first added an identity-only control exemption. Round 2 found that this exemption was too broad for phone-hidden controls, so R2 refined it with a visibility check. Evidence commit `d9d3a9e1b931c8668975d2aee1d3a26ea42a6cd0` records the R1 red/green proof.

The new source-seam test and browser checks failed first (76/1/266; three desktop focus failures), then passed (77/0/268; 47/47 snapshots and 36/36 checks). The phone guard proves a programmatic Actions open moves focus out of a CSS-hidden `.rename-button` subtree. Primary full gate/build passed at 4740/1/0; exact eight-file Biome passed; all seven PNGs were recaptured. No CSS, sim, save, copy, dependency, or unrelated source change was introduced. Full details: `phase-R1.md`.

## Review fix R2 (final)

Round 2 F2 found that R1's identity-only exemption could leave focus on `.collapse-toggle` after the creature plate became `display:none` at phone width. Fix commit `010b2e8ebf278e2430dc82e492d58a0bfb860fab` adds `visibleControl(control)`, requiring `getClientRects().length > 0` and computed `visibility !== "hidden"` after `syncDom`; the exemption is now `active === surface.control && visibleControl(surface.control)`. Hidden controls and descendants therefore continue through the surviving-open-surface fallback, while visible desktop controls retain F1 behavior. Evidence commit `4694415f418d281c202f4ffaf56ecb1caf939abd` records the red/green proof.

TDD RED: scoped 76/2/267 and browser 38 checks with exactly the two new F2 failures. GREEN: scoped 78/0/271; module-size 5/0/15; exact eight-file Biome clean; primary full gate/build 4741/1/0; browser 47/47 snapshots and 38/38 checks with zero pointer failures, console messages, offscreen interactives, or horizontal-scroll states. Both programmatic phone close and desktop-to-phone reconciliation now land focus inside the surviving dock. All seven PNGs were recaptured. `shell.ts` is 12,188 B, under the 12,288 B cap. No CSS, sim, save, copy, dependency, or unrelated source change was introduced. Full details: `phase-R2.md`.
