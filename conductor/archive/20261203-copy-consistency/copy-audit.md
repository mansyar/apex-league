# Copy Audit — Training, Moves, Stable, Hall of Fame

Track: `20261203-copy-consistency`
Phase: 1 (audit only — no product string changed)
Date: 2026-12-03
Branch: `fix/20261203-copy-consistency`
Base commit: `3cfdaa9f`

## How this audit was made

Every module named in the phase brief was read end to end, then swept with
ripgrep for each domain's own vocabulary (`training`, `program`, `sick`,
`unwell`, `no gain`, `equip`, `field`, `pick`, `kit`, `moves`, `bring`, `stable`,
`graduate`, `retire`, `Hall`). Grep was used to prove absence as well as
presence: a term is marked clean only after a search with no player-facing hit.

A finding is a **conflict**, not a preference. The four classes are:

- **CF** — one fact described with two different words or two different grammars.
- **CV** — one action named with two different verbs.
- **CC** — one term with two different capitalisations.
- **CA** — one term abbreviated on some surfaces only.

Each row carries a verbatim current string and at least one `file:line`. Strings
inside template literals are recorded as templates (`{name}`), not as one
rendered example.

Tone was **not** audited as a finding: second person, coach voice, ≤ 2
sentences, never punishing is assumed correct on every surface and is checked
only where a proposed correction must still satisfy it. Rewrites that would be
voice changes rather than conflict fixes are in "Out of scope — voice notes"
below.

Excluded, with reason:

- `*.test.ts` — not player-facing; assertions that pin a changed string are
  listed in their own table.
- The `Move Lab` developer tool and the `movelab` query flag — developer-facing.
- `apps/client/src/mock/sections.ts` — developer mock page, not a player surface.
- `packages/sim` (`FORM_COPY`, tier labels, program labels/blurbs) — canonical
  source text and frozen by NFR-2; the client quotes it, it does not change it.
- `gift.ts`, `board/**`, `cloud/**`, battle log, cup bracket screens, settings,
  audio — outside the four named domains (spec, Out of Scope). The gift and
  board hits are noted as voice notes so they are not mistaken for gaps.
- Internal identifiers (`graduation/`, `GraduatePairReason`, `graduateFromStable`,
  `stableChip*`, CSS classes, `dataset` values) — explicitly out of scope.

### Owning-phase `Touches` gaps found by this audit

These files carry a finding but were **not** inside that phase's `Touches` list
in `plan.md` when the audit ran. The primary widened `Touches` before starting
the owning phase.

| Finding | File:line | Owning phase | In that phase's `Touches`? |
| --- | --- | --- | --- |
| C-2 | `apps/client/src/handbook/raising.ts:80` | 2 | no — widened |
| C-5, C-6 | `apps/client/src/spar.ts:261,295` | 3 | no — widened |
| C-7 | `apps/client/src/detail/kit-rows.ts:33` | 3 | no — widened |
| C-16 | `apps/client/src/handbook/raising.ts:29` | 5 | no — widened |

## Conflicts

