# Responsive UI Regression Coverage

## Overview

Build a committed, reusable browser regression harness for Apex League's highest-risk
responsive interactions. The harness will exercise the production client build at desktop,
phone portrait, and phone landscape sizes, assert interaction/geometry contracts, and run as
a separate CI job.

This is test-infrastructure work. It must not change application behavior, simulation, save
format, dependencies, or visual design.

## Problem / Motivation

Recent UI tracks repeatedly needed track-local Playwright scripts to verify modal focus, spar
setup, ranch panel exclusivity, responsive layout, and hit targets. Those scripts caught real
regressions, but most were gitignored scratch files and each track rebuilt a similar harness.

The result is repeated setup, inconsistent coverage, and no durable regression guard for the
flows most likely to break on mobile. RM-20 converts that evidence into a small, deterministic
test surface that can run locally and in CI.

## Goals

1. Provide one documented local command for responsive UI regression checks.
2. Cover starter/ranch, ranch panel accordion, modal focus, and spar-to-arena flows.
3. Prove hit targets, focus behavior, overflow, viewport bounds, panel exclusivity, and clean
   console/network behavior at all supported reference viewports.
4. Reuse the existing smoke-harness and production static-server foundations.
5. Run browser checks in a separate CI job without regressing the existing Verify job.
6. Produce actionable reports and screenshots when checks fail, without brittle pixel baselines.

## Scope

### In scope

- Extend or share utilities from `scripts/smoke/` where that reduces duplication.
- Add a committed UI-regression entry point, scenario driver, page probes, and report handling
  under `scripts/`.
- Add unit tests for harness logic and workflow contracts.
- Add a root package command such as `bun run test:ui`.
- Add a separate UI-regression job to `.github/workflows/ci.yml`.
- Exercise the production `apps/client/dist` build through a local static server.
- Run fresh browser contexts for scenario isolation.
- Cover desktop mouse/keyboard and phone touch/coarse-pointer behavior.
- Capture console messages and local request failures.
- Write JSON/text reports and screenshots on failure.
- Update Conductor verification/architecture documentation with the new command and CI layer.

### Out of scope

- Any application source, CSS, simulation, balance, save, server, dependency, or lockfile change.
- Pixel-diff/image-baseline testing.
- Tracked save fixtures.
- Cloud/Browser-profile tests or external network dependence.
- Full battle-result coverage, cup/legacy completion coverage, or exhaustive species/stage
  rendering.
- Browser test-runner adoption (for example `@playwright/test`) or new visual-test dependencies.

## Requirements

### Functional requirements

| ID | Requirement |
| --- | --- |
| FR-1 | Provide one local UI-regression command that builds the client production bundle, starts a local static server on an available port, runs the scenarios, prints a concise summary, writes a machine-readable report, and exits nonzero on any failure. |
| FR-2 | Use the existing Playwright CLI approach and `@playwright/cli@0.1.22`; do not add a second browser framework or package dependency. |
| FR-3 | Use a fresh browser context for each scenario/viewport run and clear any persistent state between runs. |
| FR-4 | Cover a fresh starter-to-ranch flow using the real visible draft picker and ranch controls. |
| FR-5 | Advance and hatch through in-game UI controls to reach a content-rich ranch state, then rerun the ranch interaction checks without a tracked save fixture. |
| FR-6 | Cover ranch panel behavior in phone portrait and short landscape: creature, More, and Actions each open alone; every opening order closes the conflicting panel; no open panel occludes another interactive; closing Actions clears its picker state. |
| FR-7 | Cover modal keyboard/focus behavior: opening moves focus into the modal, Escape/scrim close returns focus to the invoking control, the background is inert while open, and no focused control remains hidden after a responsive close. |
| FR-8 | Cover spar setup through Start and arena entry, including tactic/rule state, visible footer, modal close contract before launch, arena HUD presence, and return to the ranch without horizontal overflow. |
| FR-9 | Run every core flow at `1440x900`, `393x852`, and `852x393`; phone runs must use touch/coarse-pointer semantics rather than relying on hover. |
| FR-10 | Assert viewport width equality, absence of horizontal page scroll, visible/hit-testable key controls, panel bounds, panel exclusivity, and no offscreen required action in the exercised states. |
| FR-11 | Assert visible desktop toggle controls retain focus after close, while controls hidden by responsive CSS cannot trap focus. |
| FR-12 | Fail on application console errors/warnings and failed local asset requests. Only narrowly identified browser/WebGL noise may be allowlisted; application warnings must remain failures. |
| FR-13 | On failure, write a per-scenario result and screenshot showing the failing viewport/state, and print enough context to reproduce it. |
| FR-14 | Add a separate `UI regression` CI job that builds and serves the production client, runs the harness, and uploads failure reports/screenshots. The job must exist on every PR and must not rely on workflow-level `paths-ignore`. |
| FR-15 | The separate CI job may use an internal scope decision to skip heavy browser work for documentation-only changes while remaining a present, successful check. |
| FR-16 | Keep the existing required Verify job and its scope/check behavior intact. |

