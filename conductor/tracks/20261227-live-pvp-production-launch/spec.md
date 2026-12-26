# Live PvP Production Launch - Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Turn the already-built Live PvP v2 stack into an owner-controlled production
capability. Add an optional GitHub repository variable `APEX_ENABLE_LIVE_PVP`
that the Pages deploy injects into the production client build as
`VITE_ENABLE_LIVE_PVP` (unset/empty stays hidden), update the deploy contract
tests and all deployment docs, audit the existing Live invite flow and fix
only defects that block a clean two-player bout, and record a reproducible
two-client soak on the branch build before completion. Production itself stays
off until the owner sets the variable after merge.

## Problem / Motivation

Live PvP v2 is code-complete and test-covered: protocol v2, server-authoritative
cloud-save rosters, the 20 Hz server ticker, `start`-driven casting, and invite
modal recovery all shipped on 2026-12-25/26. But `deploy.yml` is still
contract-tested to never define `VITE_ENABLE_LIVE_PVP`, so no player on
`https://apex-league.pages.dev/` can ever see the Live chip, and the README
still labels it unfinished scaffolding. Enabling it today would mean editing
code; disabling a bad launch would mean another code edit. The phase 3/4
product goal ("the finished Live PvP flow") is blocked on an operational gate
plus post-soak confidence rather than on any protocol work.

## Goals & Success Metrics

- **Goal:** Production Live PvP is safely owner-controlled and launch-verified
  on a branch build, without changing protocol, simulation, or save schema.
- **Metric:** `scripts/deploy/workflow.test.ts` passes with the new
  variable-gating contract; with `APEX_ENABLE_LIVE_PVP` unset/empty/false-like
  a production build exposes no Live chip; the two-client branch soak is
  recorded under `verification/` with clean console and mobile-bar checks;
  `bun run verify && bun run build` and `bun run gate:determinism` exit `0`.

## Scope

### In Scope

- `.github/workflows/deploy.yml`: inject optional `APEX_ENABLE_LIVE_PVP`
  repository variable into the `Build (production)` step as
  `VITE_ENABLE_LIVE_PVP` alongside `VITE_API_ORIGIN`.
- `scripts/deploy/workflow.test.ts`: replace the never-defined contract with
  variable-gating contract tests (production-only, env-only, no hardcoded
  truthy value).
- Audit of the existing Live entry/invite flow at desktop and the 393px mobile
  bar; fix only blocking defects with regression tests.
- A recorded two-client soak on the branch build (two browser sessions, two
  cloud-synced trainers, real server).
- Launch runbook (`docs/runbooks/live-pvp-launch.md`) and doc sync
  (`README.md`, `conductor/workflow.md`, `conductor/tech-stack.md`,
  `conductor/product-guidelines.md` only if copy/UX guidance changes).

### Out of Scope

- Flipping `APEX_ENABLE_LIVE_PVP` in production or performing the post-merge
  production soak (owner follow-up, documented in the runbook).
- Matchmaking queues, ranked Live Elo, Live PvP rewards or AP costs.
- Positional/WASD steering in live bouts.
- Choosing non-active stable or Hall of Fame creatures for live bouts.
- Save-schema bump, `LIVE_PROTOCOL_VERSION`/wire changes, simulation/server
  changes, new dependencies, new species/moves.
