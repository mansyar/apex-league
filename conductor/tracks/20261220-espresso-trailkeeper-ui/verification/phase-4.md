# Phase 4 Verification — Onboarding, Cup Day, Spar and Battle

- **Track:** `20261220-espresso-trailkeeper-ui` — Implement the Espresso Trailkeeper UI overhaul across all screens
- **Phase:** 4 — Onboarding, Cup Day, Spar and Battle
- **Date:** 2026-12-20
- **Branch:** `t3/espresso-trailkeeper-ui`
- **Base commit:** `fec75fe833201d3f2b04bb8c015026a5fdbf19eb` (`conductor(plan): Mark phase 'Creature, Legacy and Handbook Overlays' as complete`)
- **Head commits:** `9dc1b819`, `02e5bc5f`, `e9ade98d`, `3449b2dc`, `946a3934`, `72d134e9`, `ced8247f`
- **Head:** `ced8247f` (`fix(client): refine Phase 4 Espresso layouts from visual capture`)
- **Result:** verified

## Scope

- **Covers:** FR-4, FR-6, FR-7; AC-4, AC-6, AC-7.
- **Surfaces migrated:** Starter draft screen; Cup bracket board (initial and
  progressed states), coaching room, forfeit confirm and results; Battle HUD
  (fighter plates, HP readout/bars, VS rangefinder, context line, announcer
  feed, verdict stamp, control dock); Spar setup sheet (rival/partner/kit
  panels, doctrine cards, note chips, sticky Start footer, battle log/replay
  chrome); Live spar invite (create/join/ready/room-code/status/error and
  gated note).
- **Truthfulness (FR-6):** starter cards show real element, temperament and
  first-four catalog move names; the footer CTA names the previewed card; the
  bracket has four columns with truthful match counts and path summary;
  coaching cards read `battleStats`/`opponent.stats`, move PWR and the shared
  move vocabulary ("Your moves", "4 of 6 equipped"); battle HUD shows HP as
  `current / max HP` plus the real cup round context; Spar reads exact stat
  lines with trained bonuses and form copy; Live generates a real room code
  and real server status (`Room open. Waiting for a second trainer.`). No
  mockup demo controls shipped.
- **Tokens/Typography:** all four surface stylesheets use only
  `var(--espresso-*)`/semantic aliases and `color-mix`; no theme hexes or
  `--espresso-*` declarations outside `ui/tokens.css`; Gloock/Karla applied to
  headers, names and body copy; no inset hairline frame or edge vignette.
- **Split modules (12 KB cap):** `battleHudParts.ts` (pure HUD model + context
  seam; `battleHud.ts` re-exports the unchanged public surface),
  `spar/panel-parts.ts` (sheet DOM) and `spar/panel-chrome.ts` (fight chrome);
  `spar/panel.ts` stays the public facade. Largest touched TS leaf is
  `spar.ts` at 12,214 B; `cup.ts` 12,205 B; `panel-parts.ts` 11,328 B;
  `battleHud.ts` 10,767 B; `module-size.test.ts` passes.
- **Legacy cleanup in touched sheets:** `starter.css`, `cup.css`, `spar.css`,
  `battle-hud.css` and `live/live.css` were rewritten in Espresso (legacy navy
  dome, chamfer/skew/flat-hex broadcast rules removed from those files).

## Commands

