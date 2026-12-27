## Summary

Adds automatic Coolify deployment on verified `main` image builds in
`.github/workflows/server-image.yml`, after `bun run verify`, Docker build, and
`ghcr.io/mansyar/apex-league-server:<sha>` / `:latest` pushes. Contract tests pin
the step order, main-only gating, env-only secret hygiene, curl flags, non-2xx
failure exits, concurrency, and `force=false` invariants; all four living docs
describe the new automatic deploy and required secrets.

## Track

- **ID:** `20261227-coolify-webhook-deploy`
- **Type:** `chore`
- **Spec:** [`conductor/archive/20261227-coolify-webhook-deploy/spec.md`](conductor/archive/20261227-coolify-webhook-deploy/spec.md)
- **Plan:** [`conductor/archive/20261227-coolify-webhook-deploy/plan.md`](conductor/archive/20261227-coolify-webhook-deploy/plan.md)
- **Review:** [`conductor/archive/20261227-coolify-webhook-deploy/review.md`](conductor/archive/20261227-coolify-webhook-deploy/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Wire the Coolify deploy step | Main-only `Notify Coolify` step after verified GHCR pushes | verified | `9010e28c` | Env-only secrets, single-attempt curl |
| 2: Pin the contract in tests | Fail if order, gating, or secret hygiene regresses | verified | `43b52bac` | Bun.YAML-parsed contract suite |
| 3: Docs sync and live proof | Sync docs and record post-merge live proof | verified | `18fe7072` | AC-6 live dispatch is post-merge by design |
| R1: Review fixes | Resolve F-1, F-2, F-3 | verified | `39687fb0` | Non-2xx rejection, executable force=false invariants, runbook phrasing |
| R2: Review fixes | Resolve F-4 | verified | `3b36c5d4` | Pin failure exits in contract test |

## Requirements

- [x] `FR-1` — POST to existing `force=false` Coolify webhook after verify, build, SHA/latest pushes (test: `scripts/deploy/server-image.test.ts`)
- [x] `FR-2` — Main-only dispatch (`github.ref == 'refs/heads/main'`)
- [x] `FR-3` — Single-attempt `curl --fail-with-body --silent --show-error --max-time 30 -X POST`, env-only secrets, fails on any non-2xx
- [x] `FR-4` — Contract tests pin order, condition, secret hygiene, curl flags, failure exits
- [x] `FR-5` — Docs synced in `README.md`, `conductor/tech-stack.md`, `conductor/workflow.md`, `docs/runbooks/live-pvp-launch.md`
- [x] `NFR-1`..`NFR-4` — No `${{ secrets.* }}` in `run:` bodies; `concurrency: server-image-${{ github.ref }}` with `cancel-in-progress: true`; step strictly last; existing `COOLIFY_DEPLOY_WEBHOOK`/`COOLIFY_TOKEN` secrets only
- [x] `AC-1`..`AC-5` — Structurally verified by contract tests, `bun run verify`, and `doc-truth.test.ts`
- [x] `AC-6` — Post-merge live `workflow_dispatch` documented in `verification/phase-3.md`

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| typecheck + unit/integration + lint + determinism | `bun run verify` | pass (6,096 pass / 2 skip / 0 fail; 25 pre-existing Biome warnings) | `conductor/archive/20261227-coolify-webhook-deploy/verification/integrated.md` |
| deploy contract | `bun test scripts/deploy/server-image.test.ts --timeout 120000` | pass (22 pass / 0 fail) | `conductor/archive/20261227-coolify-webhook-deploy/verification/integrated.md` |
| docs truth | `bun test scripts/doc-truth.test.ts --timeout 120000` | pass (16 pass / 0 fail) | `conductor/archive/20261227-coolify-webhook-deploy/verification/integrated.md` |
| build | `bun run build` | pass | `conductor/archive/20261227-coolify-webhook-deploy/verification/integrated.md` |

## Review

- **Verdict:** `PASS`
- **Rounds:** 3
- **Fixed:** 4 findings (F-1, F-2, F-3 in Phase R1; F-4 in Phase R2)
- **Accepted/deferred:** 0 (see `review.md`)

## Deviations and risks

- AC-6's live main `workflow_dispatch` cannot be triggered from an unmerged branch because the webhook step is main-only. The exact owner check is documented in `verification/phase-3.md`: `gh workflow run server-image.yml --ref main -R mansyar/apex-league` and `gh run view <id>`.
- Coolify-side configuration, polling deployment completion, new secrets, rollback automation, and client `deploy.yml` are out of scope per approved spec.

## Follow-ups

- none

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>
```

Reverting removes the `Notify Coolify` step; previously published GHCR images remain untouched. Re-enable the step by reverting the revert once the webhook/token issue is resolved.
