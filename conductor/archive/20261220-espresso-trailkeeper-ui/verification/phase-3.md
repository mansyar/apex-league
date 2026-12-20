# Phase 3 Verification — Creature, Legacy and Handbook Overlays

- **Track:** `20261220-espresso-trailkeeper-ui` — Implement the Espresso Trailkeeper UI overhaul across all screens
- **Phase:** 3 — Creature, Legacy and Handbook Overlays
- **Date:** 2026-12-20
- **Branch:** `t3/espresso-trailkeeper-ui`
- **Base commit:** `9dbdebeff4f3d19766cf8ad8baae1ee336a2dd92` (`conductor(plan): Mark phase 'Ranch Shell and Compass Ribbon' as complete`)
- **Head commits:** `3f72f700`, `2a6537ce`, `63aef7fd`, `262cdc2c`, `0ee27d0f`
- **Head:** `0ee27d0f` (`feat(nursery): restyle Nursery and Phase 3 overlay sheets in Espresso`)
- **Result:** verified

## Scope

- **Covers:** FR-3, FR-6, FR-7; AC-3, AC-6, AC-7.
- **Surfaces migrated:** Stable and Gift modals; Partner details (Stats, Moves, Growth,
  Training); Coach's Handbook (Type chart, Ladder rules, Moves, Raising, Paths);
  Hall of Fame (champions, scalps, empty states); Retire confirm dialog; Legacy
  successor egg screen (stable choice, new hatch, perks, inherited floors); Nursery
  (parent cards, species chips, seeded hatch preview, hatch/keep actions).
- **Shared Espresso sheet frame:** new `apps/client/src/detail/sheet.ts`
  (`sheetHead`/`sheetFoot`) used by Stable, Partner details, Handbook and Gift;
  `graduation/modal.ts` carries the same header contract for Hall of Fame and the
  Retire confirm dialog.
- **Split modules (12 KB cap):** `detail/stable-copy.ts` (pure Stable decisions),
  `detail/stable-modal.ts` (Stable modal DOM), `detail/stats-panel.ts` (stat cards
  and context rows), `graduation/nursery-parts.ts` (Nursery card/preview builders).
  Largest touched non-test TS module is `creature-detail.ts` at 10,180 B;
  `stable.ts` is now 2,031 B and `nursery.ts` 8,696 B.
- **Truthfulness (FR-6):** all mockup-only controls were left out; counts, cups,
  move power/accuracy/cooldown, species flavor, stage/form sub-lines, inherited
  floor on Retire confirm, hall/scalp counts, hatch preview floor/hatch/best-parent
  rows and disabled states all read real sim/state values; element crests still use
  `crest()`/`ui/element.ts` and tier names are unchanged.

## What changed

- **Stable (P3.T1.1):** header kicker/title/intro (`.stable-head`, `.sheet-kicker`,
  `.stable-intro`), waiting-pet row cards with crest, ink name, rename pencil
  (shared `stable-rename.ts`), species/stage/age meta and Bring forward primary
  pill; empty state, refusal note live region, footer count (`N partners waiting`)
  and Back to the ranch close. Rename, Escape-cancel, swap, focus return and
  modal isolation preserved.
- **Gift (P3.T1.2):** header with live element kicker (`Gift · Electric`), Gloock
  species title and catalog flavor, stats panel with the egg's exact stats, stable
  note, footer Later chip and primary Hatch the egg. Hatch flow unchanged (sends the
  pet to the stable, decrements the pending queue).
- **Partner details (P3.T2):** sheet header (crest, kicker with species, Gloock
  name, species/stage/form sub-line, stage tab); pill tab strip (Stats, Growth,
  Training, Moves order preserved); Stats 4-card grid + context panel + Path card;
  Moves two-column cards with element crest, move name, PWR/ACC/CD meta and
  Equipped/Learned/gate state; Growth gate rows with visible Met/Not yet word and
  current/target detail, branch-accent path preview; Training hero, meta cards and
  program table; footer with tab count and Back to the ranch. Existing tab keyboard
  (arrows/Home/End), focus and repaint seams unchanged.
