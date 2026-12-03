# Phase 4 verification — Stable domain

- Track: 20261203-copy-consistency — Copy Consistency Across Training, Moves, Stable, and the Hall of Fame
- Phase: 4 — Stable domain
- Date: 2026-12-03
- Branch: `fix/20261203-copy-consistency`
- Base commit: `ce1a4a47`
- Code head commit: `f54bc886`
- Result: **verified**

## What changed

- **C-8 — one verb, `bring forward` (FR-2, AC-5).** The intro is unchanged in
  meaning and now exported as `STABLE_INTRO`
  (`Every pet you own but the one in the ranch waits here, frozen until you
  bring it forward.`). The row action label is `STABLE_ACTION_LABEL`
  (`Bring forward`), replacing `Bring to the ranch`; the per-pet accessible
  name is built by `stableActionAriaLabel(name)` (`Bring {name} forward`),
  replacing `Bring {name} to the ranch` and still naming the pet (NFR-5). All
  three compose from one private verb pair (`BRING`/`FORWARD`) in `stable.ts`,
  so the intro's promise and the button cannot drift apart (FR-5).
- **C-9 — `Champion Stable` (CC).** `graduation/copy.ts` perk line now reads
  `Champion Stable: +{HEAD_START_AP_BONUS} max AP for the first
  {HEAD_START_DAYS} days`. The numbers and the rest of the line are unchanged.
- **C-10 — `Refined Blood` (CC).** `graduation/copy.ts` perk line now reads
  `Refined Blood: stronger parent passes {REFINED_INHERITANCE_FRACTION}`.
- **Tests (NFR-3).** `stable.test.ts` gains a bring-forward block: a golden
  assertion on `STABLE_INTRO` / `STABLE_ACTION_LABEL` /
  `stableActionAriaLabel("Rolo")`, a DOM assertion that the modal reads the
  exported label, accessible name and intro, and a source-seam test that fails
  if the action label is re-typed at the call site or the retired
  `Bring to the ranch` wording returns. `graduation.test.ts` pins both perk
  names in Title Case at prestige 9 and rejects the lower-case forms. No
  existing assertion referenced the retired Stable wording (audit table), so
  none was deleted or loosened.
- **Identifiers untouched.** `stableChip*`, `stableRow`, `stableMeta`,
  `StableModal`, `bringToRanch`, `onBringToRanch`, CSS classes and dataset
  keys keep their names. No DOM structure, class, CSS, layout, sim or save
  change.

Files changed:

- `apps/client/src/stable.ts`
- `apps/client/src/stable.test.ts`
- `apps/client/src/graduation/copy.ts`
- `apps/client/src/graduation.test.ts`

`apps/client/src/stable-rename.ts` was read and left alone: the audit classified
it clean, and it carries no swap copy.

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Focused tests | `bun test apps/client/src/module-size.test.ts apps/client/src/stable.test.ts apps/client/src/graduation.test.ts --timeout 120000` | 0 | 48 pass, 0 fail, 114 assertions |
| Phase contract | `bun run verify && bun run build` | 0 | Types clean (client 570 files); 4976 pass, 1 skip, 0 fail across 455 files; Biome 0 errors (same 7 pre-existing warnings in untouched files); determinism gate OK; Vite production build OK (`dist/assets/index-J1f8MsCT.js`) |

