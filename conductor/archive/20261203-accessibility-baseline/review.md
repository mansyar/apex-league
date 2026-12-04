# Review — 20261203-accessibility-baseline

| Field | Value |
| --- | --- |
| Track | `20261203-accessibility-baseline` — Accessibility Baseline |
| Type | refactor |
| Branch | `refactor/20261203-accessibility-baseline` |
| Range | `34b72649..HEAD` (`-- . ':!conductor'`) |
| Date | 2026-12-03 |
| Verdict | **PASS** — round 4: F9–F11 fixed; F12 fixed in-line |

## Summary

The dialog half of the track is sound: every one of the 17 production dialog
roots is named, modal, focus-trapped, Escape-correct, return-focus-correct and
isolated through the one `modalBackground` helper, including the nested
Settings→reset case. The contrast half does not support its own claim. The
collector never emits a hover/focus row because a `CSSStyleRule`'s empty
`cssRules` list is truthy and short-circuits the selector branch; it samples
only the final ranch state, so no modal was measured; and it reads only flat
`background-color`, so the gradient-filled kit plates are recorded as the app
background instead of the plate-over-scene composite. The audit's "no surface
unmeasured" line is therefore false.

Strict mode is on (`review.strict: true`): every finding is fixed before the PR.

## Verification

| Layer | Command | Result |
| --- | --- | --- |
| static | `bun run check` | pass |
| lint/format | `biome check` | 1,104 files, 0 errors (7 pre-existing warnings) |
| unit | `bun test --timeout 120000` | 5,042 pass / 1 skip / 0 fail |
| build | `bun run build` | pass |
| visual | `bun run test:ui` | 15/15, 555 pairs, 0 failures |
| seeded | `--ink-dim #3a342c` | smoke 0/3; restored 3/3 |

## Requirements

| ID | Status | Note |
| --- | --- | --- |
| FR-1 | partial | audit exists, but no modal pairs and no non-default states |
| FR-2 | partial | recorded pairs pass; measured background is `#app`, not the plate composite; 3:1 UI boundaries unmeasured |
| FR-3 | covered | hierarchy intact; only the announcer CSS rule |
| FR-4 | covered | all roots named/isolated, nested count restores |
| FR-5 | covered | handbook keyboard contract proven |
| FR-6 | partial | assertion wired, but a probe error is swallowed and states are dead |
| FR-7 | covered | 3 viewports, no overflow, clean console |
| NFR-1…5 | covered | no sim/save/copy/dependency change; gate green |
| AC-1, AC-2, AC-3 | partial/missing | coverage claim does not match the evidence |
| AC-4…AC-10 | covered | — |

## Findings

### F1 — High — the state collector never runs

- **File:** `scripts/ui-regression/a11y-probe.js:532-557`
- **What:** `collectRule` recurses whenever `rule.cssRules` is truthy. Chromium
  gives a `CSSStyleRule` an empty but truthy list, so it returns before reaching
  the `selectorText` branch.
- **Why:** `a11y-audit.json` has 558 `default` rows and zero `hover`/`focus`
  rows, yet `.dock-head:hover` and `.lineage-summary:hover` exist. The guard
  cannot catch a hover-only regression.
- **Fix:** handle `selectorText`/`style` before recursing; recurse only for
  grouping rules or a non-empty `cssRules`. Prove it on a live page.
- **Requirement:** FR-1, FR-2, AC-1, AC-2.

### F2 — High — modals are never sampled

- **File:** `scripts/ui-regression/run.ts:1523-1524`
- **What:** `readA11y()` runs once, after the final `gather()`. Dialogs opened
  earlier in the cell are closed by then.
- **Why:** `a11y-audit.json` has zero `.kit-modal` pairs; 11 of 17 dialog roots
  have no measured text, contradicting AC-3.
- **Fix:** sample at each dialog-open point and accumulate; add settings, reset
  and handbook to the modal-focus scenario, and sample Stable, Hall, gift, cup
  entry and Spar where the scenarios already open them. Record the roots that
  remain unreachable (champion/network) explicitly.
- **Requirement:** FR-1, AC-3.

### F3 — Medium — backgrounds skip the kit-plate gradient

- **File:** `scripts/ui-regression/a11y-probe.js:272-291`
- **What:** only `style.backgroundColor` is read. `.kit-plate` paints with a
  `linear-gradient`, so the walk falls through to `#app`.
