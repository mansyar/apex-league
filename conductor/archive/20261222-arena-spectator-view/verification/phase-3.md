# Phase 3 Verification — Integration, visual evidence, and docs

- **Track:** 20261222-arena-spectator-view — Add a fixed wide Spectator arena camera and make it the default for new players
- **Phase:** 3 — Integration, visual evidence, and docs (Rework 1: FR-4/AC-4 mid-bout Settings; Rework 2: Cup arena Settings access)
- **Date:** 2026-12-23
- **Branch:** `t3/arena-spectator-view`
- **Base commit:** `f1ee37b224c454025bfb4d0fe670733d357be2be`
- **Head commit (task changes):** `758e0964932bae25c1667f67228e326cd54b8e03`
- **Previous phase commits:** `06de5d6d` (Rework 1 verification), `a7cefd23` (Rework 1 fix), `dfddd572` (Phase 3 evidence/docs), `76164aac` (Phase 3 verification)
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Format | `bunx biome check --write apps/client/src/ui/arena-rail.ts apps/client/src/ui/arena-rail.test.ts apps/client/src/cup/arena.ts apps/client/src/cup/entry.ts apps/client/src/settings-modal.test.ts scripts/ui-regression/spectator-evidence.ts scripts/ui-regression/spectator-evidence-arena.ts scripts/ui-regression/spectator-evidence-model.ts` | 0 | Clean after formatting `arena-rail.test.ts` and `spectator-evidence-arena.ts`; no remaining errors. |
| Unit (Rework 2 targeted) | `bun test apps/client/src/ui/arena-rail.test.ts apps/client/src/settings-modal.test.ts` | 0 | 13 pass / 0 fail (126 expectations); helper dock/restore behavior, Cup wiring pins, arena rail/Settings CSS pins, and modal focus source rules. |
| Visual probe | `bun scripts/ui-regression/spectator-evidence.ts` | 0 | Desktop 1280×800 and phone 393×852; ranch Settings cycle/reload persistence retained; Spar mid-bout Settings (Cinematic → Broadcast → Spectator with live pixel changes) retained, plus new Cup mid-battle Settings cycle with live pixel changes; 0 console errors, 0 failed requests (expected media crossfade/reload `ERR_ABORTED` on `/audio/music/` is ignored and all other failures still fail). |
| UI regression (smoke) | `bun run test:ui:smoke` | 0 | 3/3 cells pass (starter-ranch/desktop, spar-arena/phone-portrait, ranch-accordion/phone-portrait); 0 violations, 0 console errors. |
| UI regression (PR) | `bun run test:ui:pr` | 0 | 12/12 cells pass across desktop/phone-portrait/phone-landscape including `modal-focus` (3/3, full background inert/aria-hidden isolation) and `spar-arena` (3/3); 0 violations, 0 console errors. |
| UI regression (mature v27) | `bun run test:ui:mature` | 0 | 3/3 cells pass on `mature-ranch-v27.json` desktop/phone-portrait/phone-landscape; 0 violations, 0 console errors. |
| Verify + build | `bun run verify && bun run build` | 0 | Typecheck 2,094 files across 6 projects; 5,908 pass / 2 skip / 0 fail across 538 files (764,190 expectations); Biome 25 pre-existing warnings / 0 errors; determinism gate OK; client production build OK. |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| FR-5 | Preserve Cinematic/Broadcast and add Spectator to Move Lab camera selector. | `test:ui:pr` (12 cells, including modal-focus + spar-arena) and `spectator-evidence.ts` cycle/transitions all pass; Move Lab selector unit coverage retained in verify suite. | pass |
| FR-6 | Update docs and capture deterministic desktop/mobile visual evidence with summarized outcomes. | Docs updated (`docs/save-schema.md`, `conductor/tech-stack.md`, `conductor/product-guidelines.md`, `scripts/ui-regression/README.md`); `.conductor/evidence/20261222-arena-spectator-view/` PNGs/JSON including Cup mid-battle Settings screenshots. | pass |
| NFR-1 | Fixed Spectator shot keeps court and both fighters framed on desktop and 393px phone; hit feedback legible without camera motion. | `spectator-desktop-idle/impact.png`, `spectator-phone-idle/impact.png`; probe asserts Spectator framing; screenshots show full court, both fighters, HUD, and impact log. | pass |
| NFR-3 | Settings control keyboard/touch operable, accessible name/current value, not color alone; Spectator adds no shake/flash and respects reduced motion. | Probe checks label + aria-label with current/next mode (`Arena camera: <mode>. Next: <next>.`) across ranch cycle, reload, Spar mid-bout cycle, and Cup mid-battle cycle; existing reduced-motion UI coverage passes in smoke/PR/mature. | pass |
| NFR-6 | Module-size caps and non-destructive migrations preserved. | `module-size.test.ts` passes; changed/new production modules under 16 KB raw (`spectator-evidence.ts` 14,600 B, `-arena.ts` 13,999 B, `-model.ts` 7,019 B, `-browser.ts` 8,343 B, `-png.ts` 5,258 B, `ui/arena-rail.ts` 883 B, `cup/arena.ts` 7,747 B, `cup/entry.ts` 6,372 B, `spar.css` 10,607 B, `spar.ts` 12,969 B); v26->v27 migration override + fixture v27 tests in verify suite. | pass |
| FR-4 / AC-4 | Settings camera control visible/operable from ranch and arena, shows current mode, cycles Spectator/Cinematic/Broadcast without 393px overflow, applies live in arena, persists across reload. | Spar mid-bout proof retained at desktop/phone (`.hud-rail` visible/hit-testable/44×44 top-left, clear of battle plates, `midBout:true`; Settings cycles Cinematic → Broadcast → Spectator live and restores). New Cup mid-battle proof at desktop/phone: rail `visible:true, pointerEvents:"auto", x:0, y:0, 44×44, hitTarget:true, overlapsBattlePlates:false, midBout:true`; Settings opens from the Cup docked rail and cycles `cinematic → broadcast → spectator` against the live arena with stored/label/aria updated; restored to `spectator`; `consoleErrorsDelta:0`; `spectator-desktop-cup-arena-settings.png` / `spectator-phone-cup-arena-settings.png`. Ranch `settings` + `cycle` + `persistence` records retained with `horizontalOverflow:false`; stored save stays in sync through reload and ranch↔arena transitions. No caveat. | pass |
| AC-5 | Cinematic/Broadcast tests unchanged in intent; Move Lab exposes and applies Spectator without errors. | Full verify suite + `test:ui:pr` 12/12 + probe Cinematic/Broadcast arena captures (0 console errors/failed requests). | pass |
| AC-6 | Save-schema/product/tech docs updated; desktop/phone visual evidence captured and linked. | Doc diffs in `dfddd572`; Rework 1 commit `a7cefd23`; Rework 2 commit `758e0964`; evidence paths below; `spectator-evidence.json` `spectator-evidence/v1`. | pass |

