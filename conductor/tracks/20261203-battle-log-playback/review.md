# Review — 20261203-battle-log-playback

## Verdict

**PASS.** Round 1: BLOCK (one High, three Mediums, two Lows — all fixed in R1).
Round 2: PASS WITH FINDINGS (the F1 fix was not regression-locked; two Lows —
all fixed in R2). Round 3: PASS WITH FINDINGS — four Lows, no blocking finding;
all four are closed. Under the strict policy nothing Critical, High or Medium
remains open, so the track ships.

Ranges reviewed: round 1 `67eec3c2..3da3399a` (code 15 files, +1499/-46, all
under `apps/client/src/`); round 2 `7518a27c..HEAD`; round 3 the R2 delta
`7518a27c..e0fd2a89`. Reviewers read the code, the spec and the recorded evidence;
none re-ran the suite or the browser matrix.

## What the review agreed with

- The pause presenter is one mapping used by both chromes, the verdict disables
  it, and the instant dump hides it on the spar shell.
- The log model is pure and honest: two hold spellings, whole-run trimming,
  stable ids, expansion only in `model.expanded`, and the live matrix shows
  count rows expanding to their originals.
- Scope is clean: no `packages/**`, save schema, dependency or lockfile change.

## Findings and dispositions

| ID | Sev | Finding | Disposition |
| --- | --- | --- | --- |
| F1 | High | `cup.ts` called `chips.start(path === "instant")` **after** `beginBattle`; the instant dump finishes synchronously, so `start(true)` reset the finish and hid Replay — a reduced-motion cup bout could not be replayed (FR-4, FR-8, AC-4, AC-8). | Fixed in R1: arm the chrome before the run, apply instant mode after through `markInstant`, which never touches the replay button; pinned by an order test. |
| F2 | Medium | A manual pause only reached the playback driver; FR-1 promises scene, staging and playback all hold, and only the hidden-tab path reached `scene.setPaused`/`staging.setPaused`. | Fixed in R1: both chrome factories take an `onPause` handler wired in `app/screens.ts` from `ScreenDeps.scene`/`staging`. |
| F3 | Medium | Toggling a count row repainted with `replaceChildren`, destroying the focused `<button>`, so keyboard focus fell to `body` on every expand/collapse and on a tail patch. | Fixed in R1: `data-row-id` plus focus restoration to the rebuilt button for the same row. |
| F4 | Medium | `createLogView` was only source-string tested — `show`/`clear`/`patchTail`/autoscroll could regress with the suite green. | Fixed in R1: behavioural tests with the `FakeElement` document stub. |
| F5 | Low | The spec assumption and Plan Phase 2 claimed one shared `BattleSession`; in fact `cup/arena.ts` creates its own and each shell runs one at a time. | Fixed by the primary in this commit: the assumption now says each shell owns a session under one presenter contract, and the phase goal says "that shell's". |
| F6 | Low | `.spar-log-count` is a new control under the phone-tier 44 px tap-target floor the same track extended for `.spar-pause`. | **Override, recorded (debt).** The count row is a transcript line inside a 180 px scroller: a 44 px floor would show four lines of the log this track exists to make readable, and the row would fight its neighbouring lines for the tap area. Recorded as accepted debt; if the log grows a row-level affordance it belongs there. |

## Verification recorded at review time

| Check | Result |
| --- | --- |
| `git diff --stat 67eec3c2..HEAD -- apps/client/src` | 15 files, +1499/-46 |
| `git diff --stat 67ec3c2..HEAD -- packages package.json bun.lock` | empty |
| scoped log suites | 58 pass / 0 fail / 226 expect |
| scoped chrome suites | 82 pass / 0 fail / 229 expect |
| module-size | 5 pass / 0 fail |
| `bun run verify` | 4954 pass / 1 skip / 0 fail, 686553 expect, Biome 1092 clean |
| `bun run build` | exit 0 |
| browser matrix | recorded in `verification/phase-2.md` and `phase-3.md`; the review noted it never covered a reduced-motion **cup** finish, which is where F1 hid |

## Requirements coverage

