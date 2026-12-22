# Phase R1 Verification — Review Fixes

- **Track:** 20261222-arena-spectator-view — Add a fixed wide Spectator arena camera and make it the default for new players
- **Phase:** R1 — Review Fixes (F1–F6)
- **Date:** 2026-12-23
- **Branch:** `t3/arena-spectator-view`
- **Base commit:** `a54ba53d16ae19f1e59a76ee06c782bf86739f4d`
- **Head commit (task changes):** `32c18fce200dd144719d4bcc316ce1951fc99e40`
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Targeted tests | `bun test apps/client/src/ui/arena-rail.test.ts apps/client/src/settings-modal.test.ts apps/client/src/movelab/panel.test.ts scripts/ui-regression/spectator-evidence.test.ts` | 0 | 26 pass / 0 fail (195 expectations); modal-isolation restore, spar shared-helper pins, Move Lab initial camera sync, and kind-specific Cup rail probe pins. |
| Verify | `bun run verify` | 0 | Typecheck 2,094 files across 6 projects; 5,912 pass / 2 skip / 0 fail across 538 files (764,205 expectations); Biome 25 pre-existing warnings / 0 errors; determinism gate OK. |
| Build | `bun run build` | 0 | `@apex/client` production build OK (Vite 507 modules; non-blocking chunk-size warning only). |
| Visual probe | `bun scripts/ui-regression/spectator-evidence.ts` | 0 | Desktop 1280×800 and phone 393×852; Spar and Cup mid-bout Settings `midBout:true`, rail visible/44×44/hit-testable/clear of plates; cycles `cinematic->broadcast->spectator`; WebGL true; consoleErrors 0; failedRequests 0. |
| UI regression (PR) | `bun run test:ui:pr` | 0 | 12/12 cells pass (starter-ranch, ranch-accordion, modal-focus, spar-arena × desktop/phone-portrait/phone-landscape); a11y 12 cells / 1,038 pairs. |

## Findings

| Finding | Change | File:line | Test added/updated | Status |
| --- | --- | --- | --- | --- |
| F1 | `restoreArenaRail(overlay, options?: { keepIsolated?: boolean })` now keeps the restored rail `inert=true` / `aria-hidden="true"` when the overlay is still open (default `isModalOpen(overlay)`) or when `keepIsolated` is explicit; Cup return-to-bracket passes `{ keepIsolated: true }`. Spar teardown runs after `closeModal` hid the overlay and clears safely; Cup `closeFree` restores before `closeModal` restores pre-open attributes. | `apps/client/src/ui/arena-rail.ts:18`, `apps/client/src/ui/arena-rail.ts:29`, `apps/client/src/cup/arena.ts:191` | `apps/client/src/ui/arena-rail.test.ts:166` (still-open overlay keeps isolated), `:177` (explicit override); updated pins in `apps/client/src/settings-modal.test.ts:465` and Cup finish pin | fixed |
| F2 | Removed duplicate inline `dockArenaRail`/`restoreArenaRail` closures in Spar; imports and calls shared helpers from `./ui/arena-rail`. | `apps/client/src/spar.ts:40`, `:164`, `:206` | `apps/client/src/settings-modal.test.ts:446` source pins updated for import, no inline closures, and `overlay` arguments | fixed |
| F3 | Cup probe rail measurement passes `kind`; `midBout` uses `.cup-overlay.cup-battling` for `cup-arena-settings` and `.spar-close` hidden for `arena-settings`. | `scripts/ui-regression/spectator-evidence-arena.ts:40`, `:78`, `:83`, `:291` | `scripts/ui-regression/spectator-evidence.test.ts:78` kind-specific source assertions; probe re-run shows `cupArenaSettings.rail[*].midBout:true` on desktop and phone | fixed |
| F4 | Stale scene-sync comment corrected to `(v9, three modes in v27); reduced motion keeps Spectator fixed wide and pins non-Spectator modes to tracked broadcast action.` | `apps/client/src/app/scene-sync.ts:102` | Covered by existing `verify` suite; documentation-only comment fix | fixed |
| F5 | Move Lab panel explicitly sets initial camera selection to the live rig default (`broadcast`) and Move Lab driver applies `scene.setArenaCameraStyle(refs.camera.value)` on mount before casting and on every selector change, so displayed selection and live rig agree from the first frame. | `apps/client/src/movelab/panel.ts:147`, `apps/client/src/movelab/lab.ts:180`, `apps/client/src/movelab/lab.ts:196` | `apps/client/src/movelab/panel.test.ts:47` initial value assertion, `:65` driver source pin for initial apply, change listener, and all mode values | fixed |
| F6 | Docs synced: workflow fixture references to v27; README documents Cup mid-battle Settings pass (`cupArenaSettings`, `spectator-*-cup-arena-settings.png`) and Cup battling overlay check; tech-stack dated note lists `spectator-evidence-arena.ts`, `spectator-evidence-png.ts`, and Spar/Cup mid-battle Settings proof. | `conductor/workflow.md:305`, `scripts/ui-regression/README.md:190`, `conductor/tech-stack.md:218` | Existing docs/source assertions in `verify` pass | fixed |

