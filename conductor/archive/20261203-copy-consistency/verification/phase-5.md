# Phase 5 — Hall of Fame domain

- **Track:** `20261203-copy-consistency` — Copy Consistency Across Training, Moves, Stable, and the Hall of Fame
- **Phase:** 5 — Hall of Fame domain
- **Date:** 2026-12-03
- **Branch:** `fix/20261203-copy-consistency`
- **Base commit:** `d4a0af2e`
- **Head commit:** `b7b7972d`
- **Result:** verified

## Goal

The retirement event is named "Retire" on every player-facing surface, and the
term "Hall of Fame" is never abbreviated. Covers FR-2, FR-3, FR-4, AC-6, AC-7,
AC-8.

## Corrections implemented (copy-audit.md rows C-11 to C-18)

| ID | Surface | Change |
| --- | --- | --- |
| C-11 | `graduation/copy.ts`, `graduation/flow.ts`, `hud/dock.ts` | Confirm title and button, and the dock action, now read `Retire {name}` / `Retire`, built from `RETIRE_VERB`. The confirm body already read `Retire`. |
| C-12 | `hud/copy-cup.ts` | Cup hint now reads `A full career. ${RETIREMENT_OFFER}` → "A full career. Retire this champion to the Hall of Fame and pass a stat floor to the next egg." |
| C-13 | `hud/copy-growth.ts` | Send-off callout now reads `{name} retired to the Hall of Fame — generation {n} begins with {successor}.` from `RETIRE_PAST` / `HALL_OF_FAME`. |
| C-14 | `hud/copy-growth.ts` | Send-off hint now reads `{name} has had a full career — retiring passes a stat floor to the next egg.` from `RETIRE_GERUND`. |
| C-15 | `graduation/hall.ts` | Empty state now reads `No retired champions yet — retire one to begin the line.` from `RETIRE_PAST` / `RETIRE_ACTION`; the panel title reads `HALL_OF_FAME`. |
| C-16 | `handbook/raising.ts` | Raising line now reads `Strong bonds carry on — a retired partner leaves an inheritance floor for the next egg.` from `RETIRE_PAST`. |
| C-17 | `graduation/nursery.ts` | Prompt now reads `Pick two parents from the Hall of Fame.` from `HALL_OF_FAME`. |
| C-18 | `graduation/copy.ts` | Paired refusal now reads `That pairing is no longer in the Hall of Fame — pick again.` from `HALL_OF_FAME`. |

## Single source (FR-5)

`apps/client/src/graduation/copy.ts` now exports:

- `RETIRE_VERB` (`"Retire"`) and its derived inflections `RETIRE_ACTION`
  (`"retire"`), `RETIRE_GERUND` (`"retiring"`), `RETIRE_PAST` (`"retired"`);
- `HALL_OF_FAME` (`"Hall of Fame"`);
- `RETIREMENT_OFFER`, the shared "Retire this champion…" sentence.

The confirm copy (`confirmCopy`) and label (`confirmLabel`) are built from these.
Every Hall surface imports them: `graduation/flow.ts`, `graduation/hall.ts`,
`graduation/nursery.ts`, `hud/copy-cup.ts`, `hud/copy-growth.ts`, `hud/dock.ts`,
`handbook/raising.ts`. Internal identifiers (`graduation/` paths,
`GraduatePairReason`, `graduateFromStable`, `graduationOverlay`,
`graduationHint`, `canGraduate`, `dock-graduate`, `onGraduate`) are untouched.

## Guards added

`apps/client/src/graduation/copy-contract.test.ts` (source-seam tests, in the
style of `hud/shell.test.ts`):

1. **No player-facing "Graduate".** Extracts every double-quoted/template
   literal in every non-test module under `apps/client/src` and asserts none
   matches `Graduate`, `graduating`, or `graduated`.
2. **Anti-drift.** Extracts the same literals from the seven Hall surfaces and
   asserts none contains `Retire`, `retire`, `retiring`, or `retired` — a surface
   re-typing the verb fails the suite.
3. **No abbreviation.** Asserts no Hall surface literal contains a bare `Hall`
   (not followed by ` of Fame`).
