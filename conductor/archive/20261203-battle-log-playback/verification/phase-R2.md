# Phase R2 — review round 2 fixes

Round 2 returned **PASS WITH FINDINGS**. The four round 1 fixes were accepted as
behaviourally closed; one Medium and two Lows remained. This phase closes them.

## R2-1 (Medium) — the F1 fix had no test that would fail on regression

The round 1 "order test" called the chip API directly in the intended sequence, so
reverting `cup.ts` to arm after `battle.begin` left all 99 tests green.

Fix:

- `cup/screens/battle-chips.ts` exports `beginWithChrome(chips, begin)` — arm,
  run, then apply the instant mode — and `cup.ts` now delegates to it, so the
  production path **is** the pinned path.
- `battle-chips.test.ts` gains two order tests driving `beginWithChrome` with a
  fake `begin` and a recording chips object: instant → `["start", "begin",
  "markInstant"]`, paced → `["start", "begin"]`.
- A source seam asserts `cup.ts` contains `beginWithChrome(` and neither
  `chips.start()` nor `chips.markInstant(`, so the wrapper cannot be
  hand-rolled again.

**Falsified:** reverting `cup.ts` to `const p = beginBattle(...); chips.start(p === "instant")`
made the suite `13 pass / 1 fail`; restoring it returned 104 pass.

## R2-2 (Low) — the focus guard's negative half was untested

Two tests added: a repaint while focus is on a plain element with no `data-row-id`
leaves it there; and a cap trim that folds the focused count row into the earlier
row leaves focus off the detached node.

## R2-3 (Low) — the falsified "single shared session" claim survived in Scope

`spec.md` In-Scope now says "that shell's session". The Phase 2 Result paragraph is
phase history and is left as written.

## Verification

- `bun test --check --parallel=4 … battleUI + panel + cup/battle-chips + battle-session`
  → 104 pass / 0 fail / 321 expect().
- `module-size` → 5 pass / 0 fail / 15 expect().
- `bunx biome check` on the touched files → clean.
- Full gate at `862a5118` → 4968 pass / 1 skip / 0 fail, 686605 expect(),
  4969 tests / 455 files, Biome 1092 files clean, `verify-exit=0`, `build-exit=0`
  (`.conductor/evidence/20261203-battle-log-playback/phase-R2-verify.log`).