| Layer | Command | Exit | Summary |
|---|---|---|---|
| Unit (phase verification) | `bun run test:fast && bun run build` | 0 | **5124 pass, 2 skip, 0 fail** (347 files, 7.94 s; includes `module-size.test.ts`, `ui/kit-tokens.test.ts`, starter/cup/spar/battle/live suites). Vite 8.3.4 built `@apex/client` 479 modules, emitted bundled Karla/Gloock woff2 and CSS/JS, exit 0. |
| Static (types) | `bun run check` | 0 | `No type errors in 1,923 files across 6 projects`. |
| Static (lint/format, touched scope) | `bunx biome check <27 touched files>` | 0 | Checked 27 files; no diagnostics. |
| Targeted unit | `bun test apps/client/src/starter.test.ts apps/client/src/battleHud.test.ts apps/client/src/battleUI.test.ts apps/client/src/spar/panel.test.ts apps/client/src/spar/loadout-vm.test.ts apps/client/src/live/panel.test.ts apps/client/src/live/invite.test.ts apps/client/src/cup/screens/giveup.test.ts apps/client/src/cup/view-models.test.ts apps/client/src/module-size.test.ts apps/client/src/ui/kit-tokens.test.ts` | 0 | 168–180 pass across runs, 0 fail; new Espresso assertions for Starter, Battle HUD context/HP, Spar panels, Live sheet/status and Cup forfeit card. |
| Visual | `bun run dev` (with `VITE_API_ORIGIN=http://localhost:3457`, `VITE_ENABLE_LIVE_PVP=1`) + `bunx playwright cli -s=p4v` at desktop 1280×800 and phone 393×852; `bun run dev:server` on :3457 for the Live room flow | 0 | Captured every surface listed below. Measured `document.documentElement.scrollWidth === clientWidth` at every state: 1280/1280 desktop, 393/393 phone. Exercised starter selection/pick, bracket reveal walk, coach doctrine toggle (Counter on), battle pause (Resume / `aria-pressed=true`) + speed toggle (Normal speed), spar doctrine/note selection (`Kite · Read the tell`) + log expand + pause, real Live Create room (server accepted; code shown; waiting status) and footer Close. Dev and API servers stopped afterwards. |
| Console | `bunx playwright cli -s=p4v console error` / `console warning` | 0 | `Total messages: 2 (Errors: 0, Warnings: 0)` on the final fresh-session pass. |

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
|---|---|---|---|
| AC-4 | Starter, Cup bracket/coaching/forfeit/results, Battle HUD, Spar setup and Live invite render in Espresso; pause/speed, kit/doctrine/notes, start/forfeit and real room flows work. | Screenshots `p4-starter-desktop.png`, `p4-starter-selection-desktop.png`, `p4-starter-phone.png`, `p4-cup-bracket-desktop.png`, `p4-cup-bracket-phone.png`, `p4-cup-bracket-progressed-desktop.png`, `p4-cup-bracket-progressed-phone.png`, `p4-cup-coach-desktop.png`, `p4-cup-coach-phone.png`, `p4-cup-forfeit-desktop.png`, `p4-cup-forfeit-phone.png`, `p4-cup-results-desktop.png`, `p4-cup-results-phone.png`, `p4-battle-desktop.png`, `p4-battle-phone.png`, `p4-spar-desktop.png`, `p4-spar-selected-desktop.png`, `p4-spar-phone.png`, `p4-spar-battle-desktop.png`, `p4-spar-battle-log-desktop.png`, `p4-live-desktop.png`, `p4-live-phone.png`, `p4-live-room-desktop.png`, `p4-live-room-phone.png`. Live checks: Starter focused first card + CTA `Begin with Ember Drake`, focusing second card moved selection/CTA to `Bramble Ox`, card click picked and closed overlay (save written); bracket columns `Quarterfinals · Semifinals · Final · Champion`, progressed board 5 `in` matches / 4 winners revealed, CTA shown; coach 3 cards, 4 doctrine + 5 note buttons, Counter selection applied; battle context `Silver Cup · Quarterfinal`, plates with doctrine, HP `/ 165 HP` `/ 158 HP`, Pause → `Resume` (`aria-pressed=true`), speed → `Normal speed`; forfeit dialog `Walk away?` / `Forfeit` / `Stay in the bracket` / `Give up`; results `Champion` / `Bronze Cup` / `1st` / `Fixture Ember · unbeaten through three rounds` with real reward rows; Spar panels `The rival, Your partner, Your kit, Doctrine, Coach's note`, summary `Press · No note` → `Kite · Read the tell`, log `aria-expanded=true`, Spar battle context `Spar · Free match`; Live create generated real 6-char code, status `Room open. Waiting for a second trainer.`, input disabled, footer Close hid the modal. | verified |
| AC-6 | Production capability parity; truthful copy facts remain; mockup-only tooling absent from production builds. | No mockup demo controls (fake live codes, palette switcher, preview-error toggle, atlas) added. All numbers/copy read sim/state: starter temperament + catalog moves, bracket counts/path, coach `battleStats`/opponent stats + move power, shared "equip/moves" vocabulary (`loadout-vm.test.ts` green), Spar stat/form/progress, battle HP/context, results reward rows, Live real server room/status. `ui/kit-tokens.test.ts` confirms single token source and element hue/glyph contract; `module-size.test.ts` green. | verified (Phase 4 scope) |
| AC-7 | Required viewports (1280x800, 393x852, 852x393) show no horizontal scroll, no interactive occlusion, readable text, and a clean console for every screen family. | Desktop 1280×800 and phone 393×852 measured `scrollWidth === clientWidth` (1280/1280, 393/393) on Starter, Cup bracket (initial + progressed), coaching room, forfeit, results, Cup battle, Spar setup, Spar battle and Live invite (initial + room). Starter is raised above the HUD so the phone ribbon never covers cards; coach focus uses `preventScroll` so the phone sheet opens at its header; Battle HUD phone plates stack name over HP readout; Spar sheet fits 369×828 at 393×852 and scrolls internally; Live sheet fits with no horizontal overflow; console `Errors: 0, Warnings: 0`. Landscape 852×393 matrix sweep remains the Phase 6 item (short-landscape CSS rules retained/updated). | verified (desktop + phone evidence; landscape full sweep Phase 6) |
| FR-4 | Starter, Cup bracket, coaching room, forfeit confirmation, battle results, Battle HUD, Spar setup and Live spar invite render in Espresso layouts and preserve playback, pause/speed, kit, doctrine, notes, room and forfeit behaviours. | Code + screenshots above; behaviour tests (starter pick, coach picks, battle pause/speed/log/replay, spar gates/start/reset, live gating/reset) and live checks above. | verified |
| FR-6 | Real capabilities, state feedback and truthful game facts win over mockup behavior. | See AC-6; real Live room code/status comes from the transport against the local API; no mockup demo-only controls; starter CTA confirms preview while cards still pick in one gesture (smoke/UI-regression Enter-on-first-card contract preserved). | verified (Phase 4 scope) |
| FR-7 | Responsive/keyboard/Escape/focus/ARIA/reduced-motion/clean console for migrated surfaces. | Responsive tiers in all touched stylesheets; existing focus/Escape/return-focus and dialog ARIA preserved (give-up root dialog semantics, live labelled dialog, starter focus on first card, coach Back focus, modal traps); reduced-motion global plus short-hold instant paths preserved; clean console. | verified (Phase 4 scope; cross-screen audit Phase 6) |