## Evidence

Artifacts live under gitignored `.conductor/evidence/20261222-arena-spectator-view/`:

- `spectator-evidence.json` — `spectator-evidence/v1` report for desktop (1280×800) and phone (393×852) cells; WebGL present, console errors 0, failed requests 0.
- `spectator-desktop-arena-settings.png`, `spectator-phone-arena-settings.png` — Spar mid-bout Settings screenshots taken while the arena bout is live (`capturedMode: cinematic`, arena battle visible blurred behind the Settings sheet).
- `spectator-desktop-cup-arena-settings.png`, `spectator-phone-cup-arena-settings.png` — Cup mid-battle Settings screenshots taken while a Cup bout is live from the docked HUD rail.
- `spectator-desktop-settings.png`, `spectator-desktop-idle.png`, `spectator-desktop-impact.png`, `spectator-desktop-cinematic.png`, `spectator-desktop-broadcast.png`
- `spectator-phone-settings.png`, `spectator-phone-idle.png`, `spectator-phone-impact.png`, `spectator-phone-cinematic.png`, `spectator-phone-broadcast.png`
- `ui-mature-report.json` — copied final mature harness report; smoke/PR runs emitted `.conductor/evidence/20261130-responsive-ui-regression/report.json` per run (overwritten per tier), with summaries in the commands table.
- `ui-regression/` — copied responsive UI regression screenshots from the final mature run (`mature-ranch`, `spar-arena`, `modal-focus`, `ranch-accordion`, `starter-ranch`).

