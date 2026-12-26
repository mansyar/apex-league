# Fix stale .hud-stack selector breaking the production Deploy smoke check — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Update the production deploy smoke probe (`scripts/smoke/probe.js`) to detect the current Espresso Trailkeeper ranch HUD selectors (matching `scripts/ui-regression/probe.ts`), replace the stale `.hud-stack` violation copy in `scripts/smoke/smoke.ts` and `scripts/smoke/smoke.test.ts`, and add deterministic regression tests guarding against future HUD selector drift.

## Problem / Motivation

Every production `Deploy` workflow run on `main` since PR #117 (`20261220-espresso-trailkeeper-ui`, 14 consecutive merges through PR #130) uploads to Cloudflare Pages (`https://apex-league.pages.dev` returns `HTTP/1.1 200 OK`) and then fails in the post-deploy smoke step (`bun scripts/smoke/smoke.ts`) with:

`the drafted starter to reach the ranch did not happen within 30s — no HUD element rendered inside .hud-stack`

Because the check fails on every deploy, any real production regression on Pages is masked by a permanently red smoke gate.

## Goals & Success Metrics

- **Goal:** Restore a truthful post-deploy smoke check aligned with the shipped Espresso Trailkeeper ranch HUD without churning `scripts/ui-regression/**`.
- **Metric:** Regression tests in `scripts/smoke/smoke.test.ts` prove `scripts/smoke/probe.js` detects the Espresso HUD (returning `hudStack: true` and deduplicated `hudNodes > 0`), rejects legacy `.hud-stack`-only or incomplete HUDs, and verifies all probe HUD selectors exist in `apps/client/src/`. Post-merge `Deploy` passes its smoke step against `https://apex-league.pages.dev`.

## Scope

### In Scope

- Update `scripts/smoke/probe.js` HUD detection to match `scripts/ui-regression/probe.ts`.
- Replace the stale `.hud-stack` violation message in `scripts/smoke/smoke.ts` and its assertion in `scripts/smoke/smoke.test.ts`.
- Add deterministic regression tests in `scripts/smoke/smoke.test.ts` that evaluate `scripts/smoke/probe.js` directly against minimal mock DOMs and assert the probe's HUD selectors appear in `apps/client/src/`.

### Out of Scope

- Renaming `Probe` fields (`hudStack`, `hudNodes`).
- Modifying `scripts/ui-regression/**`, `apps/client/**` UI/CSS, or `.github/workflows/deploy.yml`.
- Live PvP `duplicate_code` handling, `VITE_ENABLE_LIVE_PVP` flag flip, or production API TLS investigation.

## Bug Details

- **Reproduction steps:**
  1. Run `bun scripts/smoke/smoke.ts` against a current production build (either `https://apex-league.pages.dev` or a local `apps/client/dist` served via `scripts/smoke/serve.ts`) in a fresh browser context with empty localStorage.
  2. Wait for the starter picker to open and press `Enter` to draft the first starter.
  3. Observe `waitFor("the drafted starter to reach the ranch", ...)` time out after 30s.
