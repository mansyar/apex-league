# Coolify Webhook Backend Deploy — Specification

> Requirement IDs (`FR-*`, `NFR-*`, `AC-*`) are stable. Withdrawn items are
> marked and never renumbered.

## Overview

Add one Coolify deploy step to `.github/workflows/server-image.yml` so a
verified `main` server build is automatically deployed to the live API, closing
the gap where CI published GHCR images but Coolify had to be redeployed by
hand.

## Problem / Motivation

After PR #132 merged Live PvP protocol v2, the live API stayed on v1 because
Coolify still ran an old container; production Live PvP rejected every join
with `bad_version` until a manual webhook deploy. The same drift can recur on
any server merge because GitHub CI only publishes the image and never notifies
Coolify.

## Goals & Success Metrics

- A verified `main` server merge or main `workflow_dispatch` reaches Coolify
  without manual intervention.
- Webhook failures show up as red CI runs with the Coolify response body.
- Zero secret leakage in workflow logs or source files.

## Scope

### In Scope

- A main-only Coolify deploy step in `.github/workflows/server-image.yml`.
- Workflow contract assertions in `scripts/deploy/server-image.test.ts`.
- Docs sync for automatic CD and required repository secrets.
- One live `workflow_dispatch` proof on `main` after merge.

### Out of Scope

- Changing Coolify-side configuration or the pinned SHA image tag.
- Waiting for or polling Coolify's asynchronous deployment completion in CI.
- Creating new GitHub secrets (`COOLIFY_DEPLOY_WEBHOOK` and
  `COOLIFY_TOKEN` are already configured).
- Rollback automation.
- Changing the client `.github/workflows/deploy.yml`.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | After `bun run verify`, the Docker build, and the `:<sha>` / `:latest` pushes succeed on `main`, POST to `$COOLIFY_DEPLOY_WEBHOOK` with `Authorization: Bearer $COOLIFY_TOKEN` using the existing `force=false` webhook URL | must |
| FR-2 | The webhook fires only when `github.ref == 'refs/heads/main'` (main push matching the server-image path allowlist, or main `workflow_dispatch`); non-main dispatch never deploys | must |
| FR-3 | Single-attempt `curl --fail-with-body --silent --show-error --max-time 30 -X POST`; non-2xx or timeout fails the workflow; secrets are injected through `env:` only and never interpolated as `${{ secrets.* }}` inside any `run:` body | must |
| FR-4 | `scripts/deploy/server-image.test.ts` pins deploy-step ordering, main-only condition, env-only secret wiring, no secret interpolation in `run:` bodies, and `curl --fail-with-body` / `--max-time 30` | must |
| FR-5 | Docs describe automatic CD and required secrets in `README.md`, `conductor/tech-stack.md`, `conductor/workflow.md`, and `docs/runbooks/live-pvp-launch.md` | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Secret hygiene: neither the webhook URL nor the bearer token appears in CI logs or `run:` bodies |
| NFR-2 | Existing `concurrency: server-image-${{ github.ref }}` (cancel-in-progress) is retained; `force=false` and no retries prevent duplicate deploy queues |
| NFR-3 | The deploy step is strictly after `bun run verify` and the GHCR SHA tag push |
| NFR-4 | Uses the already-configured `COOLIFY_DEPLOY_WEBHOOK` and `COOLIFY_TOKEN` GitHub Actions secrets; no new secrets |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | On a main server-image push or main dispatch, the GHCR SHA image is pushed and then the Coolify webhook returns HTTP 2xx with a queued deployment | FR-1, FR-2 |
| AC-2 | A non-main `workflow_dispatch` makes no webhook call | FR-2 |
| AC-3 | A non-2xx response or timeout fails the job and logs contain no token or webhook URL | FR-3, NFR-1 |
| AC-4 | `bun run verify` passes, including contract assertions that fail on regression | FR-4, NFR-2, NFR-3 |
| AC-5 | `bun test scripts/doc-truth.test.ts` passes and docs describe automatic Coolify deploy | FR-5 |
| AC-6 | One live `workflow_dispatch` on `main` after merge queues a Coolify deployment with no secret leakage in logs | FR-1, NFR-1, NFR-2 |

## Edge Cases

- **Missing secrets:** empty webhook URL or missing bearer token produces a
  `curl` failure / HTTP 401 and fails the workflow.
- **Coolify unreachable:** the 30 s `--max-time` bound fails the workflow
  instead of hanging the runner.
- **Non-main dispatch:** publishes any image steps allowed by existing
  conditions but never fires the deploy webhook.
- **Concurrent runs:** existing concurrency group cancels the earlier run;
  `force=false` and single-attempt curl avoid duplicate deploy queues.
- **Fork pushes:** blocked by the existing job `if` condition.
- **Asynchronous Coolify deployment failure:** webhook 200 only; the failure
  is visible in Coolify and handled manually by repinning the SHA tag.

## Dependencies

### Tracks

None.

### External

- GitHub Actions repository secrets `COOLIFY_DEPLOY_WEBHOOK` and
  `COOLIFY_TOKEN` on `mansyar/apex-league` (already configured).
- Coolify application `qdr6algsl1onkitvrx2kgovb` with webhook
  `force=false` and `ALLOWED_ORIGIN=https://apex-league.pages.dev`.
- Live API origin `https://apex-api.ansyar.dev`.

## Open Questions & Assumptions

- **Assumption:** Coolify remains pinned to the published SHA image tag; this
  track does not change Coolify's configuration.
- **Assumption:** The `ghcr.io/mansyar/apex-league-server:<sha>` image built on
  `main` is the same service deployed by the configured Coolify webhook.

## References

- `.github/workflows/server-image.yml`
- `scripts/deploy/server-image.test.ts`
- `scripts/doc-truth.test.ts`
- `README.md` ("The API container (Coolify)")
- `conductor/tech-stack.md`, `conductor/workflow.md`
- `docs/runbooks/live-pvp-launch.md`
