# Review — 20261203-copy-consistency

| Field | Value |
| --- | --- |
| Track | `20261203-copy-consistency` — Copy Consistency Across Training, Moves, Stable, and the Hall of Fame |
| Type | bug |
| Branch | `fix/20261203-copy-consistency` |
| Range | `c943879b..HEAD` (`-- . ':!conductor'`) |
| Date | 2026-12-03 |
| Verdict | **BLOCK** (round 1: 1 High, 4 Medium) |

## Summary

The wording work is correct: C-1…C-18 match the approved audit, no changed line
alters meaning, and the tone rules hold. The track fails on its central claim
instead. Two audited surfaces still re-type their domain's shared term without a
guard (`hud/plates-lineage.ts:48`, `handbook/raising.ts:81`), the Hall's
"no Graduate" regex misses the lower-case `graduate` form the track itself
removed, the spar guard never proves the error copy is imported, and the new
static `aria-label` on the train control is an accessibility regression against
the NFR-5 it was meant to satisfy.

Strict mode is on (`review.strict: true`): nothing is deferred.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| static — types | `bun run check` | pass | integrated.md |
| static — lint/format | `biome check` | pass (0 errors, 7 pre-existing warnings) | integrated.md |
| static — build | `bun run build` | pass | integrated.md |
| unit | `bun test --timeout 120000` | 4984 pass / 0 fail / 1 skip | integrated.md |
| determinism | `bun run gate:determinism` | 18/18 GLBs + 5 props byte-identical | integrated.md |
| visual | playwright-cli, 390/768/1280 | no overflow; 0 console errors on load | verification/phase-6.md |

## Requirements

| ID | Status | Note |
| --- | --- | --- |
| FR-1 | covered | audit complete and approved before code moved |
| FR-2 | covered | A–F corrected; wording only |
| FR-3 | covered | `RETIRE_VERB` family used throughout; guard partial (F4) |
| FR-4 | covered | no player-facing bare "Hall"; guard surface set incomplete (F2) |
| FR-5 | **partial** | two audited surfaces re-type a shared term (F2, F3) |
| FR-6 | covered | refusals use their surface's nouns; enforcement gap (F5) |
| FR-7 | covered | tone rules hold on every changed line |
| NFR-1 | covered | text and imports only |
| NFR-2 | covered | no packages/save/CSS/deps in range |
| NFR-3 | covered | assertions retargeted, none deleted or loosened |
| NFR-4 | covered | 390/768/1280 recorded, no overflow |
| NFR-5 | **partial** | train control's accessible name no longer tracks its state (F1) |
| AC-9 | **partial** | guards exist but three holes (F2, F3, F5) |
| AC-11 | partial | overflow complete; graduation/Nursery not live-tested (recorded) |

## Findings

### F1 — High — the train control's accessible name is frozen and loses the state

- **File:** `apps/client/src/hud/dock.ts:240-242` (with `hud/update.ts:184`)
- **What:** `trainButton.setAttribute("aria-label", TRAIN_CONTROL_ACTION)` installs
  one fixed name, "Choose tonight's training", on a button whose visible
  `.kit-button-name` is rewritten per state ("No program assigned", or
  "Training: Power Lifting"). An `aria-label` replaces element content in the
  name computation, so the accessible name never contains the visible label and
  never states the assigned program or the state line the pre-change computed
  name carried.
- **Why:** WCAG 2.5.3 (Label in Name) fails in both states, and a screen-reader
  or voice-control user loses the program name and the button state — precisely
  what NFR-5 says the accessible name must keep. The old name was the content
  text, so the diff introduced this.
- **Fix:** set the name where the label is written (`hud/update.ts:184`):
  ``trainButton.setAttribute("aria-label", `${train.label} — ${TRAIN_CONTROL_ACTION}`)``,
  and drop the build-time attribute in `dock.ts`.
- **Requirement:** NFR-5, AC-2
- **Test gap:** `hud/dock.test.ts` pins only the build-time name. Add a rendered
  test for the assigned state and one for the unassigned state.

### F2 — Medium — the lineage plate re-types "Hall of Fame"