| Group | Status after R1 |
| --- | --- |
| FR-1 | covered once F2 lands (manual pause reaches scene and staging) |
| FR-2, FR-3 | covered |
| FR-4 | covered once F1 lands (instant cup replay) |
| FR-5 | covered, with F3's focus restoration |
| FR-6, FR-7 | covered |
| FR-8 | covered once F1 lands |
| NFR-1 | covered (five browser configurations, `scrollWidth === innerWidth`) |
| NFR-2 | covered except F6's recorded override |
| NFR-3, NFR-4 | covered |
| AC-1..AC-3, AC-5..AC-7 | covered |
| AC-4, AC-8 | covered once F1 lands |
| AC-9 | covered by the recorded matrix; the cup instant path is re-proven in R1 |

## Round 2 (PASS WITH FINDINGS) — findings and dispositions

| ID | Sev | Finding | Disposition |
| --- | --- | --- | --- |
| R2-1 | Medium | The F1 "order test" called the chip API directly, so reverting `cup.ts` to arm after `battle.begin` left every test green — the High had no regression lock. | Fixed in R2: `beginWithChrome` is now the production path, pinned by two order tests and a source seam that forbids a hand-rolled wrapper. Falsified by reverting the wrapper (13 pass / 1 fail). |
| R2-2 | Low | The focus guard's negative half was untested (a repaint while focus is elsewhere, and a cap trim that removes the focused row). | Fixed in R2: both cases added to `panel.test.ts`. |
| R2-3 | Low | The falsified "single shared session" phrase survived in the spec's Scope. | Fixed in R2: In-Scope now says "that shell's session"; the Phase 2 Result paragraph stays as phase history. |

Round 2 also confirmed, in code rather than by assertion: F2's idempotency claim
(`scene/frame.ts` and `fx/loop.ts` early-return on an unchanged value), F3's refocus
only ever targets a `data-row-id` button, and F4's log-view tests drive the real
state machine.

## History

| Round | Verdict | Notes |
| --- | --- | --- |
| 1 | BLOCK (strict) | F1 High, F2/F3/F4 Medium, F5/F6 Low; R1 opened |
| 2 | PASS WITH FINDINGS | All four R1 fixes behaviourally closed; R2-1 Medium (no regression lock), R2-2/R2-3 Low; R2 opened |
| 3 | PASS WITH FINDINGS | R2-1 closed (production path pinned, seam shape-matched, argument pinned); R2-2/R2-3 Low closed; four new Lows closed, one exposing a real detached-focus bug |

## Doc sync

`conductor/tech-stack.md` entry added in Phase 3 (`3da3399a`). `spec.md` assumption
and In-Scope wording corrected across R1/R2. Product docs unchanged - the mobile bar
and the broadcast guidelines already cover this surface.

## Round 3 (PASS WITH FINDINGS) — the four Lows, all closed

| ID | Sev | Finding | Disposition |
| --- | --- | --- | --- |
| F1 | Low | The seam's negative assertions were literal substrings, so `chips.start(p === "instant")` — the exact regression — slipped through; only `toContain("beginWithChrome(")` ever fired. | Closed: the seam now matches the shape, `not.toMatch(/\bchips\s*\.\s*(?:start\|markInstant)\s*\(/)`, plus `toMatch(/beginWithChrome\(\s*chips\b/)`. |
| F4 | Low | The fake recorded call names only, so `markInstant(false)` would satisfy the instant order test. | Closed: the fake records `markInstant:true` and the assertion pins the argument — the boolean is FR-8's whole payload. |
| F2 | Low | "A cap trim never leaves focus on a detached node" asserted only that focus left the old node; it actually passed while focus sat on a detached clone. | Closed twice over: the test now asserts focus landed on a node still inside the log (or nowhere), which **failed against the shipped code** — so `log-view` now blurs a focused row that the cap trimmed away. Real defect, found by fixing the test. |
| F3 | Low | Phase 2's Result still said "the single shared session", and the review's range line described only round 1. | Closed in this commit. |

## Round 3 verification

- Scoped (five suites incl. `log-model`): 129 pass / 0 fail / 392 expect().
- `module-size` 5/0; Biome clean on the touched files.
- Full gate at this head: 4968 pass / 1 skip / 0 fail, 686604 expect(), 4969
  tests / 455 files, Biome 1092 clean, `verify-exit=0`, `build-exit=0`
  (`.conductor/evidence/20261203-battle-log-playback/phase-R3-verify.log`).
