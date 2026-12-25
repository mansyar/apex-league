## Summary

Unifies sparse empty states, static read-only badges, and player-facing technical metadata across the Apex League client under the Espresso Trailkeeper UI system (`RM-21`). Adds reusable `badge()` (`.kit-badge`) and `emptyState()` (`.kit-empty`) primitives in `apps/client/src/ui/kit.ts` + `ui/kit.css` (using `tokens.css` variables only, zero raw hexes), migrates every static read-only badge off `kit-tab` / ad-hoc tag classes, migrates all six sparse empty states to `kit-empty`, and humanizes internal snake_case move/species IDs (including `ghostPreviewLine`) via shared `@apex/sim` display helpers in `apps/client/src/ui/labels.ts`.

## Track

- **ID:** `20261225-ui-empty-badges-meta`
- **Type:** `feature`
- **Spec:** [`conductor/archive/20261225-ui-empty-badges-meta/spec.md`](conductor/archive/20261225-ui-empty-badges-meta/spec.md)
- **Plan:** [`conductor/archive/20261225-ui-empty-badges-meta/plan.md`](conductor/archive/20261225-ui-empty-badges-meta/plan.md)
- **Review:** [`conductor/archive/20261225-ui-empty-badges-meta/review.md`](conductor/archive/20261225-ui-empty-badges-meta/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Shared primitives, badge/empty-state migration, and metadata humanization | Add `kit-badge`/`kit-empty`, migrate static badges & 6 empty states, humanize technical metadata | verified | `7ba09197` | Accepted 2-line deviation in `apps/client/src/creature-detail.ts` (static stage badge) to satisfy AC-3 across `apps/client/src/` excluding `mock/` |
| 2: Visual evidence, UI regression verification, and scope proof | Align `scripts/ui-regression/ranch-probe.ts`, pass UI tiers, capture 15 desktop/mobile screenshots + contrast/overflow proof | verified | `b5160e6c` | `smoke` 3/3, `mature` 3/3, `pr` 12/12; 74/74 contrast samples pass AA (`6.56:1`–`14.55:1`); exact `scrollWidth == clientWidth` on 15/15 captures |
| R1: Review Fixes | Resolve Round 1 findings F1–F4 | verified | `826392d7` | Restored dashed border/radius on `.hall-entry.is-empty`, raised `.kit-badge.is-outline.nursery-trait` specificity, added Hall & Nursery DOM/CSS tests, updated `.day-sub .phase-tab.is-gold` selector |

## Requirements

- [x] `FR-1` — Reusable `badge()` (`kit-badge`) and `emptyState()` (`kit-empty`) primitives using `tokens.css` variables only (test: `apps/client/src/ui/kit.test.ts`)
- [x] `FR-2` — Migrate Boards, Ghosts, Hall (Champions + Scalps), Nursery placeholder, and Stable empty states to `kit-empty` (tests: `board/panel.test.ts`, `board/ghost-section.test.ts`, `stable.test.ts`, `graduation/empty-states.test.ts`)
- [x] `FR-3` — Migrate static read-only badges away from `kit-tab` / ad-hoc tag classes, leaving interactive tabs on `kit-tab` (test: `apps/client/src/ui/kit.test.ts`)
- [x] `FR-4` — Audit & humanize player-facing technical metadata including `ghostPreviewLine` via `getMove()` with graceful fallback (tests: `ui/labels.test.ts`, `board/copy.test.ts`)
- [x] `FR-5` — Concise warm coach/broadcast voice and intact accessibility contracts
- [x] `FR-6` — Visual evidence (`1440×900`, `393×852`, `852×393`), UI regression tiers, and scope proof
- [x] `NFR-1` — Zero changes to `packages/sim`, `packages/voxel`, `apps/server`, `artifacts/`, `SAVE_VERSION` (`27`), `SIM_VERSION` (`4`), or dependencies
- [x] `NFR-2` — Module-size caps green and zero new raw hex colors outside `tokens.css`
- [x] `NFR-3` — Mobile bar (`393×852`, `852×393`) and WCAG AA contrast green
- [x] `NFR-4` — Zero regressions in interactive tabs, focus handling, or UI regression suites
- [x] `NFR-5` — Complete audit inventory, commands, test counts, and screenshot paths recorded in verification evidence
- [x] `AC-1`–`AC-6` — All verified (see `review.md` and `verification/integrated.md`)

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| typecheck | `bun run check` (via `bun run verify`) | pass | `conductor/archive/20261225-ui-empty-badges-meta/verification/integrated.md` (`0` errors in `2,130` files) |
| unit + module caps | `bun test --parallel --timeout 120000` (via `bun run verify`) | pass | `6008 pass`, `2 skip`, `0 fail` across `562` files |
| lint + format | `biome check` (via `bun run verify`) | pass | `1354` files checked, `0` errors (`25` pre-existing warnings) |
| determinism | `bun run gate:determinism` (via `bun run verify`) | pass | All creature GLBs + `5` props seed `42` byte-identical |
| build | `bun run build` | pass | Vite production build green in `459ms` |
| visual | `bun run test:ui:smoke`, `mature`, `pr` + Playwright capture | pass | `smoke` 3/3, `mature` 3/3, `pr` 12/12; `15` captures, `0` console errors, `0` app warnings, `74/74` AA contrast (`b5160e6c`) |

## Media

Captured from built client at `b5160e6c` (with mocked API routes for Leaderboards/Ghosts); Phase R1 (`826392d7`) subsequently restored `.hall-entry.is-empty`'s dashed border and `.kit-badge.is-outline.nursery-trait` specificity, covered by CSS and DOM unit tests.

- Populated Leaderboards & Ghost rivals showing static `GHOST` `kit-badge`, interactive `kit-tab`, and humanized `ghostPreviewLine` (`1440×900`, `b5160e6c`):

![Populated Leaderboards and Ghost rivals with humanized metadata](https://github.com/user-attachments/assets/04011873-7636-4d17-bcba-5281b0f9a430)

- Empty Leaderboards & Ghost rivals showing `kit-empty` placeholders (`1440×900`, `b5160e6c`):

![Empty Leaderboards and Ghost rivals states](https://github.com/user-attachments/assets/de2ac176-cdf9-4932-a199-cc4f42d2c7b3)

- Empty Stable sheet on phone portrait showing `WAITING PETS` accent `kit-badge` and `kit-empty` (`393×852`, `b5160e6c`):

![Empty Stable state on mobile portrait](https://github.com/user-attachments/assets/999c2810-b698-48ef-9736-2baacfb48c51)

## Review

- **Verdict:** `PASS`
- **Rounds:** 2 (Round 1 `PASS WITH FINDINGS`: 0C/0H/3M/1L → Phase R1 → Round 2 delta re-review `PASS`)
- **Fixed:** 4 findings (`F1`–`F4`)
- **Accepted/deferred:** 0

## Deviations and risks

- `apps/client/src/creature-detail.ts` (2-line change moving the static header stage badge from `tab()` to `badge()`) sits outside `apps/client/src/detail/`; required so AC-3 holds across `apps/client/src/` excluding `mock/`. Interactive `detail-tab` buttons remain on `kit-tab`.
- No sim, server, save-schema, or asset risk (`SAVE_VERSION = 27`, `SIM_VERSION = 4`).

## Follow-ups

- Out of scope (noted in `review.md`): `apps/client/src/save-transfer.ts:70` and `apps/client/src/starter.ts:21` retain raw `?? id` display-name fallbacks outside Phase 1 `Touches`.

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>

# Squash commit
git revert --no-edit <squash-commit>
```

Pure client UI/CSS/copy and one UI regression probe selector; no migration, feature flag, or data rollback steps required.