## Deviations

None — all changes stay within the phase Touches file set.

## Notes

- Probe artifacts remain under gitignored `.conductor/evidence/20261222-arena-spectator-view/` and were not committed. The plugin's evidence report confirmed desktop and phone Spar/Cup rail rows: `visible:true`, `pointerEvents:"auto"`, `x:0`, `y:0`, `width:44`, `height:44`, `hitTarget:true`, `overlapsBattlePlates:false`, `midBout:true`.
- Initial `bun run verify` failed only on Biome formatting in `scripts/ui-regression/spectator-evidence.test.ts`; formatting was corrected and the full verify/build/probe/PR sequence was rerun to exit 0.
- No bun, Playwright, or probe Chromium/Chrome processes remained after the final runs (`Get-CimInstance Win32_Process` filters for headless/playwright/remote-debugging/ui-regression/spectator/vite returned none).
- Non-test module size check: `arena-rail.ts` 1,433 B, `spar.ts` 12,337 B, `panel.ts` 6,749 B, `lab.ts` 6,449 B, `spectator-evidence-arena.ts` 14,268 B, `spectator-evidence.ts` 14,600 B — all under 16,384 B.

## Primary verification

- **Date:** 2026-12-23
- **Command:** `bun run verify && bun run build && bun scripts/ui-regression/spectator-evidence.ts && bun run test:ui:pr`
- **Exit code:** 0
- **Result:** pass

Primary independently checked the base `a54ba53d16ae19f1e59a76ee06c782bf86739f4d` to HEAD range with the phase guard: working tree clean, no secret violations, no outside-touches files, evidence present before this section, squash eligible (`32c18fc`, `505ece3`). The guard's only blockers were `conductor/tech-stack.md` and `conductor/workflow.md`, both explicitly listed in this phase's Touches for F6 documentation sync; they are accepted as intended doc changes, not state edits.

Primary reviewed the F1–F6 diff: `restoreArenaRail` keeps a still-open modal's rail isolated (`keepIsolated` override for Cup return-to-bracket), Spar uses the shared helper, Cup probe checks `.cup-overlay.cup-battling`, the stale scene-sync comment is corrected, Move Lab applies the selector's initial mode on mount, and the v27/Cup docs are synchronized.

Independent verification on `32c18fce`:
- `bun run verify`: typecheck 2,094 files across 6 projects; 5,912 pass, 2 skip, 0 fail across 538 files; Biome 0 errors (25 pre-existing warnings); determinism gate OK.
- `bun run build`: `@apex/client` production build succeeded (507 modules; chunk-size warning only).
- `bun scripts/ui-regression/spectator-evidence.ts`: desktop and phone pass; Settings cycle/reload, Spar + Cup mid-bout `arenaSettings`/`cupArenaSettings`, WebGL true, consoleErrors 0, failedRequests 0.
- `bun run test:ui:pr`: 12/12 cells pass, a11y 1,038 pairs.

All six review findings are resolved; Phase R1 accepted.
