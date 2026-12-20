# Phase 2 Verification — Ranch Shell and Compass Ribbon

- **Track:** `20261220-espresso-trailkeeper-ui` — Implement the Espresso Trailkeeper UI overhaul across all screens
- **Phase:** 2 — Ranch Shell and Compass Ribbon
- **Date:** 2026-12-20
- **Branch:** `t3/espresso-trailkeeper-ui`
- **Base commit:** `992d26fc` (`chore(agents): let conductor-phase inherit the active session model`)
- **Head commits:** `3d6ad260` (Espresso shell/ribbon implementation), `3d9f0944` (tests)
- **Head:** `3d9f094409775593d67bc8d79a47b20ea89c30eb`
- **Result:** verified

## Scope

- **Covers:** FR-2, FR-6, FR-7; NFR-4, NFR-5; AC-2, AC-6, AC-7.
- **Touches used:** `apps/client/src/hud/**`, `apps/client/src/hud.ts`,
  `apps/client/src/ranch.css`, `apps/client/src/settings-modal.ts`.
  `apps/client/src/app/hud-screen.ts` and `apps/client/src/main.ts` were read
  but needed no edit; their handler contracts and `withAdvanceSummary` seam
  are unchanged.
- **New files:** `apps/client/src/hud/icons.ts`,
  `apps/client/src/hud/picker.ts`, `apps/client/src/hud/whisper.ts`,
  `apps/client/src/hud/whisper.test.ts`.

## What changed

- **Top bar:** lineage/identity rebuilt as the Trailkeeper identity
  (`hud-identity`, sun sigil, family name, `Lineage · rank · points` sub-line,
  expandable bloodline counters + Hall of Fame opener); the score bug became
  the sun-path day/AP meter (day numeral, phase/ladder/trophy sub-row, AP seed
  pips and honest `N AP left` count, accessibility group label); top-right
  rail now carries Book (Handbook), Stable and Gear (Settings) entries with
  the real open handlers, plus a More entry that appears only when the gift
  or cloud/boards/live chips are folded behind it. Launcher chips are moved
  below the rail so they never collide at desktop, tablet, phone or
  landscape widths.
- **Compass Ribbon:** unified bottom ribbon in the frozen order partner plate,
  care actions, training summary, graduation entry, Advance Day (with the
  training picker popover appended last), keeping inline care/training
  state/cost/disabled reasons, the eve-of-advance status summary, and the
  graduation entry. Care actions, training selection/clear, Advance Day and
  the graduate flow all still call the original sim handlers.
- **Partner folio:** partner plate toggles the folio popover with rename,
  stats, condition bars, branch/form/stage readouts and the coach ticker;
  folio close and Escape return focus to the partner plate; rename returns
  focus to the rename control (or details button when the pencil is hidden on
  cup day).
- **Training picker:** four program radios in catalog order with roving
  tabindex, ArrowUp/Down wrap, Home/End, Escape close returning focus to the
  ribbon trigger, re-picking the assigned program clears it, and truthful
  set/cleared whisper confirmation.
- **Whispers, hints and notices:** new polished `hud-whisper` live region
  above the ribbon for training/advance confirmations and coach
  announcements/save-failure notices; onboarding callout restyled in Espresso
  and stepped aside while the folio or picker is open so it never occludes a
  live control.
- **Accordion/focus:** folio, picker and More are the three accordion panels;
  phone/short-landscape keep at most one open, desktop keeps them independent
  with explicit folio↔picker folding as in the mockup, and `rescueFocus`
  still moves keyboard focus to a visible survivor or the closing panel's own
  toggle. The Compass Ribbon is always visible per the approved mockup, so the
  old collapsed-dock default was adapted away; `hud/dock-collapse.ts` and its
  pure tests remain untouched as a documented seam for Phase 6.
- **Truthfulness (FR-6):** no mockup-only controls shipped; no invented
  "golden hour"/demo copy; the identity sub-line and day meter show real
  ladder/phase/AP facts, and the static "More"/"Gift"/cloud chips stay wired
  to their real handlers.

## Commands

