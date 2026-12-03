# Phase 6 — Enforcement, evidence, and the visual matrix

- **Track:** `20261203-copy-consistency` — Copy Consistency Across Training, Moves, Stable, and the Hall of Fame
- **Phase:** 6 — Enforcement, evidence, and the visual matrix
- **Date:** 2026-12-03
- **Branch:** `fix/20261203-copy-consistency`
- **Base commit:** `4327b2e0`
- **Head commit (this phase's task commits):** `ed2a8f60`
- **Result:** verified — P6.T1 and P6.T3 by this executor; P6.T2 (the browser matrix) was run by the primary and is recorded below

## Scope of this report

This executor owns P6.T1 (the shared-constant contract is test-enforced and
falsified once per domain) and P6.T3 (the diff is proven wording-only, plus the
C-1…C-18 coverage table). P6.T2 — the 390/768/1280 browser matrix — is run by
the primary and appended to this file under `## Primary browser matrix` at the
end. No browser automation and no dev server were run here.

## Commands

All commands were run from the repository root on the branch above.

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| unit (targeted) | `bun test apps/client/src/hud/copy.test.ts --timeout 120000` | 0 | 98 pass, 0 fail — the new Training seam guard is green on the real surfaces |
| unit (falsified) | `bun test apps/client/src/hud/copy.test.ts --timeout 120000` | 1 | 1 fail — retired Training literal re-introduced (see Falsification log, entry 1) |
| unit (falsified) | `bun test apps/client/src/spar/loadout-vm.test.ts --timeout 120000` | 1 | 1 fail — retired move-list literal re-introduced (entry 2) |
| unit (falsified) | `bun test apps/client/src/stable.test.ts --timeout 120000` | 1 | 2 fail — retired Stable literal re-introduced (entry 3) |
| unit (falsified) | `bun test apps/client/src/graduation/copy-contract.test.ts --timeout 120000` | 1 | 1 fail — retired Hall literal re-introduced (entry 4) |
| static + unit + determinism | `bun run verify` | 0 | `check` clean in all four workspaces (voxel 214, sim 253, server 185, client 571 files); tests 4983 pass / 1 skip / 0 fail, 4984 tests across 456 files; Biome 1094 files, 0 errors, 7 pre-existing warnings; determinism gate 66/66 byte-identical |
| static (build) | `bun run build` | 0 | Vite production build, 448 modules, built in 882 ms |
| audit | `git diff --name-only main..HEAD -- packages package.json bun.lock '**/*.css' artifacts` | 0 | **empty output** — no package, save/schema, dependency, lockfile, CSS or generated-artifact change |
| audit | `git status --porcelain` | 0 | **empty output** — no falsification edit left behind |

`bun run verify && bun run build` is the phase's verification command; it is
recorded as its two constituent commands above because each is run separately
here. Both exit 0.

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| FR-5 | One owner per shared term; every surface in the four domains imports it instead of re-typing it | Training: `hud/copy-care.ts` → `hud/copy.test.ts` describe `training copy seam (FR-5, AC-9)`. Move list: `spar/loadout-vm.ts` → `spar/loadout-vm.test.ts` describe `move-list vocabulary`. Stable: `stable.ts` → `stable.test.ts` describe `the stable's bring-forward copy (C-8, FR-5)`. Hall: `graduation/copy.ts` → `graduation/copy-contract.test.ts`. Falsification log shows each guard fails when a surface re-types its term. | pass |
| NFR-1 | Player-facing change is wording-only and stays legible at 390/768/1280 | Diff audit below proves wording-only; the 390/768/1280 visual check is P6.T2 (primary). | pending primary (P6.T2) |
| NFR-2 | No `packages/**`, save schema/migration, dependency, lockfile, CSS or generated-artifact change | `git diff --name-only main..HEAD -- packages package.json bun.lock '**/*.css' artifacts` → empty. All 18 non-test source files are under `apps/client/src/`. | pass |
| NFR-3 | No test assertion deleted or loosened | Per-test-file diff audit below: every removed line is an old expected string or an old literal inside an assertion that is still present; assertion counts only grow. | pass |
| AC-9 | Each domain's surfaces import the shared constant, and a test fails if a surface re-types a shared term | Four guards, one per domain, each falsified once (Falsification log). | pass |
| AC-12 | `bun run verify && bun run build` pass and the range touches no packages/schema/dependency/lockfile/artifact | `bun run verify` exit 0; `bun run build` exit 0; scoped `git diff --name-only` empty. | pass |

## Guards in place after this phase

| Domain | Owner module | Guard | Mechanism |
| --- | --- | --- | --- |
| Training | `hud/copy-care.ts` | `hud/copy.test.ts` → `training copy seam (FR-5, AC-9)` (3 tests, added here) | Reads `hud/dock.ts`, `detail/training-tab.ts` and `hud/programs.ts`; asserts each imports from `./copy` / `./copy-care` and uses `trainButtonLabel(` / `TRAIN_CONTROL_ACTION` / `programTradeoff(` / `tonightLine(` / `TRAINING_EMPTY` / `TRAINING_EMPTY_POINTER` / `FORM_SICK_NOTE`, and that no retired literal is present |
| Move list | `spar/loadout-vm.ts` | `spar/loadout-vm.test.ts` → `move-list vocabulary` (phase 3) | Reads the five move-list surfaces; asserts the imports and the shared constants, and the absence of the retired phrases |
| Stable | `stable.ts` | `stable.test.ts` → `the stable's bring-forward copy (C-8, FR-5)` (phase 4) | Renders the modal, then reads `stable.ts` and asserts `textContent = STABLE_ACTION_LABEL` and `stableActionAriaLabel(row.name)` with no "Bring to the ranch" literal |
| Hall of Fame | `graduation/copy.ts` | `graduation/copy-contract.test.ts` (phase 5) | Sweeps every non-test client literal for Graduate/graduating/graduated, sweeps the seven Hall surfaces for a re-typed Retire verb and for a bare "Hall", and pins the confirm/refusal to `RETIRE_VERB` / `HALL_OF_FAME` |

The Training domain was the only one of the four without a surface-level guard:
its phase-2 test pinned the *functions* in `copy-care.ts` but nothing failed if a
call site re-typed the literal. The three tests added here close that gap using
the same source-seam mechanism as the other three domains.

## Falsification log

Each guard was made to fail once by temporarily re-introducing a retired
literal into the very surface it protects. Every edit was reverted immediately;
`git status --porcelain` is empty afterwards and the final full run is green.

| # | Domain | Falsification (temporarily) | Command | Failing test | Failure line |
| --- | --- | --- | --- | --- | --- |
| 1 | Training | `hud/dock.ts` `buildCommandDock`: `label: trainButtonLabel(null)` → `label: "No training set"` | `bun test apps/client/src/hud/copy.test.ts --timeout 120000` | `training copy seam (FR-5, AC-9) > the dock reads the train label, the action and the tradeoff` | `apps/client/src/hud/copy.test.ts:851` — `expect(dock).not.toContain("No training set")` → `Expected to not contain: "No training set"` |
| 2 | Move list | `cup/coach-room.ts` `createCoachRoom`: `` kHead.textContent = `Your ${MOVE_NOUN}` `` → `kHead.textContent = "Your kit"` | `bun test apps/client/src/spar/loadout-vm.test.ts --timeout 120000` | `move-list vocabulary > every move-list surface reads the shared terms` | `apps/client/src/spar/loadout-vm.test.ts:137` — `expect(coach).not.toContain("Your kit")` → `Expected to not contain: "Your kit"` |
| 3 | Stable | `stable.ts` `petRow`: `action.textContent = STABLE_ACTION_LABEL` → `action.textContent = "Bring to the ranch"` | `bun test apps/client/src/stable.test.ts --timeout 120000` | `the stable's bring-forward copy (C-8, FR-5) > the swap label is not re-typed at the call site` (and the rendered sibling `… > the modal reads the label, the intro, and the accessible name`) | `apps/client/src/stable.test.ts:508` — `expect(source).toContain("textContent = STABLE_ACTION_LABEL")` → `Expected to contain: "textContent = STABLE_ACTION_LABEL"`; rendered sibling fails at `apps/client/src/stable.test.ts:499` → `Expected: "Bring forward"` / `Received: "Bring to the ranch"` |
| 4 | Hall of Fame | `hud/copy-growth.ts` `graduationCallout`: `${RETIRE_PAST}` → `graduated` | `bun test apps/client/src/graduation/copy-contract.test.ts --timeout 120000` | `retirement copy contract (FR-3, FR-4) > no player-facing string says Graduate, graduating, or graduated` | `apps/client/src/graduation/copy-contract.test.ts:63` — `expect(literalHits(sourceFiles(SRC), RETIRED_WORDS)).toEqual([])` → received `["…\\hud\\copy-growth.ts: ${retireeName} graduated to the ${HALL_OF_FAME} — …"]` |

All four guards fail. No guard needed repair; the Training guard was newly added
and failed on its first falsification attempt.

Two notes on the mechanism, for the review:

- The Training, Move-list and Stable guards use `toContain` / `not.toContain` on
  the module source, so a failure echoes the whole file into the test output.
  That is noisy but exact. The Hall guard extracts literals and compares an
  array, so its failure prints only the offending string (as the log shows).
- The Hall guard's `ABBREVIATED_HALL` check is a second failure mode on the same
  surface set; it was not falsified separately because the retired-literal sweep
  already proves the guard reads the surface, and re-introducing "Hall" would
  have needed a string the copy module itself now owns (a design change, not a
  falsification).

## Diff audit

### Stat and file list

`git diff --stat main..HEAD` at `ed2a8f60` (the last task commit of this phase;
`phase-6.md`, this file, is added after the audit and is the only file outside
it):

```
 39 files changed, 1593 insertions(+), 98 deletions(-)
```

`git diff --name-only main..HEAD`, grouped:

**Conductor state (12 files, all additions — no product code):**

```
conductor/roadmap.md
conductor/tracks.md
conductor/tracks/20261203-copy-consistency/copy-audit.md
conductor/tracks/20261203-copy-consistency/index.md
conductor/tracks/20261203-copy-consistency/metadata.json
conductor/tracks/20261203-copy-consistency/plan.md
conductor/tracks/20261203-copy-consistency/spec.md
conductor/tracks/20261203-copy-consistency/verification/phase-1.md
conductor/tracks/20261203-copy-consistency/verification/phase-2.md
conductor/tracks/20261203-copy-consistency/verification/phase-3.md
conductor/tracks/20261203-copy-consistency/verification/phase-4.md
conductor/tracks/20261203-copy-consistency/verification/phase-5.md
```

**Client source (18 files, wording and imports only):**

```
apps/client/src/cup/coach-room.ts
apps/client/src/detail/kit-rows.ts
apps/client/src/detail/training-tab.ts
apps/client/src/graduation/copy.ts
apps/client/src/graduation/flow.ts
apps/client/src/graduation/hall.ts
apps/client/src/graduation/nursery.ts
apps/client/src/handbook/moves.ts
apps/client/src/handbook/raising.ts
apps/client/src/hud/copy-care.ts
apps/client/src/hud/copy-cup.ts
apps/client/src/hud/copy-growth.ts
apps/client/src/hud/copy.ts
apps/client/src/hud/dock.ts
apps/client/src/spar.ts
apps/client/src/spar/copy.ts
apps/client/src/spar/loadout-vm.ts
apps/client/src/stable.ts
```

**Tests (9 files):**

```
apps/client/src/creature-detail.test.ts
apps/client/src/detail/training-tab.test.ts
apps/client/src/graduation.test.ts
apps/client/src/graduation/copy-contract.test.ts   (new, 85 lines)
apps/client/src/hud/copy.test.ts
apps/client/src/hud/dock.test.ts
apps/client/src/hud/programs.test.ts
apps/client/src/spar/loadout-vm.test.ts
apps/client/src/stable.test.ts
```

### Proof of NFR-2 (no packages, schema, dependency, lockfile, CSS, artifact)

Command and exact output:

```
$ git diff --name-only main..HEAD -- packages package.json bun.lock '**/*.css' artifacts
(no output, exit 0)
```

There is no `packages/**` change, no save-schema or migration file, no
`package.json` / lockfile change, no stylesheet change and no generated voxel
artifact change. The 27 client files are TypeScript modules and their
co-located tests; the remaining 12 are Conductor state.

### Proof of NFR-3 (no assertion deleted or loosened)

Input: `git diff main..HEAD -- 'apps/client/src/**/*.test.ts'` plus
`git diff main..HEAD -- 'apps/client/src/*.test.ts'`. The second pathspec is
needed because the first does not match the depth-0 test files
(`creature-detail.test.ts`, `graduation.test.ts`, `stable.test.ts`); both were
inspected, and together they cover all 9 test files in the range.

| Test file | Removed lines | Verdict |
| --- | --- | --- |
| `creature-detail.test.ts` | `"Nothing assigned tonight."` → `"No program assigned"`; `state === "In kit"` → `state === "Equipped"` (same `.toBeGreaterThan(0)`, reflowed only) | expected strings only; matcher and threshold unchanged |
| `detail/training-tab.test.ts` | `label: "Nothing assigned tonight."`; `"Sick, so form is pinned…"` | expected strings only |
| `graduation.test.ts` | `"Graduate Ember Drake"` | expected string only; one test added (`prestige perk names take Title Case`) |
| `graduation/copy-contract.test.ts` | — | new file, 85 lines added, no removal |
| `hud/copy.test.ts` | `"…graduated to the Hall of Fame…"`, `"graduating passes…"`, `"no gain — unwell"`, `"no gain — hungry"`, `"Sick — no gain tonight"`, `"Too tired to gain tonight"`, `"Choose tonight's training"`, `"No training set"` | expected strings only; `previewNote("exhausted")`, `every training surface reads the shared constants` and the three seam tests are **added**; no assertion removed |
| `hud/dock.test.ts` | three `label: "Choose tonight's training"` fixtures | expected strings only; one render test added (`names the train action while the visible label states the assignment`) |
| `hud/programs.test.ts` | `"Sick — no gain tonight"`, `"Too tired to gain tonight"` | expected strings only |
| `spar/loadout-vm.test.ts` | `expect(kitHintMessage("nope")).toBe("That kit is not allowed")` and `expect(kitHintMessage(undefined)).toBe("That kit is not allowed")` | both assertions still present, retargeted to the shared term (`\`Those ${MOVE_NOUN} are not allowed.\``) and to `kitHintMessage("nope")`; two assertions replaced by two, plus 2 tests added |
| `stable.test.ts` | — | 3 tests added, no removal |

No `expect(` call, matcher change, `skip`, or `only` was removed or weakened
anywhere in the range. Every removed line is either a stale expected string or
part of an assertion that remains in place with the same matcher.

## C-1 … C-18 coverage against the final code

Every row of `copy-audit.md` is checked against the tree at `ed2a8f60`.
Line numbers are the final file positions.

| ID | Corrected string now present | Present at (final) | Status |
| --- | --- | --- | --- |
| C-1 | `No program assigned` (one unassigned state); `Choose tonight's training` kept only as the control's accessible name; hint `Pick a program in the ranch dock to start.` | `hud/copy-care.ts:117` (`TRAINING_UNASSIGNED`), `:120` (`TRAIN_CONTROL_ACTION`), `:195` (`TRAINING_EMPTY_POINTER`); `trainButtonLabel`/`dockHeadTraining` both return it; `hud/dock.ts:242` sets the `aria-label`; `detail/training-tab.ts:59` | pass |
| C-2 | `Not unwell — save the medicine.` / `Too unwell to play today.` / `Unwell — no gain tonight` / `Unwell, so form is pinned to Sluggish — medicine would help.` / Handbook row label `Unwell` | `hud/copy-care.ts:35`, `:36`, `:55`, `:190`; `handbook/raising.ts:81` | pass |
| C-3 | One no-gain grammar: `Unwell — no gain tonight`, `Hungry — no gain tonight`, `Too tired — no gain tonight`; fallback `No gain tonight`; `previewNote` returns the same three | `hud/copy-care.ts:55-57`, `:110-113` (`tonightLine`), `previewNote` built on the same table | pass |
| C-4 | `{trickle} on breakthrough nights` in both the program table cell and the dock trade-off | `hud/copy-care.ts:76` (`trickleLine`), used by `programTradeoff` and by `detail/training-tab.ts:176` | pass |
| C-5 | `Those moves are not allowed.` — one sentence, one fallback | `spar/loadout-vm.ts:91` (via `MOVE_NOUN`), read by `spar.ts` through `kitHintMessage` | pass |
| C-6 | Verb **equip**: `Equip` / `Equips` / `Equip four of six moves, then set the tactic. No AP, nothing saved.` | `spar/loadout-vm.ts:18`, `:20`, `:28`; `spar/copy.ts:61` (`SPAR_SETUP_INTRO`); `cup/coach-room.ts:156` | pass |
| C-7 | Noun **moves**: card heading `Your moves`, move row state `Equipped` | `cup/coach-room.ts:163`; `spar/loadout-vm.ts:26` (`EQUIPPED_LABEL`); `detail/kit-rows.ts:34` | pass |
| C-8 | Verb **bring forward**: label `Bring forward`, accessible name `Bring {name} forward`, intro unchanged | `stable.ts:100-101` (`BRING`/`FORWARD`), `:104` (`STABLE_ACTION_LABEL`), `:107` (`STABLE_INTRO`), `:110` (`stableActionAriaLabel`); call sites `:312`, `:314` | pass |
| C-9 | `Champion Stable: +{n} max AP for the first {n} days` (Title Case) | `graduation/copy.ts:75`; canonical label `handbook/raising.ts:107` | pass |
| C-10 | `Refined Blood: stronger parent passes {fraction}` (Title Case) | `graduation/copy.ts:70`; canonical label `handbook/raising.ts:101` | pass |
| C-11 | Verb **Retire**: confirm title `Retire {name}`, confirm button `Retire`, dock chip `Retire` | `graduation/copy.ts:46` (`confirmLabel`, from `RETIRE_VERB` at `:25`); `graduation/flow.ts:94`, `:96`; `hud/dock.ts:291` | pass |
| C-12 | `A full career. Retire this champion to the Hall of Fame and pass a stat floor to the next egg.` | `hud/copy-cup.ts:93` (from `RETIREMENT_OFFER`, `graduation/copy.ts:37`) | pass |
| C-13 | `{name} retired to the Hall of Fame — generation {n} begins with {successor}.` | `hud/copy-growth.ts:139` | pass |
| C-14 | `{name} has had a full career — retiring passes a stat floor to the next egg.` | `hud/copy-growth.ts:111` | pass |
| C-15 | `No retired champions yet — retire one to begin the line.` | `graduation/hall.ts:70` | pass |
| C-16 | `Strong bonds carry on — a retired partner leaves an inheritance floor for the next egg.` | `handbook/raising.ts:30` | pass |
| C-17 | `Pick two parents from the Hall of Fame.` | `graduation/nursery.ts:196` | pass |
| C-18 | `That pairing is no longer in the Hall of Fame — pick again.` | `graduation/copy.ts:104` | pass |

Retired literals confirmed absent from the final tree: the Hall guard's
literal sweep over every non-test client module returns `[]` for
Graduate/graduating/graduated, the seven Hall surfaces return `[]` for a
re-typed Retire verb and for a bare `Hall`, and the three seam guards return no
hit for `No training set`, `Choose tonight's training`, `Nothing assigned
tonight`, `no gain — unwell`, `Too tired to gain tonight`,
`on breakthroughs`, `Your kit`, `In kit`, `That kit is not allowed`,
`Fields four of these six`, `six moves and can equip`, and `Bring to the ranch`.

## Evidence paths

- `conductor/tracks/20261203-copy-consistency/verification/phase-6.md` (this file)
- `apps/client/src/hud/copy.test.ts` — the new `training copy seam (FR-5, AC-9)` guard
- Guards already in the tree and re-verified here:
  `apps/client/src/spar/loadout-vm.test.ts`,
  `apps/client/src/stable.test.ts`,
  `apps/client/src/graduation/copy-contract.test.ts`

## Deviations

- `apps/client/src/hud/dock.ts`, `apps/client/src/cup/coach-room.ts`,
  `apps/client/src/stable.ts` and `apps/client/src/hud/copy-growth.ts` were
  edited during falsification only. Each edit was reverted in the same working
  session; `git status --porcelain` is empty, `git diff` against `HEAD` shows
  nothing, and the files are byte-identical to their phase-5 state. No
  falsification edit reached a commit.
- Falsification deliberately touches source files outside the phase `Touches`
  list for the duration of one test run. This is the mechanism the phase brief
  prescribes; nothing outside `apps/client/src/**/*.test.ts` and this evidence
  file is changed in the committed tree.
- The test-diff audit uses two pathspecs (`apps/client/src/**/*.test.ts` and
  `apps/client/src/*.test.ts`) because the brief's single pathspec does not
  match the depth-0 test files. Both outputs were reviewed; no assertion was
  harmed.

## Notes

- The Training guard is the only new test code this phase adds: 3 tests,
  40 lines, inside `hud/copy.test.ts`. No new test file was needed, and no
  module crossed the 12 KB cap.
- `bun run verify` reports the same 7 Biome warnings phase 5 reported
  (`apps/client/src/battleUI.test.ts:230` and six in
  `scripts/deploy/workflow.test.ts`); this phase adds none and touches neither
  file. Tests are 4983 pass / 1 skip / 0 fail across 456 files.
- `bun run build` exits 0 with the pre-existing chunk-size advisory only.
- Falsification log entries 1 and 2 are the two guards whose failure output is
  noisiest (`not.toContain` echoes the module). If a future phase wants quieter
  failures, the Hall guard's literal-array mechanism is the pattern to copy.

## Primary browser matrix


## Primary browser matrix

Ran by the primary on the frozen tree after the guards landed, against `bun run dev`
(Vite, `http://localhost:5175`) with `playwright-cli` 0.1.22. A fresh save was
drafted with Bramble Ox, then day 1 was left untouched. Overflow is
`document.documentElement.scrollWidth` versus `window.innerWidth`; any value where
scroll exceeds the viewport would appear as `N x M` with `N > M`.

| Surface | 390 px | 768 px | 1280 px | Live copy checked |
| --- | --- | --- | --- | --- |
| Ranch dock + advance summary | 390 x 390 | 768 x 768 | 1280 x 1280 | `No program assigned · 3 AP unspent — resets at dawn · Ration not served tonight · Growth 2 of 3 conditions met` |
| Partner detail -> Training tab | 390 x 390 | 768 x 768 | 1280 x 1280 | `Tonight's program`, `Progress`, `Form`, `Programs`; breakthrough chip reads `on breakthrough nights` |
| Stable modal | 390 x 390 | 768 x 768 | 1280 x 1280 | `frozen until you bring it forward`; empty state present (one-pet save) |
| Hall of Fame modal | 390 x 390 | 768 x 768 | 1280 x 1280 | `No retired champions yet — retire one to begin the line.` |
| Spar setup | 390 x 390 | 768 x 768 | 1280 x 1280 | `Equip four of six moves, then set the tactic. No AP, nothing saved.` and `Unlocked 2 of 6 moves` |

Console: the in-app browser loaded the dev server and reported **0 console
errors** on load. No Vite error overlay was present on any surface. The
`playwright-cli` surface exposes no console stream, so the console check is the
in-app browser at desktop width plus the overlay check at each width.

### Finding the matrix caught

The first live pass showed the dock's advance summary still reading
`No training assigned for tonight` beside the corrected `No program assigned`
button — a **fifth** spelling of the unassigned state, at
`apps/client/src/app/hud-screen.ts:74`, in a file the Phase 1 audit never swept
(and therefore never listed among the clean surfaces).

Recorded as a deviation and fixed in `2dab1812`:

- `advanceSummaryLine` now composes `TRAINING_UNASSIGNED` from `hud/copy-care.ts`.
- `hud-screen.test.ts` assertions updated to the canonical wording (not loosened),
  plus a negative assertion that the old string cannot return.
- The training seam guard in `hud/copy.test.ts` now covers `app/hud-screen.ts`, so
  this surface cannot drift again.

### Not reachable in a live run

The graduation confirm and the Nursery need a champion at a full career, which a
fresh save cannot reach in a browser pass. They are covered here by their DOM
tests (`confirmCopy`/`confirmLabel` in `graduation.test.ts`, the Nursery status
prompts) and by `graduation/copy-contract.test.ts`, which fails on a re-typed
verb. Recorded as a limitation, not a pass.

### Artifacts

Screenshots from the pass: `.playwright-cli/page-2026-12-03T04-27-5*.png` (ranch
390/768/1280), `...04-28-57*.png` (detail), `...04-39-34*.png` (Training tab),
`...04-40-01*.png` (Stable), `...04-40-33*.png` (Hall), `...04-41-44*.png` (spar).

### Accepted deviations (primary)

- `apps/client/src/app/hud-screen.ts` was edited in this phase to close the audit
  gap above. It is outside the phase's original `Touches`, and is recorded here
  as the smallest necessary change: one import, one constant in place of a
  literal, one condensed (comment-only) module doc to stay under the 12286 B cap.
- The first fix attempt left the module 15 B over the 12288 B cap and failed the
  module-size guard; the doc comment was condensed and the guard re-run green.