### Non-functional requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Checks are deterministic: wait on observable application/DOM conditions rather than fixed sleeps, and avoid clock- or random-species-specific assertions. |
| NFR-2 | Scenario order and viewport order are explicit and stable; failures do not prevent later independent scenarios from producing useful reports unless the server/browser cannot start. |
| NFR-3 | The harness makes no external network requests and serves the local production build without SPA fallback so missing assets remain real failures. |
| NFR-4 | The full three-viewport suite should complete within ten minutes on the GitHub Actions runner. |
| NFR-5 | Reports and scripts remain small and readable; avoid a large generic framework or speculative configuration surface. |
| NFR-6 | The harness does not weaken accessibility behavior to accommodate automation. |
| NFR-7 | Failure artifacts use bounded names and paths and do not include browser profile data, tokens, or user saves. |

## Acceptance criteria

| ID | Criterion |
| --- | --- |
| AC-1 | `bun run test:ui` builds the production client, serves it locally, runs the committed scenarios, and exits 0 on a clean checkout with no application source changes. |
| AC-2 | The fresh starter flow reaches the ranch and performs a valid care action at all three reference viewports. |
| AC-3 | The in-game mature-ranch flow reaches a hatched/content-rich state and reruns the ranch checks at both phone orientations without loading a save fixture. |
| AC-4 | Every creature/More/Actions opening-order case passes with one mobile panel open and all required controls receiving intended pointer hits. |
| AC-5 | Modal open/close, Escape, scrim, focus return, and responsive hidden-focus cases pass at all three viewports. |
| AC-6 | Spar selection/Start/arena-entry flow passes at all three viewports with no horizontal overflow and a clean console. |
| AC-7 | Touch-emulated phone runs do not depend on `:hover` for state/reason visibility or hit success. |
| AC-8 | A deliberately failed scenario produces a nonzero exit, a JSON failure result, and a screenshot of the failing state. |
| AC-9 | CI creates a distinct UI-regression job on PRs, runs it for code changes, skips heavy work only for documentation-only scope, and uploads failure artifacts. |
| AC-10 | Existing `bun run verify && bun run build`, workflow tests, and the existing Verify CI job remain green. |
| AC-11 | Final diff contains no changes under `apps/`, `packages/`, lockfiles, or save/simulation data. |
| AC-12 | Committed verification evidence records exact local commands/results, viewport/scenario matrix, CI job result, and failure-artifact proof. |

## Edge cases

- Browser CLI missing or incompatible: fail immediately with the required package/version in the
  message; do not silently skip.
- Port collision: bind an available ephemeral port rather than requiring a fixed port.
- Missing production asset or SPA-route fallback: treat the 404 as a failure.
- Day-advance/gift flow cannot mature the ranch through available in-game controls: report a
  clear scenario blocker rather than injecting a save fixture.
- Touch device has no hover: state and rejection copy must remain visible and actionable.
- Opening a conflicting panel while focus is inside the panel being closed: focus moves to a
  visible surviving control or the invoking toggle.
- Desktop-to-phone resize while a surface control is focused: a CSS-hidden control cannot retain
  focus.
- More/Actions requested together: mobile state converges to exactly one open panel.
- WebGL/browser noise: only the exact known harmless messages are filtered; any new warning is
  surfaced.
- Multiple scenarios fail: report and screenshots identify each scenario/viewport independently.

## Dependencies

- RM-13 `20261127-hud-pointer-modal-input` — complete, PR #101 merged.
- RM-14 `20261127-arena-readability-pass` — complete, PR #102 merged.
- RM-15 `20261128-spar-setup-flow` — complete, PR #103 merged.
- RM-16 `20261128-ranch-hierarchy` — complete, PR #104 merged.
- Existing `scripts/smoke/` CLI/probe/static-server infrastructure.
- Existing CI browser installation pattern and `@playwright/cli@0.1.22` pin.

## Assumptions

- Existing application roles, labels, and classes provide stable browser targets; this track may
  not add application selectors.
- The fresh and mature ranch scenarios can be reached locally without cloud services.
- Headless Chromium supports the required WebGL/rendering path on local and CI environments.
- CI artifact upload is available for the separate browser job.
- Geometry and interaction checks are the initial visual strategy; pixel baselines are not needed.

## References

- `conductor/roadmap.md` RM-20.
- `scripts/smoke/{smoke.ts,probe.js,serve.ts,smoke.test.ts}`.
- `.github/workflows/{ci.yml,deploy.yml}`.
- `scripts/deploy/workflow.test.ts`.
- `conductor/product-guidelines.md` mobile viewport and interaction bar.
- Archived verification from dependency tracks RM-13 through RM-16.
