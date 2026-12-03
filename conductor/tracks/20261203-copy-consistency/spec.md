# Copy Consistency Across Training, Moves, Stable, and the Hall of Fame - Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Four player-facing domains describe the same facts in different words. Training
names the unassigned state four ways and calls sickness two things. The move
list asks the player to "equip", "field", and "pick" the same four-of-six
choice. The Stable's intro says "bring it forward" while its button says "bring
to the ranch". The Hall of Fame retirement flow asks the player to *retire* on
one line and *graduate* on the next, and the Nursery alone shortens "Hall of
Fame" to "Hall".

This track finds every such conflict in those four domains, fixes the wording,
and makes each domain's shared terms a single exported constant so the surfaces
cannot drift apart again. Wording only: no behaviour, layout, sim, or save
change.

## Problem / Motivation

The game's voice is one of its deliberate strengths — the coach-voice copy rules
in `conductor/product-guidelines.md` are specific about tone, sentence count, and
never punishing the player. Inconsistency undercuts that voice: two names for one
state makes the player wonder whether they are two states, and two verbs for one
action makes them wonder whether they are two actions.

Two shipped tracks deferred this work by name. `20261127-hud-pointer-modal-input`
listed "copy corrections (RM-18)" as out of scope, and `20261128-ranch-hierarchy`
reused `REJECTION_COPY` verbatim on the explicit assumption that "wording fixes
belong to RM-18". The defects are therefore known, carried, and now cheap to
close because every affected string already lives in a tested, DOM-free copy
module.

If it is not fixed, the same four strings get copied into the next surface that
needs them, and the drift compounds.

## Goals & Success Metrics

- **Goal:** every inconsistency inside the four named domains has one wording,
  and each shared term has exactly one definition in code.
- **Metric:** the audit artifact's conflict table has no open row; a grep for
  each retired duplicate string returns no player-facing hit; the four domains'
  surfaces import their shared constants rather than re-typing them.
- **Goal:** no behavioural, layout, sim, or save change.
- **Metric:** `bun run verify && bun run build` green, and the recorded browser
  matrix shows no overflow at 390/768/1280.

## Scope

### In Scope

- A written audit of player-facing copy in: the training program surfaces, the
  move list / loadout surfaces, the Stable, and the Hall of Fame (including the
  graduation confirm, the Nursery, and lineage copy).
- Fixing every **conflict** the audit proves: one fact described two ways, one
  action named with two verbs, one term with two capitalisations, one term
  abbreviated on some surfaces only.
- Making each affected domain's shared terms a single exported constant, and
  importing it at every surface in that domain.
- Tests that pin the corrected wording and the shared import.
- A browser pass over the four domains at desktop and phone widths.

### Out of Scope

- Voice or tone rewrites that are not conflicts (sentence length, second person,
  em-dash style). These are recorded as roadmap follow-ups instead.
- Any string outside the four named domains (battle log, cup bracket, settings,
  cloud panel, gift, audio).
- Internal identifiers: `graduation/`, `GraduatePairReason`, `graduateFromStable`,
  `stableChip*`, and CSS class names keep their current names. Only
  player-facing strings change.
- Sim, save schema, migrations, generated voxel artifacts, dependencies,
  lockfiles, and layout/CSS.
- The `Move Lab` developer tool (`movelab` query flag): it is not player-facing.

## Bug Details

### Reproduction A — the unassigned training state

1. Open the ranch with no program assigned.
2. Read the dock head: "No training set".
3. Open the train control: "Choose tonight's training".
4. Open the Training tab: "Nothing assigned tonight." / "Pick a program in the
   ranch dock to start."

- **Expected behavior:** one name and one hint for the unassigned state,
  wherever it appears.
- **Actual behavior:** four different strings describe it.

### Reproduction B — sickness on the training surfaces

1. Let the partner's health fall below the sickness line.
2. Read the program row: "no gain — unwell".
3. Read the dock preview: "Sick — no gain tonight".
4. Read the status line: "Too unwell to gain from training — medicine would
   help."
