# Phase 3 verification — Move-list domain

- Track: 20261203-copy-consistency — Copy Consistency Across Training, Moves, Stable, and the Hall of Fame
- Phase: 3 — Move-list domain
- Date: 2026-12-03
- Branch: `fix/20261203-copy-consistency`
- Base commit: `182038a4`
- Head commit: `f761f43e`
- Result: **verified**

## What changed

- **Shared vocabulary (FR-5).** `spar/loadout-vm.ts` now owns the move list's
  words: `CHOICE_VERB` (`equip`), `CHOICE_VERB_SENTENCE` (`Equip`),
  `CHOICE_VERB_THIRD` (`Equips`), `MOVE_NOUN` (`moves`), `MOVE_NOUN_ONE`
  (`move`), `EQUIPPED_LABEL` (`Equipped`) and `FOUR_OF_SIX`
  (`four of six moves`). The Handbook's sentence is the canonical source, so its
  wording is the vocabulary; no surface re-types a term.
- **C-5 — one refusal sentence.** `kitHintMessage`'s fallback is now
  `` `Those ${MOVE_NOUN} are not allowed.` `` (`Those moves are not allowed.`).
  The duplicate fallback in `spar.ts:295` was deleted; that catch now calls
  `kitHintMessage(error)`, so the sentence exists once and the real
  `error.message` path is unchanged.
- **C-6 — one verb, `equip`.**
  - `cup/coach-room.ts` rival line: `Fields four of these six — tactic unknown,
    watch the first exchanges.` → `Equips four of these six — tactic unknown,
    watch the first exchanges.` (built from `CHOICE_VERB_THIRD`).
  - `spar.ts` setup prompt: `Pick how your partner fights. No AP, nothing
    saved.` → `Equip four of six moves, then set the tactic. No AP, nothing
    saved.`, exported once as `SPAR_SETUP_INTRO` in `spar/copy.ts` and composed
    from `CHOICE_VERB_SENTENCE` + `FOUR_OF_SIX`.
  - `handbook/moves.ts` rule line is byte-identical to the approved canonical
    sentence but now composes `MOVE_NOUN` and `CHOICE_VERB`.
- **C-7 — one noun, `moves`.**
  - `cup/coach-room.ts` card heading: `Your kit` → `Your ${MOVE_NOUN}`
    (`Your moves`).
  - `detail/kit-rows.ts` state label: `In kit` → `EQUIPPED_LABEL` (`Equipped`).
    The internal `dataset.state = "equipped"` plumbing is unchanged.
  - `kitProgress` composes `MOVE_NOUN` / `MOVE_NOUN_ONE`; its rendered lines are
    unchanged (`Unlocked N of 6 moves`, `Evolution unlocked move 3`).
- **Tests (NFR-3).** The two pinned assertions named in the brief were updated
  to the corrected wording, not deleted or loosened:
  `spar/loadout-vm.test.ts` now asserts `Those moves are not allowed.` and
  `creature-detail.test.ts` filters for `"Equipped"`. A new
  `move-list vocabulary` block adds a golden assertion for `SPAR_SETUP_INTRO`
  and a source-seam test that fails if any surface re-types a shared term:
  it requires each surface to import from `spar/loadout-vm` and asserts the
  retired literals (`Fields four of these six`, `Your kit`, `In kit`,
  `six moves and can equip`, `That kit is not allowed`) are gone.

Files changed:

- `apps/client/src/spar/loadout-vm.ts`
- `apps/client/src/spar/copy.ts`
- `apps/client/src/spar.ts`
- `apps/client/src/handbook/moves.ts`
- `apps/client/src/cup/coach-room.ts`
- `apps/client/src/detail/kit-rows.ts`
- `apps/client/src/spar/loadout-vm.test.ts`
- `apps/client/src/creature-detail.test.ts`

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Focused tests | `bun test apps/client/src/spar/loadout-vm.test.ts apps/client/src/creature-detail.test.ts apps/client/src/handbook.test.ts` | 0 | 53 pass, 0 fail, 503 assertions |
| Phase contract | `bun run verify && bun run build` | 0 | Types clean (client 570 files); 4972 pass, 1 skip, 0 fail across 455 files; Biome 0 errors; determinism gate OK; Vite production build OK (`dist/assets/index-dn0uKLQx.js`) |

