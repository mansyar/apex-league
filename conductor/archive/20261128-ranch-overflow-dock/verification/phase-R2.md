# Phase R2 verification — review finding F2 (hidden creature toggle retains focus)

Track: `20261128-ranch-overflow-dock`
Branch: `fix/20261128-ranch-overflow-dock`
Phase base: `dbbb7441a8cb351f47e15dafce147bd3fd7c7e82`
Date: 2026-11-29

## Goal and fix

F2: `keepFocusVisible()` in `apps/client/src/hud/shell.ts` exempted a focused
registered panel control from stranded-focus recovery purely by identity
(`active !== surface.control`). At phone width the CSS `:has()` rule sets the
creature plate to `display:none`, so a focused `.collapse-toggle` has no layout
rects; the identity-only exemption left focus outside every surviving open
surface (measured: `document.activeElement` fell back to `body`).

Minimum fix: the exemption now requires the registered control to be *visible
after reconciliation* — `getClientRects().length > 0` and
`getComputedStyle(control).visibility !== "hidden"`. A hidden control no longer
matches the exemption, so the existing survivor fallback focuses the surviving
open surface. The F1 exemption for still-visible controls (`.collapse-toggle`,
`.dock-head` on desktop) is preserved; hidden descendants continue through the
same fallback.

## TDD evidence — RED then GREEN

### RED (before the source fix)

| Command | Exit | Result |
| --- | --- | --- |
| `bun test --check --parallel=4 --timeout 120000 apps/client/src/hud/panel-accordion.test.ts apps/client/src/hud/shell.test.ts apps/client/src/hud/dock-collapse.test.ts` | 1 | `76 pass`, `2 fail`, `267 expect() calls`, `Ran 78 tests across 3 files`. Baseline before R2 was `77 pass / 0 fail / 268 expects`. Failures: the F1 source-seam assertion was updated to the new predicate and the new F2 source-seam test required `getClientRects().length`, computed `visibility !== "hidden"` and the gated exemption inside `keepFocusVisible`. |
| `playwright-cli run-code --filename=.conductor/evidence/20261128-ranch-overflow-dock/panel-matrix.js` | 0 | `47 snapshots, 0 failed`; `38 checks, 2 failed`. Exactly the two new F2 checks failed: `phone-hidden-creature-toggle-focus-recovered` and `desktop-to-phone-hidden-creature-toggle-focus-recovered`. Both measured `before.insideCreature = true`, `before.cls = "collapse-toggle"`, then `after.insideCreature = false`, `after.insideDock = false`, `after.cls = ""`, `after.rects = 1` — focus fell back to `body` instead of the surviving dock. All prior desktop F1, phone, short-landscape and rotation checks stayed green; `0 pointer failures`, `7 screenshots`, `0 console messages`. |

Machine report (gitignored scratch): `.conductor/evidence/20261128-ranch-overflow-dock/panel-matrix-results.json`.

### GREEN (after the source fix)