4. **Identity.** Confirms the confirm label, confirm body and paired refusal are
   built from `RETIRE_VERB` / `HALL_OF_FAME`.

## Pinned tests updated

| Test | Old assertion | New assertion |
| --- | --- | --- |
| `apps/client/src/graduation.test.ts:37` | `Graduate Ember Drake` | `Retire Ember Drake` |
| `apps/client/src/hud/copy.test.ts:298` | `Ember Drake graduated to the Hall of Fame…` | `Ember Drake retired to the Hall of Fame…` |
| `apps/client/src/hud/copy.test.ts:473` | `…graduating passes a stat floor…` | `…retiring passes a stat floor…` |

No assertion was deleted or loosened.

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| static | `bun run check` | 0 | 571 client files typecheck clean (all workspaces clean) |
| static + unit + determinism | `bun run verify` | 0 | 4981 tests / 456 files: 4980 pass, 1 skip, 0 fail; Biome 0 errors (7 pre-existing warnings in unrelated files); voxel determinism gate byte-identical |
| static | `bun run build` | 0 | Vite production build, 448 modules, built in 2.39s |

Targeted first pass: `bun test --check --timeout 120000
apps/client/src/graduation.test.ts apps/client/src/graduation/copy-contract.test.ts
apps/client/src/hud/copy.test.ts` → 112 pass, 0 fail.

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-6 | Confirm body, button, dock action, cup hint, growth callout, and Hall empty state all use "Retire" | `copy.ts` `confirmCopy`/`confirmLabel`; `flow.ts` `openConfirm`; `dock.ts` chip; `copy-cup.ts` cup hint; `copy-growth.ts` `graduationHint`/`graduationCallout`; `hall.ts` empty state; exact-string tests in `hud/copy.test.ts` and `graduation.test.ts`; guard test 4 | pass |
| AC-7 | "Graduate" returns no player-facing hit in the four domains; internal identifiers unchanged | Guard test 1 sweeps every non-test client literal; `git diff` shows identifiers untouched | pass |
| AC-8 | Nursery prompt says "Hall of Fame"; no player-facing string abbreviates the term | `nursery.ts` prompt from `HALL_OF_FAME`; `hall.ts` title from `HALL_OF_FAME`; `copy.ts` refusal from `HALL_OF_FAME`; guard test 3 | pass |

## Evidence paths

- `conductor/tracks/20261203-copy-consistency/verification/phase-5.md` (this file)
- `apps/client/src/graduation/copy-contract.test.ts`

## Deviations

None. Every changed file is inside the phase `Touches` list; no module crossed
the 12 KB cap (the copy module grew by 24 lines).

## Notes

- The browser matrix (NFR-1, NFR-4, NFR-5, AC-11) is Phase 6's deliverable; the
  phase brief's verification command is `bun run verify && bun run build`, both
  green.
- Wording only: no DOM structure, class name, CSS, layout, sim, or save change.
  The one visible length change is "Hall" → "Hall of Fame" in the Nursery
  prompt, inside the spec's ~15% allowance.
- `bun run verify` reports 7 Biome warnings already present in
  `battleUI.test.ts` and `scripts/deploy/workflow.test.ts`; this phase adds no
  warnings and touches neither file.

## Primary verification

| Check | Result |
| --- | --- |
| Files in range vs Touches | 11 files (9 source/test + evidence), all inside Phase 5 Touches |
| `bun run verify` | exit 0 |
| `bun run build` | exit 0 |
| `bun test --timeout 120000` | 4980 pass / 0 fail / 1 skip, 4981 tests across 456 files |
| C-11 | confirm title `Retire {name}`, confirm button `Retire`, dock action `Retire` |
| C-12..C-16 | cup hint, both growth lines, Hall empty state and Handbook line all read Retire/retired |
| C-17, C-18 | Nursery prompt and paired refusal spell out Hall of Fame |
| FR-3 | source sweep over every client module finds no player-facing Graduate/graduating/graduated |
| FR-4 | source sweep finds no bare "Hall" in a literal |
| FR-5 | RETIRE_VERB / RETIREMENT_OFFER / HALL_OF_FAME exported from graduation/copy.ts; all seven Hall surfaces import them |