- Unrelated visual passes (RM-36), audio expansion, PWA work, or hardware
  device-lab testing (RM-2).

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | `deploy.yml`'s `Build (production)` step maps optional repository variable `vars.APEX_ENABLE_LIVE_PVP` to `VITE_ENABLE_LIVE_PVP` through `env:` (never inside a `run:` body), remains `main`-only, and keeps `VITE_API_ORIGIN` wiring unchanged. The preview build defines neither variable. When the variable is unset, empty, whitespace, or any value other than trimmed case-insensitive `1`/`true`/`yes`, the built client exposes no Live chip; when truthy **and** `VITE_API_ORIGIN` is non-empty, the Live chip appears as today. | must |
| FR-2 | `scripts/deploy/workflow.test.ts` asserts the new contract: production build injects `VITE_ENABLE_LIVE_PVP` from `vars.APEX_ENABLE_LIVE_PVP`; the preview build (and every other step) never references `VITE_ENABLE_LIVE_PVP`; the workflow defines no hardcoded truthy `VITE_ENABLE_LIVE_PVP` literal; variables are still never interpolated inside `run:` bodies. Existing flag-parser tests cover unset/empty/false-like/truthy values. | must |
| FR-3 | Audit the existing Live flow end-to-end (Live chip -> invite panel -> create/join -> ready -> `start` casting -> bout -> verdict -> forfeit/leave -> return to ranch; room-entry rejection recovery) at `1440x900`, `393x852`, and `852x393`, plus keyboard/focus, announcer behaviour, and reduced motion. Fix every defect that blocks two players completing a bout cleanly (including console errors/warnings, horizontal scroll or occlusion, stuck modal/status, double announcements, or lost focus), with regression tests for any logic change. No new Live mechanics. | must |
| FR-4 | Record a two-client soak on the branch build: two independent browser sessions as distinct trainers with cloud-synced saves, talking to a real server running the branch code, with a client build that has `VITE_ENABLE_LIVE_PVP` truthy and a non-empty API origin. Exercise create/join over a room code, both ready, `start` casting each trainer's own active partner, a bout to verdict, forfeit/mid-bout leave, a rematch or fresh room, and room-entry rejection paths (bad code, missing save, invalid save, room full, bad passphrase) without the panel locking. Record commands, results, and evidence paths in the track's `verification/` files. | must |
| FR-5 | Add `docs/runbooks/live-pvp-launch.md` covering prerequisites (live API origin, `ALLOWED_ORIGIN`, both trainers signed in with cloud-synced saves), enabling via `APEX_ENABLE_LIVE_PVP` (values, next main deploy/redeploy), disabling/rolling back (unset or false-like + redeploy), the two-trainer soak procedure with expected outcomes, and troubleshooting (`no_save`, `invalid_save`, `room_full`, `bad_passphrase`, rate limit). Sync `README.md`, `conductor/workflow.md`, and `conductor/tech-stack.md` so none still claims production can never define the flag; the post-merge owner production soak is documented as the final follow-up. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Existing module-size caps remain green (client TS 16 KB, server 12 KB, voxel 24 KB, client/CSS/harness caps). No new dependencies. `SAVE_VERSION` stays `27`, `LIVE_PROTOCOL_VERSION` stays `2`, and no sim/server wire changes. |
| NFR-2 | Security posture preserved: `APEX_ENABLE_LIVE_PVP` is a public variable (never a secret); workflow logs never echo the value or passphrases; preview/off-main builds stay offline-only; the client remains deny-by-default (both origin and explicit truthy flag required). |
| NFR-3 | Accessibility and mobile bar preserved: keyboard reachable, focus returns to the chip, announcer stays single/polite, color is never the sole carrier, reduced motion honored, no horizontal scroll at 393px in both orientations, zero console errors/warnings. |
| NFR-4 | Verification follows `conductor/workflow.md` layers: `bun run check`, `bun run lint`, `bun run verify`, `bun run build`, `bun run gate:determinism`, targeted unit tests, and the visual layer (`bun run test:ui:smoke` plus any targeted `playwright-cli` captures) before completion. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | Workflow inspection/tests show `VITE_ENABLE_LIVE_PVP: ${{ vars.APEX_ENABLE_LIVE_PVP }}` only in `Build (production)`; preview and all other steps contain no `VITE_ENABLE_LIVE_PVP`. A client with unset/empty/`0`/`no`/whitespace flag builds with no Live chip; with `1` plus a non-empty origin the chip is created. | FR-1 |
| AC-2 | `scripts/deploy/workflow.test.ts` includes and passes the new variable-gating tests, including "no variable in `run:` bodies" and "no hardcoded truthy flag literal". | FR-2 |
| AC-3 | Written audit results (desktop, portrait, landscape) are recorded; every blocker found is fixed; regression tests exist for each logic fix; UI smoke/harness runs are clean with 0 console errors/warnings and no horizontal overflow. | FR-3 |
| AC-4 | A phase verification file records the two-client branch soak: both trainers' cloud-save active partners cast on `start`, a verdict is reached, forfeit/leave/rematch and rejection recovery pass, and evidence paths are listed. | FR-4 |
| AC-5 | The runbook exists and contains prerequisites, enable/disable/rollback, soak steps, troubleshooting, and the post-merge owner production check; README, workflow.md, and tech-stack.md contain no stale "production never defines the flag" statement. | FR-5 |
| AC-6 | `bun run verify && bun run build` exits `0`, `bun run gate:determinism` passes, all module-size caps pass, and `SAVE_VERSION`/`LIVE_PROTOCOL_VERSION` are unchanged. | FR-1, FR-3, NFR-1 |

