# Review: Add battle readability telemetry: projected floating damage/effectiveness numbers, move cut-in banners, and poise/stamina bars

- **Track:** `20261230-battle-readability-telemetry`
- **Type:** `feature`
- **Branch:** `feat/20261230-battle-readability-telemetry`
- **Range:** `fb36d69719ec32467495fe6072e266be986bcfa9..da278c56`
- **Date:** `2026-12-30`
- **Verdict:** `PASS WITH FINDINGS`

## Summary

Core architecture across the companion `WeakMap` sim sidecar, client 3D-to-2D
projection / popup / cut-in overlay, HUD poise/stamina micro-bars, and mobile
range chip is clean, well-factored, and verified (`bun run verify`, `bun run build`,
and `bun run test:ui:smoke` all passed). Four Medium defects were found in CSS
stacking context (`F1`), reduced-motion cascade interaction with
`ui/kit-meters.css` (`F2`), legacy fallback `actorKey` attribution (`F3`), and
Cup mirror-match key mapping (`F4`). Under `review.strict: true`, all four
Medium findings must be fixed before opening the PR.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| typecheck | `bun run check` | pass | Reused from `verification/integrated.md` (`0116f5e3`, 0 errors in 2,263 files). |
| unit + fuzz | `bun test --parallel --timeout 120000` | pass | Reused from `verification/integrated.md` (`0116f5e3`, 6,361 pass, 2 skip, 0 fail). |
| lint | `biome check` | pass | Reused from `verification/integrated.md` (`0116f5e3`, 1,450 files, 0 errors). |
| determinism | `bun run gate:determinism` | pass | Reused from `verification/integrated.md` (`0116f5e3`). |
| build | `bun run build` | pass | Reused from `verification/integrated.md` (`0116f5e3`, 527 modules). |
| visual | `bun run test:ui:smoke` | pass | `verification/integrated.md` (3/3 pass, 159 a11y contrast pairs). |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1, P1.T2 | `packages/sim/src/battle/continuous/fight-telemetry.test.ts` | covered |
| FR-2 | P1.T1, P1.T2 | `packages/sim/src/battle/continuous/fight-telemetry.test.ts` | covered |
| FR-3 | P2.T1 | `apps/client/src/battle-telemetry.test.ts` | covered |
| FR-4 | P2.T1, P2.T2, P3.T2 | `apps/client/src/battle-telemetry.test.ts`, `battleHud.test.ts` | partial (F1, F2, F3, F4) |
| FR-5 | P2.T1, P2.T2, P3.T2 | `apps/client/src/battle-telemetry.test.ts`, `battleHud.test.ts` | partial (F2, F4) |
| FR-6 | P3.T1, P3.T2 | `apps/client/src/battleHud.test.ts` | covered |
| FR-7 | P3.T1 | `apps/client/src/battleHud.test.ts`, `spar-bout__phone-portrait.png` | covered |
| NFR-1 | P1.T2, P1.T3 | `fight-telemetry.test.ts`, `gate:determinism` | covered |
| NFR-2 | P3.T2, P3.T3 | `apps/client/src/battle-timing.test.ts` | covered |
| NFR-3 | P1–P3 | `module-size.test.ts`, `css-size.test.ts` | covered |
| NFR-4 | P2.T2, P3.T1 | `battle-telemetry.test.ts`, `battleHud.test.ts` | partial (F2) |
| AC-1 | P1.T3 | `fight-telemetry.test.ts` | covered |
| AC-2 | P1.T3 | `fight-telemetry.test.ts` | covered |
| AC-3 | P2.T3 | `battle-telemetry.test.ts` | covered |
| AC-4 | P2.T3 | `battle-telemetry.test.ts` | covered |
| AC-5 | P2.T3 | `battle-telemetry.test.ts` | covered |
| AC-6 | P3.T3 | `battleHud.test.ts` | covered |
| AC-7 | P3.T3 | `battleHud.test.ts`, `battle-telemetry.test.ts` | covered |
| AC-8 | P3.T3 | `verification/integrated.md` | covered |

## Findings

### Critical

- none

### High

- none

### Medium

- **F1 — Stacking context bug: `.battle-telemetry-layer` paints above `.battle-stamp`, `.battle-hud-top`, and `.battle-hud-lower`**
  - **File:** `apps/client/src/battle-telemetry.css:10`, `apps/client/src/battle-hud.css:55,448,520`
  - **What:** `.battle-telemetry-layer` sets `z-index: var(--z-battle)` (`1`) while `.battle-stamp`, `.battle-hud-top`, and `.battle-hud-lower` stay `z-index: auto`. CSS stacking order forces popups/cut-ins above all three regardless of DOM order.
  - **Why:** Lingering popups/cut-ins render on top of the KO verdict stamp and can obscure HP/poise/stamina bars.
  - **Fix:** Set `z-index: 0;` on `.battle-telemetry-layer` and `z-index: var(--z-battle);` (with `position: relative;` on `.battle-hud-top` and `.battle-hud-lower`) on `.battle-hud-top`, `.battle-hud-lower`, and `.battle-stamp`.
  - **Requirement:** FR-4, FR-5
  - **Test gap:** Assert CSS stacking `z-index` values in `battle-telemetry.test.ts` / `battleHud.test.ts`.