- **Coach's Handbook (P3.T3):** sheet header (kicker, title, sub) and pill tab
  strip; footer with page count and Back to the ranch; Type chart grid with row
  labels + Reading the chart legend, Population note and Secondary affinities
  cards; Ladder rule cards; species move-pool cards; Raising cards (Coach's notes,
  Training programs, Breakthrough nights, Form, Milestone perks, Breeding
  discoveries); Paths lean cards and early-read/signature/old-lines note cards.
  All copy stays sim-derived and direction-only; existing tests pin the copy.
- **Hall of Fame / Retire confirm / Legacy (P3.T4):** Hall sheet with Legacy kicker,
  sub-line, Champions and Scalps sections with live counts, crest row cards, cups
  tally and Scalped side labels, preserved empty states; Retire confirm dialog with
  Legacy kicker, Gloock question, coach copy, sim-derived inherited-floor line and
  Not yet / ember Retire action; Legacy egg screen converted to Espresso deep flow
  (Gloock heading, lineage summary, perk pills, From your stable section, A new
  hatch cards with species flavor + inherited floor), including current `firstCard`
  focus handoff.
- **Nursery (P3.T5.1):** Espresso deep flow with centered header, two-column grid
  (Hall of Fame parents + Species on the left; status, Hatch preview and actions on
  the right) that stacks on phones; parent cards with crest, Retiring tag, meta,
  moss stats and trait chips; species chips with element crests; preview with
  species crest, hatch preview kicker, lineage meta, floor/hatch/best-parent rows,
  traits/affinity badges and mutation note; Hatch CTA disabled until a pair and
  species are chosen. Selection/focus/hatch semantics unchanged.
- **Styles:** `graduation.css` now holds the shared Espresso sheet frame and the
  Phase 3 surface styles (Stable, Partner details, Handbook, Gift, Hall, Retire
  confirm, Legacy egg screen) using only `var(--espresso-*)`/semantic tokens and
  `color-mix`, with phone and short-landscape rules; `nursery.css` rewritten in
  Espresso tokens. No palette hex values or `--espresso-*` declarations were added
  outside `ui/tokens.css`; no mockup inset frame or vignette was added.

## Commands

