# Phase R2 — Review Fixes (guards)

- **Track:** `20261203-copy-consistency` — Copy Consistency Across Training, Moves, Stable, and the Hall of Fame
- **Phase:** R2 — Review Fixes (guards)
- **Date:** 2026-12-03
- **Branch:** `fix/20261203-copy-consistency`
- **Base commit:** `f1c67cbe`
- **Task commits:** `f929da0c` (F6/F7 contract guards), `dfee4391` (F8 rendered name)
- **Result:** **verified**

## Commands

All commands were run from the repository root on the branch above.

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| targeted unit | `bun test apps/client/src/graduation/copy-contract.test.ts apps/client/src/hud/dock.test.ts apps/client/src/hud/copy.test.ts apps/client/src/module-size.test.ts --timeout 120000` | 0 | 131 pass, 0 fail |
| falsified (F6) | `bun test apps/client/src/graduation/copy-contract.test.ts --timeout 120000` | 1 | 1 fail — full term re-typed (R2-1) |
| falsified (F7) | `bun test apps/client/src/graduation/copy-contract.test.ts --timeout 120000` | 1 | 1 fail — standalone `retired` in a surface (R2-2) |
| static — types | `bun run check` (inside `verify`) | 0 | no type errors: voxel 214, sim 253, server 185, client 571 files |
| unit | `bun test --check --parallel --timeout 120000` (inside `verify`) | 0 | 4992 pass / 1 skip / 0 fail — 4993 tests across 456 files |
| lint/format | `biome check` (inside `verify`) | 0 | 0 errors, 7 pre-existing warnings (unrelated files) |
| determinism | `bun run gate:determinism` (inside `verify`) | 0 | 18 GLBs + 5 props byte-identical |
| static — build | `bun run build` | 0 | Vite production build, 448 modules |
| verification | `bun run verify && bun run build` | 0 | the full chain above, then the build |

`bun run verify && bun run build` was run exactly as written and exited 0.

## Findings

| Finding | What changed | File:line | Status |
| --- | --- | --- | --- |
| F6 (Medium) | Added `no Hall surface re-types the full term`: it fails when any path in `SURFACES` contains the raw double-quoted `"Hall of Fame"` literal, independent of the abbreviated-`Hall` and retire-verb sweeps. | `graduation/copy-contract.test.ts:108-113` | fixed |
| F6 falsification | Re-typing the term in `hud/plates-lineage.ts` failed the new test; edit reverted. | Falsification log R2-1 | fixed |
| F7 (Low) | `literalHits` now takes an extractor. The two `SURFACES` sweeps pass unfiltered `literals()`, so a standalone `"retired"` reaches `RETIRE_WORDS`; the tree-wide retired-word sweep keeps `playerLiterals()`. | `graduation/copy-contract.test.ts:62-77`, `:100`, `:105` | fixed |
| F7 (Low) | `RETIRED_WORDS` dropped the `-` from its lookarounds (`(?<![\w])…(?![\w])`), so a standalone or hyphenated prose form still matches. | `graduation/copy-contract.test.ts:82` | fixed |
| F7 (Low) | Added a `CLASS_LIST` predicate to `playerLiterals` so DOM class-list strings such as `"starter-overlay graduation-overlay"` stay out of the tree-wide sweep. Without it, dropping the hyphen guards produced three false positives (see Deviations). | `graduation/copy-contract.test.ts:55-69` | fixed |
| F7 falsification | A standalone `"retired"` literal in `hud/copy-growth.ts` failed the surface retire-verb sweep; edit reverted. | Falsification log R2-2 | fixed |
| F8 (Low) | Extracted the train-control paint (disabled/reason, visible label, accessible name, AP badge, inline line, focus) into exported `paintTrainControl` in `hud/update.ts`; the update pass now calls it, and it writes `trainButtonAriaLabel(train.label)` beside the visible label. | `hud/update.ts:26-56`, `:196` | fixed |
| F8 tests | The dock harness builds the real dock, paints both states through the same function the update pass calls, and reads the rendered button: `aria-label` contains the visible `.kit-button-name` text and the action in both the unassigned and assigned (Power Lifting) states. Existing composer and source-substring assertions were kept. | `hud/dock.test.ts:19`, `:156-168`, `:266-323` | fixed |

### Rendered strings are byte-identical

No player-facing string changed. The paint extraction moves existing writes
(`train.label`, `trainButtonAriaLabel(train.label)`, `train.cost`, `train.line`,
`disabled`, `dataset.reason`, `is-disabled`, `is-focus`) into one function; the
values and their order within the update pass are unchanged.

## Falsification log (R2)

### R2-1 — the full `"Hall of Fame"` literal returns to a surface (F6)

1. Temporarily changed `hud/plates-lineage.ts:49` from
   `chip({ label: HALL_OF_FAME, variant: "dim" })` to
   `chip({ label: "Hall of Fame", variant: "dim" })`.
2. Ran `bun test apps/client/src/graduation/copy-contract.test.ts --timeout 120000`.
3. Failure, exit 1:

   ```text
   error: expect(received).toEqual(expected)

   - []
   + [
   +   "D:\Projects\battle-pets\apps\client\src\hud\plates-lineage.ts",
   + ]

   (fail) retirement copy contract (FR-3, FR-4) > no Hall surface re-types the full term
   ```

