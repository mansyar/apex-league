# Phase 1 Verification — Pure mobile-panel accordion state

- **Track:** `20261128-ranch-overflow-dock`
- **Phase:** 1 — Pure mobile-panel accordion state
- **Date:** 2026-11-29
- **Branch:** `fix/20261128-ranch-overflow-dock`
- **Phase base:** `3eae90fa3f6a6e43229b443aa8d4805bb33072d8`
- **Head at verification:** `1c3cecf8f2a053a8b8ee75aafa96fc27f2b35868`
- **Result:** `partial` — the unit leg is green; the Biome/static leg could not
  run because the shell denied the command. The primary must run the named
  verification command to close that gap (see Blockers).

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| unit (red) | `bun test --check apps/client/src/hud/panel-accordion.test.ts` | 1 | `TS2307: Cannot find module './panel-accordion'`; 1 error in 1 file, checked 1 file [2.95s]. No implementation existed yet. |
| unit (green) | `bun test --check apps/client/src/hud/panel-accordion.test.ts` | 0 | 45 pass, 0 fail, 174 `expect()` calls across 1 file [199ms]. Typecheck enabled. |
| static (named verification) | `bun test --check apps/client/src/hud/panel-accordion.test.ts && bunx biome check apps/client/src/hud/panel-accordion.ts apps/client/src/hud/panel-accordion.test.ts` | denied | `permission.rejected: shell`. The exact combined command from the plan could not be executed by this subagent. |
| static (component) | `bunx biome check apps/client/src/hud/panel-accordion.ts apps/client/src/hud/panel-accordion.test.ts` | denied | `permission.rejected: shell`. Same command as the named verification's second leg. |

Red failure output (representative):

```text
bun test v1.4.4 (38afee6c8)
<error file="apps/client/src/hud/panel-accordion.test.ts" line="14" column="8" code="TS2307">
Cannot find module './panel-accordion' or its corresponding type declarations.
</error>
Found 1 error in 1 file, checked 1 file [2.95s]
```

Green result:

```text
bun test v1.4.4 (38afee6c8)

 45 pass
 0 fail
 174 expect() calls
Ran 45 tests across 1 file. [199.00ms]
```

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | For each of the three panels, opening it from every other panel state leaves only that panel open; closing Actions clears `pickerOpen`. | `panel-accordion.test.ts` — 30 generated mobile-open cases (2 mobile tiers × 5 starting states × 3 targets) assert a single open panel; picker suite asserts dock-close clearing, re-open idempotence, and no picker loss on re-open. | pass (unit) |
| AC-2 | Initial short-landscape load and phone ↔ short-landscape ↔ desktop transitions never produce two open mobile panels. | `panel-accordion.test.ts` — init suite pins short-landscape Actions precedence and desktop default preservation; reconciliation suite walks phone → short-landscape → desktop → phone and asserts `openCount <= 1` inside mobile, with session state preserved on exit. | pass (unit) |

Both criteria are proven at the pure-state layer only. The shell/DOM and browser
layers are Phase 2 and Phase 3 work and are intentionally out of this phase.

## API summary

`createPanelAccordion(state, tier)` returns `{ state, open, close, setTier }` and
mutates the supplied state object in place, so Phase 2 can hand it the existing
`HudViewState` directly without copying. `PanelTier` is
`"phone" | "short-landscape" | "independent"`; `isMobileTier` separates the two
enforcing tiers from desktop/tablet. `Panel` is `"creature" | "overflow" |
"dock"`, and the four state fields reuse the HUD's exact names
(`creatureOpen`, `overflowOpen`, `dockOpen`, `pickerOpen`).

Why this is minimal: one factory, one state object, three verbs. `open` sets the
chosen panel and clears the other two only inside a mobile tier; `close` clears
one panel and drops the picker only when that panel is the dock; `setTier`
reconciles only on entry into a mobile tier and deliberately does nothing on
exit, which preserves session state. A single priority list
(`dock > creature > overflow`) drives both initial load and entry
reconciliation, so Actions precedence needs no separate code path. No DOM,
storage, timers, dependencies, or persistence are involved.

## Deviations

None. Only the two files in `Touches` plus this evidence file were written.

## Blockers

- Command: `bun test --check apps/client/src/hud/panel-accordion.test.ts && bunx biome check apps/client/src/hud/panel-accordion.ts apps/client/src/hud/panel-accordion.test.ts`
  - Needed for: the phase's exact verification command.
  - Result: `permission.rejected: shell`.
  - Expected: exit 0 from the green unit leg plus a clean Biome lint/format leg.
- Command: `bunx biome check apps/client/src/hud/panel-accordion.ts apps/client/src/hud/panel-accordion.test.ts`
  - Needed for: the static lint/format leg of verification.
  - Result: `permission.rejected: shell`.
  - Expected: exit 0, no lint or formatting diagnostics for the two new files.

## Notes

- TDD order was observed: the test file was created and the red command run
  (exit 1, `TS2307`) before `panel-accordion.ts` existed.
- The two task commits are `4db92000` (tests) and `1c3cecf8` (implementation);
  this evidence file is committed separately so the primary can squash the
  phase cleanly.
- Biome conventions were followed by inspection (double quotes, no semicolons,
  2-space indent, lines ≤ 80 characters), but this is not a substitute for the
  denied check.
- `bun run verify && bun run build` was not run here by design — the brief
  reserves it for phase acceptance by the primary.