| Layer | Command | Exit | Summary |
|---|---|---|---|
| Static (types) | `bun run check` | 0 | `No type errors in 1,915 files across 6 projects`. |
| Static (lint/format, touched scope) | `bunx biome check --write <28 touched files>` | 0 | Checked 28 files; fixed 1 formatting file; no diagnostics after the write. |
| Unit (phase verification) | `bun run test:fast && bun run build` | 0 | **5118 pass, 2 skip, 0 fail** (346 files, 8.35 s; includes `module-size.test.ts`, `ui/kit-tokens.test.ts`, copy-contract, detail/handbook/graduation/stable suites). Vite 8.3.4 built `@apex/client` 476 modules, emitted bundled Karla/Gloock woff2 and CSS/JS, exit 0. |
| Targeted unit | `bun test apps/client/src/stable.test.ts apps/client/src/creature-detail.test.ts apps/client/src/growth-panel.test.ts apps/client/src/handbook.test.ts apps/client/src/gift.test.ts apps/client/src/graduation.test.ts apps/client/src/graduation/modal.test.ts apps/client/src/graduation/copy-contract.test.ts apps/client/src/graduation/nursery-vm.test.ts apps/client/src/detail/training-tab.test.ts apps/client/src/ui/kit-tokens.test.ts apps/client/src/module-size.test.ts` | 0 | 155 pass, 0 fail (plus a final run of the edited suites after adding Espresso DOM assertions: 115 pass, 0 fail). |
| Visual | `bun run dev` + `bunx playwright cli` (Chromium) at desktop 1280×800 and phone 393×852, seeded via `.conductor/evidence/.../p3-state-*.json` | 0 | Captured all states listed below; exercised tab switches (detail 4 tabs, handbook 5 tabs), Stable rename/Escape/swap, Gift Later/hatch, Hall open/close, Retire confirm, Legacy screen, Nursery pair/species/preview/hatch; scroll width matched viewport width at every checked state (1280/1280, 393/393; Nursery root 393/393 after the box-sizing fix; Legacy phone 393/393). Dev server stopped afterwards. |
| Console | `bunx playwright cli -s=p3 console error` / `console warning` | 0 | `Errors: 0, Warnings: 0` (2 info messages total) across the full live pass. |

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
|---|---|---|---|
| AC-3 | Stable, Partner details tabs, Handbook tabs, Gift, Hall of Fame, Retire confirm, Legacy and Nursery render in Espresso and their flows/tests pass, including empty/disabled states. | Screenshots `p3-stable-*`, `p3-stable-empty-*`, `p3-detail-{stats,moves,growth,training}-*`, `p3-handbook-{chart,ladder,moves,raising,paths}-*`, `p3-gift-*`, `p3-hall-*`, `p3-hall-empty-*`, `p3-retire-confirm-*`, `p3-legacy-*`, `p3-nursery-*`, `p3-nursery-preview-*`; unit suites (stable/creature-detail/growth-panel/handbook/gift/graduation/modal/copy-contract/nursery-vm/training-tab) green; live checks: Stable rename input + Escape cancel + focus return, swap Bramble into ranch (partner name `Bramble`, focus returned to `.pet-segment`, stable row count/count footer `3 partners waiting`), Gift `Later` close and hatch added `Storm Hound` to stable, Nursery pair (Ember the Bold + Ash) → species chip → exact preview (`Hatch preview`, floor/hatch/best rows, traits, mutation note) → Hatch closed Nursery (`Lineage IV`, active `Ember Drake`, focus on partner plate), Retire confirm → Legacy egg screen, empty Stable and empty Hall copy verified. | verified |
| AC-6 | Production capability parity is confirmed across all screens; truthful copy facts remain; mockup-only tooling is absent from production builds. | No mockup demo controls added; counts, move PWR/ACC/CD, species flavor, form/stage/species sub-lines, inherited floor, cups and scalp counts, preview floor/hatch/best-parent numbers are all read from sim/state; copy contracts (`copy-contract.test.ts`) and `gift.test.ts` pass; `ui/kit-tokens.test.ts` confirms single token source and unchanged element hue/glyph contract; `module-size.test.ts` passes. | verified (Phase 3 scope) |
| AC-7 | Required viewports (1280x800, 393x852, 852x393) show no horizontal scroll, no interactive occlusion, readable text, and a clean console for every screen family. | Desktop 1280×800 and phone 393×852 measured `document.documentElement.scrollWidth === clientWidth` (1280/1280, 393/393) on Stable, Partner details, Handbook, Gift, Hall, Legacy and Nursery; Nursery root fixed to 393/393 after adding border-box sizing; modals scroll internally (`detail-panel`/`handbook-panel`/`hall-body`) and fit inside 393×852 (`creature-detail-box`/`handbook-box` 369 wide × 749.75 tall at y=51); Legacy phone root 393/393, height 852; console `Errors: 0, Warnings: 0`. Landscape 852×393 sweep remains the Phase 6 matrix item (short-landscape CSS rules added for the sheets). | verified (desktop + phone evidence; landscape full sweep Phase 6) |
| FR-3 | Stable, Partner details tabs, Handbook tabs, Gift, Hall of Fame, Retire confirm, Legacy and Nursery render in Espresso layouts and preserve data, actions, tabs and copy contracts. | Code + screenshots above; tests pin tab order, labels, copy and DOM seams; live flows exercised above. | verified |
| FR-6 | Real capabilities, state feedback and truthful game facts win over mockup behavior. | Sim-derived header/preview/floor/copy values; disabled Hatch CTA until a valid pair/species; refusal/empty/error states kept; no fake live/demo controls. | verified (Phase 3 scope) |
| FR-7 | Responsive/keyboard/Escape/focus/ARIA/reduced-motion/clean console for migrated surfaces. | Phone/desktop tiers in `graduation.css`/`nursery.css`; existing modal focus trap/Escape/return-focus verified live (Stable Escape returns to `.stable-chip`, rename Escape returns to pencil, Nursery hatch returns focus to partner plate); ARIA labels/dialog roles preserved; reduced-motion CSS from `kit.css` still applies; clean console. | verified (Phase 3 scope; cross-screen audit Phase 6) |