- **F2 — Global `animation: none !important` in `ui/kit-meters.css` kills `bt-static-fade` under both OS and in-app reduced motion**
  - **File:** `apps/client/src/battle-telemetry.css:224-233`, `apps/client/src/ui/kit-meters.css:253-270`
  - **What:** `kit-meters.css` forces `animation: none !important` on `*` under `body.is-reduced` and `@media (prefers-reduced-motion: reduce)`, overriding `bt-static-fade`; `battle-telemetry.css` also omits `body.is-reduced`.
  - **Why:** Reduced-motion popups/cut-ins jump instantly at `opacity: 1` and vanish abruptly instead of gently fading in place.
  - **Fix:** Exclude `:not(.bt-popup):not(.bt-cutin)` from `animation: none !important` in `ui/kit-meters.css` and add `body.is-reduced .bt-popup, body.is-reduced .bt-cutin` static-fade rules in `battle-telemetry.css`.
  - **Requirement:** FR-4, FR-5, NFR-4
  - **Test gap:** Assert `kit-meters.css` excludes `.bt-popup`/`.bt-cutin` and `battle-telemetry.css` covers `body.is-reduced`.

- **F3 — Legacy fallback popup side attribution compares `step.actor` (name) against `lastFight.owned.key` (side key)**
  - **File:** `apps/client/src/battle-session.ts:251`
  - **What:** Fallback branch uses `step.actor === lastFight.owned.key ? 1 : 0` instead of checking `step.actorKey` first.
  - **Why:** When `id !== name`, popups misattribute to side `0` (owned).
  - **Fix:** Change to `(step.actorKey ?? step.actor) === lastFight.owned.key ? 1 : 0`.
  - **Requirement:** FR-4
  - **Test gap:** Add unit test for legacy no-telemetry `onStep` fallback with `actorKey !== actor`.

- **F4 — `hudSideFor` collapses both fighters to HUD side `0` in Cup mirror matches**
  - **File:** `apps/client/src/battle-session.ts:212-222`
  - **What:** When `owned.key === rival.key` (same-name Cup mirror), `resolveContinuous` disambiguates keys to `[name, name#1]`, so both equality checks fail and the fallback maps both `side = 0` and `side = 1` to `0`.
  - **Why:** Both fighters' popups and cut-in banners render on the left plate.
  - **Fix:** Guard `if (lastFight.owned.key === lastFight.rival.key) return side` in `hudSideFor`.
  - **Requirement:** FR-4, FR-5
  - **Test gap:** Add unit test for colliding mirror-match keys (`[name, name#1]`).

### Low

- **F5 — Unused `ariaLabel` field in `formatPopup`** (`apps/client/src/battle-telemetry-parts.ts:132,188`). Left as formatter-only metadata for future non-hidden consumers.
- **F6 — Fixed world anchor heights (`y: 0.9` / `y: 1.35`) float high above shorter species** (`apps/client/src/battle-session.ts:288,313`). Out-of-scope polish follow-up.
- **F7 — Missing unit tests for `session.replay()` telemetry reset and legacy `onStep` fallback** (`apps/client/src/battleHud.test.ts`). Will be added alongside F3/F4 fixes.
- **F8 — Micro-bars omit `role="progressbar"`** (`apps/client/src/battleHud.ts:229-250`). Matches existing `.battle-hp-bar` convention; `"BROKEN"` tag remains visible text.

## Overrides

- none

## Plan compliance

All 3 phases are `verified` with checkpoints (`0c536c06`, `6614c59f`, `0116f5e3`) and evidence files (`phase-1.md`, `phase-2.md`, `phase-3.md`, `integrated.md`). Accepted deviations are documented accurately. Zero edits to `stream.ts`, `battle-timing.test.ts`, `staging.ts`, `dense-playback.ts`, `dense-runner.ts`, `battleUI.ts`, or `apps/client/src/audio/**`.

## Out of scope

- Pre-existing giant overlapping Ember Drake artifact visible in `.conductor/evidence/20261130-responsive-ui-regression/spar-bout__phone-portrait.png` (unrelated to this diff; none of our files touch fighter scale, `MM_TO_WORLD`, `staging.ts`, or `setRanchCreatureVisible`).
- `packages/sim/src/live/fight.ts` does not attach `FightTelemetry` (Live PvP falls back cleanly with hidden micro-bars).

## Debt

- none (`F1`–`F4` + `F7` fixed in Phase R1; `F5`, `F6`, `F8` noted as low/non-blocking nits).

## Doc sync

`pending`

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS WITH FINDINGS | 0 | 0 | 4 | 4 | 0 |
