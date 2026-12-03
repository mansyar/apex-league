# Review — 20261203-battle-log-playback

## Verdict

**Round 1: BLOCK** (strict policy). One High, three Mediums, two Lows. Round 2
re-review pending after the R1 fixes.

Range reviewed: `67eec3c2..3da3399a` (code 15 files, +1499/-46, all under
`apps/client/src/`). Reviewer read the code, the spec and the recorded evidence;
it did not re-run the suite or the browser matrix.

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

## History

| Round | Verdict | Notes |
| --- | --- | --- |
| 1 | BLOCK (strict) | F1 High, F2/F3/F4 Medium, F5/F6 Low; R1 opened |

## Doc sync

`conductor/tech-stack.md` entry added in Phase 3 (`3da3399a`). `spec.md` assumption
corrected in this round. Product docs unchanged — the mobile bar and the broadcast
guidelines already cover this surface.
