# Phase 5 Verification — Account, Boards and Recovery Surfaces

- **Track:** `20261220-espresso-trailkeeper-ui` — Implement the Espresso Trailkeeper UI overhaul across all screens
- **Phase:** 5 — Account, Boards and Recovery Surfaces
- **Date:** 2026-12-20
- **Branch:** `t3/espresso-trailkeeper-ui`
- **Base commit:** `f8deacfefd88dc097fc0d62fc0a594e35f8daa95` (`conductor(plan): Mark phase 'Onboarding, Cup Day, Spar and Battle' as complete`)
- **Head commits:** `273edae7`, `91503bca`, `9d141501`, `830e9b8c`, `35b8225f`
- **Head:** `35b8225f` (`test(client): cover Espresso account surfaces and settings modal`)
- **Result:** verified

## Scope

- **Covers:** FR-5, FR-6, FR-7; AC-5, AC-6, AC-7.
- **Surfaces migrated:**
  - **Settings modal:** Espresso sheet frame (Ranch kicker, Gloock title,
    description, icon close), Motion/Sound segmented toggle chips (Camera row
    scoped to the arena as before), Music/SFX volume rows with `.kit-slider`
    and Gloock readouts, Save tools panel with schema v26 meta and
    Download/Import save chips, New game danger chip, status notice and
    Local settings footer.
  - **Trainer cloud:** sheet with Account kicker/title/passphrase promise,
    state-driven sync card (synced/error dot and copy, Retry only on error),
    kit fields/inputs, queue notice box, truthful signed-in-import notice,
    actions and footer. Offline/no-API builds still build no cloud panel.
  - **Import confirm:** centered dialog with upload badge, Save transfer
    kicker, truthful imported summary rows (partner + species, generation/cups,
    ladder tier/sub-tier/points, file stamp) and current-ranch summary from
    the stored save; cup-session import blocking preserved.
  - **Leaderboards + ghosts:** Espresso wide sheet with four accessible board
    tabs (`ui/tabs` tablist/tabpanel, arrow keys), board rows, loading/snapshot/
    error/empty statuses, state dot, Ghost rivals heading, ghost rows with
    element crest, Ghost badge, preview and Fight button (version-skewed rows
    list with quiet note and no button), footer.
  - **Recovery offer/confirm:** centered Espresso dialog with warning badge,
    Save recovery kicker, offer/confirm copy unchanged, download status,
    stacked offer actions, blocking (no Escape/scrim dismissal) preserved.
  - **Reset confirm:** centered Espresso dialog with warning badge, New game
    kicker, existing copy, info notice and danger confirm; two-step flow and
    return focus preserved.
  - **Boot/failure plates:** already migrated in Phase 1; untouched here and
    still covered by Phase 1 evidence.
- **Truthfulness (FR-6):** Save tools meta reads `SAVE_VERSION` (v26);
  import rows read the file's actual creature/species, lineage generation,
  cups, ladder standing and savedAt (UTC), and the current summary reads the
  stored local save via `loadSave`; cloud notice matches pending-import
  authority (local save stays pending and is never overwritten on failed
  upload); no mockup-only Preview error toggle, fake codes or palette
  switcher shipped. Offline gating, queue copy/retry, blocking recovery and
  reset, and import-while-in-cup refusal remain intact.
- **Tokens/Typography:** `cloud.css`, `board.css`, `base.css` additions and
  touched modules use only Espresso tokens/aliases and `color-mix`; Gloock/Karla
  drive headings and body; no theme hexes or `--espresso-*` declarations outside
  `ui/tokens.css`; no inset hairline frame or edge vignette.
- **Split modules (12 KB cap):** `settings-modal-parts.ts` holds the chip/row/rail
  builders while `settings-modal.ts` keeps the public surface; every touched
  non-test TS module is at or under 12 KB (`module-size.test.ts` green).

## Commands