Spar mid-bout Settings proof (`spectator-evidence.json` → `cells[*].arenaSettings`):

- Desktop rail: `{visible:true, pointerEvents:"auto", x:0, y:0, width:44, height:44, hitTarget:true, overlapsBattlePlates:false, midBout:true}`; cycles `cinematic` (mean 3.69 / changed ratio 0.478), `broadcast` (mean 2.02 / 0.157), `spectator` (mean 3.37 / 0.457) against baseline mean 0.163; stored modes/labels/aria matched each click; restored to `spectator`; console errors delta 0.
- Phone rail: `{visible:true, pointerEvents:"auto", x:0, y:0, width:44, height:44, hitTarget:true, overlapsBattlePlates:false, midBout:true}`; cycles `cinematic` (mean 6.01 / changed ratio 0.531), `broadcast` (mean 5.43 / 0.522), `spectator` (mean 5.34 / 0.604) against baseline mean 0.01; stored modes/labels/aria matched each click; restored to `spectator`; console errors delta 0.

Cup mid-battle Settings proof (`spectator-evidence.json` → `cells[*].cupArenaSettings`):

- Desktop rail: `{visible:true, pointerEvents:"auto", x:0, y:0, width:44, height:44, hitTarget:true, overlapsBattlePlates:false, midBout:true}`; cycles `cinematic` (mean 2.97 / changed ratio 0.378), `broadcast` (mean 2.64 / 0.200), `spectator` (mean 5.07 / 0.601) against baseline mean 0.032; stored modes/labels/aria matched each click; restored to `spectator`; console errors delta 0.
- Phone rail: `{visible:true, pointerEvents:"auto", x:0, y:0, width:44, height:44, hitTarget:true, overlapsBattlePlates:false, midBout:true}`; cycles `cinematic` (mean 5.78 / changed ratio 0.628), `broadcast` (mean 6.39 / 0.613), `spectator` (mean 3.77 / 0.432) against baseline mean 0.576; stored modes/labels/aria matched each click; restored to `spectator`; console errors delta 0.

Frame-time readings (120 frames sampled per beat, Chromium SwiftShader software renderer; relative comparison only):

- Desktop: Spectator idle mean 154.2 ms / p95 183.3 ms; impact mean 161.9 ms / p95 183.4 ms.
- Phone: Spectator idle mean 73.3 ms / p95 83.4 ms; impact mean 67.4 ms / p95 83.3 ms.
- Framing observed: fixed wide court shot stays stable from idle through impact; both fighters, court, HUD plates, and battle log remain visible on both viewports. The arena rail is docked at top-left with only the 44 px Gear chip shown; it sits clear of the left battle plate on desktop and phone. Settings opens mid-bout with `Arena camera: Spectator` / `Next: Cinematic.` and no horizontal overflow at 393px; clicking cycles the live arena and shows `Cinematic` / `Broadcast` inside the open sheet. The same rail visibility and live Settings cycle were verified mid-battle in Cup.

## Deviations

- `apps/client/src/spar.css`, `apps/client/src/settings-modal.test.ts`, `apps/client/src/spar.ts` — Rework 1 changes outside the original phase Touches for FR-4/AC-4: `.app-in-arena .hud-rail` remains visible as a 44 px docked Settings chip, `spar.ts` docks/restores the rail inside the open overlay while keeping `modalBackground` fully modal, and tests pin the CSS and wiring. Left unchanged by Rework 2 except the added Cup-specific test pin in `settings-modal.test.ts`.
- `apps/client/src/ui/arena-rail.ts` (new), `apps/client/src/cup/arena.ts`, `apps/client/src/cup/entry.ts` — explicitly allowed by Rework 2. The Cup arena now docks the HUD rail when a bout starts (`overlay.classList.add("cup-battling")` then `dockArenaRail(shared.overlay)`) and restores it before `handlers.onArenaExit()` on the finish hold callback and before `closeModal` in `closeFree`. The Cup overlay keeps `background: modalBackground(overlay)` unchanged, so modal isolation is not weakened; replay stays in the battle with the rail docked and finish/close always restore it. `spar.ts` remains untouched and uses its existing inline helper.
- `apps/client/src/ui/arena-rail.test.ts` (new), `apps/client/src/settings-modal.test.ts` — Rework 2 regression coverage: fake-DOM tests for dock/restore idempotency, inert/aria-hidden clearing, overlay-sibling ordering and no-op cases, plus source pins for Cup dock start, finish/close restore, helper semantics, and preserved modal background wiring.
- `scripts/ui-regression/spectator-evidence*.ts` + `scripts/ui-regression/README.md` — within Touches/rework allowance. Rework 2 extends the probe to enter a Cup battle from the mature v27 fixture (day 56, phase `cup`), wait for `#app.app-in-arena` + `.battle-hud` + `.cup-overlay.cup-battling`, and run the same rail-hit-test/Settings cycle/pixel-diff proof under kind `cup-arena-settings`, adding optional `cells[*].cupArenaSettings`. Existing probe assertions and console/failed-request gates are unchanged. The probe ignores only `net::ERR_ABORTED` failures on `/audio/music/`; all other failed requests still fail the probe.

