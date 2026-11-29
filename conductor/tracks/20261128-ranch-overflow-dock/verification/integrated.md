# Integrated verification — ranch overflow dock

Track: `20261128-ranch-overflow-dock`
Branch: `fix/20261128-ranch-overflow-dock`
Phase: 3 (integrated and visual proof)
Date: 2026-11-29
Base / head: `46e78d86b1680b649b850610bf8f04d3fe4fb77a` (diff audit) / `8b990858a7d47b8b2672dfd5bf5a8e8e5b9b683c` (phase base and HEAD)
Detailed evidence: `conductor/tracks/20261128-ranch-overflow-dock/verification/phase-3.md`

## Verdict

The single accordion controller is integrated and verified by the full gate and by a 45-state real-browser matrix. Exclusivity, ARIA agreement, focus contracts, viewport reconciliation, clean console, and no horizontal page scroll are proven at `393×852`, `852×393`, and `1440×900`. Two hit-layer observations remain (portrait More first chip, short-landscape dock pointer events), so the no-occlusion mobile bar is **not fully met** and this phase reports **failed** for complete browser acceptance. No source fix was attempted because it is outside this evidence-only phase.

## Requirement coverage

| ID | Coverage | Evidence |
| --- | --- | --- |
| FR-1 | Met | 45/45 browser snapshots: in both mobile tiers each of creature / More / Actions opens alone; all six directed pair orders and a three-panel order leave exactly one panel open with matching `aria-expanded`. |
| FR-2 | Met | Direct short-landscape load reconciles to Actions only; phone↔short↔desktop transitions never leave two mobile panels open; closing Actions clears the picker (`display:none`, `data-picking="false"`). |
| FR-3 | Met | More focuses its first chip on open; Escape closes More and returns focus to `.overflow-toggle`; picker Escape keeps its behavior and train-button focus; programmatic closes leave focus on a surviving control, never in a hidden subtree. |
| FR-4 | Met | Source diff audit: one `createPanelAccordion` controller in `shell.ts`; `overflow.ts` routes toggle/Escape through injected actions; `dock-collapse.ts` exposes the explicit session seam. Unit tests cover the seams (74 pass / 263 expects). |
| FR-5 | Met | Desktop `1440×900` initial defaults unchanged and all three panels independently toggle; leaving mobile preserves session state (Actions open returns with the pair, independence restored at desktop). |
| NFR-1 | Met | Full gate green; module-size check 5 pass / 15 expects; diff audit found no sim, save-schema, dependency, lockfile, or generated-artifact change. |
| NFR-2 | **Partial** | No horizontal scroll, no offscreen interactive in captured states, zero console errors/warnings. However the first More chip is intercepted by the creature head at `393×852`, and the short-landscape dock inherits `pointer-events:none` and is intercepted by the canvas. |
| AC-1 | Met | Every opening direction and closing Actions with the picker open verified in the browser matrix. |
| AC-2 | Met | Direct short-landscape init and all rotation/reload states verified, including Actions preserved when entering mobile and no multi-open mobile state. |
| AC-3 | Met | Focus and Escape checks listed under FR-3; hit-test controls and console checks recorded. |
| AC-4 | Met | Desktop independent-panel screenshot and snapshots. |
| AC-5 | **Partial** | All panels exercised alone and in every opening order at both mobile viewports; no h-scroll and clean console. The "no occluded interactive" clause fails for the two hit-layer findings above. |
| AC-6 | Met | `bun run verify && bun run build` exit 0 and module-size check exit 0 with no out-of-scope diff. |

## Full gate

`bun run verify && bun run build` → exit 0: 4737 pass, 1 skip, 0 fail, 685688 `expect()` calls across 448 files [120.58s]; Biome clean across 1069 files; voxel determinism gate OK for 21 species/stages and 5 props (seed 42); client build transformed 444 modules in 865 ms with only the pre-existing >500 kB chunk advisory. Regression re-runs: HUD scoped tests 74 pass / 263 expects; module-size test 5 pass / 15 expects.

## Scope audit

`git diff --stat 46e78d86b1680b649b850610bf8f04d3fe4fb77a..HEAD` = 15 files, 1072 insertions, 114 deletions: seven HUD source/test files plus eight Conductor spec/plan/registry/evidence docs. No sim, save schema, dependency/lockfile, action order, copy, handler target, or generated artifact changed. No Phase 3 source edits were made.

## Responsive and focus proof

- **393×852:** creature, More, and Actions each open alone; More→Actions (the original conflict) leaves Actions open with More hidden; every directed pair order plus a three-panel order measured. Feed and creature controls hit-tested with the intended element receiving the click; More's `Stable` chip also hit-tested successfully. More first-chip focus and Escape/focus return measured. Picker Escape and picker clearing measured.
- **852×393:** direct load reconciles to Actions only; all three panels alone and all conflict orders measured; phone↔short preserves open Actions or open More as applicable; short-landscape More chip hit-tested successfully. The dock is an internal scroll surface; after scrolling, captured states have no offscreen interactive.
- **1440×900:** all three panels independently open by default and via toggles; no h-scroll, clean console.
- All 45 captured states: `documentElement.scrollWidth == body.scrollWidth == innerWidth`, zero console errors/warnings, `offscreen: []`; `aria-expanded` agrees with visible state in every single-open state.

## Screenshots

`phase-3-desktop-independent.png`, `phase-3-portrait-actions.png`, `phase-3-portrait-creature.png`, `phase-3-portrait-more.png`, `phase-3-portrait-more-to-actions.png`, `phase-3-short-actions.png`, `phase-3-short-more.png` — all under `conductor/tracks/20261128-ranch-overflow-dock/verification/`. The scratch browser script and its JSON report are gitignored under `.conductor/evidence/20261128-ranch-overflow-dock/` and are not committed.

## Residual risks

1. Portrait `393×852`: the collapsed creature head intercepts clicks at the More sheet's first chip center `[77,260]` even after the day-1 callout is dismissed; the second chip (`Stable`) remains reachable. Root cause not bisected against base.
2. Short landscape `852×393`: `.command-dock` and its parent inherit `pointer-events:none`; `.dock-head` clicks time out and the feed control's center resolves to the canvas. Confirmed pre-existing by `git show 46e78d86b1680b649b850610bf8f04d3fe4fb77a:apps/client/src/ranch.css`.
3. Short-landscape `Advance Day` CTA requires scrolling the dock's existing internal scroll surface (pre-existing).
4. Build's >500 kB chunk advisory is pre-existing and non-fatal.

No source or CSS repair was made: fixing R1/R2 would require a scoped source change outside this evidence-only phase and is handed back to the primary for a decision.