| Layer | Command | Exit | Summary |
|---|---|---|---|
| Unit (phase verification) | `bun run test:fast && bun run build` | 0 | **5137 pass, 2 skip, 0 fail** (348 files, 8.81 s; includes `module-size.test.ts`, `ui/kit-tokens.test.ts`, new `settings-modal.test.ts` and updated cloud/board/recovery/save-transfer/hud/modal suites). Vite 8.3.4 built `@apex/client` 480 modules, emitted bundled Karla/Gloock woff2 and CSS/JS, exit 0. |
| Static (types) | `bun run check` | 0 | `No type errors in 1,926 files across 6 projects`. |
| Static (lint/format, touched scope) | `bunx biome check --write <21 touched files>` | 0 | Checked 21 files; no diagnostics. |
| Targeted unit | `bun test apps/client/src/module-size.test.ts apps/client/src/ui/kit-tokens.test.ts apps/client/src/cloud/panel.test.ts apps/client/src/board/panel.test.ts apps/client/src/board/ghost-section.test.ts apps/client/src/recovery.test.ts apps/client/src/save-transfer.test.ts apps/client/src/hud/settings.test.ts apps/client/src/ui/modal.test.ts apps/client/src/settings-modal.test.ts` | 0 | 102 pass, 0 fail (674 expect calls). |
| Visual | `bun run dev` with `VITE_API_ORIGIN=http://localhost:3457` + `bun run dev:server` on :3457; `bunx playwright cli -s=p5v run-code --filename=.conductor/evidence/20261220-espresso-trailkeeper-ui/p5-capture.js` at desktop 1280×800 and phone 393×852 | 0 | Captured every state listed below. Measured `document.documentElement.scrollWidth === clientWidth` at every state: 1280/1280 desktop, 393/393 phone. Exercised cloud synced (real local API trainer/save), cloud error + queue (route 500 on `/trainers/*/save` + parked `apex.ghost.pending` → `1 change waiting`), boards tabs (switched Cup wins → Ladder points), boards rows + two ghost rows (one fightable, one version-skewed with quiet note), settings rows/sliders, reset confirm (dismissed via Keep playing), import confirm (uploaded fixture `p5-import-save.json`), recovery offer → confirm. Dev/API servers and browser session stopped afterwards. |
| Console | `bunx playwright cli -s=p5v console error` / `console warning` | 0 | `Total messages: 2 (Errors: 0, Warnings: 0)` on the final fresh pass. |

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
|---|---|---|---|
| AC-5 | Settings, Cloud synced/error/queue, Leaderboards/ghosts, Recovery offer/confirm, Import confirm, Reset confirm and boot/failure plates render in Espresso and preserve offline, error, blocking and confirm behaviour. | Screenshots `p5-settings-desktop.png`, `p5-settings-phone.png`, `p5-cloud-synced-desktop.png`, `p5-cloud-synced-phone.png`, `p5-cloud-error-desktop.png`, `p5-cloud-error-phone.png`, `p5-boards-desktop.png`, `p5-boards-phone.png`, `p5-recovery-offer-desktop.png`, `p5-recovery-offer-phone.png`, `p5-recovery-confirm-desktop.png`, `p5-recovery-confirm-phone.png`, `p5-import-desktop.png`, `p5-import-phone.png`, `p5-reset-desktop.png`, `p5-reset-phone.png`. Behaviour: new `settings-modal.test.ts` (sheet rows/chips, open on motion chip, motion/camera/sound callbacks, live input vs committed volume, setVolumes sync, download, reset wiring, import blocked notice); `hud/settings.test.ts` (reset dialog chrome/danger/aria-labelledby); `cloud/panel.test.ts` (synced/error card state, queue copy, Retry visibility/single-flight/focus recovery, signed-out copy, sheet/fields); `board/panel.test.ts` + `board/ghost-section.test.ts` (espresso sheet, tablist/tabpanels, served ranks, loading/snapshot/error/empty, ghost rows/badge/preview/crest, stale/version note, Fight closes into bout, refused bout keeps modal, stale generation guard); `recovery.test.ts` (offer → confirm → reset, download status, blocking Escape/scrim); `save-transfer.test.ts` (truthful import summary rows + savedOnLabel). Live visual pass confirmed cloud synced via local API trainer/save, error + queue via failing `/save`, boards tabs/rows/ghosts via local API seed, recovery steps, import current/imported summaries, reset dialog. Boot/failure plates unchanged from Phase 1 evidence (`boot-*.png`, `failure-*.png`). | verified |
| AC-6 | Production capability parity confirmed; truthful copy facts remain; mockup-only tooling is absent from production builds. | No Preview error toggle, palette switcher, fake codes or mockup atlas added. Settings save meta uses `SAVE_VERSION` (26); import rows show real imported partner/species, generation/cups, ladder (Gold II · 36 pts), saved stamp and current stored ranch from `loadSave`; cloud notice matches pending-import authority; board keeps real server ranks/names/values and both ghost states (fightable vs version note); `kit-tokens.test.ts` confirms one token source and element hue/glyph contract; `module-size.test.ts` green. Offline build still constructs no cloud/board (cloud/board boot gating untouched). | verified (Phase 5 scope) |
| AC-7 | Required viewports (1280x800, 393x852, 852x393) show no horizontal scroll, no interactive occlusion, readable text, and a clean console for every screen family. | Desktop 1280×800 and phone 393×852 measured `scrollWidth === clientWidth` (1280/1280, 393/393) on Settings, Cloud synced, Cloud error/queue, Boards + ghosts, Recovery offer/confirm, Import confirm and Reset confirm; modal sheets fit/cap at `calc(100vh - 24px)` on phone and scroll internally where content is taller; console `Errors: 0, Warnings: 0`. Full landscape 852×393 matrix sweep remains the Phase 6 item (short-landscape caps retained in cloud/board/base CSS). | verified (desktop + phone evidence; landscape sweep Phase 6) |
| FR-5 | Settings, Trainer cloud, Leaderboards with ghosts, Recovery, Import confirm, Reset confirm, boot/failure render in Espresso and preserve offline gating, error recovery, pending-queue, blocking and confirm behaviour. | Code + screenshots + tests above; `bun run test:fast && bun run build` exit 0. | verified |
| FR-6 | Real capabilities, state feedback and truthful game facts win over mockup behaviour. | See AC-6. | verified (Phase 5 scope) |
| FR-7 | Responsive/keyboard/Escape/focus/ARIA/reduced-motion/clean console for migrated surfaces. | Responsive tiers in base/cloud/board CSS; existing modal focus trap/Escape/return-focus preserved (close icon buttons added with aria-labels; `ui/modal` background isolation intact); board tabs use shared `ui/tabs` roving tabindex/arrow keys; reduced-motion global + local cloud/board transition suppression; clean console. | verified (Phase 5 scope; cross-screen audit Phase 6) |

