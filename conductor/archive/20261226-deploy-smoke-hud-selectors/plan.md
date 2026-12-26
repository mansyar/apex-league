# Fix stale .hud-stack selector breaking the production Deploy smoke check — Implementation Plan

> **Branch:** `fix/20261226-deploy-smoke-hud-selectors`
> **Base:** `main` @ `54979d87389592ff6bcbbf55f895c99020d29b2c`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Align deploy smoke probe with Espresso Trailkeeper HUD & add regression tests

- **Goal:** `scripts/smoke/probe.js` matches the current Espresso ranch HUD contract, violation copy drops `.hud-stack`, and deterministic regression tests guard against future selector drift.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, NFR-1, NFR-2, AC-1, AC-2, AC-3, AC-4
- **Touches:** `scripts/smoke/probe.js`, `scripts/smoke/smoke.ts`, `scripts/smoke/smoke.test.ts`
- **Verification:** `bun test scripts/smoke/smoke.test.ts && bun run verify && bun run build`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** bcb6078e
- **Evidence:** conductor/tracks/20261226-deploy-smoke-hud-selectors/verification/phase-1.md

- [x] **P1.T1: Update `scripts/smoke/probe.js` HUD detection to match `scripts/ui-regression/probe.ts`** — covers: FR-1, NFR-1
  - [x] **P1.T1.1: Replace `.hud-stack` query with `.compass-ribbon` + `.hud-rail` readiness check and deduplicated visible descendant count across `.hud-identity, .hud-day-meter, .hud-rail, .compass-wrap`**
  - [x] **P1.T1.2: Keep `probe.js` as a bare async expression with Biome format-ignore comment and unchanged `Probe` field names**
- [x] **P1.T2: Update violation copy and add regression tests in `scripts/smoke/smoke.test.ts`** — covers: FR-2, FR-3, NFR-2
  - [x] **P1.T2.1: Update `scripts/smoke/smoke.ts` HUD violation message and `scripts/smoke/smoke.test.ts` assertion to drop `.hud-stack`**
  - [x] **P1.T2.2: Add `probe.js` evaluation tests (Espresso shell, missing `.compass-ribbon`, missing `.hud-rail`, legacy `.hud-stack`-only DOM, overlapping roots deduplication, hidden elements excluded) plus `apps/client/src/` selector presence test**
- [x] **P1.T3: Verify smoke suite, full verification gate, production build, and local smoke run (if `playwright-cli` available)** — covers: AC-1, AC-2, AC-3, AC-4
  - [x] **P1.T3.1: Run `bun test scripts/smoke/smoke.test.ts`, `bun run verify`, and `bun run build`**
  - [x] **P1.T3.2: Run local `scripts/smoke/serve.ts` + `bun scripts/smoke/smoke.ts --url ...` if `playwright-cli` is installed locally; otherwise record that CI post-deploy smoke verifies `https://apex-league.pages.dev`**
