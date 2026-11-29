# Phase 2 verification — HUD shell integration

Track: `20261128-ranch-overflow-dock`
Phase base: `8f55c3938263e71fc967e43f1a25e48df2caa0f2`
Branch: `fix/20261128-ranch-overflow-dock`

## Red / green history (initial implementation)

1. **Red (TDD).** Added source-seam contract tests first:
   `bun test --check --parallel=4 --timeout 120000 apps/client/src/hud/panel-accordion.test.ts apps/client/src/hud/shell.test.ts apps/client/src/hud/dock-collapse.test.ts`
   → exit 1, three `TS2339` errors: `Property 'set' does not exist on type 'DockCollapseSession'` (the new explicit set/override seam).

2. **Implementation.** `dock-collapse.ts` gained `set(open)`; `overflow.ts` now returns an `OverflowController { apply(focusPanel) }` and routes toggle/Escape through injected `OverflowActions` with no `view.overflowOpen` writes; `shell.ts` creates one `createPanelAccordion(view, currentTier())` immediately after the view, funnels creature/More/Actions through `transition()` → controller → session alignment → one `syncDom()` → focus recovery → render, and observes both width-tier queries plus the short-landscape query without an unchanged-dock early return.

3. **First green attempt.** Two self-authored assertions were too literal (`overflowController.apply(true)` and `return "independent"`); corrected them to pin the real wiring (`transition(..., true)` → `overflowController.apply(focusPanel)` and the `: "independent"` tier branch). No source change was needed for these two.

4. **Green.** Same scoped test command → **66 pass, 0 fail, 251 expect() calls, exit 0.**

5. **Module cap.** `bun test --check --timeout 120000 apps/client/src/module-size.test.ts` initially failed: `hud/shell.ts — 15222 B (2934 B over the 12288 B cap)`. Condensed verbose comments in `shell.ts` without changing code, then the same command → **5 pass, 0 fail, exit 0.**

## Rework attempt 1 (primary review findings)

**Functional miss (FR-5 / AC-2).** `onViewportChange` re-derived the dock width default on every tier change. A desktop→phone transition with no override closed Actions even when it was open; leaving mobile could also replace preserved session state.

**Fix.** Added pure `preservesAcrossTierChange(previous, next)` to `panel-accordion.ts` (`isMobileTier(previous) || isMobileTier(next)`), with unit coverage naming desktop→phone, phone→desktop, phone↔short-landscape, and independent→independent. `shell.ts` now tracks `previousTier`, sets the next tier before any paint, holds `dockCollapse.set(view.dockOpen)` whenever either tier is mobile, and only re-derives the untouched default for independent→independent. `previousTier` is adopted after reconciliation; `syncDom(false)` and `keepFocusVisible()` still run on every change.

**Mechanical fixes.** `shell.ts` import order now places `type OverflowController` before `seatOverflowBelow`, and `type PanelTier` before `preservesAcrossTierChange`; the `transition(() => accordion.open("overflow"), true)` expectation in `shell.test.ts` is formatter-wrapped.

**Rework red.** One new assertion used the first `syncDom(false)` occurrence (initial paint) instead of the viewport handler's; scoped to `shell.indexOf("function onViewportChange")` → green.

## Final scoped verification

- `bun test --check --parallel=4 --timeout 120000 apps/client/src/hud/panel-accordion.test.ts apps/client/src/hud/shell.test.ts apps/client/src/hud/dock-collapse.test.ts`
  → **74 pass, 0 fail, 263 expect() calls, exit 0.**
- `bun test --check --timeout 120000 apps/client/src/module-size.test.ts`
  → **5 pass, 0 fail, 15 expect() calls, exit 0** (12 KB cap still satisfied after the rework).
- Biome half of the exact brief command: **verified clean by the primary** — `Checked 7 files in 23ms. No fixes applied.`, exit 0.

## Primary acceptance

- Exact scoped test + Biome command re-run: **74 pass, 0 fail, 263 expect() calls; Biome clean; exit 0.**
- `bun run verify && bun run build`: **exit 0 / exit 0** — **4737 pass, 1 skip, 0 fail**, Biome clean across **1069 files**, determinism green, build green with only the existing chunk-size advisory.
- Full gate log: `.conductor/evidence/20261128-ranch-overflow-dock/phase-2-verify.log` (gitignored scratch evidence).
- Primary code review confirmed the mobile-boundary preservation fix: `accordion.setTier` reconciles first, any transition touching a mobile tier holds the current dock/session state, and only independent → independent may re-derive the untouched width default.

## Files changed

- `apps/client/src/hud/dock-collapse.ts` — explicit `set(open)` seam on `DockCollapseSession`.
- `apps/client/src/hud/dock-collapse.test.ts` — set/hold/toggle contract tests.
- `apps/client/src/hud/overflow.ts` — `OverflowActions`, `OverflowController`, returned `apply` seam; no direct view writes.
- `apps/client/src/hud/shell.ts` — accordion wiring, one DOM sync, focus recovery, viewport reconcile with tier-state preservation; comments condensed for the 12 KB cap.
- `apps/client/src/hud/shell.test.ts` — source-seam integration tests, overflow seam, and tier-preservation wiring.
- `apps/client/src/hud/panel-accordion.ts` — `preservesAcrossTierChange` pure helper.
- `apps/client/src/hud/panel-accordion.test.ts` — tier-pair preservation unit tests (FR-5/AC-2).

## Deviations

- None outside the phase source/test/evidence scope. Verbose pre-existing comments in `shell.ts` were condensed in place to satisfy the explicit 12,288-byte module cap; no code outside the phase goal was changed.

## Blockers

- None. The subagent's Biome permission blocker was closed by the primary's clean exact-command run above.