The first focused run failed the module-size guard: the new exports pushed
`stable.ts` to 12 700 B against the 12 288 B cap. The block was tightened and
five verbose existing comments in the same module condensed (comment-only), then
the guard passed at 12 296 B. No code behaviour changed.

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-5 | The Stable intro and its row action use the same bring-forward verb. | `STABLE_INTRO` ends `… frozen until you bring it forward.` and `STABLE_ACTION_LABEL` is `Bring forward`; both compose from the same `BRING`/`FORWARD` pair. The golden test asserts both strings, and the DOM test asserts the rendered intro and action. | met |
| AC-9 | Each domain's surfaces import the domain's shared constant; a test fails if a surface re-types a shared term. | The modal reads `STABLE_INTRO`, `STABLE_ACTION_LABEL` and `stableActionAriaLabel(row.name)` from the module's own exports; the source-seam test requires `textContent = STABLE_ACTION_LABEL` and `stableActionAriaLabel(row.name)` and rejects `Bring to the ranch`. | met |
| FR-2 | The approved C-8/C-9/C-10 corrections are implemented exactly. | Label `Bring forward`, accessible name `Bring {name} forward`, intro unchanged; perk lines `Refined Blood: …` and `Champion Stable: …` with their numbers intact. | met |
| FR-5 | Stable shared terms live in `stable.ts` and no surface re-types them. | The intro, action label and accessible-name builder are exported from `stable.ts` and are the modal's only source; one private verb pair feeds all three. | met |
| FR-7 | Tone unchanged (second person, coach voice, ≤ 2 sentences, never punishing). | The intro sentence is byte-identical; `Bring forward` is shorter than the retired label; no line grew. | met |
| NFR-1 | Wording-only change. | Only `textContent`/`aria-label` values, exported constants and one test file changed; no DOM structure, class, CSS or layout edit. | met |
| NFR-3 | No assertion deleted or loosened. | No existing assertion pinned the retired wording; new assertions pin the corrected wording. | met |
| NFR-5 | Accessible names stay complete. | `stableActionAriaLabel("Waiting")` → `Bring Waiting forward`; still names the pet and the action. | met |

## Evidence paths

- `conductor/tracks/20261203-copy-consistency/verification/phase-4.md` (this file)
- Commit `2b63fb37` — Stable bring-forward copy and anti-drift test
- Commit `f54bc886` — perk-name Title Case and test
- `conductor/tracks/20261203-copy-consistency/copy-audit.md` rows C-8..C-10 (read-only source)

## Deviations

| File | Reason |
| --- | --- |
| `apps/client/src/stable.ts` | Adding the exports crossed the enforced 12 KB module cap. Five pre-existing comment blocks in the same module were condensed (comment-only, no code or behaviour change) to return under the cap rather than split a module the phase contract does not widen. |

## Notes

- `grep` for `Bring to the ranch` now returns no player-facing hit. The only
  remaining `to the ranch` text is in internal doc comments in `hud.ts` and
  `hud/types.ts`, outside this phase's Touches and not player-facing.
- The Handbook's canonical `Refined Blood` (`handbook/raising.ts:100`) and
  `Champion Stable` (`handbook/raising.ts:106`) were already Title Case and were
  not edited, per the brief.
- `graduation/copy.ts` still carries the `Graduate {name}` confirm label and the
  `Hall` abbreviation; those are rows C-11..C-18 and belong to Phase 5.
- The gift card's `bring it forward` (`gift.ts:57-58`) remains outside the four
  domains; the audit records it as a roadmap follow-up, so it was not touched.
- The visual layer is assigned to Phase 6; this phase changes only text content
  inside existing nodes (`stable-intro`, `stable-pet-action`), with no layout or
  CSS delta.

## Primary verification

| Check | Result |
| --- | --- |
| Files in range vs Touches | 5 files: stable.ts, stable.test.ts, graduation/copy.ts, graduation.test.ts, evidence. All inside Phase 4 Touches |
| `bun run verify` | exit 0 |
| `bun run build` | exit 0 |
| `bun test --timeout 120000` | 4976 pass / 0 fail / 1 skip, 4977 tests across 455 files |
| C-8 | intro now reads from STABLE_INTRO and is byte-identical to the old literal; row action "Bring forward"; aria-label "Bring {name} forward" keeps the pet's name |
| C-9 | `Champion Stable: +N max AP ...` in perkLabels |
| C-10 | `Refined Blood: stronger parent passes N` in perkLabels |
| FR-5 | BRING/FORWARD pair is the single source; the call site reads STABLE_ACTION_LABEL and stableActionAriaLabel(name) |
| Accepted deviation | five pre-existing comment blocks in stable.ts condensed to stay under the 12288 B module guard; comment-only, no code change, reviewed line by line |