| Layer | Command | Exit | Summary |
|---|---|---|---|
| Types | `bun run check` | 0 | `No type errors in 1,905 files across 6 projects`. |
| Unit (phase verification) | `bun run test:fast && bun run build` | 0 | `5114 pass, 2 skip, 0 fail` (346 files, 7.92 s); Vite 8.3.4 built `@apex/client` 471 modules, emitted Espresso CSS/JS and bundled Karla/Gloock woff2, exit 0. |
| Targeted unit | `bun test apps/client/src/hud/shell.test.ts apps/client/src/hud/dock.test.ts apps/client/src/hud/plates.test.ts apps/client/src/hud/panel-accordion.test.ts apps/client/src/hud/whisper.test.ts apps/client/src/hud/copy.test.ts apps/client/src/gift.test.ts apps/client/src/ui/kit-tokens.test.ts apps/client/src/module-size.test.ts` | 0 | 259 pass, 0 fail; shell/ribbon/folio/picker/accordion/copy/token/module-size contracts green. |
| Static (touched scope) | `bunx biome check --write <21 touched files>` | 0 | Formatted 7 files; 18 `noDescendingSpecificity` warnings remain in the appended `ranch.css` block relative to legacy rules slated for Phase 6 cleanup. |
| Visual | `bun run dev` + `bunx playwright cli` (Chromium) desktop 1280×800, phone 393×852, landscape 852×393 | 0 | Captured all states below; exercised folio open/close, rename, picker open/select/clear/Escape, care Feed, Advance Day, rail Book/Stable/Gear entries; scroll bars stayed 1:1 viewport width at all three viewports. |
| Console | `bunx playwright cli -s=p2j console error` | 0 | `Errors: 0, Warnings: 0` on the live dev page after final styling; only dev-server restart HMR log lines were present in the session log. |

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
|---|---|---|---|
| AC-2 | At 1280x800 and 393x852 the ranch shows top bar, day/AP sun-path meter, rail and Compass Ribbon; folio, picker, care, training selection, rename, graduate, hints, whispers, toasts and advance day work with keyboard/focus preserved. | Screenshots `p2-ranch-desktop.png`, `p2-ranch-phone.png`, `p2-folio-desktop.png`, `p2-folio-phone.png`, `p2-picker-desktop.png`, `p2-picker-phone.png`, `p2-care-desktop.png`, `p2-advance-desktop.png`, `p2-rail-settings-desktop.png`; live checks: Feed updated hunger `80 → 100` and AP `3 → 2`; picker selection/clear produced `Power Lifting set for tonight.` / `Training cleared for tonight.`; picker Escape returned focus to `.ribbon-train`; folio rename entered edit row and Escape returned focus to `.rename-button`; Advance Day moved day `56 → 57` with `Day 57 begins at first light.`; rail Book/Stable/Gear opened their modals and Escape returned focus to the rail entry. | verified |
| AC-6 | Production capability parity; truthful copy facts remain; mockup-only tooling absent from production builds. | No mockup demo controls added; `extraChips` (cloud/boards/live) and gift chip remain wired through More; no fake time-of-day copy; identity/day meter show real phase, ladder, trophy, day and AP facts. `gift.test.ts` and `ui/kit-tokens.test.ts` pass; `module-size.test.ts` confirms all client modules ≤ 12 KB. | verified (ranch scope) |
| AC-7 | Required viewports show no horizontal scroll, no interactive occlusion, readable text and clean console. | Measured `document.documentElement.scrollWidth === clientWidth` at 1280 (`1280/1280`), 393 (`393/393`), 852 (`852/852`); folio/picker sit above the ribbon and below the launchers, phone picker scrolls internally inside its capped popover, callout steps aside while folio/picker open; `console error` reports `Errors: 0, Warnings: 0`; landscape screenshot `p2-ranch-landscape.png` shows top bar, rail, ribbon and summary within 393 px height. | verified (ranch scope; full matrix Phase 6) |
| FR-2 | Ranch HUD renders Trailkeeper top bar and unified Compass Ribbon with all ranch interactions. | New `hud-identity`, `hud-day-meter`, `hud-rail`, `compass-ribbon`, `pet-folio`, `picker`, `hud-whisper` modules/markup/CSS; shell/ribbon/accordion tests; visual states above. | verified |
| FR-6 | Real capabilities, state feedback and truthful game facts win over mockup-only behavior. | Existing care/training/advance/hall/stable/gift/cloud handlers preserved; disabled care reasons remain inline and in `data-reason`; training picker shows real projection/cap state; list above. | verified (ranch scope) |
| FR-7 | Responsive/keyboard/Escape/focus/ARIA/reduced-motion/clean console for the new shell. | Mobile/tablet/short-landscape CSS tiers, Escape/focus checks above, `focus-rescue.ts` retained and tested, existing reduced-motion CSS from `kit.css` still applies, no horizontal overflow, clean console. | verified (ranch scope; cross-screen audit Phase 6) |
| NFR-4 | Accessibility: visible focus-visible, keyboard reachability/Escape return, labelled controls, no colour-only meaning, reduced motion. | Focus outline rules in `ranch.css`/`kit.css`, `aria-expanded`/`aria-controls` on folio/picker triggers, aria-label on day meter/advance/partner controls, status roles on summary/whisper/ticker, keyboard flows exercised live. | verified (ranch scope; contrast/a11y gate Phase 6) |
| NFR-5 | Build/runtime clean. | `bun run test:fast && bun run build` exit 0; `bun run check` exit 0; clean console. | verified |

