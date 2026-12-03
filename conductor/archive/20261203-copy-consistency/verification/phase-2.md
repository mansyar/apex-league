# Phase 2 verification — Training domain

- Track: 20261203-copy-consistency — Copy Consistency Across Training, Moves, Stable, and the Hall of Fame
- Phase: 2 — Training domain
- Date: 2026-12-03
- Branch: `fix/20261203-copy-consistency`
- Base commit: `db545d04`
- Head commit: `9a940e46`
- Result: **verified**

## What changed

- C-1: one unassigned-state label, `No program assigned`, produced by
  `TRAINING_UNASSIGNED` and used by `trainButtonLabel(null)`,
  `dockHeadTraining(null)` and `TRAINING_EMPTY` (the Training tab's program
  label). The hint `Pick a program in the ranch dock to start.` is unchanged.
  The train control keeps the action name through
  `aria-label="Choose tonight's training"` (`TRAIN_CONTROL_ACTION`, NFR-5).
- C-2: one condition word, `unwell`, in `REJECTION_COPY["not-sick"]`,
  `REJECTION_COPY["too-sick"]`, `NO_GAIN_TONIGHT.sick`, `FORM_SICK_NOTE` and
  the handbook's form rule row (`Sick` → `Unwell`). `trainingStatus` and
  `coachVoice` already said "unwell" and keep their sentence shapes.
- C-3: one short no-gain grammar, `<reason> — no gain tonight`, in
  `NO_GAIN_TONIGHT`; `previewNote` now returns those same rows (plus
  `+1 tonight`) instead of its own spellings, and the fallback stays
  `No gain tonight`.
- C-4: one breakthrough phrase via `trickleLine(stat)`
  (`` `${stat} on breakthrough nights` ``), shared by `programTradeoff` (dock
  trade-off line) and the Training tab's program table.
- FR-5: `hud/copy-care.ts` owns the canonical strings; `hud/copy.ts`
  re-exports `TRAIN_CONTROL_ACTION`, `TRAINING_UNASSIGNED` and `trickleLine`;
  `detail/training-tab.ts` and `hud/dock.ts` import the shared terms instead
  of re-typing them. `hud/programs.ts` composes only the shared helpers
  (`tonightLine`, `programTradeoff`, `cappedLine`), so it needed no edit.
- Tests: pinned assertions updated to the corrected wording (not removed or
  loosened), plus a new identity test in `hud/copy.test.ts` and an
  accessible-name assertion in `hud/dock.test.ts`.

Files changed:

- `apps/client/src/hud/copy-care.ts`
- `apps/client/src/hud/copy.ts`
- `apps/client/src/hud/dock.ts`
- `apps/client/src/detail/training-tab.ts`
- `apps/client/src/handbook/raising.ts`
- `apps/client/src/hud/copy.test.ts`
- `apps/client/src/hud/dock.test.ts`
- `apps/client/src/hud/programs.test.ts`
- `apps/client/src/detail/training-tab.test.ts`
- `apps/client/src/creature-detail.test.ts`

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Focused tests | `bun test apps/client/src/hud/copy.test.ts apps/client/src/hud/dock.test.ts apps/client/src/hud/programs.test.ts apps/client/src/detail/training-tab.test.ts apps/client/src/creature-detail.test.ts apps/client/src/handbook/handbook.test.ts` | 0 | 157 pass, 0 fail |
| Types | `bun run check` (inside `verify`) | 0 | No type errors; client workspace 570 files clean |
| Test suite | `bun test --check --parallel --timeout 120000` (inside `verify`) | 0 | 4970 pass, 1 skip, 0 fail across 455 files |
| Lint/format | `biome check` (inside `verify`) | 0 | 0 errors, 7 pre-existing warnings in untouched files |
| Determinism | `bun run gate:determinism` (inside `verify`) | 0 | All determinism checks OK |
| Build | `bun run --filter @apex/client build` (inside `build`) | 0 | Vite production build, `dist/assets/index-CK-B4esJ.js` (chunk-size warning only) |

