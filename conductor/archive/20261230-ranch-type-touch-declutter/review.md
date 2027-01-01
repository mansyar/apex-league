# Review: Enforce 11px+ typography, 44px mobile touch targets, and declutter ranch Compass Ribbon and button-state copy

- **Track:** `20261230-ranch-type-touch-declutter`
- **Type:** `refactor`
- **Branch:** `t3/implement-20261230-ranch-type-touch`
- **Range:** `fb36d69719ec32467495fe6072e266be986bcfa9..96c9f91c`
- **Date:** `2026-12-30T12:04:00Z`
- **Verdict:** `PASS WITH FINDINGS`

## Summary

The core implementation is clean, stays comfortably within all 16 KB module/CSS caps, removes all sub-11px rules across the 17 in-scope stylesheets, and cleanly declutters the Compass Ribbon into compact pills, whisper-on-blocked-tap feedback, and styled `.advance-summary-chip` segments with frozen DOM order and sole gold `Advance Day` CTA preserved. However, Round 1 returns `BLOCK` because removing `.kit-button-state` and switching blocked buttons to `aria-disabled="true"` breaks the required CI check `UI regression (browser matrix)` in `scripts/ui-regression/{actions,action-daily,probe}.ts` (**F1**, High). Two Medium findings (**F2** blocked hover/active style bleed, **F3** portrait popover `max-height` clearance) and **F5** (multi-line/token font-floor guard) will also be resolved in Phase R1.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| typecheck | `bun run check` (`bun check --no-script`) | pass | Reused from `integrated.md` (`170814fc`): 0 errors in 2,253 files across 6 projects |
| test | `bun test --parallel --timeout 120000` | pass | Reused from `integrated.md` (`170814fc`): `6336 pass, 2 skip, 0 fail` (`1009384 expect() calls`) |
| lint + format | `biome check` | pass | Reused from `integrated.md` (`170814fc`): checked 1,445 files, 0 errors |
| determinism | `bun run gate:determinism` | pass | Reused from `integrated.md` (`170814fc`): byte-identical across all creature GLBs and 5 props |
| build | `bun run build` | pass | Reused from `integrated.md` (`170814fc`): 523 modules built |
| visual | Playwright (`test:ui:pr` subset) | pass | `starter-ranch` passed on `desktop`, `phone-portrait`, `phone-landscape` + `ranch-accordion/desktop` (screenshots in `.conductor/evidence/20261130-responsive-ui-regression/`) |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1, P1.T2 | `apps/client/src/typography-floor.test.ts` | covered |
| FR-2 | P1.T1 | `apps/client/src/typography-floor.test.ts` | covered |
| FR-3 | P1.T1 | `apps/client/src/typography-floor.test.ts` | partial (F3) |
| FR-4 | P2.T1 | `apps/client/src/hud/dock.test.ts`, `apps/client/src/hud/shell.test.ts` | covered |
| FR-5 | P2.T2 | `apps/client/src/hud/dock.test.ts`, `apps/client/src/hud/shell.test.ts` | partial (F1, F2) |
| FR-6 | P2.T2 | `apps/client/src/app/hud-screen.test.ts`, `apps/client/src/hud/shell.test.ts` | covered |
| FR-7 | P2.T1 | `apps/client/src/hud/shell.test.ts` | covered |
| NFR-1 | P1, P2 | `apps/client/src/css-size.test.ts`, `apps/client/src/module-size.test.ts` | covered |
| NFR-2 | P1, P2 | Pending visual Playwright check + F3 | partial (F3) |
| NFR-3 | P2 | `apps/client/src/hud/dock.test.ts`, `apps/client/src/hud/shell.test.ts` | covered |
| AC-1 | P1.T3 | `apps/client/src/typography-floor.test.ts` | covered |
| AC-2 | P1.T3 | `apps/client/src/typography-floor.test.ts` | covered |
| AC-3 | P1.T3 | `apps/client/src/typography-floor.test.ts` | partial (F3) |
| AC-4 | P2.T3 | `apps/client/src/hud/dock.test.ts`, `apps/client/src/hud/shell.test.ts` | covered |
| AC-5 | P2.T3 | `apps/client/src/hud/dock.test.ts`, `apps/client/src/hud/shell.test.ts` | covered (F4 note) |
| AC-6 | P2.T3 | `apps/client/src/app/hud-screen.test.ts`, `apps/client/src/hud/shell.test.ts` | covered |
| AC-7 | P2.T3 | `apps/client/src/hud/shell.test.ts` | covered |
| AC-8 | P2.T3 | `bun run verify && bun run build` (`phase-2.md`) | covered |

