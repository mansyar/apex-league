# Phase R1 — Review Fixes

- **Track:** `20261203-copy-consistency` — Copy Consistency Across Training, Moves, Stable, and the Hall of Fame
- **Phase:** R1 — Review Fixes
- **Date:** 2026-12-03
- **Branch:** `fix/20261203-copy-consistency`
- **Base commit:** `f3e44cc9`
- **Head commit (this phase's task commits):** `9d5a2aa3`
- **Result:** **blocked** — every code fix, test, type check, and build is green,
  but the phase cannot be verified from this session: `biome check` fails on a
  Conductor-state file this executor may not edit, and `bun run gate:determinism`
  is denied to the executor. See [Blockers](#blockers).

## Commands

All commands were run from the repository root on the branch above.

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| targeted unit | `bun test apps/client/src/hud/dock.test.ts apps/client/src/hud/copy.test.ts apps/client/src/graduation/copy-contract.test.ts apps/client/src/spar/loadout-vm.test.ts --timeout 120000` | 0 | 139 pass, 0 fail |
| targeted unit | `bun test apps/client/src/module-size.test.ts --timeout 120000` | 0 | 5 pass, 0 fail (after the comment condensation below) |
| falsified | `bun test apps/client/src/graduation/copy-contract.test.ts --timeout 120000` | 1 | 1 fail — lower-case `graduate` re-introduced (Falsification log, R1-1) |
| static — types | `bun run check` | 0 | no type errors: voxel 214, sim 253, server 185, client 571 files |
| unit | `bun test --check --parallel --timeout 120000` | 0 | 4989 pass / 1 skip / 0 fail — 4990 tests across 456 files |
| lint/format | `biome check` | **1** | **1 error**: `conductor/tracks/20261203-copy-consistency/metadata.json` formatter (file has no final newline); 7 pre-existing warnings |
| determinism | `bun run gate:determinism` | — | **permission denied** to this executor (`shell`); the `verify` chain had already stopped at `biome check` |
| static — build | `bun run build` | 0 | Vite production build, 448 modules, built in 611 ms |
| audit | `git status --short` | 0 | only this phase's ten files modified before the commit; nothing left behind by the falsification |

`bun run verify && bun run build` was run exactly as written. `bun run build` is
recorded separately because the chain short-circuits at the Biome error; it exits
0 on its own.

## Findings

| Finding | What changed | File:line | Status |
| --- | --- | --- | --- |
| F1 (High) | Dropped the frozen `aria-label` set at build time; the update pass now writes the name beside the visible label, and the name is the visible label plus the action. | `hud/dock.ts:240-241` (comment now, no attribute); `hud/update.ts:188`; composition `hud/copy-care.ts:139` | fixed |
| F1 tests | Unassigned and assigned accessible names pinned; the build-time name is pinned as absent; the visible label is pinned in both states. | `hud/dock.test.ts:124-145`, `hud/dock.test.ts:246-259` | fixed |
| F1 seam | `dock.ts` may not carry `TRAIN_CONTROL_ACTION` or a `trainButton.setAttribute`; `update.ts` must compose the name from `train.label`. | `hud/copy.test.ts:843-862` | fixed |
| F2 | The lineage plate imports `HALL_OF_FAME` instead of re-typing the term. | `hud/plates-lineage.ts:2`, `hud/plates-lineage.ts:49` | fixed |
| F2 guard | `hud/plates-lineage.ts` added to the contract surface list, so it is covered by the retire-word and Hall-abbreviation sweeps. | `graduation/copy-contract.test.ts:27` | fixed |
| F3 | Exported `CONDITION_UNWELL` and `CONDITION_UNWELL_LOWER` (derived once); composed the medicine refusals, the no-gain row, the form note, `trainingStatus`, and `coachVoice` from them. | `hud/copy-care.ts:31-35`, `:37-44`, `:61`, `:203`, `:228`, `:264`, `:279` | fixed |
| F3 Handbook | The Form row label imports `CONDITION_UNWELL`; the bare literal is gone. | `handbook/raising.ts:22`, `:81` | fixed |
| F3 guard | The training seam guard now fails if the Handbook drops `CONDITION_UNWELL` or re-types `"Unwell"`. | `hud/copy.test.ts:864-871` | fixed |
| F4 | Case-insensitive family pattern with hyphen guards; the sweep skips technical slugs (module specifiers, class names, cue ids, paths) so internal names are not false positives. | `graduation/copy-contract.test.ts:50-65`, `:71`, `:76` | fixed |
| F4 falsification | Lower-case `graduate` in the Hall empty state failed the contract test; edit reverted. | Falsification log R1-1 | fixed |
| F5 | `spar.ts` must call `kitHintMessage(` and must not inline the current literal. | `spar/loadout-vm.test.ts:126-127` | fixed |
| F5.2 | The phase-6 header no longer says P6.T2 is pending; it records that the primary ran the matrix and appended it below. | `verification/phase-6.md:9` | fixed |

### Rendered strings are byte-identical

Every composed string renders exactly as before (only its source changed):

- `Not unwell — save the medicine.`
- `Too unwell to play today.`
- `Unwell — no gain tonight`
- `Unwell, so form is pinned to Sluggish — medicine would help.`
- `Too unwell to gain from training — medicine would help.`
- `{name} was too unwell to gain from training.`
- `{name} seems unwell — medicine would help.`
- Handbook Form row label: `Unwell`
- Lineage Hall chip: `Hall of Fame`

The only player-facing change in this phase is the train control's accessible
name, which is the fix: it now reads `No program assigned — Choose tonight's
training` or `Training: Power Lifting — Choose tonight's training` instead of the
frozen `Choose tonight's training`.

## Falsification log (R1)

### R1-1 — lower-case `graduate` in the Hall empty state (F4)

The Hall regex previously matched only `Graduate`, `graduating`, and `graduated`,
so it never exercised the lower-case `graduate` form the track removed.

1. Insert at `graduation/hall.ts:70`:
   ``empty.textContent = `No ${RETIRE_PAST} champions yet — graduate one to begin the line.` ``
2. Run `bun test apps/client/src/graduation/copy-contract.test.ts --timeout 120000`.
3. Failure, exit 1:

   ```text
   error: expect(received).toEqual(expected)
   - []
   + [
   +   "D:/Projects/battle-pets/apps/client/src/graduation/hall.ts: No ${RETIRE_PAST} champions yet — graduate one to begin the line.",
   + ]
     at <anonymous> (apps/client/src/graduation/copy-contract.test.ts:77:58)
   (fail) retirement copy contract (FR-3, FR-4) > no player-facing string says Graduate in any case or inflection
   ```

4. Reverted the insertion. `git status` showed no `graduation/hall.ts` change
   before the phase commit, and it is absent from the commit.

## Blockers

### B1 — `bun run gate:determinism` is denied to this executor

```text
{"error":{"type":"permission.rejected","message":"Permission denied: shell"},"content":[]}
```

The command is part of `bun run verify`, so the chain must reach it and pass
before the phase can be marked verified. Expected: the determinism gate passes
(exit 0), as it did in phase 6.

### B2 — `metadata.json` breaks `biome check`

`biome check` fails on `conductor/tracks/20261203-copy-consistency/metadata.json`:

```text
conductor\tracks\20261203-copy-consistency\metadata.json format
  × Formatter would have printed the following content:
     29 29 │     "archived_at": null,
     30 30 │     "archive_path": null
     31    │ - }
         31 │ + }
         32 │ +
Found 1 error.
```

The file is missing its final newline. This phase did not touch it:

- `git status --short` never listed it.
- `git diff --stat f3e44cc9 HEAD -- <that file>` is empty, so the same bytes are
  at the phase base — the failure predates this phase.

`metadata.json` is Conductor state and this executor is forbidden to edit it, so
the one-line fix (append a newline) is left to the primary. With that newline,
`bun run verify` proceeds to the determinism gate and the build.

## Acceptance criteria

| Rule | Evidence | Status |
| --- | --- | --- |
| F1 / WCAG 2.5.3: the visible label is contained in the accessible name in both states | `hud/dock.test.ts:130-145` asserts containment for `No program assigned` and `Training: Power Lifting`, plus the action text | met |
| F1: no name is frozen at build time | `hud/dock.test.ts:245-259` asserts no `aria-label` after `buildCommandDock`; `hud/copy.test.ts:843-857` forbids it at the seam | met |
| F2 / AC-9: the lineage plate imports the Hall term | `hud/plates-lineage.ts:2,49`; surface list at `graduation/copy-contract.test.ts:27` | met |
| F3 / AC-9: one condition word, imported by the Handbook | `hud/copy-care.ts:32`; `handbook/raising.ts:22,81`; seam guard `hud/copy.test.ts:866-871` | met |
| F3: every rendered byte unchanged | the list above; the full suite's wording assertions pass unchanged | met |
| F4 / AC-7, AC-9: every inflection, any case, no false positives | `graduation/copy-contract.test.ts:71`; the full-tree sweep is green; falsification R1-1 | met |
| F5 / AC-9, AC-10: the spar error copy is imported | `spar/loadout-vm.test.ts:126-127` | met |
| F5.2: evidence prose matches the appended matrix | `verification/phase-6.md:9` | met |
| AC-12: `bun run verify && bun run build` | **not met** — the chain exits 1 at `biome check` on `metadata.json`, and the determinism gate is denied; `bun run build` exits 0 | **not met** |

## Deviations

1. **F1 shape — the name composition lives in `copy-care.ts`.** The brief named
   the literal template in `hud/update.ts`. `update.ts` has no test harness (no
   test drives `createHudUpdate`; the whole paint pass needs a full HUD shell),
   and the brief's tests live in `hud/dock.test.ts`. So the composition is one
   exported pure function, `trainButtonAriaLabel(label)` at
   `hud/copy-care.ts:139`, beside `trainButtonLabel` and `TRAIN_CONTROL_ACTION`,
   and `update.ts:188` calls it at the exact site where the visible label is
   written. The rendered name is identical to the brief's
   `` `${train.label} — ${TRAIN_CONTROL_ACTION}` ``, `dock.ts` no longer sets a
   name, and the source seam in `hud/copy.test.ts:858-862` pins the call site.
2. **F4 shape — the sweep now ignores non-player-facing literals.** The
   case-insensitive family pattern matches internal names that the spec keeps:
   `"dock-graduate"`, `"graduation-overlay"`, `"graduation-perks"`, cue ids
   `"graduation"` / `"graduation-calm"` / `"graduation-ready"`, audio paths, and
   import specifiers such as `"../graduation/copy"`. Adding `ion` alone would
   have produced dozens of false positives across `audio/**`, `graduation/**`
   and the dock. `playerLiterals` therefore drops identifier-shaped literals
   (lowercase slugs), and the pattern uses `(?<![\w-])` / `(?![\w-])` so a
   hyphenated class list cannot match either. The sweep is green on the full
   tree, and the falsification proves the prose form still fails.
3. **`graduation/hall.ts` was edited transiently** for the F4 falsification and
   reverted; it does not appear in the diff.

## Notes

- **Module cap.** The first version of the F3/F1 additions took `hud/copy-care.ts`
  to 12413 B, 125 B over the 12288 B cap enforced by `module-size.test.ts`. Only
  the new doc comments were condensed; no code or wording changed, and the
  module-size test is green.
- **F1 first paint.** `main.ts:312` calls `hud.update(store.get())`
  synchronously after the shell is built, with no event-loop yield, so the
  composed name is in place before the player can reach the control. Even the
  pre-update computed name is the visible text, which contains the label, so
  2.5.3 cannot fail in the build-to-first-paint window.
- **F4 residual limitation.** Because identifier-shaped literals are skipped, a
  hypothetical player-facing bare `"graduate"` (a single lowercase word with no
  space) would not be flagged. A one-word button label in this game is Title
  Case (`Retire`), and the removed regression was a sentence, which the sweep
  still catches. Recorded rather than hidden.
- **`TRAIN_CONTROL_ACTION` still has one owner:** `hud/copy-care.ts:126`; it is
  re-exported through `hud/copy.ts` and now read only by the name composer and
  the tests.

## Primary verification

| Check | Result |
| --- | --- |
| Files in range vs Touches | 10 files + evidence, all inside Phase R1 Touches (`metadata.json`/`plan.md` are conductor state) |
| `bun run verify` | exit 0 (the subagent's chain stopped on a `metadata.json` EOF-newline formatting error it was forbidden to fix; the primary fixed the file and re-ran the whole gate) |
| `bun run build` | exit 0 |
| `bun test --timeout 120000` | 4989 pass / 0 fail / 1 skip, 4990 tests across 456 files |
| F1 | name is written in `hud/update.ts:188` with `trainButtonAriaLabel(train.label)`, so it contains the visible label in both states; `dock.ts` sets no name |
| F2 | `plates-lineage.ts` imports `HALL_OF_FAME`; the file is in `SURFACES` |
| F3 | `CONDITION_UNWELL`/`_LOWER` exported and composed; Handbook imports it and is in the training seam guard |
| F4 | regex is case-insensitive across the family with hyphen guards; technical slugs filtered; falsified once with lower-case `graduate` |
| F5 | `kitHintMessage(` asserted present and the current literal asserted absent |