## Screenshot and Artifact Paths

Under `.conductor/evidence/20261220-espresso-trailkeeper-ui/` (gitignored):

- **Settings:** `p5-settings-desktop.png`, `p5-settings-phone.png`
- **Cloud synced:** `p5-cloud-synced-desktop.png`, `p5-cloud-synced-phone.png`
- **Cloud error + pending queue:** `p5-cloud-error-desktop.png`, `p5-cloud-error-phone.png`
- **Leaderboards + ghosts:** `p5-boards-desktop.png`, `p5-boards-phone.png`
- **Recovery:** `p5-recovery-offer-desktop.png`, `p5-recovery-offer-phone.png`, `p5-recovery-confirm-desktop.png`, `p5-recovery-confirm-phone.png`
- **Import confirm:** `p5-import-desktop.png`, `p5-import-phone.png`
- **Reset confirm:** `p5-reset-desktop.png`, `p5-reset-phone.png`
- **Capture fixture/scripts:** `p5-capture.js`, `p5-import-save.json`

Code evidence commits: `273edae7` (Settings modal + `settings-modal-parts.ts` + shared dialog/account styles in `base.css`), `91503bca` (Trainer cloud + save import confirm + modal dialog icons), `9d141501` (Leaderboards tabs + ghost section), `830e9b8c` (Recovery + Reset confirm dialogs), `35b8225f` (tests). Updated/new tests: `settings-modal.test.ts` (new), `hud/settings.test.ts`, `cloud/panel.test.ts`, `board/panel.test.ts`, `board/ghost-section.test.ts`, `recovery.test.ts`, `save-transfer.test.ts`, `ui/modal.test.ts`.

## Deviations

- `apps/client/src/settings-modal-parts.ts` — **new file outside Touches globs**.
  `settings-modal.ts` exceeded the 12 KB client cap after the Espresso sheet
  conversion; the chip builders, setting/volume row helpers and rail entries
  were split into this module and re-exported unchanged from `settings-modal.ts`.
  Smallest necessary change to keep the cap and public surface.
- `apps/client/src/save-transfer.ts` — **outside Touches globs**. P5.T2.2
  requires converting the save import confirm dialog; this module owns that
  dialog. Added Espresso dialog structure, truthful `importSummaryRows`/`savedOnLabel`
  helpers and optional `currentSummary` provider while preserving validation
  and blocking rules.
- `apps/client/src/settings-modal.test.ts` — **new root test file outside Touches**;
  P5.T4.2 asks for settings tests and none existed. Covers Espresso sheet
  structure, chip wiring, volume commit, download/reset and import blocking.