## Screenshot and Artifact Paths

Under `.conductor/evidence/20261220-espresso-trailkeeper-ui/` (gitignored):

- **Starter:** `p4-starter-desktop.png`, `p4-starter-selection-desktop.png`, `p4-starter-phone.png`
- **Cup bracket:** `p4-cup-bracket-desktop.png`, `p4-cup-bracket-phone.png`, `p4-cup-bracket-progressed-desktop.png`, `p4-cup-bracket-progressed-phone.png`
- **Coaching room:** `p4-cup-coach-desktop.png`, `p4-cup-coach-phone.png`
- **Forfeit confirm:** `p4-cup-forfeit-desktop.png`, `p4-cup-forfeit-phone.png`
- **Cup results:** `p4-cup-results-desktop.png`, `p4-cup-results-phone.png`
- **Battle HUD:** `p4-battle-desktop.png`, `p4-battle-phone.png`
- **Spar setup:** `p4-spar-desktop.png`, `p4-spar-selected-desktop.png`, `p4-spar-phone.png`
- **Spar battle chrome/log:** `p4-spar-battle-desktop.png`, `p4-spar-battle-log-desktop.png`
- **Live spar invite:** `p4-live-desktop.png`, `p4-live-phone.png`, `p4-live-room-desktop.png`, `p4-live-room-phone.png`
- **Capture scripts (fixtures embedded):** `p4-capture-starter.js`, `p4-capture-cup.js`, `p4-capture-cup-states.js`, `p4-capture-spar.js`, `p4-capture-live.js`

Code evidence: commits `9dc1b819` (Starter), `02e5bc5f` (Cup),
`e9ade98d` (Battle HUD + `battleHudParts.ts`), `3449b2dc` (coach vocabulary
fix), `946a3934` (Spar + panel splits), `72d134e9` (Live + tests),
`ced8247f` (visual-pass layout fixes). Updated tests
`battleHud.test.ts`, `cup/screens/giveup.test.ts`, `spar/panel.test.ts`,
`live/panel.test.ts`; new `starter.test.ts`.

## Deviations

- `apps/client/src/battleHudParts.ts` — **new file outside Touches globs**.
  `battleHud.ts` was 12,069 B against the 12,288 B cap; the pure HUD model
  (`rangeAfterStep`, `hpFraction`, `hitReaction`, `chevronsFor`, `plateName`,
  `BattleHudFighter`, `RangeState`, range labels/constants) and the context
  line seam were split into this module and re-exported unchanged from
  `battleHud.ts`. Smallest necessary change to keep the cap and the public
  surface.
- `apps/client/src/battleHud.test.ts` — root test file outside Touches;
  P4.T5.2 requires updating battle tests (added Espresso context/HP readout
  assertion; existing stamp/name contracts untouched).
