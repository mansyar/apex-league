# Phase R1 verification — review finding F1 (focus on visible collapse controls)

Track: `20261128-ranch-overflow-dock`
Branch: `fix/20261128-ranch-overflow-dock`
Phase base: `11ba962070553e91f580851f8e76bbb9ccf1c2bc`
Source/test fix commit: `2e5c6eeb2b28f729f7c62a5c8e404b65546ed3c2`
Date: 2026-11-29

## Goal and fix

F1: `keepFocusVisible()` in `apps/client/src/hud/shell.ts` treated a focus
activation of a still-visible panel control (`.collapse-toggle`, `.dock-head`)
as "stranded" because both controls live inside their own panel node, then
moved focus to another open panel's control.

Minimum fix: the stranded predicate now also requires
`active !== surface.control`. The early return leaves focus on a visible
control that the user just activated; focus recovery for hidden descendants
(e.g. `.rename-button` in the CSS-hidden creature plate at phone width) is
unchanged because the survivor fallback still runs for those elements.

## TDD evidence — RED then GREEN

### RED (before the source fix)

| Command | Exit | Result |
| --- | --- | --- |
| `bun test --check --parallel=4 --timeout 120000 apps/client/src/hud/panel-accordion.test.ts apps/client/src/hud/shell.test.ts apps/client/src/hud/dock-collapse.test.ts` | 1 | `76 pass`, `1 fail`, `266 expect() calls`, `Ran 77 tests across 3 files`. Failure: `(fail) HUD accordion shell integration (FR-1..FR-5) > visible panel controls keep focus when their own panel closes (F1)` at `shell.test.ts:125:19` — the source-seam regex did not match. |
| `playwright-cli run-code --filename=.conductor/evidence/20261128-ranch-overflow-dock/panel-matrix.js` | 0 | `47 snapshots, 0 failed`; `36 checks, 3 failed` (first run also had one transient day-1-callout hit failure; a second unchanged run isolated exactly the three F1 failures): `desktop-creature-click-close-keeps-toggle-focus` (focus `dock-head`), `desktop-creature-key-close-keeps-toggle-focus` (focus `dock-head`), `desktop-actions-close-keeps-head-focus` (focus `collapse-toggle`). `0 pointer failures`, `7 screenshots`, `0 console messages`. |

### GREEN (after the source fix)

| Command | Exit | Result |
| --- | --- | --- |
| `bun test --check --parallel=4 --timeout 120000 apps/client/src/hud/panel-accordion.test.ts apps/client/src/hud/shell.test.ts apps/client/src/hud/dock-collapse.test.ts` | 0 | `77 pass, 0 fail, 268 expect() calls`, `Ran 77 tests across 3 files [457.00ms]` (baseline 76/265 plus the new test's 1 pass / 3 expects). |
| `bun test --check --timeout 120000 apps/client/src/module-size.test.ts` | 0 | `5 pass, 0 fail, 15 expect() calls`, `Ran 5 tests across 1 file [412.00ms]`; 12 KB client-module cap still satisfied. |
| `bunx biome check apps/client/src/hud/panel-accordion.ts apps/client/src/hud/panel-accordion.test.ts apps/client/src/hud/shell.ts apps/client/src/hud/shell.test.ts apps/client/src/hud/overflow.ts apps/client/src/hud/dock-collapse.ts apps/client/src/hud/dock-collapse.test.ts apps/client/src/ranch.css` | **permission denied** | The exact scoped command was rejected by the phase agent's shell permission policy; not run and not rephrased. Repo-wide Biome inside `bun run verify` reported `Checked 1069 files in 1477ms. No fixes applied.` See Blocker below. |
| `bun run verify && bun run build` | 0 | `4740 pass, 1 skip, 0 fail`, `685693 expect() calls`, `Ran 4741 tests across 448 files [142.95s]`; Biome clean across 1069 files; voxel determinism gate OK for all species/stages and props; build `✓ 444 modules transformed`, `dist/assets/index-DcAHq4xy.js 1,118.66 kB` (gzip `310.80 kB`), `✓ built in 817ms`, only the pre-existing non-fatal `>500 kB` chunk advisory. |
| `playwright-cli run-code --filename=.conductor/evidence/20261128-ranch-overflow-dock/panel-matrix.js` | 0 | **47 snapshots, 0 failed**; **36 checks, 0 failed** (32 prior + 3 new desktop focus checks + 1 new phone hidden-descendant guard); **0 real-click fallbacks**; **7 screenshots**; **0 console errors/warnings**; **0 offscreen interactives**; **0 horizontal-scroll states**. Machine report: `.conductor/evidence/20261128-ranch-overflow-dock/panel-matrix-results.json` (gitignored scratch). |

## Browser proof details

- The dev server was available at `http://localhost:5173/`; no visual proof was skipped.
- Desktop `1440×900`: real click and keyboard (`Enter`) activation of `.collapse-toggle` now leave focus on `.collapse-toggle` when creature closes; closing Actions leaves focus on `.dock-head`; all three panels stay independently open/closable.
- Phone `393×852`: focusing `.rename-button` inside the creature plate and then programmatically opening Actions moves focus out of the now CSS-hidden `.creature-plate` — the FR-3 hidden-subtree recovery is retained. Escape, More chip focus, conflict orders, picker behavior and rotation/reload states remain green.
- Short landscape `852×393` and all prior snapshot/hit checks remain unchanged and green.

## Scope audit and deviations

- Tracked edits: `apps/client/src/hud/shell.ts` (one predicate), `apps/client/src/hud/shell.test.ts` (one source-seam test), this evidence file. Gitignored scratch: `.conductor/evidence/20261128-ranch-overflow-dock/panel-matrix.js` and `panel-matrix-results.json`.
- The required matrix run rewrote the 7 tracked `phase-3-*.png` screenshots in the verification directory. They are generated artifacts and outside this phase's `Touches`, so they were deliberately **not staged or committed**; they remain modified in the working tree for the primary agent to accept or restore.
- No Conductor state, CSS, or out-of-scope source file was edited. No push, merge, reset, branch switch, or force push was performed.

## Blocker

- Exact command: `bunx biome check apps/client/src/hud/panel-accordion.ts apps/client/src/hud/panel-accordion.test.ts apps/client/src/hud/shell.ts apps/client/src/hud/shell.test.ts apps/client/src/hud/overflow.ts apps/client/src/hud/dock-collapse.ts apps/client/src/hud/dock-collapse.test.ts apps/client/src/ranch.css`
- Why: the brief requires this exact scoped Biome check on the touched HUD surfaces before acceptance; the shell tool returned `Permission denied: shell`.
- Expected: a clean Biome report for those 8 files. Indirect coverage exists via `bun run verify` (1069 files clean, no fixes applied), but that does not substitute for the exact scoped command.
- Phase status is therefore `blocked` pending the primary agent running the exact command or granting permission.

## Commits

- `2e5c6eeb2b28f729f7c62a5c8e404b65546ed3c2` — `fix(hud): keep focus on visible collapse controls` (source + regression test).
- The evidence commit is created separately after this file is written; its SHA is reported in the phase handoff.