## Findings

### Critical

- none

### High

- **F1 — Required CI browser matrix fails on removed `.kit-button-state` and `aria-disabled` switch**
  - **File:** `scripts/ui-regression/actions.ts:51`, `scripts/ui-regression/action-daily.ts:206`, `scripts/ui-regression/probe.ts:83-91`
  - **What:** All three existing harness files still query `.kit-button-state` inside `.compass-ribbon .care-btn`, which `dock.ts` no longer renders. `probe.ts:91` also reads only `button.disabled`, which is now always `false` because `update.ts` uses `aria-disabled="true"`.
  - **Why:** `actions.ts:51` and `action-daily.ts:206` will time out waiting for `.kit-button-state`, and `probe.ts` returns `state: ""` / `ready: false` for every care button, failing the required branch-protection check `UI regression (browser matrix)` (`.github/workflows/ci.yml`).
  - **Fix:** Make the minimal compatibility update (without matrix expansion reserved for `RM-50`): treat `disabled = button.disabled || button.getAttribute("aria-disabled") === "true"`, derive `ready` from `!disabled`, and read `state` from `button.dataset.reason ?? button.getAttribute("aria-label") ?? ""` (with matching locator checks in `actions.ts` and `action-daily.ts`).
  - **Requirement:** FR-5, AC-5; `conductor/workflow.md` pass criteria.
  - **Test gap:** `bun test` does not run the Playwright browser matrix; verify via `bun run test:ui:pr` (or `UI_SCENARIO=starter-ranch bun run test:ui:pr`).

### Medium

- **F2 — Base `.kit-button:hover:not(:disabled)` and `:active:not(:disabled)` bleed onto `aria-disabled` care/train buttons**
  - **File:** `apps/client/src/ui/kit-controls.css:44-52`, `apps/client/src/ranch.css:202-207,280-285`
  - **What:** `ui/kit-controls.css` loads before `ranch.css` with specificity `(0,3,0)` for `.kit-button:hover:not(:disabled)` and `.kit-button:active:not(:disabled)`, beating resting `.compass-ribbon .care-btn` and `.compass-ribbon .ribbon-train` `(0,2,0)`.
  - **Why:** Blocked care/train buttons keep `disabled = false` with `aria-disabled="true"` + `.is-disabled`, so hovering/tapping them still triggers translate, gold border, and press scale like live controls.
  - **Fix:** Add `:not(.is-disabled):not([aria-disabled="true"])` to `.kit-button:hover` and `.kit-button:active` in `apps/client/src/ui/kit-controls.css`.
  - **Requirement:** FR-5, NFR-3.
  - **Test gap:** Guard the excluded selectors in unit tests and confirm visually.

- **F3 — Phone portrait popover `max-height: calc(100dvh - 300px - var(--kit-safe-top))` can overlap `.hud-rail` and top bar**
  - **File:** `apps/client/src/ranch.css:593,604`
  - **What:** With raised 44px controls, 11px labels, `1 AP` pill, and static `.advance-summary`, the portrait ribbon sits ~205–230px tall, so `max-height: calc(100dvh - 300px - var(--kit-safe-top))` lets open popovers reach ~44–69px from the top edge and overlap `.hud-rail` (`top: 84px`, bottom `~134px`).
  - **Why:** Risks overlapping top-bar chrome on `393×852` and `375×667` phones.
  - **Fix:** Raise the subtracted clearance (including `var(--kit-safe-bottom)`) to safe top-bar clearance (e.g., `calc(100dvh - 380px - var(--kit-safe-top) - var(--kit-safe-bottom))` or measured bound from Playwright), and update `apps/client/src/typography-floor.test.ts` bound in lockstep.
  - **Requirement:** FR-3, NFR-2, AC-3.
  - **Test gap:** Visual Playwright verification of open `.pet-folio` and `.train-picker` at portrait and short landscape.

### Low

- **F4 — `shell.ts` blocked-tap wiring is asserted via source regexes**
  - **File:** `apps/client/src/hud/dock.test.ts:295-375`, `apps/client/src/hud/shell.test.ts:62-63`
  - **What:** `guardBlockedTap` is tested directly, while `shell.ts` call sites are checked with `toContain("guardBlockedTap(")`.
  - **Why:** Low regression risk today; refactor could bypass the guard silently.
  - **Fix:** Optional — cover in `RM-50` Playwright assertions.
  - **Requirement:** AC-5.
  - **Test gap:** End-to-end blocked tap through `createHudShell`.