## Edge Cases

- `APEX_ENABLE_LIVE_PVP` unset or empty: deploy build still succeeds (unlike `APEX_API_ORIGIN`, which fails fast on main); the variable evaluates empty and Live stays hidden.
- Variable set to `false`-like or unknown text: disabled, never an error.
- Variable truthy but `VITE_API_ORIGIN` missing: Live still hidden; preview builds remain offline-only.
- Owner changes the variable without a code change: production picks it up on the next main deploy (or manual dispatch on main); runbook states this.
- Room-entry rejections (`no_save`, `invalid_save`, `bad_passphrase`, `room_not_found`, `room_full`, `duplicate_join`, `bad_code`, `malformed`, `transport`) recover the panel without locking or losing the typed code.
- Opponent forfeits, local leaves mid-bout, or socket closes unexpectedly: verdict/closed copy renders once, intents/tickers stop, control returns to the ranch.
- Rate-limited (`429`/`rate_limited`) room creation or join: coach-voice error, panel stays retryable.
- 393x852 portrait and 852x393 landscape: no horizontal page scroll, no overlay occludes controls, readable text; reduced-motion keeps camera/announcer behavior calm.

## Dependencies

- **Tracks:** none.
- **External:** GitHub repository owner must set the public variable `APEX_ENABLE_LIVE_PVP` after merge and run the post-merge production soak (checklist in the runbook). Production Pages deploy and Coolify API (`https://apex-api.ansyar-world.top`, `ALLOWED_ORIGIN=https://apex-league.pages.dev`) are already live. Two cloud-synced trainer accounts/browser sessions are needed for the branch soak (local server is acceptable pre-merge).

## Open Questions & Assumptions

- **Assumption:** Because Conductor's completion commit precedes merge and production deploy follows merge, the pre-completion soak gate is a two-client soak on the branch build against a real server; the post-merge production soak is an owner follow-up (confirmed 2026-12-27).
- **Assumption:** `APEX_ENABLE_LIVE_PVP` is optional (absence = disabled, no fail-fast), public, and accepts the existing client truthy set `1`/`true`/`yes` (trimmed, case-insensitive).
- **Assumption:** "Blocker" means anything preventing two players from completing create/join/ready/fight/verdict/leave/rematch with a clean console at the required viewports and accessibility behaviors; no new Live mechanics are introduced.

## References

- `conductor/archive/20261225-live-pvp-rosters-tick/spec.md` (Live PvP v2 build)
- `conductor/archive/20261226-live-invite-error-ux/spec.md` (invite recovery)
- `.github/workflows/deploy.yml`, `scripts/deploy/workflow.test.ts`
- `apps/client/src/live/flag.ts`, `invite.ts`, `state.ts`, `panel.ts`
- `README.md` (Live PvP is opt-in; Roadmap), `conductor/workflow.md` (environment/deploy), `conductor/tech-stack.md`