| Command | Exit | Result |
| --- | --- | --- |
| `bun test --check --parallel=4 --timeout 120000 apps/client/src/hud/panel-accordion.test.ts apps/client/src/hud/shell.test.ts apps/client/src/hud/dock-collapse.test.ts` | 0 | `78 pass, 0 fail, 271 expect() calls`, `Ran 78 tests across 3 files [644.00ms]` (final run after the comment trim; an earlier post-fix run was `78 pass / 0 fail / 271 expects [461.00ms]`). |
| `bun test --check --timeout 120000 apps/client/src/module-size.test.ts` | 0 | `5 pass, 0 fail, 15 expect() calls`, `Ran 5 tests across 1 file [409.00ms]`. First attempt failed (`4 pass / 1 fail`) because the initial explanatory comment pushed `shell.ts` to `12367 B`, `79 B` over the `12288 B` cap; the comment was shortened without changing behavior and the cap is satisfied again. |
| `bunx biome check apps/client/src/hud/panel-accordion.ts apps/client/src/hud/panel-accordion.test.ts apps/client/src/hud/shell.ts apps/client/src/hud/shell.test.ts apps/client/src/hud/overflow.ts apps/client/src/hud/dock-collapse.ts apps/client/src/hud/dock-collapse.test.ts apps/client/src/ranch.css` | 0 | Primary ran the exact command after the phase agent's shell denial: `Checked 8 files in 54ms. No fixes applied.` The blocker is closed. |
| `bun run verify && bun run build` | 0 | Primary re-run at `4694415f`: `4741 pass, 1 skip, 0 fail`, `685696 expect() calls`, `Ran 4742 tests across 448 files [138.37s]`; Biome clean across 1069 files; voxel determinism gate OK for all species/stages and 5 props; build `✓ 444 modules transformed`, `dist/assets/index-BWMmXs3H.js 1,118.76 kB` (gzip `310.84 kB`), `✓ built in 818ms`, only the pre-existing non-fatal `>500 kB` chunk advisory. Log: `.conductor/evidence/20261128-ranch-overflow-dock/phase-R2-primary-verify.log` (`verify-exit=0`, `build-exit=0`). |
| `playwright-cli run-code --filename=.conductor/evidence/20261128-ranch-overflow-dock/panel-matrix.js` | 0 | **47 snapshots, 0 failed**; **38 checks, 0 failed** (36 prior + 2 new F2 focus checks); **0 real-click fallbacks**; **7 screenshots**; **0 console errors/warnings**; **0 offscreen interactives**; **0 horizontal-scroll states**. |

## Browser proof details

- Dev server available at `http://localhost:5173/`; no visual proof skipped.
- Phone `393×852`: with creature open and `.collapse-toggle` focused, a
  programmatic `.dock-head` click closes the creature plate; focus leaves the
  hidden plate and lands inside the surviving `.command-dock`.
- Desktop `1440×900` → phone `393×852`: focusing `.collapse-toggle` before the
  resize, then reconciling, leaves the now-hidden plate and lands inside the
  surviving dock.
- F1 kept intact: desktop real-click and keyboard activation of `.collapse-toggle`
  and `.dock-head` still leave focus on the visible control when its panel closes.
- All prior baseline, conflict-order, picker, More-chip, short-landscape and
  rotation/reload checks remain green.

## Scope audit and deviations

- Tracked edits: `apps/client/src/hud/shell.ts` (visibility-gated predicate),
  `apps/client/src/hud/shell.test.ts` (updated F1 source-seam assertion + new F2
  source-seam test), this evidence file, and 7 refreshed `phase-3-*.png` browser
  artifacts. Gitignored scratch: `.conductor/evidence/20261128-ranch-overflow-dock/panel-matrix.js`
  and `panel-matrix-results.json`.
- No Conductor state (`review.md`, `plan.md`, `metadata.json`, `tracks.md`,
  `roadmap.md`), CSS, or unrelated source was edited. No push, merge, reset,
  force-push or branch switch was performed.
- The only deviation was the module-size comment trim: the first RED→GREEN
  comment was over the 12 KB client-module cap, so it was shortened without
  altering behavior or test intent.
- Primary independent checks: scoped HUD `78 pass / 0 fail / 271 expects`;
  module-size `5 pass / 0 fail / 15 expects`; exact scoped Biome clean over eight
  files; browser matrix `47/47` snapshots, `38/38` checks, zero pointer failures,
  seven screenshots, zero console errors/warnings, zero offscreen interactives,
  and zero horizontal-scroll states.

## Commits

- `010b2e8ebf278e2430dc82e492d58a0bfb860fab` — `fix(hud): gate focus exemption on control visibility` (source + regression tests).
- `94f2310e5f436619002d9334b743bb4a8fcd7fe4` — `docs(conductor): Record phase R2 verification evidence` (evidence + regenerated screenshots).