## Notes

- Rework 1 fixed the prior AC-4 defect: `.app-in-arena .hud-rail` is no longer hidden, only `.settings-chip` is shown inside the rail in arena, and Settings is exercised mid-bout from the arena surface at desktop and phone.
- Rework 2 fixed the primary finding that Cup arena left the HUD rail as an inert `modalBackground` sibling: Cup now docks and restores the rail through the shared helper on battle start and on finish/free close. `modal-focus` 3/3 and `spar-arena` 3/3 still pass, and the probe now proves Settings is reachable and live-switches camera mode mid-battle in Cup at both viewports.
- During the first Rework 2 `bun run verify && bun run build`, a Spectator evidence contract test failed because the approach wording split `"mid-bout arena Settings"` with inserted Cup text; wording was corrected. The next run failed Biome formatting in two touched probe/test files; formatting was applied and the final full verify/build passed cleanly. Both were within the two retry limit.
- During the first Rework 1 `test:ui:pr` run, `modal-focus` failed because the temporary filter excluded the rail from modal background isolation; after switching to docking the rail inside the overlay dialog, `modal-focus` and all 12 PR cells passed. One interim `ranch-accordion/phone-portrait` cell hit a transient 3 s `waitForFunction` timeout and passed on the immediate rerun (final PR run 12/12 pass).
- No bun/Playwright/chromium probe processes were left running after the final runs (`Get-CimInstance Win32_Process` filter returned none).
- Evidence under `.conductor/evidence/` is gitignored and was not committed. Phase 2 save v27 (`SAVE_VERSION=27`, three camera modes, `fixtures/mature-ranch-v27.json`) was used as-is; no reverts.

## Primary verification

- **Verified by:** Primary orchestrator, 2026-12-23.
- **Guard:** `phase_guard.py` reports clean working tree, no secret violations, empty unreported commits and `squash_guard.can_squash: true`. Its only blockers are `conductor/product-guidelines.md` and `conductor/tech-stack.md`, both declared Phase 3 doc Touches committed in `dfddd572`; the guard classifies all `conductor/` files except phase evidence as state violations, so this is accepted as a guard false positive. All outside-touches files are explicitly allowed Rework 1/2 changes and reported deviations.
- **Exact verification command:** `bun run verify && bun run build` — exit 0. Typecheck: 2,094 files across 6 projects; tests: 5,908 pass, 2 skip, 0 fail across 538 files (764,190 expectations); Biome: 25 pre-existing warnings, 0 errors; determinism gate OK; Vite client build OK (non-blocking chunk warning only).
- **Visual evidence:** `bun scripts/ui-regression/spectator-evidence.ts` — exit 0. Desktop 1280×800 and phone 393×852 Settings cycle/reload, Spectator idle/impact, Cinematic/Broadcast transitions, plus Spar and Cup mid-battle Settings cycles; WebGL present, consoleErrors 0, failedRequests 0. Inspected desktop and phone Cup mid-battle Settings screenshots.
- **UI regression:** `bun run test:ui:pr` — exit 0, 12/12 cells pass including modal-focus 3/3 and spar-arena 3/3.
- **Scope review:** Rework 1 docked the rail into the Spar overlay; Rework 2 extracted the shared dock/restore helper for Cup bouts and restores on finish/free close without weakening `modalBackground` isolation. AC-4 is now met for ranch, Spar arena, and Cup arena.
- **Result:** pass.