- **F5 — `typography-floor.test.ts` misses multi-line `font-size` and CSS custom property sizes**
  - **File:** `apps/client/src/typography-floor.test.ts:58-77`
  - **What:** `findFontViolations` scans per line and ignores `var(--kit-step--2)` (floor `10px`).
  - **Why:** Zero violations today, but a wrapped declaration or `var(--kit-step--2)` could bypass the guard later.
  - **Fix:** Match against the full comment-stripped CSS string (computing line numbers from newline count) and flag `var(--kit-step--2)` if its floor stays `< 11px`.
  - **Requirement:** AC-1.
  - **Test gap:** Negative control for multi-line `font-size`.

- **F6 — Singular/plural grammar in `"${state.actionPoints} AP resets"`**
  - **File:** `apps/client/src/app/hud-screen.ts:84`
  - **What:** Reads `"1 AP resets"` / `"3 AP resets"` ambiguously.
  - **Why:** Minor copy polish.
  - **Fix:** Optional follow-up copy revision.
  - **Requirement:** FR-6.
  - **Test gap:** none.

- **F7 — Short-landscape `.advance-summary` relies on single-line height fitting inside `34px`**
  - **File:** `apps/client/src/ranch-responsive.css:477-497`
  - **What:** `.advance-summary` sits `top: calc(100% + 4px)` beneath `.compass-wrap` (`bottom: calc(34px + var(--kit-safe-bottom))`).
  - **Why:** Wrapping onto two lines on narrower landscape viewports could clip below the viewport edge.
  - **Fix:** Confirm during Playwright visual pass and keep single-line or increase clearance if needed.
  - **Requirement:** FR-6, NFR-2.
  - **Test gap:** Short-landscape visual check.

- **F8 — Tablet `.compass-wrap` still overrode `bottom: 22px`, risking `.advance-summary` clip (Resolved `96c9f91c`)**
  - **File:** `apps/client/src/ranch-responsive.css:28`
  - **What:** Tablet media query (`768px..1023.98px`) overrode desktop `bottom: 40px` back to `22px`.
  - **Why:** Clipped the bottom ~11px of `.advance-summary` on tablet viewports.
  - **Fix:** Removed the `bottom: 22px` override so tablet inherits `bottom: 40px` from `ranch.css`. Verified in `96c9f91c`.
  - **Requirement:** FR-6, NFR-2.
  - **Test gap:** none.

## Overrides

- none

## Plan compliance

- Phase 1 (`298c4b6a`): `P1.T1`–`P1.T3` complete with evidence (`verification/phase-1.md`).
- Phase 2 (`170814fc`): `P2.T1`–`P2.T3` complete with evidence (`verification/phase-2.md`); `apps/client/src/app/hud-screen.test.ts` deviation accepted.
- Integrated verification (`verification/integrated.md`): static, unit, determinism, and build layers passed via freshness reuse at `170814fc`.

## Out of scope

- Remaining sub-11px declarations outside the 17 spec-listed stylesheets: `ui/kit.css`, `ui/kit-controls.css`, `ui/kit-fields.css`, `ui/kit-foundation.css`, `ui/kit-meters.css`, `ui/tokens.css` (`--kit-step--2`), `cloud/cloud.css`, and `board/board.css`. Recommend a follow-up roadmap item.
- Pre-existing tooltip edge clipping on `.kit-button[data-reason]:focus-visible::after` in `ui/kit-controls.css`.
- Pre-existing WCAG 2.5.3 detail on `.train-btn`'s visible `.train-kicker` text.
- UI regression matrix expansion remains scoped to `RM-50`.

## Debt

- Low non-blocking notes deferred as follow-ups: **F4** (`shell.ts` blocked-tap wiring regexes — cover in `RM-50`), **F6** (`"1 AP resets"` copy polish), **F7** (short-landscape single-line `.advance-summary` fit — visually clean on `852×393`).

## Doc sync

`none` — no product, tech-stack, save-schema, or guideline contracts changed; the repo already documents the 11px+ floor, 44px touch targets, and Espresso Trailkeeper UI rules.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 1 | BLOCK | 0 | 1 | 2 | 4 | 0 |
| 2 | PASS WITH FINDINGS | 0 | 0 | 0 | 4 (1 new) | 5 (F1, F2, F3, F5, F8) |