4. Reverted the edit. `git status --short` shows no `hud/plates-lineage.ts`
   change, and the file is absent from both task commits.

### R2-2 — a standalone `"retired"` literal in a surface (F7)

1. Temporarily added `const RETIRED_PROBE = "retired"` after the imports of
   `hud/copy-growth.ts`.
2. Ran `bun test apps/client/src/graduation/copy-contract.test.ts --timeout 120000`.
3. Failure, exit 1:

   ```text
   error: expect(received).toEqual(expected)

   - []
   + [
   +   "D:\Projects\battle-pets\apps\client\src\hud\copy-growth.ts: retired",
   + ]

   (fail) retirement copy contract (FR-3, FR-4) > no Hall surface re-types the retirement verb
   ```

4. Reverted the edit. `git status --short` shows no `hud/copy-growth.ts`
   change, and the file is absent from both task commits.

The tree-wide sweep was re-run after the pattern change and stayed green: no
false positive on `dock-graduate`, `graduation-overlay` class lists,
`graduation` cue ids, or import specifiers.

## Acceptance criteria

| Rule | Evidence | Status |
| --- | --- | --- |
| F6 / FR-5, AC-9: a surface that re-types the full Hall term fails a test | `graduation/copy-contract.test.ts:108-113`; falsification R2-1 | met |
| F7 / FR-3, AC-9: standalone lower-case `retired` is scanned on every monitored surface | unfiltered `literals()` at `graduation/copy-contract.test.ts:100`; falsification R2-2 | met |
| F7: the tree-wide sweep stays green and keeps internal names out | `CLASS_LIST` + `TECHNICAL_LITERAL` filter at `:55-69`; full suite green; 0 false positives | met |
| F8 / NFR-5, AC-2: the rendered `aria-label` contains the visible label in both states | `hud/dock.test.ts:305-322` (unassigned `No program assigned`, assigned `Training: Power Lifting`), plus the action text | met |
| F8: the assertion exercises the update pass's own paint, not a parallel composer | `hud/update.ts:196` calls `paintTrainControl`; the test calls the same exported function after `buildCommandDock` | met |
| NFR-3: no existing assertion weakened | the composer tests (`hud/dock.test.ts:130-143`) and the source seams (`hud/copy.test.ts:843-860`) are unchanged and pass | met |
| AC-12: `bun run verify && bun run build` | exit 0; 4992 pass / 0 fail / 1 skip; determinism OK; build OK | met |

## Deviations

1. **F8 paint lives in `hud/update.ts`, not `hud/dock.ts`.** The brief allowed
   either. Placing it in `update.ts` keeps the existing source seams in
   `hud/copy.test.ts` meaningful and true: the dock still contains no
   `trainButton.setAttribute` and no frozen name, and `update.ts` still reads
   `trainButtonAriaLabel(train.label)` at the paint site. No file outside
   `Touches` was changed.
2. **F7 also filters class-list literals.** Dropping the hyphen guards exactly
   as specified made the tree-wide sweep match three class-list strings that
   are not copy: `"starter-overlay graduation-overlay"` and
   `"kit-tab is-outline graduation-perk"` in `graduation/egg.ts`, and
   `"starter-overlay graduation-overlay nursery-overlay"` in
   `graduation/nursery.ts`. `CLASS_LIST` excludes only space-separated
   lowercase slug tokens with at least one hyphen, so lower-case prose such as
   `"no gain tonight"` is still scanned. This is narrower than the old
   technical-literal filter and keeps the tree green without restoring the
   hyphen lookarounds.

## Notes

- Only `apps/client/src/graduation/copy-contract.test.ts`,
  `apps/client/src/hud/dock.test.ts`, and `apps/client/src/hud/update.ts`
  changed. `hud/dock.ts` was touched transiently during F8 and reverted to its
  committed bytes; it is absent from the diff.
- The new dock tests use the file's existing `FakeElement` harness; its class
  list stub gained a `toggle` method because the extracted paint toggles
  `is-disabled` and `is-focus`. No production behavior depends on the stub.
- `bun test apps/client/src/module-size.test.ts` passes; `hud/update.ts` stays
  under the 12 KB cap.
- The pre-existing `biome check` warnings (unused variable in `battleUI.test.ts`,
  template-placeholder warnings in `workflow.test.ts`) are unrelated to this
  phase and were not touched.

## Primary verification

| Check | Result |
| --- | --- |
| Files in range vs Touches | 3 source/test files + evidence; `plan.md` is conductor state |
| `bun run verify` | exit 0 |
| `bun run build` | exit 0 |
| `bun test --timeout 120000` | 4992 pass / 0 fail / 1 skip, 4993 tests across 456 files |
| F6 | `no Hall surface re-types the full term` added; falsified with a re-typed literal |
| F7 | surface sweeps use unfiltered `literals()`; the family pattern scans standalone and hyphenated prose; falsified |
| F8 | `paintTrainControl` is the single paint path used by both the update pass and `dock.test.ts`; the rendered `aria-label` is asserted to contain the visible label in both states |
| Rendered strings | unchanged |