`bun run verify` first failed on three Biome findings in the newly edited
files (two formatter line breaks and one import order). They were corrected and
the exact command re-run; the second run exited 0. Biome still reports the same
7 pre-existing warnings in untouched files (`battleUI.test.ts`,
`scripts/deploy/workflow.test.ts`), so the gate is clean.

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-4 | The four-of-six choice uses one verb and one noun across the Handbook, cup coach room, spar setup, and the illegal-kit error. | `handbook/moves.ts` composes `Each partner knows six ${MOVE_NOUN} and can ${CHOICE_VERB} four of them.`; coach room reads `${CHOICE_VERB_THIRD} four of these six …`; spar setup reads `Equip four of six moves, then set the tactic. …` via `SPAR_SETUP_INTRO`; refusal reads `Those moves are not allowed.` `loadout-vm.test.ts` golden pins `SPAR_SETUP_INTRO`. | met |
| AC-9 | Each domain's surfaces import the domain's shared constant; a test fails if a surface re-types a shared term. | All five surfaces import from `spar/loadout-vm.ts`; `loadout-vm.test.ts` "every move-list surface reads the shared terms" fails on a re-typed retired literal or a missing import. | met |
| AC-10 | Error and refusal copy uses its surface's noun and verb. | `kitHintMessage`'s fallback is `` `Those ${MOVE_NOUN} are not allowed.` ``, and `spar.ts`'s reset path delegates to it (one sentence, no duplicate); the sim's own `error.message` still wins for a real failure. | met |
| NFR-1 | Wording-only change: no DOM structure, class, CSS or layout change. | Only `textContent` values and one exported constant changed; `cup-kit-move`, `cup-tactic-unknown`, `detail-kit-state` and `dataset.state` are untouched; `kit-rows.ts` comment only. | met |
| NFR-4 | Affected surfaces stay free of horizontal overflow at 390 / 768 / 1280. | The spar prompt grew 53 → 69 chars inside `.spar-intro`, a block div with default wrapping (`spar.css:36`); every other changed line is the same length or shorter than its predecessor. No layout or CSS edit. | met (no layout surface changed) |
| NFR-5 | Accessible names stay complete. | No visible label shortened into an ambiguous accessible name; the section keeps its `Sparring` heading and the picker's aria-labels are untouched. | met |

## Evidence paths

- `conductor/tracks/20261203-copy-consistency/verification/phase-3.md` (this file)
- Commit `f761f43e` — phase changes
- `conductor/tracks/20261203-copy-consistency/copy-audit.md` rows C-5..C-7 (read-only source)

## Deviations

None. Every edited file is inside the phase `Touches` list
(`spar/loadout-vm.ts`, `spar/copy.ts`, `spar.ts`, `handbook/moves.ts`,
`cup/coach-room.ts`, `detail/kit-rows.ts`, `apps/client/src/**/*.test.ts`).

## Notes

- The referee-equivalent task P3.T2.2 ("keep the error meaningful for a real
  failure") is covered by leaving `error instanceof Error ? error.message`
  first in `kitHintMessage`; the fallback only speaks for a non-Error throw.
- Two stale internal comments that referenced the retired copy were updated in
  the same edit (`detail/kit-rows.ts` module header, `cup/coach-room.ts`
  "Your moves card"). They are comments, not player-facing strings.
- `spar/copy.ts` now imports from `./loadout-vm`; the dependency is one-way
  (loadout-vm imports only `@apex/sim`), so no cycle is introduced.
- The move-list vocabulary uses sentence-case forms for sentence starts
  (`Equip`) and rival descriptions (`Equips`) rather than deriving them at
  runtime; each form is exported once so a surface still cannot re-type it.
- The audit's out-of-scope note stands: `board/copy.ts:104` still says
  `kit: {moves}`; the Board is outside the four domains and was not edited.

## Primary verification

| Check | Result |
| --- | --- |
| Files in range vs Touches | 8 files (6 source + 2 test), all inside Phase 3 Touches; no packages/**, save, CSS, dependency or generated artifact |
| `bun run verify` | exit 0 |
| `bun run build` | exit 0 |
| `bun test --timeout 120000` | 4972 pass / 0 fail / 1 skip, 4973 tests across 455 files |
| C-5 | fallback is "Those moves are not allowed." in one place; spar.ts calls kitHintMessage(error) so a real sim message still wins |
| C-6 | coach room "Equips four of these six"; spar prompt "Equip four of six moves, then set the tactic." |
| C-7 | heading "Your moves", state "Equipped"; dataset.state stays "equipped" |
| Handbook canonical | renders byte-identically from the shared terms |