## Screenshot and Artifact Paths

Under `.conductor/evidence/20261220-espresso-trailkeeper-ui/` (gitignored):

- **Stable:** `p3-stable-desktop.png`, `p3-stable-phone.png`,
  `p3-stable-empty-desktop.png`, `p3-stable-empty-phone.png`
- **Partner details tabs:** `p3-detail-stats-desktop.png`,
  `p3-detail-stats-phone.png`, `p3-detail-moves-desktop.png`,
  `p3-detail-moves-phone.png`, `p3-detail-growth-desktop.png`,
  `p3-detail-growth-phone.png`, `p3-detail-training-desktop.png`,
  `p3-detail-training-phone.png`
- **Coach's Handbook tabs:** `p3-handbook-chart-desktop.png`,
  `p3-handbook-chart-phone.png`, `p3-handbook-ladder-desktop.png`,
  `p3-handbook-ladder-phone.png`, `p3-handbook-moves-desktop.png`,
  `p3-handbook-moves-phone.png`, `p3-handbook-raising-desktop.png`,
  `p3-handbook-raising-phone.png`, `p3-handbook-paths-desktop.png`,
  `p3-handbook-paths-phone.png`
- **Gift:** `p3-gift-desktop.png`, `p3-gift-phone.png`
- **Hall of Fame:** `p3-hall-desktop.png`, `p3-hall-phone.png`,
  `p3-hall-empty-desktop.png`, `p3-hall-empty-phone.png`
- **Retire confirm:** `p3-retire-confirm-desktop.png`,
  `p3-retire-confirm-phone.png`
- **Legacy:** `p3-legacy-desktop.png`, `p3-legacy-phone.png`
- **Nursery:** `p3-nursery-desktop.png`, `p3-nursery-phone.png`,
  `p3-nursery-preview-desktop.png`, `p3-nursery-preview-phone.png`
- **Seed fixtures (synthetic v26 saves):** `p3-state-ranch.json`,
  `p3-state-nursery.json`, `p3-state-legacy.json`, `p3-state-empty.json`

Code evidence: commits `3f72f700`, `2a6537ce`, `63aef7fd`, `262cdc2c`,
`0ee27d0f`; updated tests `stable.test.ts`, `creature-detail.test.ts`,
`handbook.test.ts`, `graduation/modal.test.ts`; new modules `detail/sheet.ts`,
`detail/stable-copy.ts`, `detail/stable-modal.ts`, `detail/stats-panel.ts`,
`graduation/nursery-parts.ts`.

## Deviations

- `apps/client/src/stable.test.ts` — P3.T5.2 requires updating the stable tests
  for the Espresso DOM; also updated the source-seam assertion to read
  `detail/stable-modal.ts` after the modal builder moved to stay under the 12 KB
  cap. Root test files sit outside the phase `Touches` globs.
- `apps/client/src/creature-detail.test.ts` — P3.T5.2 asks for Espresso DOM
  assertions on the detail tests (added header kicker/sub-line/footer check);
  outside the `Touches` globs.
- `apps/client/src/handbook.test.ts` — P3.T5.2 asks for Espresso DOM assertions
  on the handbook tests (added sheet header/footer/card check); outside the
  `Touches` globs.
- `apps/client/src/graduation/modal.test.ts` — P3.T5.2 asks for graduation test
  updates (added Espresso shell header check); outside the `Touches` globs.

