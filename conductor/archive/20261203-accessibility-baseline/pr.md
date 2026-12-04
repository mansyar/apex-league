## Summary

The game had never been measured for accessibility. This track establishes the
baseline: every rendered text pair is checked against WCAG AA with the real
composited background, every dialog is routed through the shared modal contract,
and the long-form navigation contract is proven with the keyboard.

The measurement found and fixed two real defects: the screen-reader live region
was black-on-black (1.00:1) because it had no CSS at all, and equipped spar
moves rendered their stat line in the muted token on the gold chosen row
(1.53:1). Both are now correct. The full matrix asserts contrast and the dialog
contract in the same 15 cells, so neither can regress silently.

## Track

- **ID:** `20261203-accessibility-baseline`
- **Type:** refactor
- **Spec:** [`conductor/archive/20261203-accessibility-baseline/spec.md`](conductor/archive/20261203-accessibility-baseline/spec.md)
- **Plan:** [`conductor/archive/20261203-accessibility-baseline/plan.md`](conductor/archive/20261203-accessibility-baseline/plan.md)
- **Audit:** [`conductor/archive/20261203-accessibility-baseline/a11y-audit.md`](conductor/archive/20261203-accessibility-baseline/a11y-audit.md)
- **Review:** [`conductor/archive/20261203-accessibility-baseline/review.md`](conductor/archive/20261203-accessibility-baseline/review.md)

## What happened

| Phase | Goal | Result | Checkpoint |
| --- | --- | --- | --- |
| 1: Measure | Rendered audit before any fix | verified | `abfb7593` |
| 2: Contrast | Remove the only audited failure | verified | `c2c67053` |
| 3: Dialog contract | Name, trap, Escape, restore, isolate every root | verified | `2c34e07e` |
| 4: Long-form navigation | Prove the handbook keyboard contract | verified | `b777affd` |
| 5: Guard | Fail a cell on a non-exempt AA failure | verified | `979381e3` |
| 6: Visual proof | Three-viewport captures and integrated gate | verified | `555d3545` |
| R1: Review fixes | State collector, dialog sampling, plate compositing, probe sentinel | verified | `dafceef4` |
| R2: Review fixes | Partner details, direct-text hover rows, encoding | verified | `98cae789` |
| R3: Review fixes | All detail tabs, named inherited-hover skips, UTF-8 capture | verified | `c78dc6da` |

## Requirements

- [x] `FR-1` — approved rendered audit before any fix (1,370 pairs)
- [x] `FR-2` — every non-exempt pair meets AA (0 failures)
- [x] `FR-3` — secondary text stays subordinate; no primary token changed
- [x] `FR-4` — 17 dialog roots named, trapped, Escape-correct, isolated
- [x] `FR-5` — handbook keyboard contract proven; no change needed
- [x] `FR-6` — a seeded violation fails the matrix; the clean tree passes
- [x] `FR-7` — 3 viewports, no overflow, clean console
- [x] `NFR-1…5` — no sim/save/battle/copy/dependency change; gate green
- [x] `AC-1…AC-10` — see `a11y-audit.md` and `verification/integrated.md`

## Verification

| Layer | Command | Result |
| --- | --- | --- |
| static | `bun run check` | pass |
| lint/format | `biome check` | 0 errors (7 pre-existing warnings) |
| unit | `bun test --timeout 120000` | 5,050 pass / 1 skip / 0 fail |
| build | `bun run build` | pass |
| determinism | `bun run gate:determinism` | pass |
| visual | `bun run test:ui` | **15/15**, 1,260 pairs, 0 contrast failures |
| merged audit | matrix + five handbook tabs | 1,370 pairs, 1,283 pass, **0 fail**, 87 exempt, 0 unmeasured |

Seeded failure: `--ink-dim: #3a342c` made the smoke tier fail 0/3 with real
ratio messages; the restored token passed 3/3.

## Media

![Settings dialog with isolated, dimmed background](https://github.com/user-attachments/assets/385580f5-2f17-41ab-ae3c-0888e65385ac)

![Coach's Handbook at 393px, readable with no clipped text](https://github.com/user-attachments/assets/66c25860-54e5-4a1f-8d16-74668639ba26)

Captured at `555d3545` on the branch.

## Review

- **Verdict:** `PASS`
- **Rounds:** 4
- **Fixed:** 12 findings (2 High, 4 Medium, 6 Low)
- **Accepted/deferred:** 0

## Deviations and risks

- **Third fix round.** The standard cap is two; the owner authorized the final
  pass to close F9–F11 rather than ship with a narrowed coverage claim.
- **Unrendered roots.** Eight dialogs need a champion, a live server or a boot
  failure (give-up, Nursery, graduation confirm, recovery, replace-save, live
  invite, board, trainer cloud). The cup bracket is not sampled separately.
  They are enumerated in `a11y-audit.md` with their tests; the cup bracket
  shares the measured `.cup-*` / `.kit-*` components.
- **Probe visibility.** Phase 3 narrowed isolation to visible siblings; the
  Phase 6 probe fix aligns the matrix's background count with that design.
- **Risk:** none to behaviour. Reverting is a plain revert; no migration, flag
  or data change.

## Follow-ups

- None filed. The eight unrendered roots and the cup bracket are documented
  coverage limits, not defects.

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>

# Squash commit
git revert --no-edit <squash-commit>
```
