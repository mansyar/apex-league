# Phase 1 Verification — Pure mobile-panel accordion state

- **Track:** `20261128-ranch-overflow-dock`
- **Phase:** 1 — Pure mobile-panel accordion state
- **Date:** 2026-11-29
- **Branch:** `fix/20261128-ranch-overflow-dock`
- **Phase base:** `3eae90fa3f6a6e43229b443aa8d4805bb33072d8`
- **Head at verification:** `9c8df97d` (after the evidence commit)
- **Result:** `verified` — the primary independently closed the subagent's shell blocker; the exact named verification, full project gate, and production build all pass.

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| unit (red) | `bun test --check apps/client/src/hud/panel-accordion.test.ts` | 1 | `TS2307: Cannot find module './panel-accordion'`; 1 error in 1 file, checked 1 file [2.95s]. No implementation existed yet. |
| unit (green) | `bun test --check apps/client/src/hud/panel-accordion.test.ts` | 0 | 45 pass, 0 fail, 174 `expect()` calls across 1 file [199ms]. Typecheck enabled. |
| static (named verification) | `bun test --check apps/client/src/hud/panel-accordion.test.ts && bunx biome check apps/client/src/hud/panel-accordion.ts apps/client/src/hud/panel-accordion.test.ts` | 0 (primary) | 45 pass, 0 fail, 174 `expect()` calls; Biome checked 2 files with no fixes. The subagent's denied invocation is retained under Resolved blockers. |
| static (component) | `bunx biome check apps/client/src/hud/panel-accordion.ts apps/client/src/hud/panel-accordion.test.ts` | 0 (primary) | Checked 2 files in 53 ms; no fixes applied. |
| full gate | `bun run verify && bun run build` | 0 | Verify: 4718 pass, 1 skip, 0 fail, 685627 `expect()` calls across 448 files; Biome clean across 1069 files; determinism gate OK. Build: 443 modules transformed, exit 0, with only the existing chunk-size advisory. |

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
| AC-1 | For each of the three panels, opening it from every other panel state leaves only that panel open; closing Actions clears `pickerOpen`. | `panel-accordion.test.ts` — 30 generated mobile-open cases (2 mobile tiers × 5 normalized starting states × 3 targets) assert a single open panel; picker suite asserts dock-close clearing, re-open idempotence, and no picker loss on re-open. Initial reconciliation maps all eight boolean panel combinations onto those five normalized states before `open`, so every starting combination is covered by equivalence. | pass (unit + full gate) |
| AC-2 | Initial short-landscape load and phone ↔ short-landscape ↔ desktop transitions never produce two open mobile panels. | `panel-accordion.test.ts` — init suite pins short-landscape Actions precedence and desktop default preservation; reconciliation suite walks phone → short-landscape → desktop → phone and asserts `openCount <= 1` inside mobile, with session state preserved on exit. | pass (unit + full gate) |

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

## Resolved blockers

The subagent was denied both commands by its shell sandbox and correctly did not retry or work around the denial. The primary ran the exact commands successfully.

- Command: `bun test --check apps/client/src/hud/panel-accordion.test.ts && bunx biome check apps/client/src/hud/panel-accordion.ts apps/client/src/hud/panel-accordion.test.ts`
  - Needed for: the phase's exact verification command.
  - Subagent result: `permission.rejected: shell`.
  - Primary result: exit 0; 45 tests pass and Biome reports no findings.
- Command: `bunx biome check apps/client/src/hud/panel-accordion.ts apps/client/src/hud/panel-accordion.test.ts`
  - Needed for: the static lint/format leg of verification.
  - Subagent result: `permission.rejected: shell`.
  - Primary result: exit 0; checked 2 files, no fixes applied.

## Notes

- TDD order was observed: the test file was created and the red command run
  (exit 1, `TS2307`) before `panel-accordion.ts` existed.
- The two task commits are `4db92000` (tests) and `1c3cecf8` (implementation);
  this evidence file is committed separately so the primary can squash the
  phase cleanly.
- Biome conventions were followed by inspection (double quotes, no semicolons,
  2-space indent, lines ≤ 80 characters), but this is not a substitute for the
  denied check.
- The subagent correctly left `bun run verify && bun run build` to the primary; the primary ran both at head and recorded the green totals above.
- No phase rework was needed: the blocked checks were primary-owned verification and passed on their first primary run.