The phase contract command `bun run verify && bun run build` was run exactly as
written and exited 0 on the second attempt; the first attempt failed only on
two Biome formatting findings in the freshly edited `hud/dock.ts` and
`hud/dock.test.ts`, which were reformatted and re-verified.

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-2 | The unassigned training state reads one way in the dock, the train control, and the Training tab. | `TRAINING_UNASSIGNED` in `hud/copy-care.ts:117` feeds `trainButtonLabel`, `dockHeadTraining` and `TRAINING_EMPTY`; `hud/copy.test.ts` identity test asserts all three equal the constant; `detail/training-tab.test.ts` and `creature-detail.test.ts` assert `No program assigned`. | met |
| AC-3 | Sickness and the no-gain reason read one way across the program row, dock preview, status line, and medicine refusal. | One `Unwell` word in `REJECTION_COPY`, `NO_GAIN_TONIGHT.sick`, `FORM_SICK_NOTE`, handbook row; `previewNote` returns `NO_GAIN_TONIGHT` rows so the preview cannot drift; `hud/copy.test.ts` and `hud/programs.test.ts` pin the three `<reason> — no gain tonight` strings. | met |
| AC-9 | Each domain's surfaces import the domain's shared constant; a test fails if a surface re-types a shared term. | `hud/copy.ts` re-exports `TRAINING_UNASSIGNED`, `TRAIN_CONTROL_ACTION`, `trickleLine`; `hud/dock.ts`, `hud/dock.test.ts`, `detail/training-tab.ts` import them; `hud/copy.test.ts` "every training surface reads the shared constants" fails on re-typed terms. | met |
| NFR-4 | Affected surfaces stay free of horizontal overflow and console errors at 390 / 768 / 1280. | Wording-only change; added/changed strings are no longer than the ones they replace except the two-word handbook row (`Sick` → `Unwell`) and the sick note (+2 chars), both wrapping text in existing blocks. No DOM, class, CSS or layout change. | met (no layout surface changed) |
| NFR-5 | Accessible names stay complete where a visible label shortens. | `hud/dock.ts:241` sets `aria-label="Choose tonight's training"` from `TRAIN_CONTROL_ACTION`; `hud/dock.test.ts` asserts the built control's `aria-label` and its visible `No program assigned` label. | met |

## Evidence paths

- `conductor/tracks/20261203-copy-consistency/verification/phase-2.md` (this file)
- Commit `9a940e46` — phase changes
- `conductor/tracks/20261203-copy-consistency/copy-audit.md` rows C-1..C-4 (read-only source)

## Deviations

None. Every edited file is inside the phase `Touches` list
(`hud/copy-care.ts`, `hud/copy.ts`, `hud/programs.ts`, `hud/dock.ts`,
`detail/training-tab.ts`, `handbook/raising.ts`, `apps/client/src/**/*.test.ts`).

## Notes

- `previewNote` has no product call site today (as the audit recorded); it was
  aligned anyway so the two grammars cannot diverge if a surface picks it up.
  Its rows are now shared with `NO_GAIN_TONIGHT`, which is covered by a test.
- The train control's `aria-label` is set once at build time and stays the
  action name while the visible label shows the assigned program, exactly as
  row C-1 specifies. That keeps the action named (NFR-5) at the cost of the
  accessible name not matching the visible text once a program is set; a
  per-state label would need `hud/update.ts` (outside Touches) and a copy
  decision, so it was left to the approved correction.
- `apps/client/src/mock/sections.ts` still carries the developer mock page's
  own `Not sick — save the medicine.` title. The audit excludes the mock page;
  it was left untouched.
- The handbook's tip line "A sick or starving night…" is intentionally
  unchanged: C-2 corrects the form rule row label only.
- Biome reports 7 warnings in untouched files (`battleUI.test.ts`,
  `scripts/deploy/workflow.test.ts`); they pre-date this phase and are not
  errors.

## Primary verification

| Check | Result |
| --- | --- |
| Files in range vs Touches | 10 source/test files, all inside Phase 2 Touches; no packages/**, save, CSS, dependency or generated artifact |
| un run verify | exit 0 (types clean in 4 workspaces; Biome 0 errors; determinism gate OK) |
| un run build | exit 0 |
| un test --timeout 120000 | 4970 pass / 0 fail / 1 skip, 4971 tests across 455 files |
| Pinned tests | updated to corrected wording, none deleted; hud/copy.test.ts gains a shared-constant identity test; hud/dock.test.ts gains the aria-label assertion |
