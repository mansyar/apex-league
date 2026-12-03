## Summary

Four player-facing domains described the same things in different words. Training
named the unassigned state five ways and called sickness two things; the move list
asked the player to *equip*, *field* and *pick* the same four-of-six choice; the
Stable promised "bring it forward" and then said "bring to the ranch"; the Hall of
Fame asked the player to *retire* on one line and *graduate* on the next, and
abbreviated its own name twice.

This track fixes every conflict in those four domains and makes each domain's
shared terms a single exported constant that its surfaces must import. Wording
only: no behaviour, layout, sim, save, dependency or generated-artifact change.

## Track

- **ID:** `20261203-copy-consistency`
- **Type:** bug
- **Spec:** [`conductor/archive/20261203-copy-consistency/spec.md`](conductor/archive/20261203-copy-consistency/spec.md)
- **Plan:** [`conductor/archive/20261203-copy-consistency/plan.md`](conductor/archive/20261203-copy-consistency/plan.md)
- **Audit:** [`conductor/archive/20261203-copy-consistency/copy-audit.md`](conductor/archive/20261203-copy-consistency/copy-audit.md)
- **Review:** [`conductor/archive/20261203-copy-consistency/review.md`](conductor/archive/20261203-copy-consistency/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Copy audit | Every conflict as a row, no string changed | verified | `2d4c1a63` | 18 conflicts (C-1…C-18), 21 clean surfaces, 17 pinned test assertions |
| 2: Training | One unassigned state, one sickness/no-gain vocabulary | verified | `47214362` | `TRAINING_UNASSIGNED`, `CONDITION_UNWELL`; station label carries its action via `aria-label` |
| 3: Move list | One verb (equip), one noun (moves) | verified | `f761f43e` | Illegal-loadout refusal now exists once, in `kitHintMessage` |
| 4: Stable | One bring-forward verb, perk casing | verified | `738c0ccf` | Intro and action read from one `BRING`/`FORWARD` pair |
| 5: Hall of Fame | Retire everywhere; never abbreviate | verified | `3b21fa40` | `RETIRE_VERB` family + `HALL_OF_FAME`; source sweep proves no player-facing "Graduate" |
| 6: Enforcement | Contract test-enforced; wording-only proven | verified | `4589dfbd` | Four guards, each falsified once; 390/768/1280 matrix |
| R1: Review fixes | F1–F5 | verified | `642e653f` | Accessible name fixed at its root; two unguarded terms single-sourced |
| R2: Guard fixes | F6–F8 | verified | `e2842a97` | Hall term guard, filter scope, rendered-name assertion |

## Requirements

- [x] `FR-1` — an approved audit artifact precedes every string change
- [x] `FR-2` — every audited conflict fixed as specified
- [x] `FR-3` — the retirement event is "Retire" on every player-facing surface
- [x] `FR-4` — "Hall of Fame" is never abbreviated
- [x] `FR-5` — each domain's shared terms have one definition, imported by its surfaces
- [x] `FR-6` — refusals use their surface's nouns and verbs
- [x] `FR-7` — coach voice, second person, ≤ 2 sentences, never punishing
- [x] `NFR-1` — wording only; no DOM/CSS/layout change
- [x] `NFR-2` — no `packages/**`, save schema, dependency, lockfile or generated artifact
- [x] `NFR-3` — no assertion deleted or loosened
- [x] `NFR-4` — no overflow or console errors at 390/768/1280
- [x] `NFR-5` — shortened labels keep complete accessible names
- [x] `AC-1`…`AC-10` — audit, four domains, enforcement (guards falsified per domain)
- [x] `AC-12` — full gate green, diff proven wording-only
- [ ] `AC-11` — matrix recorded for five live surfaces; the graduation confirm and Nursery need a full-career champion and are covered by DOM tests instead (stated in `verification/phase-6.md`, not hidden)

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| static | `bun run check` | pass | `conductor/archive/20261203-copy-consistency/verification/integrated.md` |
| lint/format | `biome check` | pass (0 errors, 7 pre-existing warnings) | same |
| unit | `bun test --timeout 120000` | 4992 pass / 0 fail / 1 skip | same |
| determinism | `bun run gate:determinism` | 18/18 GLBs + 5 props byte-identical | same |
| build | `bun run build` | pass | same |
| visual | playwright-cli, 390/768/1280 | no overflow; 0 console errors on load | `verification/phase-6.md` |

## Media

The two live surfaces that show the corrected wording most clearly, captured at
`4589dfbd` against `bun run dev`.

![Spar setup reading "Equip four of six moves, then set the tactic"](https://github.com/user-attachments/assets/8f58cc18-fcec-4a3c-93fd-4c46e2db71ab)

![Hall of Fame empty state reading "No retired champions yet — retire one to begin the line"](https://github.com/user-attachments/assets/306b0c2a-ecd6-471d-8a37-480dd545ebd8)

## Review

- **Verdict:** `PASS`
- **Rounds:** 3
- **Fixed:** 9 findings (1 High, 5 Medium, 3 Low)
- **Accepted/deferred:** 0

The High was a real regression the track introduced and the review caught: a
static `aria-label` on the train control replaced the button's text in the
accessible-name computation, so the name stopped containing the visible label
(WCAG 2.5.3). It is fixed at the root — the name is now composed from the visible
label and written in the same paint.

## Deviations and risks

- **`apps/client/src/app/hud-screen.ts` was added in Phase 6**, outside the plan's
  Touches. The live browser pass found a fifth spelling of the unassigned state
  ("No training assigned for tonight") in a file the Phase 1 audit never swept. It
  now reads the same constant and is covered by the training seam guard. This is
  the one place the audit was incomplete.
- **Module-size condensations.** Adding the exports pushed `stable.ts` and
  `hud-screen.ts` past the enforced 12,288 B module cap; five verbose comment
  blocks were condensed (comment-only, no code change) rather than splitting a
  module outside the track's Touches.
- **`paintTrainControl` extraction** in `hud/update.ts`: the train-control paint
  moved into one function so the rendered accessible name can be asserted. No
  painted value, ordering or class toggle changed.
- **Risk:** none beyond wording. Reverting is a plain revert; no migration, flag or
  data change.

## Follow-ups

- `RM-24` — untrack the 398 committed screenshots and stray root-level PNGs (new).
- The audit's five voice notes (gift card "bring it forward", board ghost "kit",
  dock "free re-point", `+1/night` vs `+1 a paying night`, unused `previewNote`)
  were deliberately left out of scope; they can become their own small track.

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>

# Squash commit
git revert --no-edit <squash-commit>
```