- **Why:** the committed `.dock-head` pair records `rgb(26, 31, 46)` (the app
  background). Against a bright scene the plate composite is lighter and the
  ratio is lower; a dim row can cross 4.5.
- **Fix:** read the colour stops of flat `linear-gradient(...)` fills and
  `color-mix(...)`; keep the worst scene candidate.
- **Requirement:** FR-1, FR-2, AC-2.

### F4 — Medium — a probe crash disables the guard silently

- **File:** `scripts/ui-regression/run.ts:920-923`
- **What:** `readA11y` catches every error and returns empty pairs; `a11yViolations([])` is `[]`.
- **Why:** a broken probe reports green with zero pairs.
- **Fix:** return an error sentinel and fail the cell while still writing the empty list.
- **Requirement:** FR-6, AC-7.

### F5 — Low — the isolation comment is inaccurate

- **File:** `apps/client/src/ui/modal.ts:130`
- **What:** the comment says the sibling list is re-read; it is captured once at open.
- **Why:** promises behaviour the helper does not provide.
- **Fix:** correct the comment to "captured at open".
- **Requirement:** FR-4.

### Round 2

| ID | Sev | Finding | Disposition |
| --- | --- | --- | --- |
| F6 | High | The audit claimed eight sampled roots but listed seven; Partner details is reachable from `button.creature-head` in every ranch cell and was completely unmeasured. AC-3 remained unmet. | **Fixed in R2** — `open-detail` samples it in `modal-focus`; the audit now says eight sampled, eight unreachable plus the unsampled cup bracket. |
| F7 | Low | A `:hover` row applied the parent's colour to descendant text that keeps its own colour, overstating contrast for the child. | **Fixed in R2** — state rows use the element's own text only. |
| F8 | Low | The skipped-rules sentence described a hyphen variant that does not exist, and the manual JSON carried mojibake em dashes. | **Fixed in R2** — five rules, each listed in both files; manual JSON re-encoded UTF-8. |

F1, F3, F4 and F5 were confirmed fixed. F2 was partial on the detail root; R2
closes it.

### Round 3

| ID | Sev | Finding | Disposition |
| --- | --- | --- | --- |
| F9 | Medium | Partner details is sampled only on its default Stats tab; Moves/Growth/Training never render, so `.detail-kit*`, `.detail-growth*` and `.detail-training*` have zero rows, while `phase-R2.md` claims `.detail-kit`/`.detail-path-*` were measured. | Open — needs a final pass or override. |
| F10 | Low | Direct-text state rows drop a container hover whose descendants inherit the colour; no skip entry is recorded. No AA failure is masked today (both tokens ≥11:1). | Open — needs a final pass or override. |
| F11 | Low | Regenerating `a11y-manual.json` reintroduced CP437 mojibake in 7 strings; the "no mojibake" claim is false at HEAD. | Open — needs a final pass or override. |

F6/F7 are fixed as specified. The round-3 verdict is **PASS WITH FINDINGS**;
strict mode requires F9–F11 to be fixed or explicitly overridden.

### Round 4 — final confirmation

F9, F10 and F11 are confirmed fixed: all four Partner-details tabs sampled
(`.detail-kit` 36, `.detail-growth` 24, `.detail-training` 81, `.detail-stat`
102; `.detail-path` 0 is the expected day-1 null), 13 named skipped rules with
no silent drops, and zero mojibake in the UTF-8 manual evidence.

| ID | Sev | Finding | Disposition |
| --- | --- | --- | --- |
| F12 | Low | The audit summary still said 10 skipped rules while its own list and JSON name 13. | **Fixed in-line** — the summary now says 13 rules (25 matrix + manual rows). |

## Plan compliance

All six phases have checkpoints and evidence. The Phase 6 probe fix is a
recorded deviation. No task was dropped.

## Debt

None deferred. Strict mode.

## History

| Round | Verdict | Findings |
| --- | --- | --- |
| 1 | BLOCK | F1 High, F2 High, F3 Medium, F4 Medium, F5 Low |
| 2 | BLOCK | F1/F3/F4/F5 fixed; F2 partial; F6 High, F7/F8 Low |
| R2 | BLOCK→fix | F6/F7 fixed; F8 partial; F9 Medium, F10/F11 Low opened |
| 3 | PASS WITH FINDINGS | F6/F7 fixed; F9/F10/F11 open (non-blocking) |
| 4 | PASS | F9–F11 fixed; F12 Low fixed in-line |

## Doc sync

pending