- `apps/client/src/hud/settings.test.ts` — root test file outside Touches;
  P5.T4.2 reset-cover update (added Espresso dialog chrome/danger assertions;
  existing aria/title test untouched).
- `apps/client/src/recovery.test.ts` — root test file outside Touches; P5.T4.2
  recovery tests (added offer/confirm/reset walk, download status, blocking).
- `apps/client/src/save-transfer.test.ts` — root test file outside Touches;
  P5.T2.2/P5.T4.2 (added import summary row/date tests; existing cloud write
  tests untouched).
- `apps/client/src/ui/modal.test.ts` — root test file outside Touches; P5.T4.2
  modal-test update (added dialog-icon glyph contract test).
- Visual capture needed real cloud/boards data: `bun run dev` was run with
  `VITE_API_ORIGIN=http://localhost:3457` and `bun run dev:server` on :3457;
  the capture script seeded three real trainers via the local API (scores,
  one current save, two ghosts — one current sim version, one skewed) and
  seeded storage-state fixtures (save + `apex.trainer`, plus
  `apex.ghost.pending` for the queue state; route 500 on `/trainers/*/save`
  for the error state). No server, transport, protocol or save-schema code
  changed; both servers and the browser session were stopped afterwards.

No other files outside the phase `Touches` were edited. `apps/client/src/main.ts`
and `app/hud-screen.ts` were read but needed no changes.

## Notes

- **Module sizes:** `module-size.test.ts` passes; touched non-test TS modules
  stay under 12 KB (`settings-modal.ts` and `settings-modal-parts.ts` split).
- **Board tabs:** the four score categories use the shared `ui/tabs` tablist
  (roving tabindex, arrow/Home/End, `role=tabpanel`), with ghost rivals kept
  below the panels as in the mockup; the panels stay in the DOM so repaint
  logic and served-rank tests keep one source of truth.
- **Camera/new-game scoping:** Camera row is display-hidden outside
  `.app-in-arena` (chip visibility rule preserved) and New game hides in the
  arena, matching the old floating-chip behaviour.
- **Dialog visibility:** `.kit-modal [hidden]` ensures hidden controls (Keep
  trying, queue, status) never paint despite class display rules.
- **Import current summary:** `cloud/save-import.ts` reads the stored local
  save via `loadSave` and passes `importSummary` to the confirm dialog; no
  main.ts wiring change was required.
- **Console:** the final fresh-session pass (`p5v`) reported `Errors: 0,
  Warnings: 0`.
- The 37 CRLF-only archived conductor phantom-dirt files were not touched.
- Evidence file left uncommitted for the primary state commit.

## Primary verification

- **Date:** 2026-12-20
- **Commit verified:** `35b8225fe442102248dd6c4cc48610e01489dea6` (range `273edae7..35b8225f`)
- **Command:** `bun run test:fast && bun run build`
- **Exit code:** 0
- **Result:** pass — `bun run test:fast`: 5137 pass, 2 skip, 0 fail (348 files, 7.38 s); `bun run build`: exit 0.
- **Guard / deviations:** 14 of 21 changed files are within Phase 5 `Touches`; 7 declared deviations outside the globs — `settings-modal-parts.ts` (new split needed to keep `settings-modal.ts` under 12 KB, re-exported unchanged), `save-transfer.ts` (owns the save import confirm dialog required by P5.T2.2), and 5 root test files updated/added per P5.T4.2 — accepted as the smallest necessary changes. No state or secret violations; squash guard `can_squash: true`; working tree clean apart from this evidence file.
- **Visual check:** reviewed `p5-settings-desktop.png` (Espresso Settings sheet: Motion/Sound rows, Music/SFX sliders, Save tools schema v26 with Download/Import, New game danger chip), `p5-cloud-error-phone.png` (error card with Retry, "1 change waiting" queue notice, truthful pending-import note, full 393 px sheet), `p5-boards-desktop.png` (accessible tabs, rows, Ghost rivals with version-skewed quiet note and Fight ghost only on the fightable row), `p5-import-desktop.png` (truthful imported partner/ladder/saved-on rows and current-ranch summary) and `p5-recovery-confirm-desktop.png` (warning badge, Download broken save / Keep trying / Clear and start over). Evidence accepted.
- **Squash:** `273edae7`, `91503bca`, `9d141501`, `830e9b8c`, `35b8225f` squashed at acceptance.
