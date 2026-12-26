## Summary

Live PvP is now an owner-controlled production capability: the production Pages deploy maps the optional public repository variable `APEX_ENABLE_LIVE_PVP` to `VITE_ENABLE_LIVE_PVP` through step `env:` only, with previews and unset/false-like values staying offline-only. The Live invite/bout flow was audited at desktop and mobile sizes and seven blocking lifecycle, focus, announcement, and layout defects were fixed with regression tests; a two-client real-server branch soak passed every flow and rejection case, and the launch runbook plus project docs now document enabling, disabling/rollback, soak steps, and the post-merge owner check.

## Track

- **ID:** `20261227-live-pvp-production-launch`
- **Type:** `feature`
- **Spec:** [`conductor/archive/20261227-live-pvp-production-launch/spec.md`](conductor/archive/20261227-live-pvp-production-launch/spec.md)
- **Plan:** [`conductor/archive/20261227-live-pvp-production-launch/plan.md`](conductor/archive/20261227-live-pvp-production-launch/plan.md)
- **Review:** [`conductor/archive/20261227-live-pvp-production-launch/review.md`](conductor/archive/20261227-live-pvp-production-launch/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Production opt-in gate and deploy contract | Map optional `APEX_ENABLE_LIVE_PVP` into production build and pin the env-only contract | verified | `12c36a2c` | Production-only env mapping; preview and all other steps stay flag-free; flag parser matrix extended. |
| 2: Live flow audit and blocker fixes | Audit desktop/mobile Live flow and fix blocking defects with regression tests | verified | `6627fdf4` | Fixed bout-occluding modal, double verdict announcement, dropped focus, Escape not leaving room, stuck modal on unexpected socket close, landscape clipping, Ready re-enabled at verdict. `main.ts` needed no change. |
| 3: Two-client branch soak | Prove the full flow on a real server with two cloud-synced trainers | verified | `a9403980` | 19/19 steps: create/join, ready, `start` casts each trainer's active partner, verdict, forfeit, rematch, and rejection recovery. Evidence sanitized outside tracked state. |
| 4: Launch runbook and docs sync | Ship owner runbook and remove stale never-define docs | verified | `142b358f` | Runbook added; README/workflow/tech-stack/.env.example synced in `407dee90`; doc-truth passes. |

## Requirements

- [x] `FR-1` — Production step maps optional `vars.APEX_ENABLE_LIVE_PVP` to `VITE_ENABLE_LIVE_PVP` via `env:`, stays main-only, keeps `VITE_API_ORIGIN`, and hides Live when unset/false-like (test: `scripts/deploy/workflow.test.ts`, `apps/client/src/live/flag.test.ts`)
- [x] `FR-2` — Workflow contract tests assert production mapping, preview silence, no hardcoded truthy literal, and no variables in `run:` bodies (test: `scripts/deploy/workflow.test.ts`)
- [x] `FR-3` — Live flow audited across desktop/portrait/landscape with keyboard, focus, announcer, and reduced-motion checks; blockers fixed with regression tests (test: `apps/client/src/live/panel.test.ts`, `apps/client/src/live/invite.test.ts`)
- [x] `FR-4` — Two-client real-server branch soak recorded with cloud-synced trainers, active-partner casting, verdict, forfeit, rematch, and rejection recovery (evidence: `conductor/archive/20261227-live-pvp-production-launch/verification/phase-3.md`)
- [x] `FR-5` — Launch runbook and synced README/workflow/tech-stack with no stale "never defines" claims; post-merge owner production check documented
- [x] `NFR-1` — Module caps green, no new dependencies, `SAVE_VERSION` stays 27, `LIVE_PROTOCOL_VERSION` stays 2, no sim/server wire changes
- [x] `NFR-2` — Public variable only, no value echoed in logs, previews stay offline, client remains deny-by-default (origin + truthy flag required)
- [x] `NFR-3` — Keyboard reachable, focus return, single polite announcer, color-independent messages, reduced motion, no horizontal overflow at 393px, zero app console errors/warnings
- [x] `NFR-4` — Full configured verification and visual smoke executed before completion
- [x] `AC-1` — Production mapping only in `Build (production)` and preview silent; flag/parser matrix passes
- [x] `AC-2` — New variable-gating workflow tests pass, including no-variable-in-`run:` and no-truthy-literal assertions
- [x] `AC-3` — Audit records exist, every blocker fixed with regression coverage, UI smoke clean
- [x] `AC-4` — Two-client branch soak records both active partners, verdict, forfeit, rematch, and rejection recoveries
- [x] `AC-5` — Runbook has prerequisites, enable/disable/rollback, soak, troubleshooting, and post-merge owner check; docs carry no stale never-define text
- [x] `AC-6` — `bun run verify && bun run build` exits 0, determinism passes, caps pass, schema/protocol constants unchanged

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| unit | `bun test --parallel --timeout 120000` (via `bun run verify`) | pass — 6,091 pass, 2 skip, 0 fail | `conductor/archive/20261227-live-pvp-production-launch/verification/integrated.md` |
| lint / format | `bun run check`, `biome check` | pass — 2,147 files / 6 projects clean; 0 errors (25 pre-existing warnings) | `conductor/archive/20261227-live-pvp-production-launch/verification/integrated.md` |
| determinism | `bun run gate:determinism` | pass | `conductor/archive/20261227-live-pvp-production-launch/verification/integrated.md` |
| build | `bun run build` | pass — 512 modules | `conductor/archive/20261227-live-pvp-production-launch/verification/integrated.md` |
| UI smoke | `bun run test:ui:smoke` | pass — 3/3, a11y 3 cells / 162 pairs | `conductor/archive/20261227-live-pvp-production-launch/verification/integrated.md` |

## Media

Captured during the Phase 3 two-client branch soak against the branch build (source at `ce69fcb7`, unchanged in the final tree other than evidence/docs):

![Live room code created](https://github.com/user-attachments/assets/6b940128-6244-4426-a142-29f540be6024)

![Live bout in progress with the compact Fight live bar](https://github.com/user-attachments/assets/95452a50-52eb-485b-b520-e83badfd3fb0)

![Live verdict screen](https://github.com/user-attachments/assets/25abe35a-ead6-4a45-b274-14e76b2f26e4)

## Review

- **Verdict:** `PASS`
- **Rounds:** 1
- **Fixed:** 0 findings
- **Accepted/deferred:** 0 (independent read-only review on `opencode:opencode-go/deepseek-v4.1-flash` per tower override)

## Deviations and risks

- `.env.example` was updated during doc-sync (outside the original Phase 4 Touches) to remove a stale "production deploy never defines this variable" comment; reviewed as minimal and appropriate.
- Phase 2 did not modify `apps/client/src/main.ts`; the existing wiring already created the Live chip from the flag and origin.
- The branch soak ran with `RATE_LIMIT_MAX=1000` on a scratch database because three trainers' create/save/score requests plus CORS preflights exceed the default 60/min limit; production uses the default limit.
- `bad_code` is rejected by the shared wire parser as `malformed`; client-side `bad_code` validation copy was still observed and recovery works.
- Production remains OFF until the owner sets `APEX_ENABLE_LIVE_PVP` after merge and runs the production soak per the runbook.

## Follow-ups

- Post-merge owner action: set `APEX_ENABLE_LIVE_PVP` on the repository, deploy production, and record the two-trainer production soak using `docs/runbooks/live-pvp-launch.md`.

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>

# Squash commit
git revert --no-edit <squash-commit>
```

No code rollback is needed to disable the feature: unset `APEX_ENABLE_LIVE_PVP` (or set it to `false`/`0`) and redeploy main; Live disappears from new loads. Revert the code only if the deploy-gate or UI fixes themselves need rollback.