- `apps/client/src/starter.test.ts` — new root test file outside Touches;
  P4.T5.2 asks for starter tests and none existed. Covers sheet rendering,
  initial focus, one-gesture card picks, preview/selection state and CTA
  confirm.
- Visual capture needed the real Live flag/API path: `bun run dev` was run
  with `VITE_API_ORIGIN=http://localhost:3457` and `VITE_ENABLE_LIVE_PVP=1`,
  and `bun run dev:server` was started on :3457 so Live Create room could
  exercise the real transport/status (`Room open. Waiting for a second
  trainer.`) and to keep the console clean. No transport, protocol or server
  code changed; both servers were stopped afterwards.

No other files outside the phase `Touches` were edited. `apps/client/src/app/screens.ts`
and `cup-screens.ts` were read but needed no changes.

## Notes

- **CSS scope:** `starter.css` rules are scoped with
  `.starter-overlay:not(.graduation-overlay)` so the Phase 3 Legacy/Nursery
  overlays that reuse `.starter-overlay`/`.starter-card` keep their own
  stylesheet. `live.css` rules are scoped under `.live-modal` so they win over
  shared kit/sheet classes regardless of import order.
- **Layout fixes found during capture:** Starter raised to `z-index:
  var(--z-cup)` (above HUD/ribbon, below notice/modal) so the phone ribbon no
  longer occludes the third card; Cup screens now start at the top (`margin:
  auto` on the flow) so tall coaching sheets scroll from their header; coach
  Back focus uses `preventScroll`; Battle HUD desktop reserves space for the
  context bar and phone plates stack name over HP readout; Cup battle control
  dock sits above the feed; Spar `.app-in-arena` removes the sheet blur so the
  arena plays clear (with the same light dim as Cup); shared `.battle-text`
  stack rules restored for the Spar/Cup/Live/overflow launcher chips; Live
  hidden states get higher specificity so the room card never shows before a
  room exists and the phone code field is no longer stretched.
- **Console:** the final fresh-session pass (`p4v`) reported `Errors: 0,
  Warnings: 0`. An earlier capture session logged transient 404s only because
  stale `apex.trainer` credentials remained in localStorage across captures
  while no save existed on the scratch server; clearing storage per fixture
  removed them and the final pass is clean.
- **Module sizes:** `module-size.test.ts` passes; every touched non-test TS
  file is ≤ 12 KB (largest `spar.ts` 12,214 B, `cup.ts` 12,205 B).
- The 37 CRLF-only archived conductor phantom-dirt files were not touched.
- Evidence file left uncommitted for the primary state commit.

## Primary verification

- **Date:** 2026-12-20
- **Commit verified:** `ced8247f2ff22ffd347976bc61d32499c24f33ed` (range `9dc1b819..ced8247f`)
- **Command:** `bun run test:fast && bun run build`
- **Exit code:** 0
- **Result:** pass — `bun run test:fast`: 5124 pass, 2 skip, 0 fail (347 files, 8.54 s); `bun run build`: exit 0.
- **Guard / deviations:** 24 of 27 changed files are within Phase 4 `Touches`; 3 declared deviations outside the globs — `apps/client/src/battleHudParts.ts` (new pure-helper split needed to keep `battleHud.ts` under the 12 KB cap, re-exported unchanged), `apps/client/src/battleHud.test.ts` (P4.T5.2 test update) and `apps/client/src/starter.test.ts` (P4.T5.2 new starter test) — accepted as the smallest necessary changes. No state or secret violations; squash guard `can_squash: true`; working tree clean apart from this evidence file.
- **Visual check:** reviewed `p4-starter-desktop.png` (Gloock "Choose your first partner", three Espresso starter cards with element crests/move chips and gold CTA), `p4-cup-bracket-desktop.png` (Silver Cup bracket board with match counts and path summary), `p4-battle-desktop.png` (Espresso fighter plates with HP bars, VS rangefinder, pause/ff/replay dock and Apex feed), `p4-spar-desktop.png` (Sparring sheet with rival/partner/kit/doctrine/note panels and sticky Start bout footer) and `p4-live-room-phone.png` (Live spar invite with real generated room code PG9DEQ, Ready/Back to ranch, honest gating note). Evidence accepted.
- **Squash:** `9dc1b819`, `02e5bc5f`, `e9ade98d`, `3449b2dc`, `946a3934`, `72d134e9`, `ced8247f` squashed at acceptance.