| ID | Domain | Surface (file:line) | Current string(s) | Class | Corrected | Owning phase |
| --- | --- | --- | --- | --- | --- | --- |
| C-1 | Training | `hud/copy-care.ts:113`; `hud/copy-care.ts:120`; `hud/copy-care.ts:181`; `hud/copy-care.ts:183` | `Choose tonight's training` / `No training set` / `Nothing assigned tonight.` / `Pick a program in the ranch dock to start.` | CF | One state label everywhere: `No program assigned`. Keep the hint `Pick a program in the ranch dock to start.` Add `aria-label="Choose tonight's training"` to the train control so the action stays named (NFR-5). | 2 |
| C-2 | Training | `hud/copy-care.ts:35`; `hud/copy-care.ts:36`; `hud/copy-care.ts:58`; `hud/copy-care.ts:65`; `hud/copy-care.ts:178`; `handbook/raising.ts:80` | `Not sick — save the medicine.` / `Too sick to play today.` / `no gain — unwell` / `Sick — no gain tonight` / `Sick, so form is pinned to Sluggish — medicine would help.` / `Sick` (Handbook row) vs `Too unwell to gain from training — medicine would help.` (`copy-care.ts:239`) and `{name} seems unwell — medicine would help.` (`copy-care.ts:203`) | CF | One condition word: **unwell**. `Not unwell — save the medicine.` / `Too unwell to play today.` / `Unwell — no gain tonight` / `Unwell, so form is pinned to Sluggish — medicine would help.` / Handbook row label `Unwell` (its line stays). Status and coach lines already read `unwell` and do not change. | 2 |
| C-3 | Training | `hud/copy-care.ts:58`; `hud/copy-care.ts:65`; `hud/copy-care.ts:66`; `hud/copy-care.ts:67` | `no gain — unwell` (reason after the fact) / `Sick — no gain tonight` / `Hungry — no gain tonight` / `Too tired to gain tonight` (same fact, two grammars) | CF | One no-gain grammar for the short label: `<reason> — no gain tonight`. So `Unwell — no gain tonight`, `Hungry — no gain tonight`, `Too tired — no gain tonight`; `previewNote` returns the same three (and `+1 tonight` when it pays); fallback stays `No gain tonight`. Full status sentences keep their sentence shape (C-2 only fixes the word). | 2 |
| C-4 | Training | `detail/training-tab.ts:175` vs `hud/copy-care.ts:82` | `{trickle} on breakthroughs` (program table cell) / `{trickle} on breakthrough nights` (dock trade-off line) | CF | `{trickle} on breakthrough nights` in both. | 2 |
| C-5 | Move list | `spar/loadout-vm.ts:70`; `spar.ts:295` | `That kit is not allowed` | CF | `Those moves are not allowed.` (noun **moves**, same sentence on both sites; the spar's duplicate fallback is deleted in favour of `kitHintMessage`) | 3 |
| C-6 | Move list | `handbook/moves.ts:22`; `cup/coach-room.ts:156`; `spar.ts:261` | `…can equip four of them…` (canonical) / `Fields four of these six — tactic unknown, watch the first exchanges.` / `Pick how your partner fights. No AP, nothing saved.` | CV | One verb: **equip**. Handbook rule line unchanged. Coach room: `Equips four of these six — tactic unknown, watch the first exchanges.` Spar intro: `Equip four of six moves, then set the tactic. No AP, nothing saved.` | 3 |
| C-7 | Move list | `cup/coach-room.ts:163`; `detail/kit-rows.ts:33` | `Your kit` (card heading) / `In kit` (move row state) | CF | One noun: **moves**. Card heading `Your moves`; state label `Equipped` (dataset value `equipped` stays internal). | 3 |
| C-8 | Stable | `stable.ts:229`; `stable.ts:305`; `stable.ts:307` | `…frozen until you bring it forward.` / `Bring to the ranch` / `Bring {name} to the ranch` | CV | One verb: **bring forward** (the intro's promise). Intro unchanged. Action label `Bring forward`; accessible name `Bring {name} forward`. | 4 |
| C-9 | Stable (prestige perk) | `graduation/copy.ts:57` vs `handbook/raising.ts:106` | `Champion stable: +5 max AP for the first 3 days` / `Champion Stable` | CC | `Champion Stable: +{HEAD_START_AP_BONUS} max AP for the first {HEAD_START_DAYS} days` — Title Case everywhere. | 4 |
| C-10 | Stable (prestige perk) | `graduation/copy.ts:52` vs `handbook/raising.ts:100` | `Refined blood: stronger parent passes 0.75` / `Refined Blood` | CC | `Refined Blood: stronger parent passes {REFINED_INHERITANCE_FRACTION}` — Title Case everywhere. | 4 |
| C-11 | Hall of Fame | `graduation/copy.ts:28`; `graduation/flow.ts:89`; `graduation/flow.ts:91`; `hud/dock.ts:287` | `Graduate {name}` (confirm title, from `confirmLabel`) / `Graduate` (confirm button) / `Graduate` (dock chip) vs `Retire {name} to the Hall of Fame…` in the same confirm body (`graduation/copy.ts:23`) | CV | One verb: **Retire**. Title `Retire {name}`; button `Retire`; dock chip `Retire`. The confirm body already reads `Retire` and stays. | 5 |
| C-12 | Hall of Fame | `hud/copy-cup.ts:92` | `A full career. Graduating retires this champion to the Hall of Fame and passes a stat floor to the next egg.` | CV | `A full career. Retire this champion to the Hall of Fame and pass a stat floor to the next egg.` | 5 |
| C-13 | Hall of Fame | `hud/copy-growth.ts:138` | `{name} graduated to the Hall of Fame — generation {n} begins with {successor}.` | CV | `{name} retired to the Hall of Fame — generation {n} begins with {successor}.` | 5 |
| C-14 | Hall of Fame | `hud/copy-growth.ts:110` | `{name} has had a full career — graduating passes a stat floor to the next egg.` | CV | `{name} has had a full career — retiring passes a stat floor to the next egg.` | 5 |
| C-15 | Hall of Fame | `graduation/hall.ts:65` | `No retired champions yet — graduate one to begin the line.` | CV | `No retired champions yet — retire one to begin the line.` | 5 |
| C-16 | Hall of Fame | `handbook/raising.ts:29` | `Strong bonds carry on — a graduated partner leaves an inheritance floor for the next egg.` | CV | `Strong bonds carry on — a retired partner leaves an inheritance floor for the next egg.` | 5 |
| C-17 | Hall of Fame | `graduation/nursery.ts:195` | `Pick two parents from the Hall.` | CA | `Pick two parents from the Hall of Fame.` | 5 |
| C-18 | Hall of Fame | `graduation/copy.ts:86` | `That pairing is no longer in the Hall — pick again.` | CA | `That pairing is no longer in the Hall of Fame — pick again.` | 5 |

## Surfaces audited and clean

| Surface | Files swept | Result |
| --- | --- | --- |
| Training — copy re-export surface | `apps/client/src/hud/copy.ts` | no conflicts found (re-exports only; no literals) |
| Training — program rows | `apps/client/src/hud/programs.ts` | no conflicts found (`+{N} MOOD` / `+{N} BOND` extras and row assembly only) |
| Training — dock wiring | `apps/client/src/hud/dock.ts` | no training conflict beyond C-1: `Feed`/`Rest`/`Treat`/`Play`, `Actions`, `Assigned`, `Advance Day`, `Free re-point`, `Training program` aria-label all single-use |
| Training — HUD update pass | `apps/client/src/hud/update.ts` | no conflicts found (writes copy-care strings, owns no literals) |
| Training — HUD public surface | `apps/client/src/hud.ts` | no conflicts found (re-export block only) |
| Move list — spar copy table | `apps/client/src/spar/copy.ts` | no conflicts found (temperament, tactic, doctrine, ghost intro lines) |
| Move list — spar setup renderer | `apps/client/src/spar/setup.ts` | no conflicts found (`Rival doctrine:`, stat line, form line; `kit` appears in identifiers/comments only) |
| Move list — kit picker factory | `apps/client/src/battleUI.ts` | no conflicts found (`moveStatLine` power/accuracy/recovery grammar shared by both pickers) |
| Stable — rename editor | `apps/client/src/stable-rename.ts` | no conflicts found (`Rename {name}`, `Save`, `Cancel`, `New name for {name}`; refusal copy names a different action from the swap) |
| Stable — lineage plate | `apps/client/src/hud/plates-lineage.ts` | no conflicts found (no stable reference in this plate; `Hall of Fame` opener is spelled out) |
| Stable — successor grid | `apps/client/src/graduation/egg.ts` | no conflicts found (`From your stable`, `In the stable`, `A new hatch`, `Choose the next creature` all match the stable surface) |
| Hall of Fame — confirm/flow shell | `apps/client/src/graduation/flow.ts` | no conflict beyond C-11 (dismissals `Not yet`, `Close`; no retirement verb of its own) |
| Hall of Fame — modal shell | `apps/client/src/graduation/hall.ts` | no conflict beyond C-15 (`Hall of Fame` title and `Scalps` heading are clean) |
| Hall of Fame — nursery state | `apps/client/src/graduation/nursery.ts` | no conflict beyond C-17 (`Pair the line`, `Retiring`, `One parent chosen — pick the second.` and the other prompts are single-use) |
| Hall of Fame — nursery view model | `apps/client/src/graduation/nursery-vm.ts` | no conflicts found (mutation note, parentage labels, trait labels; `Champion Stable` appears in a comment, not a string) |
| Hall of Fame — dock entry point | `apps/client/src/hud/dock.ts` | no conflict beyond C-11 (`Graduate` chip label only) |
| Hall of Fame — cup hint table | `apps/client/src/hud/copy-cup.ts` | no conflict beyond C-12 (ladder teasers and prestige hints use single wording) |
| Training/Hall — Handbook Raising page | `apps/client/src/handbook/raising.ts` | no conflict beyond C-2, C-16, and the canonical Title Case spellings used by C-9/C-10 (`Refined Blood`, `Champion Stable`) |
| Move list — Handbook Moves page | `apps/client/src/handbook/moves.ts` | canonical surface for C-6; gate copy (`From birth`, `{n} trained days, or evolution`) is single-use |
| Move list — coach room | `apps/client/src/cup/coach-room.ts` | no conflict beyond C-6 and C-7 (`Your fighter`, `Scouting report`, `Doctrine`, `Note`, `No note` are single-use) |
| Move list — creature-detail Moves tab label | `apps/client/src/creature-detail.ts:191` | no conflicts found (tab label `Moves` matches the corrected noun) |

## Out of scope — voice notes

These are not conflicts and must not be changed in this track. They are
candidates for roadmap follow-ups.

1. `apps/client/src/gift.ts:57-58` — `its career starts when you bring it forward`
   repeats the Stable's bring-forward verb on the gift card. The gift surface is
   outside the four domains; if C-8 changes the Stable verb, the gift copy will
   read stale and should be picked up separately.
2. `apps/client/src/board/copy.ts:104` — `kit: {moves}` in the ghost preview uses
   the retired noun. The Board is outside the four domains (spec exclusion).
3. `apps/client/src/hud/dock.ts:91` — `Ready · Free re-point` uses "re-point"
   where the Handbook says "Swapping is free". Different actions (assigning a
   program vs. swapping moves) and not a naming conflict, but the jargon is the
   least coach-like line in the dock.
4. `apps/client/src/hud/copy-care.ts:82` — `{stat} +1/night — …` in the dock row
   vs `{stat} +1 a paying night` on the Handbook. The Handbook is more precise
   (a sick night pays nothing). Precision, not a conflict.
5. `apps/client/src/hud/copy-care.ts:54-61` — `previewNote` is exported from
   `hud.ts` but has no product call site today (tests only). It is aligned by
   C-2/C-3 so a future caller cannot reintroduce the drift; Phase 2 may also
   record it as dead code, but deleting it is a separate decision.

## Existing tests that assert a string this audit changes

| Test file | Assertion | Finding ID |
| --- | --- | --- |
| `apps/client/src/hud/copy.test.ts:771` | `expect(trainButtonLabel(null)).toBe("Choose tonight's training")` | C-1 |
| `apps/client/src/hud/copy.test.ts:773` | `expect(dockHeadTraining(null)).toBe("No training set")` | C-1 |
| `apps/client/src/hud/dock.test.ts:57,88,105` | `label: "Choose tonight's training"` in `trainButtonState` fixtures | C-1 |
| `apps/client/src/creature-detail.test.ts:635` | `expect(text).toContain("Nothing assigned tonight.")` | C-1 |
| `apps/client/src/detail/training-tab.test.ts:65` | `label: "Nothing assigned tonight."` | C-1 |
| `apps/client/src/hud/copy.test.ts:319` | `expect(previewNote("sick")).toBe("no gain — unwell")` | C-2, C-3 |
| `apps/client/src/hud/copy.test.ts:748,766` | `"Sick — no gain tonight"` | C-2 |
| `apps/client/src/hud/programs.test.ts:114` | `"Sick — no gain tonight"` | C-2 |
| `apps/client/src/detail/training-tab.test.ts:108` | `"Sick, so form is pinned to Sluggish — medicine would help."` | C-2 |
| `apps/client/src/hud/copy.test.ts:751` | `"Too tired to gain tonight"` | C-3 |
| `apps/client/src/hud/programs.test.ts:117` | `"Too tired to gain tonight"` | C-3 |
| `apps/client/src/hud/copy.test.ts:473` | `"Ember Drake has had a full career — graduating passes a stat floor to the next egg."` | C-14 |
| `apps/client/src/hud/copy.test.ts:298` | `"Ember Drake graduated to the Hall of Fame — generation 1 begins with Bramble Ox."` | C-13 |
| `apps/client/src/graduation.test.ts:37` | `expect(confirmLabel("Ember Drake")).toBe("Graduate Ember Drake")` | C-11 |
| `apps/client/src/spar/loadout-vm.test.ts:88-89` | `expect(kitHintMessage(...)).toBe("That kit is not allowed")` | C-5 |
| `apps/client/src/creature-detail.test.ts:656` | `states.filter((state) => state === "In kit")` | C-7 |
| `apps/client/src/hud/copy.test.ts:679-710` | Sentence/tone sweep over the exported constants; it reads the changed constants by name, so the sweep needs no literal edit but must still pass after C-1..C-3 | C-1, C-2, C-3 |
