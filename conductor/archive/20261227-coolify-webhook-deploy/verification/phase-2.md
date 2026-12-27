# Phase 2 Verification — Pin the contract in tests

- **Track:** `20261227-coolify-webhook-deploy`
- **Phase:** 2 — Pin the contract in tests
- **Date:** 2026-12-27
- **Branch:** `chore/20261227-coolify-webhook-deploy`
- **Base commit:** `9e4c8fde`
- **Head commit:** `9f19d250`
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| unit | `bun test scripts/deploy/server-image.test.ts --timeout 120000` | 0 | 21 pass, 0 fail, 90 `expect()` calls across 1 file (phase verification command, including the 4 new Coolify deploy contract tests). |
| static | `bun run check` | 0 | No type errors in 2,147 files across 6 projects. |
| static | `bun run lint` | 0 | Biome check clean of errors; 25 pre-existing warnings (none introduced by this phase). |
| static + unit + determinism (`verify_phase`) | `bun run verify && bun run build` | 0 | `check` clean; `bun test --parallel --timeout 120000` 6,095 pass / 2 skip / 0 fail across 566 files; Biome 25 pre-existing warnings; `gate:determinism` OK; `@apex/client build` OK. |

Phase verification command `bun test scripts/deploy/server-image.test.ts --timeout 120000` exited 0.

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-4 | `bun run verify` passes, including contract assertions that fail on regression | `scripts/deploy/server-image.test.ts` now parses step names, `if`, `env`, `run`, and `concurrency` through `Bun.YAML` and pins: strict order `Verify (bun run verify) -> Build the image (docker build) -> Push the SHA tag -> Push the latest tag -> Notify Coolify (curl)`; `if: github.ref == 'refs/heads/main'` on the deploy (and latest-push) steps; `COOLIFY_DEPLOY_WEBHOOK` / `COOLIFY_TOKEN` wired only in `env:` and referenced as `$COOLIFY_*` in the body; zero `${{ secrets.` in any `run:` body (both text and parsed checks); exact `curl --fail-with-body --silent --show-error --max-time 30 -X POST`, no `--retry`, `server-image-${{ github.ref }}` with `cancel-in-progress: true`, and `force=false`. `bun run verify && bun run build` exited 0. | verified |

Requirement coverage: FR-4, NFR-1, NFR-2, NFR-3, AC-4.

## Evidence Paths

- `scripts/deploy/server-image.test.ts` (task commit `9f19d250`: `test(deploy): Pin Coolify deploy workflow contract`)
- `conductor/tracks/20261227-coolify-webhook-deploy/verification/phase-2.md`

## Deviations

None. Changes stayed within `Touches` (`scripts/deploy/server-image.test.ts`) plus this evidence file.

## Notes

- The new `describe("the verified main image notifies Coolify")` block uses `Bun.YAML.parse` for structural facts (step order, `if`, `env`, `concurrency`) and keeps the existing text-based `runBodies` audit, now also cross-checked against parsed step bodies. Every positive assertion is paired with the corresponding negative/guard assertion so a deleted step or secret wiring fails closed.
- Biome's `lint/suspicious/noTemplateCurlyInString` warns on literal `${{ ... }}` strings elsewhere in `scripts/deploy/workflow.test.ts`; the new assertions use regex matches instead, so the warning count stays at the 25 pre-existing warnings with no new diagnostics.
- Live deploy behavior (AC-1 HTTP 2xx / queued deployment, AC-2 non-main dispatch, AC-3 log hygiene, AC-6 live `workflow_dispatch`) remains post-merge proof in Phase 3; this phase pins the static contract that guards it.

## Primary verification

- `phase_guard.py --track 20261227-coolify-webhook-deploy --phase 2 --reported-commits 9f19d250,267298f6` → `ok: true`, `can_squash: true`, clean working tree, no state/secret/Touches violations, evidence present.
- `bun run verify && bun run build` (independent primary run) → exit 0: `check` clean in 2,147 files, 6,095 pass / 2 skip / 0 fail across 566 files, Biome 25 pre-existing warnings, `gate:determinism` OK, client build OK.
- AC-4 confirmed by primary: contract assertions pin step order, main-only `if`, env-only secrets, no `${{ secrets.` in run bodies, and `curl --fail-with-body` / `--max-time 30`.