No other files outside the phase `Touches` were edited. Phase 3 sheet styles live
in `graduation.css` (in `Touches`, loaded right after `ranch.css`) because the
legacy Stable/Partner details/Handbook/Gift rules live in `ranch.css`, which is
not in this phase's `Touches`; `nursery.css` was rewritten in place.

## Notes

- **Commit message mismatch (cosmetic):** two git commands were issued in the
  same parallel tool batch and raced on the index. Commit `2a6537ce` carries the
  Partner details task changes while its message reads `feat(client): rebuild
  Coach's Handbook tabs in Espresso`; the Handbook changes landed in `63aef7fd`
  (`feat(client): restyle Coach's Handbook pages in Espresso`). No files were
  lost or mixed outside the Phase 3 set; the primary squashes phase commits.
- **Visual capture mechanism:** `bunx playwright cli` (repo Playwright 1.64.1)
  against `bun run dev` at `http://localhost:5173`; storage-state fixtures were
  loaded per screen family (`p3-state-ranch.json` for Stable/Partner details/
  Handbook/Gift/Hall, `p3-state-legacy.json` for empty Hall + Retire confirm +
  Legacy, `p3-state-nursery.json` for Nursery, `p3-state-empty.json` for empty
  Stable/Hall). `bun run dev` was stopped after capture (port 5173 confirmed free).
- **Layout fixes found during capture:** Gift stats collapsed under the legacy
  four-column `.gift-stats` rule (reset to a single-column stack with a four-card
  stat grid); Nursery preview overflowed 393 px by its padding (added
  `box-sizing: border-box` for the deep flow overlays); phone Legacy/Nursery
  overrides use higher-specificity `.starter-overlay.graduation-overlay` /
  `.starter-overlay.nursery-overlay` selectors because `starter.css` loads after
  `graduation.css`/`nursery.css` in `main.ts`.
- Phone Partner details header kicker wraps to two lines at 393 px; the title,
  stage chip, tabs and all panels remain readable and scroll internally. Training
  phone table hides the middle "Builds" column heading and keeps the Tonight
  column right-aligned, matching the previous responsive behaviour.
- The 37 CRLF-only archived conductor phantom-dirt files were not touched.
- Evidence file left uncommitted for the primary state commit.

## Primary verification

- **Date:** 2026-12-20
- **Commit verified:** `0ee27d0f7ae58a87fffb4c88e32d82ed67a5deb4` (range `3f72f700..0ee27d0f`)
- **Command:** `bun run test:fast && bun run build`
- **Exit code:** 0
- **Result:** pass — `bun run test:fast`: 5118 pass, 2 skip, 0 fail (346 files, 10.73 s); `bun run build`: exit 0.
- **Guard / deviations:** all 28 changed files are Phase 3 work; 3 root test files (`stable.test.ts`, `creature-detail.test.ts`, `handbook.test.ts`) sit outside the `Touches` globs but are explicitly required by task P3.T5.2 ("Update detail/handbook/graduation/stable tests for Espresso DOM") and were declared as deviations — accepted as the smallest necessary changes. No state or secret violations; squash guard `can_squash: true`; working tree clean apart from this evidence file.
- **Visual check:** reviewed `p3-stable-desktop.png` (Espresso sheet frame, waiting-pet rows, Bring forward pill, Back to the ranch), `p3-detail-stats-desktop.png` (Gloock header, pill tabs, 4 stat cards with rolled/trained/evolved/floor breakdown, context rows, Path card), `p3-handbook-chart-phone.png` (pill tab strip wrapping cleanly on 393 px, type chart matrix, Reading the chart legend) and `p3-nursery-preview-phone.png` (Hall of Fame parent cards, species chip, exact hatch preview grid). Evidence accepted.
- **Squash:** `3f72f700`, `2a6537ce`, `63aef7fd`, `262cdc2c`, `0ee27d0f` squashed at acceptance (also cleans up the Phase 3 commit-message mismatch noted by the subagent).