## Screenshot and Artifact Paths

Under `.conductor/evidence/20261220-espresso-trailkeeper-ui/` (gitignored):

- `p2-ranch-desktop.png` — 1280×800 clean ranch: identity, day/AP sun-path, Book/Stable/Gear rail, Compass Ribbon + advance summary
- `p2-ranch-phone.png` — 393×852 clean ranch: stacked ribbon, compact top bar, rail
- `p2-ranch-landscape.png` — 852×393 short landscape shell
- `p2-folio-desktop.png` / `p2-folio-phone.png` — partner folio open with stats, conditions, rename/close controls
- `p2-picker-desktop.png` / `p2-picker-phone.png` — training picker open (phone scrolls internally; assigned row focused)
- `p2-care-desktop.png` — Feed applied (hunger 100, AP 2 left) with folio open
- `p2-advance-desktop.png` — Advance Day to Day 57 with whisper and updated summary
- `p2-hints-desktop.png` / `p2-hints-phone.png` — onboarding callout above the ribbon
- `p2-rail-settings-desktop.png` — Gear rail entry opening Settings
- `p2-storage-day.json` — Playwright storage-state fixture used to seed the mature day-phase ranch for captures

Code evidence: commits `3d6ad260` and `3d9f0944`; `hud/shell.test.ts`,
`hud/dock.test.ts`, `hud/plates.test.ts`, `hud/panel-accordion.test.ts`,
`hud/whisper.test.ts`, `hud/copy.test.ts`.

## Deviations

None. All code and test changes stay inside Phase 2 `Touches`; new files are
under `apps/client/src/hud/**`, screenshots/artifacts are under
`.conductor/evidence/20261220-espresso-trailkeeper-ui/`. The legacy broadcast
blocks previously in `ranch.css` were not deleted in this phase (the new
Espresso shell is appended after them and overrides equal-specificity rules);
their removal remains the planned Phase 6 cleanup, recorded in the Phase 1
selector map.

## Notes

- `playwright-cli` is not installed as a package, but the repo's Playwright
  1.64.1 exposes `bunx playwright cli`; it was used for live interaction,
  viewport resizing, storage-state seeding, screenshots and console reading.
  `bun run dev` was started for capture and stopped afterwards.
- Vite's dev server served a stale transformed `ranch.css` module after one
  live edit; restarts before final captures ensured every screenshot matches
  the committed stylesheet. Final verification ran against the committed tree.
- The phone picker has `scrollHeight > clientHeight` at 393×852 (four program
  rows, capped above the ribbon so the launchers and top bar are never
  covered); it scrolls internally and all rows remain reachable. Hints step
  aside (`display:none`) while the folio or picker is open so the callout's
  button is never occluded.
- `p2-rail-settings-desktop.png` intentionally shows the still-legacy Settings
  modal shell; full Settings restyling belongs to Phase 5. The rail's Gear
  entry, focus return and modal open/close wiring are verified here.
- Biome formatting was applied to touched TS/test files; the 18 remaining
  warnings are CSS `noDescendingSpecificity` notices from appending Espresso
  rules after legacy `ranch.css` selectors (Phase 6 removes the legacy block).
- The 37 CRLF-only archived conductor phantom-dirt files were not touched.
- Evidence file left uncommitted for the primary state commit.

## Primary verification

- **Date:** 2026-12-20
- **Commit verified:** `3d9f094409775593d67bc8d79a47b20ea89c30eb` (range `3d6ad260..3d9f0944`)
- **Command:** `bun run test:fast && bun run build`
- **Exit code:** 0
- **Result:** pass — `bun run test:fast`: 5114 pass, 2 skip, 0 fail (346 files, 7.79 s); `bun run build`: Vite build succeeded, exit 0.
- **Guard:** all 21 changed files are within Phase 2 `Touches`; no state or secret violations; no unreported/foreign commits; squash guard `can_squash: true`; working tree clean apart from this evidence file.
- **Visual check:** reviewed `p2-ranch-desktop.png` (identity with sun sigil, day/AP sun-path meter, Book/Stable/Gear rail, unified Compass Ribbon with care actions and Advance Day), `p2-ranch-phone.png` (stacked ribbon, compact top bar, no overflow), `p2-folio-desktop.png` (partner folio with rename/close, stats, condition bars, ticker, not occluding the ribbon) and `p2-picker-phone.png` (training picker with real program rows, ASSIGNED state, HP capped honest state). Evidence accepted.
- **Squash:** `3d6ad260` + `3d9f0944` squashed at acceptance.