- **File:** `apps/client/src/hud/plates-lineage.ts:48`
- **What:** `chip({ label: "Hall of Fame" })` is a literal equal to `HALL_OF_FAME`.
  The file is not in the contract test's `SURFACES`, and the all-source sweep only
  looks for retired Graduate words, so nothing fails if the canonical term changes
  and this plate keeps the old spelling.
- **Why:** FR-5/AC-9 require each Hall surface to import the shared constant. The
  audit's "clean" verdict here checked spelling, not identity — the false
  confidence the track exists to remove.
- **Fix:** import `HALL_OF_FAME` and use it; add `"hud/plates-lineage.ts"` to
  `SURFACES`.
- **Requirement:** FR-5, AC-9
- **Test gap:** the surface is unguarded.

### F3 — Medium — the condition word is unexported, and the Handbook is unguarded

- **File:** `apps/client/src/handbook/raising.ts:81`
- **What:** the Form row spells `"Unwell"` as a bare literal while
  `hud/copy-care.ts` owns the word inside `NO_GAIN_TONIGHT`, `REJECTION_COPY` and
  `FORM_SICK_NOTE`. The training seam guard reads dock, tab, programs and
  hud-screen, never the Handbook.
- **Why:** changing the condition word today leaves `raising.ts:81` on the old
  word with every test green.
- **Fix:** export `CONDITION_UNWELL` (and the lower-case form) from `copy-care.ts`,
  compose the three strings from it, import it at `raising.ts:81`, and add the
  Handbook to the training seam guard.
- **Requirement:** FR-5, AC-9
- **Test gap:** the Handbook is outside the guarded set.

### F4 — Medium — the "no Graduate" regex misses the form the track removed

- **File:** `apps/client/src/graduation/copy-contract.test.ts:57`
- **What:** `/\bGraduate\b|\bgraduating\b|\bgraduated\b/` is case-sensitive and
  omits lower-case `graduate` — the exact string that was removed from
  `graduation/hall.ts:70`. `Graduated` and `Graduating` are also unmatched. The
  falsification log exercised only the `graduated` branch.
- **Why:** a player-facing lower-case `graduate` anywhere passes both Hall tests,
  which weakens AC-7 and AC-9 exactly where they matter most.
- **Fix:** `/\bgraduat(e|es|ed|ing|ion)\b/i`, re-run the sweep to confirm the tree
  is clean, and add a lower-case falsification case.
- **Requirement:** FR-3, AC-7, AC-9
- **Test gap:** no falsification for the lower-case form.

### F5 — Medium — the spar guard never proves the error copy is imported

- **File:** `apps/client/src/spar/loadout-vm.test.ts:123-126`
- **What:** the seam asserts `spar.ts` contains `SPAR_SETUP_INTRO` and does not
  contain the retired `"That kit is not allowed"`, but never asserts it calls
  `kitHintMessage(`. Inlining `"Those moves are not allowed."` would pass.
- **Why:** C-5's enforcement detects reversion to the retired string, not
  re-typing of the current shared term.
- **Fix:** assert `kitHintMessage(` is present and the current literal is absent.
- **Requirement:** FR-5, FR-6, AC-9, AC-10
- **Test gap:** as stated.

## Plan compliance

Phases 1–6 are verified with matching checkpoints and evidence. The C-1…C-18
table matches the final code on every row checked. One file outside the plan
Touches, `app/hud-screen.ts`, was added after the live pass found a fifth
unassigned spelling; the fix is correct and minimal and is now guarded, so the
deviation stands. The module-size workaround is acceptable: comment-only
condensations enforced by `module-size.test.ts`.

Prose inconsistency: the phase-6 evidence header still describes P6.T2 as
outstanding while the primary's matrix is appended below it. Corrected in R1.

## Out of scope

Nothing deferred. Strict mode: every finding above is fixed in Phase R1.

## Debt

None.

## History

| Round | Verdict | Findings | Fixed |
| --- | --- | --- | --- |
| 1 | BLOCK | 1 High, 4 Medium | — |

## Doc sync

none - the track changes no behaviour, contract, command or dependency. The vocabulary decisions are enforced in code and tests and recorded in the archived copy audit; no product, guideline or tech-stack statement needed a change.

## Round 2 — dispositions and new findings