- **Expected behavior:** The probe detects the rendered Espresso Trailkeeper ranch HUD (`hudStack: true`, `hudNodes > 0`) and the smoke check completes with 0 console errors, 0 app warnings, and 0 failed requests.
- **Actual behavior:** `scripts/smoke/probe.js` queries `.hud-stack`, which was removed in PR #117 (enforced absent by `apps/client/src/ui/kit-tokens.test.ts:187`), so `hudStack` remains `false` and `hudNodes` remains `0` until timeout.
- **Root-cause hypothesis:** `scripts/ui-regression/probe.ts` was updated to the Espresso Trailkeeper selectors (`.hud-identity, .hud-day-meter, .hud-rail, .compass-wrap` and `.compass-ribbon` + `.hud-rail`) during PR #117, while `scripts/smoke/probe.js` (and the diagnostic text in `scripts/smoke/smoke.ts:208` / `scripts/smoke/smoke.test.ts:316`) was missed.
- **Regression test:** Direct evaluation of `scripts/smoke/probe.js` against minimal mock DOM fixtures in `scripts/smoke/smoke.test.ts` (Espresso shell returns `hudStack: true` and unique `hudNodes > 0`; legacy `.hud-stack`-only DOM returns `hudStack: false, hudNodes: 0`), plus a client-source selector check.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Update `scripts/smoke/probe.js` to detect the Espresso Trailkeeper ranch HUD identically to `scripts/ui-regression/probe.ts`: `hudStack` is `Boolean(document.querySelector(".compass-ribbon") && document.querySelector(".hud-rail"))`, and `hudNodes` counts unique visible (`rect.width > 0 && rect.height > 0`) descendant elements across `.hud-identity, .hud-day-meter, .hud-rail, .compass-wrap`. Preserve all existing `Probe` field names and `bootPlate` / `starterOverlay` / `canvas` / `title` logic. | must |
| FR-2 | Update the HUD violation string in `scripts/smoke/smoke.ts` (line 208) so it no longer cites the removed `.hud-stack` selector (naming the Espresso ranch HUD selectors instead), and update the matching assertion in `scripts/smoke/smoke.test.ts` (line 316). | must |
| FR-3 | Add regression tests in `scripts/smoke/smoke.test.ts` that evaluate `scripts/smoke/probe.js` against minimal mock DOMs (Espresso shell passes with deduplicated `hudNodes > 0`; missing `.compass-ribbon` or `.hud-rail` returns `hudStack: false`; legacy `.hud-stack`-only DOM returns `hudStack: false, hudNodes: 0`; overlapping shell roots do not double-count `hudNodes`) and assert every HUD selector in `probe.js` exists in `apps/client/src/`. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Keep `scripts/smoke/probe.js` valid as a single bare async expression compatible with `playwright-cli run-code --filename` (no leading semicolon, Biome format-ignore preserved). |
| NFR-2 | Zero new dependencies, zero `apps/client/**` or `scripts/ui-regression/**` edits, and zero changes to `.github/workflows/deploy.yml`. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | `scripts/smoke/probe.js` evaluates cleanly on an Espresso ranch DOM with `hudStack: true` and deduplicated `hudNodes > 0`, and returns `hudStack: false` when `.compass-ribbon` or `.hud-rail` is absent. | FR-1 |
| AC-2 | Violation text for `!probe.hudStack || probe.hudNodes === 0` no longer mentions `.hud-stack`, and `scripts/smoke/smoke.test.ts` asserts the new message. | FR-2 |
| AC-3 | New regression tests fail against the old `probe.js`, pass after the fix, and verify the probe's HUD selectors exist in `apps/client/src/`. | FR-3 |
| AC-4 | `bun run verify && bun run build` succeeds; `scripts/smoke/probe.js` remains a bare async expression; local smoke run against `apps/client/dist` via `scripts/smoke/serve.ts` passes if `playwright-cli` is installed locally (otherwise documented cleanly as CI post-deploy verification). | NFR-1, NFR-2 |

## Edge Cases

- Legacy `.hud-stack`-only DOM: must return `hudStack: false, hudNodes: 0`.
- Missing either `.compass-ribbon` or `.hud-rail`: must return `hudStack: false` even if other shell roots have visible nodes.
- Nested or overlapping shell root elements across `.hud-identity, .hud-day-meter, .hud-rail, .compass-wrap`: `Set`-based counting ensures each visible descendant element is counted once.
- Hidden elements (`rect.width === 0` or `rect.height === 0`): excluded from `hudNodes`.
- `playwright-cli` unavailable locally: unit tests + `bun run verify && bun run build` still verify cleanly, and post-merge `Deploy` workflow runs the real Chromium smoke check against `https://apex-league.pages.dev`.

## Dependencies

- **Tracks:** none
- **External:** none (post-merge `Deploy` workflow provides live production verification on Cloudflare Pages)

## Open Questions & Assumptions

- **Assumption:** Keeping `Probe.hudStack` and `Probe.hudNodes` unchanged avoids unnecessary churn across `scripts/ui-regression/**`.
- **Assumption:** The production `Deploy` workflow triggered on merge to `main` serves as live end-to-end confirmation against `https://apex-league.pages.dev`.

## References

- `scripts/smoke/probe.js`
- `scripts/smoke/smoke.ts`
- `scripts/smoke/smoke.test.ts`
- `scripts/ui-regression/probe.ts` (current Espresso Trailkeeper HUD contract)
- `apps/client/src/ui/kit-tokens.test.ts:187` (confirms `.hud-stack` is removed)