5. Read the medicine action's refusal on a healthy partner: "Not sick — save
   the medicine."

- **Expected behavior:** one word for the condition, used consistently.
- **Actual behavior:** "sick" and "unwell" alternate, and the no-gain line
  changes grammar between surfaces.

### Reproduction C — choosing four of six moves

1. Read the Handbook's Moves section: "Each partner knows six moves and can
   equip four of them. Swapping is free and legal any time outside a cup match."
2. Read the cup coach room: "Fields four of these six — tactic unknown…".
3. Read the spar setup: "Pick how your partner fights."
4. Trigger an illegal kit: "That kit is not allowed".

- **Expected behavior:** one verb for the choice, one noun for the four chosen
  moves, and error copy that uses the same noun.
- **Actual behavior:** equip / field / pick, and "moves" versus "kit".

### Reproduction D — the Stable's bring-forward action

1. Open the Stable modal and read the intro: "…frozen until you bring it
   forward."
2. Read the row action: "Bring to the ranch".

- **Expected behavior:** one verb for the action, matching the intro's promise.
- **Actual behavior:** "bring forward" and "bring to the ranch".

### Reproduction E — the retirement event

1. Let a career complete, then open the graduation confirm: the body says
   "Retire {name} to the Hall of Fame…" and its own button says "Graduate
   {name}".
2. Read the dock action: "Graduate".
3. Read the cup hint: "Graduating retires this champion to the Hall of Fame…".
4. Read the growth callout: "…graduated to the Hall of Fame".
5. Read the Hall's empty state: "No retired champions yet — graduate one to
   begin the line."

- **Expected behavior:** one verb names the player's action on every surface.
- **Actual behavior:** "retire" and "graduate" alternate on the same screen.

### Reproduction F — the Hall abbreviation

1. Open the Nursery with no parents selected and read: "Pick two parents from
   the Hall."
2. Compare every other surface, which says "Hall of Fame".

- **Expected behavior:** the term is spelled out, as it is on the other
  fifty-five occurrences.
- **Actual behavior:** the Nursery alone abbreviates it.

- **Root-cause hypothesis:** each domain grew its own copy module and its own
  local string constants; nothing shared a single definition, so parallel
  surfaces solved the same naming problem independently.
- **Regression test:** a per-domain test asserts the surface reads the exported
  constant (identity/import check), and the retired duplicate strings return no
  player-facing hit.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | A copy audit artifact sets out every confirmed conflict in the four domains, one row each: surface, current string, corrected string, conflict class, and affected files. It is approved before any string changes. | must |