| ID | Original severity | Disposition |
| --- | --- | --- |
| F1 | High | **fixed** — the name is composed at `copy-care.ts` and written beside the visible label in `update.ts:188`; `dock.ts` no longer sets one. First paint is still named (content text), and `main.ts` runs the update synchronously. |
| F2 | Medium | **fixed (instance)** — `plates-lineage.ts` imports `HALL_OF_FAME` and is in `SURFACES`. |
| F3 | Medium | **fixed** — `CONDITION_UNWELL` is the single definition, composed everywhere, imported by the Handbook and guarded. Rendered bytes unchanged. |
| F4 | Medium | **fixed** — case-insensitive family pattern; falsified with lower-case `graduate`. |
| F5 | Medium | **fixed** — `kitHintMessage(` asserted at the call site; the current literal is asserted absent. |

### F6 — Medium — the Hall term still has no re-typing guard

- **File:** `apps/client/src/graduation/copy-contract.test.ts:20-29, 85-88`
- **What:** adding the plate to `SURFACES` did not guard the term: both sweeps match
  the *abbreviated* `Hall` and the retire verb, never the full `"Hall of Fame"`.
  A surface that re-types the full term passes every test in the tree.
- **Why:** AC-9's second clause is still unmet for the Hall domain, and the exact
  failure F2 named stays invisible.
- **Fix:** a third `SURFACES` test that fails when a surface contains the raw
  `"Hall of Fame"` literal.
- **Requirement:** FR-5, AC-9

### F7 — Low — the technical-literal filter also weakens the verb sweep

- **File:** `apps/client/src/graduation/copy-contract.test.ts:55-60, 71-72`
- **What:** `playerLiterals()` filters every literal in all three sweeps, so a
  standalone lower-case `"retired"` is dropped before `RETIRE_WORDS` sees it; the
  hyphen lookarounds also hide hyphenated prose such as `post-graduation`.
- **Why:** a guard that silently skips forms it explicitly lists is false
  confidence, even with no live defect today.
- **Fix:** use `literals()` for the two `SURFACES` sweeps and keep
  `playerLiterals()` only for the tree-wide sweep; require a separator so a bare
  `"graduate"`/`"retired"` is still scanned.
- **Requirement:** FR-3, AC-9

### F8 — Low — the accessible name is proven as a function, not as wiring

- **File:** `apps/client/src/hud/dock.test.ts:130-143, 246-261`
- **What:** the name is tested as a pure composer plus a source substring; no test
  reads the rendered button after the update pass.
- **Why:** F1 was a wiring defect; only a rendered assertion covers the wiring.
- **Fix:** assert, through the existing dock harness, that the rendered button's
  `aria-label` contains the visible label in both the assigned and unassigned
  states.
- **Requirement:** NFR-5, AC-2

Strict mode is on, so F6-F8 are fixed in Phase R2 rather than deferred.

## Round 3 — dispositions and the last finding

| ID | Disposition |
| --- | --- |
| F6 | **fixed** — a raw-literal sweep over `SURFACES`; the filter is over paths only, so no content predicate can hide an offender; falsified with a re-typed term. |
| F7 | **fixed** — surface sweeps read unfiltered literals; the family pattern has no hyphen lookarounds; a standalone `"retired"` and a hyphenated prose form both match; falsified. |
| F8 | **fixed** — `paintTrainControl` is the single game-side paint path, and `dock.test.ts` asserts the rendered `aria-label` contains the visible label, checking the visible text first so an unresolved node cannot pass vacuously. |

### F9 — Low — the full-term guard only matched the bare-quoted form

- **File:** `apps/client/src/graduation/copy-contract.test.ts:108-113`
- **What:** `includes('"Hall of Fame"')` required the quotes to be adjacent, so a
  sentence- or template-embedded re-type (`title: "Open the Hall of Fame"`) passed.
- **Why:** AC-9's "a test fails if a surface re-types a shared term" held only for
  the standalone literal.
- **Fixed in-line by the primary** rather than in a third fix round: the sweep now
  reads each surface's literals and fails on any that *contains* the term.
- **Falsification (recorded, reverted):** `chip({ label: HALL_OF_FAME, title: "Open
  the Hall of Fame" })` in `plates-lineage.ts` → `4 pass / 1 fail`, failing test
  `no Hall surface re-types the full term`; reverted, tree clean, suite green.
- **Requirement:** FR-5, AC-9
