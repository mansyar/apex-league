# Live PvP Production Launch - Implementation Plan

> **Branch:** `feat/20261227-live-pvp-production-launch`
> **Base:** `main` @ `9ee402be5e2d59c434c4122465984152ee8b7ce7`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Production opt-in gate and deploy contract

- **Goal:** Production builds map the optional `APEX_ENABLE_LIVE_PVP` repository variable to `VITE_ENABLE_LIVE_PVP` only in the main-only production step, with contract tests proving previews stay offline-only and unset/false-like values stay hidden.
- **Depends on:** none
- **Covers:** FR-1, FR-2, AC-1, AC-2, NFR-2
- **Touches:** `.github/workflows/deploy.yml`, `scripts/deploy/workflow.test.ts`, `apps/client/src/live/flag.test.ts`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified

- [x] **P1.T1: Wire the optional `APEX_ENABLE_LIVE_PVP` variable into the production build** - covers: FR-1
  - [x] **P1.T1.1:** In `.github/workflows/deploy.yml`, add `VITE_ENABLE_LIVE_PVP: ${{ vars.APEX_ENABLE_LIVE_PVP }}` to the `Build (production)` step's `env:` beside `VITE_API_ORIGIN`; leave the preview step untouched.
  - [x] **P1.T1.2:** Update the workflow comment near that step to state the variable is optional and public, and that unset/false-like values keep Live hidden.
- [x] **P1.T2: Replace the never-define deploy contract with the variable-gating contract** - covers: FR-1, FR-2
  - [x] **P1.T2.1:** In `scripts/deploy/workflow.test.ts`, replace "the production build never defines VITE_ENABLE_LIVE_PVP" with tests that production maps `vars.APEX_ENABLE_LIVE_PVP` to `VITE_ENABLE_LIVE_PVP` via `env:` only, stays main-only; preview and every other step never mention the flag; no hardcoded truthy literal exists; existing no-variable-in-`run:` hygiene still passes.
  - [x] **P1.T2.2:** Confirm or extend `apps/client/src/live/flag.test.ts` for unset, empty, whitespace, `0`/`no`/`false`, `1`/`true`/`yes`, and the combined origin + flag requirement.
- [x] **P1.T3: Verify phase** - covers: AC-1, AC-2, NFR-2
  - [x] **P1.T3.1:** Run `bun run verify && bun run build`; confirm the new workflow tests and flag tests pass and module caps remain green.

## Phase 2: Live flow audit and blocker fixes

- **Goal:** Audit the existing Live entry/invite/arena flow at desktop and the 393px mobile bar and fix only defects that block a clean two-player bout, each with a regression test.
- **Depends on:** Phase 1
- **Covers:** FR-3, AC-3, NFR-1, NFR-3
- **Touches:** `apps/client/src/live/**`, `apps/client/src/main.ts`
- **Verification:** `bun run verify && bun run build && bun run test:ui:smoke`
- **Status:** verified

- [x] **P2.T1: Audit the existing Live flow end-to-end** - covers: FR-3, AC-3
  - [x] **P2.T1.1:** Exercise Live chip -> invite panel -> create/join -> ready -> `start` casting -> bout -> verdict -> forfeit/leave -> return at `1440x900`, `393x852`, and `852x393`; capture screenshots and console/network results; record findings.
  - [x] **P2.T1.2:** Check keyboard reachability, focus return, single polite announcer, color-independent meaning, and reduced motion; record findings.
- [x] **P2.T2: Fix blocking defects with regression tests** - covers: FR-3, NFR-1, NFR-3
  - [x] **P2.T2.1:** For each logic defect found in `apps/client/src/live/*`, add a failing regression test then fix it.
  - [x] **P2.T2.2:** For each layout/style/a11y blocker found, fix it within the module and layout caps and re-check the affected viewport.
- [x] **P2.T3: Verify phase** - covers: AC-3, NFR-1
  - [x] **P2.T3.1:** Run `bun run verify && bun run build && bun run test:ui:smoke`; confirm zero console errors/warnings, no horizontal overflow, and that the audit record lists every finding with its disposition.

## Phase 3: Two-client branch soak

- **Goal:** Prove a full two-trainer Live bout over a real server with the branch code and flag-enabled client, and record the evidence.
- **Depends on:** Phase 2
- **Covers:** FR-4, AC-4
- **Touches:** `apps/client/src/live/**`, `conductor/tracks/20261227-live-pvp-production-launch/verification/**`
- **Verification:** `bun run verify && bun run build && bun run test:ui:smoke`
- **Status:** verified

- [x] **P3.T1: Run the two-trainer soak** - covers: FR-4, AC-4
  - [x] **P3.T1.1:** Start a real server on the branch code with two independent browser sessions as distinct trainers, each signed in with cloud-synced saves, and a client built with truthy `VITE_ENABLE_LIVE_PVP` and a non-empty `VITE_API_ORIGIN`.
  - [x] **P3.T1.2:** Exercise create/join over a room code, both ready, `start` casting each trainer's own active partner, a bout to verdict, forfeit/mid-bout leave, a rematch or fresh room, and rejection recovery (`bad_code`, `no_save`, `invalid_save`, `room_full`, `bad_passphrase`); capture desktop and mobile evidence.
- [x] **P3.T2: Record evidence and resolve blockers** - covers: FR-4, AC-4
  - [x] **P3.T2.1:** Write the phase verification report with commands, observed outcomes (both active partners cast), and evidence paths (profile dirs/screenshots outside tracked files).
  - [x] **P3.T2.2:** Fix any blocker uncovered, add its regression test, and re-run the affected soak cells.
- [x] **P3.T3: Verify phase** - covers: AC-4
  - [x] **P3.T3.1:** Run `bun run verify && bun run build && bun run test:ui:smoke` and confirm the recorded soak evidence is complete.

## Phase 4: Launch runbook and docs sync

- **Goal:** Ship an owner-ready launch runbook and leave no doc claiming production can never define `VITE_ENABLE_LIVE_PVP`.
- **Depends on:** Phase 3
- **Covers:** FR-5, AC-5, AC-6, NFR-4
- **Touches:** `docs/runbooks/live-pvp-launch.md`, `README.md`, `conductor/workflow.md`, `conductor/tech-stack.md`, `conductor/product-guidelines.md`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified

- [x] **P4.T1: Write `docs/runbooks/live-pvp-launch.md`** - covers: FR-5
  - [x] **P4.T1.1:** Document prerequisites, enabling via `APEX_ENABLE_LIVE_PVP` (accepted values, deploy/redeploy trigger), disabling/rollback, the two-trainer soak procedure and expected outcomes, troubleshooting, and the post-merge owner production soak.
- [x] **P4.T2: Sync project docs** - covers: FR-5, AC-5
  - [x] **P4.T2.1:** Update `README.md`, `conductor/workflow.md`, and `conductor/tech-stack.md` for the opt-in variable and launch status; touch `conductor/product-guidelines.md` only if copy/UX guidance changed in Phase 2/3.
- [x] **P4.T3: Verify phase** - covers: AC-5, AC-6, NFR-4
  - [x] **P4.T3.1:** Run `bun run verify && bun run build`; confirm `SAVE_VERSION` is 27, `LIVE_PROTOCOL_VERSION` is 2, and no stale "never defines `VITE_ENABLE_LIVE_PVP`" text remains in README/workflow/tech-stack.