| FR-2 | The four examples in Bug Details A–F are fixed as described, and every additional conflict the audit confirms is fixed the same way. | must |
| FR-3 | Within the Hall of Fame domain, the retirement event is named **Retire** on every player-facing surface; **Graduate** no longer appears in retirement copy. | must |
| FR-4 | Within the Hall of Fame domain, the term is always "Hall of Fame"; no player-facing surface abbreviates it to "Hall". | must |
| FR-5 | Each domain's shared terms are exported from one module in that domain (training → `hud/copy-care.ts`; moves → `spar/loadout-vm.ts`; Stable → `stable.ts`; Hall → `graduation/copy.ts`) and imported by that domain's surfaces. No surface re-types a shared term. | must |
| FR-6 | Errors and refusals use the same nouns and verbs as the surface that produced them (no "kit" where the surface says "moves"; no "sick" where the surface says "unwell"). | should |
| FR-7 | Tone is unchanged: second person, coach-voice, ≤ 2 sentences, never punishing, per `product-guidelines.md`. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Wording-only change: no DOM structure, class name, CSS, or layout change beyond the text content of existing nodes. |
| NFR-2 | No change under `packages/**`, no save-schema or migration change, no dependency or lockfile change, no generated artifact change. |
| NFR-3 | No loss of test coverage: existing assertions are updated to the corrected wording, never deleted or loosened to pass. |
| NFR-4 | Every affected surface remains free of horizontal overflow and console errors at 390 / 768 / 1280 widths. |
| NFR-5 | Accessible names stay complete: where a visible label shortens, its `aria-label`/`title` still names the object and the action. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | `conductor/tracks/20261203-copy-consistency/copy-audit.md` exists, every row has the five required fields, and no row is left open at completion. | FR-1 |
| AC-2 | The unassigned training state reads one way in the dock, the train control, and the Training tab. | FR-2 |
| AC-3 | Sickness and the no-gain reason read one way across the program row, dock preview, status line, and medicine refusal. | FR-2 |
| AC-4 | The four-of-six choice uses one verb and one noun across the Handbook, cup coach room, spar setup, and the illegal-kit error. | FR-2, FR-6 |
| AC-5 | The Stable intro and its row action use the same bring-forward verb. | FR-2 |
| AC-6 | The graduation confirm body, its button, the dock action, the cup hint, the growth callout, and the Hall empty state all use "Retire". | FR-2, FR-3 |
| AC-7 | "Graduate" returns no player-facing hit in the four domains; internal identifiers are unchanged. | FR-3 |
| AC-8 | The Nursery parent prompt says "Hall of Fame", and no player-facing string abbreviates the term. | FR-4 |
| AC-9 | Each domain's surfaces import the domain's shared constant; a test fails if a surface re-types a shared term. | FR-5 |
| AC-10 | Error and refusal copy uses its surface's noun and verb. | FR-6 |
| AC-11 | Recorded browser matrix shows the four domains at 390/768/1280 with no overflow and no new console errors. | NFR-1, NFR-5 |
| AC-12 | `bun run verify && bun run build` passes, and the diff touches no `packages/**`, save schema, dependency, lockfile, or generated artifact. | NFR-2, NFR-3 |

## Edge Cases

- A string used as both visible label and accessible name: both sites change
  together, and a shorter visible label keeps a complete `aria-label`.
- A string asserted by an existing test: the assertion moves to the corrected
  wording; the test is not deleted or weakened.
- Copy that appears in a template literal (interpolated name/stat): the audit
  records the template, not one rendered example.
- Pre-v15 migrated Hall records: their derived meta line is display-only and must
  not change shape.
- A term that looks inconsistent but is deliberately scoped — prestige perk
  names take Title Case on every site; if the audit finds both cases, Title Case
  wins and the row is recorded.
- The `Move Lab` developer tool and internal `movelab` query flag: excluded, must
  not be edited.

## Dependencies

- **Tracks:** none. RM-13 (`20261127-hud-pointer-modal-input`) is complete and
  merged; RM-18's two source tracks are archived.
- **External:** none.

## Open Questions & Assumptions

- **Assumption:** "Retire" is the player-facing verb for the event, per the
  owner's decision on 2026-12-03. "Graduate" and "graduation" survive only as
  internal module, type, and test names.
- **Assumption:** the four-of-six choice takes **"equip"** as the verb and
  **"moves"** as the noun, matching the Handbook, which is the only surface that
  explains the rule.
- **Assumption:** "Champion Stable" is a prestige perk name and takes Title Case
  on every site.
- **Assumption:** the `Move Lab` (`movelab`) tool is developer-facing and stays
  out of scope even though it prints "Move Lab".
- **Assumption:** a wording change that lengthens a line within roughly 15% is
  acceptable without a layout change; anything longer is reworded to fit.

## References

- `conductor/roadmap.md` — RM-18 (this track), RM-13 (retired dependency).
- `conductor/product.md` — core loop, ranch/stable policy.
- `conductor/product-guidelines.md` — coach-voice and copy rules.
- `conductor/archive/20261127-hud-pointer-modal-input/spec.md` — deferred copy
  corrections.
- `conductor/archive/20261128-ranch-hierarchy/spec.md` — `REJECTION_COPY`
  verbatim assumption.
- `apps/client/src/hud/copy-care.ts`, `apps/client/src/spar/loadout-vm.ts`,
  `apps/client/src/stable.ts`, `apps/client/src/graduation/copy.ts` — the four
  domain copy modules.
