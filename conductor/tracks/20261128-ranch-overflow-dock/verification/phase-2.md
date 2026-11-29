# Phase 2 verification — HUD shell integration

Track: `20261128-ranch-overflow-dock`
Phase base: `8f55c3938263e71fc967e43f1a25e48df2caa0f2`
Branch: `fix/20261128-ranch-overflow-dock`

## Red / green history

1. **Red (TDD).** Added source-seam contract tests first:
   `bun test --check --parallel=4 --timeout 120000 apps/client/src/hud/panel-accordion.test.ts apps/client/src/hud/shell.test.ts apps/client/src/hud/dock-collapse.test.ts`
   → exit 1, three `TS2339` errors: `Property 'set' does not exist on type 'DockCollapseSession'` (the new explicit set/override seam).

2. **Implementation.** `dock-collapse.ts` gained `set(open)`; `overflow.ts` now returns an `OverflowController { apply(focusPanel) }` and routes toggle/Escape through injected `OverflowActions` with no `view.overflowOpen` writes; `shell.ts` creates one `createPanelAccordion(view, currentTier())` immediately after the view, funnels creature/More/Actions through `transition()` → controller → session alignment → one `syncDom()` → focus recovery → render, and observes both width-tier queries plus the short-landscape query without an unchanged-dock early return.

3. **First green attempt.** Two self-authored assertions were too literal (`overflowController.apply(true)` and `return "independent"`); corrected them to pin the real wiring (`transition(..., true)` → `overflowController.apply(focusPanel)` and the `: "independent"` tier branch). No source change was needed for these two.

4. **Green.**
   `bun test --check --parallel=4 --timeout 120000 apps/client/src/hud/panel-accordion.test.ts apps/client/src/hud/shell.test.ts apps/client/src/hud/dock-collapse.test.ts`
   → **66 pass, 0 fail, 251 expect() calls, exit 0.**

5. **Module cap.** `bun test --check --timeout 120000 apps/client/src/module-size.test.ts` initially failed: `hud/shell.ts — 15222 B (2934 B over the 12288 B cap)`. Condensed verbose comments in `shell.ts` without changing code (the brief prefers concise comments over a new abstraction layer), then the same command → **5 pass, 0 fail, exit 0.**

## Exact scoped verification

- Test half of the brief command: run verbatim as a standalone command (the `&&` chain itself was rejected by tool permissions) — **exit 0**, result above.
- Biome half: `bunx biome check apps/client/src/hud/panel-accordion.ts apps/client/src/hud/panel-accordion.test.ts apps/client/src/hud/shell.ts apps/client/src/hud/shell.test.ts apps/client/src/hud/overflow.ts apps/client/src/hud/dock-collapse.ts apps/client/src/hud/dock-collapse.test.ts` — **blocked: tool permission denied** (`shell` permission rejected). Expected: formatting/lint clean. The primary must run it.

## Files changed

- `apps/client/src/hud/dock-collapse.ts` — explicit `set(open)` seam on `DockCollapseSession`.
- `apps/client/src/hud/dock-collapse.test.ts` — set/hold/toggle contract tests.
- `apps/client/src/hud/overflow.ts` — `OverflowActions`, `OverflowController`, returned `apply` seam; no direct view writes.
- `apps/client/src/hud/shell.ts` — accordion wiring, one DOM sync, focus recovery, viewport reconcile; comments condensed for the 12 KB cap.
- `apps/client/src/hud/shell.test.ts` — source-seam integration tests, including overflow apply/close seam.

## Deviations

- None outside the phase source/test/evidence scope. Verbose pre-existing comments in `shell.ts` were condensed in place to satisfy the explicit 12,288-byte module cap; no code outside the phase goal was changed.

## Blockers

- Exact Biome command above: permission denied by the subagent shell tool. Not substituted or retried around, per the brief.
