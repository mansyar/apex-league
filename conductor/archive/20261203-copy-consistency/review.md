# Review — 20261203-copy-consistency

| Field | Value |
| --- | --- |
| Track | `20261203-copy-consistency` — Copy Consistency Across Training, Moves, Stable, and the Hall of Fame |
| Type | bug |
| Branch | `fix/20261203-copy-consistency` |
| Range | `c943879b..HEAD` (`-- . ':!conductor'`) |
| Date | 2026-12-03 |
| Verdict | **PASS** — 3 rounds; F1–F9 all closed |
| Rounds | 3 (R1, R2 fix phases; F9 closed in-line) |

## Summary

The wording work landed correctly in the first pass: C-1…C-18 match the approved
audit, no changed line alters meaning, and the tone rules hold. What the review
found instead was a gap between "no drift today" and "drift cannot happen."

Round 1 blocked on five findings. The High was self-inflicted: a static
`aria-label` on the train control replaced the button's text in the accessible-name
computation, breaking WCAG 2.5.3 — the very NFR the track added. The four Mediums
were guard holes: two audited surfaces re-typed a term they merely *equalled*, the
Hall's retired-word pattern missed the lower-case `graduate` the track itself
removed, and the spar guard checked for the retired string rather than the shared
call.

Round 2 confirmed all five fixed, then caught that the F2 fix corrected the
instance but not the guard: adding the plate to `SURFACES` helped nothing, because
neither sweep matched the full term. Round 3 confirmed the guard rewrites and found
one last Low — the full-term sweep only matched a bare-quoted literal, not a
sentence-embedded one. That was closed in-line with a recorded falsification.

Strict mode was on throughout (`review.strict: true`); nothing was deferred.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| static — types | `bun run check` | pass | integrated.md |
| static — lint/format | `biome check` | pass (0 errors, 7 pre-existing warnings) | integrated.md |
| static — build | `bun run build` | pass | integrated.md |
| unit | `bun test --timeout 120000` | 4992 pass / 0 fail / 1 skip | integrated.md, phase-R2.md |
| determinism | `bun run gate:determinism` | 18/18 GLBs + 5 props byte-identical | integrated.md |
| visual | playwright-cli, 390/768/1280 | no overflow on five surfaces; 0 console errors on load | phase-6.md |

## Requirements

| ID | Status | Note |
| --- | --- | --- |
| FR-1 | covered | audit complete and approved before code moved |
| FR-2 | covered | A–F corrected; wording only |
| FR-3 | covered | `RETIRE_VERB` family used throughout; guarded by a case-insensitive family sweep |
| FR-4 | covered | no player-facing bare "Hall"; the full term is guarded against re-typing |
| FR-5 | covered | four owner modules; every audited surface imports its domain's term; guards falsified |
| FR-6 | covered | refusals use their surface's nouns and verbs; spar call site asserted |
| FR-7 | covered | tone rules hold on every changed line |
| NFR-1 | covered | text and imports only; one paint extraction, no behaviour change |
| NFR-2 | covered | no packages/save/CSS/deps/generated artifacts in range |
| NFR-3 | covered | assertions retargeted, none deleted or loosened; guards documented with falsifications |
| NFR-4 | covered | 390/768/1280 recorded, no overflow |
| NFR-5 | covered | the train control's accessible name contains its visible label in both states |
| AC-7 | covered | no player-facing Graduate/graduating/graduated in any case |
| AC-9 | covered | each domain's surface set fails on a re-typed term; falsified per guard |
| AC-11 | partial | overflow and console recorded; graduation confirm and Nursery not live-tested (documented limitation) |

## Findings

### Round 1

| ID | Sev | Finding | Disposition |
| --- | --- | --- | --- |
| F1 | High | Static `aria-label` on the train control replaced its text in the name computation, so the accessible name never contained the visible label or the assigned program (WCAG 2.5.3, NFR-5). | **Fixed in R1** — the name is composed by `trainButtonAriaLabel(label)` and written beside the visible label in the update pass; the dock sets none. |
| F2 | Medium | `hud/plates-lineage.ts` built the Hall opener from a literal equal to `HALL_OF_FAME`, and the file was outside `SURFACES`. | **Fixed in R1** (instance) and **R2** (guard). |
| F3 | Medium | The condition word `"Unwell"` was unexported and the Handbook was outside the training seam guard. | **Fixed in R1** — `CONDITION_UNWELL` is the one definition, composed everywhere and imported by the Handbook. |
| F4 | Medium | The retired-word pattern was case-sensitive and missed lower-case `graduate` — the form the track removed. | **Fixed in R1** — case-insensitive family pattern, falsified. |
| F5 | Medium | The spar guard never asserted the error copy is imported. | **Fixed in R1** — `kitHintMessage(` asserted at the call site. |

### Round 2

| ID | Sev | Finding | Disposition |
| --- | --- | --- | --- |
| F6 | Medium | Adding the plate to `SURFACES` did not guard the term: both sweeps matched only the abbreviation and the verb, so a re-typed full term passed. | **Fixed in R2** — a raw-literal sweep over every surface. |
| F7 | Low | `playerLiterals()` filtered all three sweeps, so a standalone `"retired"` was dropped before the verb sweep saw it; hyphen lookarounds hid hyphenated prose. | **Fixed in R2** — surface sweeps read unfiltered literals; separators, not hyphens. |
| F8 | Low | The accessible name was proven as a composer plus a source substring, never as rendered wiring. | **Fixed in R2** — `paintTrainControl` is the single game-side paint path and the rendered `aria-label` is asserted in both states. |

### Round 3

| ID | Sev | Finding | Disposition |
| --- | --- | --- | --- |
| F9 | Low | The full-term guard required adjacent quotes, so a sentence- or template-embedded re-type (`title: "Open the Hall of Fame"`) passed. | **Fixed in-line** — the sweep now fails on any literal that *contains* the term. |

**F9 falsification (recorded, reverted):** `chip({ label: HALL_OF_FAME, title:
"Open the Hall of Fame" })` in `plates-lineage.ts` → `4 pass / 1 fail`, failing
test `no Hall surface re-types the full term`. Reverted; tree clean; suite green.

## Plan compliance

Phases 1–6 and R1–R2 are verified with matching checkpoints and evidence. The
C-1…C-18 table matches the final code on every row checked. One file outside the
plan Touches, `app/hud-screen.ts`, was added after the live pass found a fifth
unassigned spelling; the fix is correct, minimal and now guarded, so the deviation
stands. The module-size workaround is acceptable: comment-only condensations
enforced by `module-size.test.ts`.

## Out of scope

Nothing deferred. Strict mode: every finding was fixed before completion.

## Debt

None. The one recorded limitation — the graduation confirm and Nursery were not
exercised in a live browser run — is covered by DOM tests and the copy contract,
and is stated in `verification/phase-6.md` rather than hidden.

## History

| Round | Verdict | Findings | Fixed |
| --- | --- | --- | --- |
| 1 | BLOCK | 1 High, 4 Medium | — |
| 2 | PASS WITH FINDINGS | F1–F5 fixed; F6 Medium, F7–F8 Low opened | F1–F5 |
| 3 | PASS WITH FINDINGS | F6–F8 fixed; F9 Low opened | F6–F8 |
| 3 (in-line) | PASS | F9 fixed with a recorded falsification | F9 |

## Doc sync

`none` — the track changes no behaviour, contract, command or dependency. The
vocabulary decisions are enforced in code and tests and recorded in the archived
copy audit; no product, guideline or tech-stack statement needed a change.
