# Coolify Webhook Backend Deploy — Implementation Plan

> **Branch:** `chore/20261227-coolify-webhook-deploy`
> **Base:** `main` @ `217569bd48f270724f46237f3711659ba9ad2e22`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Wire the Coolify deploy step

- **Goal:** `.github/workflows/server-image.yml` notifies Coolify on verified `main` image builds without leaking secrets or allowing non-main deploys
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, NFR-1, NFR-2, NFR-3, AC-1, AC-2, AC-3
- **Touches:** `.github/workflows/server-image.yml`
- **Verification:** `bun run check && bun run test:fast`
- **Status:** verified

- [x] **P1.T1: Add the main-only Coolify deploy step** — covers: FR-1, FR-2, FR-3, NFR-1, NFR-2, NFR-3, AC-1, AC-2, AC-3
  - [x] **P1.T1.1: Place the step after SHA/latest pushes with env-only secrets and single-attempt `curl --fail-with-body --silent --show-error --max-time 30 -X POST`**
  - [x] **P1.T1.2: Update workflow header comments to describe automatic Coolify notification**
- [x] **P1.T2: Check YAML syntax and secret hygiene** — covers: NFR-1, NFR-3

<!--
The primary appends after acceptance:
**Result:** verified
**Checkpoint:** 9010e28c
**Evidence:** conductor/tracks/20261227-coolify-webhook-deploy/verification/phase-1.md
-->

## Phase 2: Pin the contract in tests

- **Goal:** `scripts/deploy/server-image.test.ts` fails if the deploy step ordering, main-only gating, or secret hygiene regresses
- **Depends on:** Phase 1
- **Covers:** FR-4, NFR-1, NFR-2, NFR-3, AC-4
- **Touches:** `scripts/deploy/server-image.test.ts`
- **Verification:** `bun test scripts/deploy/server-image.test.ts --timeout 120000`
- **Status:** verified

- [x] **P2.T1: Extend the server-image workflow contract assertions** — covers: FR-4, NFR-1, NFR-2, NFR-3, AC-4
  - [x] **P2.T1.1: Pin step order (`bun run verify` -> `docker build` -> SHA push -> `latest` push -> Coolify deploy) and the main-only condition**
  - [x] **P2.T1.2: Pin env-only secret wiring, no `${{ secrets.` inside any `run:` body, and `curl --fail-with-body` / `--max-time 30`**
- [x] **P2.T2: Run the deploy contract suite and fix any failures** — covers: FR-4, AC-4

**Result:** verified
**Checkpoint:** 43b52bac
**Evidence:** conductor/tracks/20261227-coolify-webhook-deploy/verification/phase-2.md

<!--
The primary appends after acceptance:
**Result:** verified
**Checkpoint:** <short-sha>
**Evidence:** conductor/tracks/20261227-coolify-webhook-deploy/verification/phase-2.md
-->

## Phase 3: Docs sync and live proof

- **Goal:** Docs accurately describe automatic Coolify deploy and one live main `workflow_dispatch` proves a queued deployment with clean logs
- **Depends on:** Phase 2
- **Covers:** FR-5, AC-5, AC-6, NFR-4
- **Touches:** `README.md`, `conductor/tech-stack.md`, `conductor/workflow.md`, `docs/runbooks/live-pvp-launch.md`
- **Verification:** `bun test scripts/doc-truth.test.ts --timeout 120000`; post-merge AC-6: `gh workflow run server-image.yml --ref main -R mansyar/apex-league` and `gh run view <id>` confirming a queued Coolify deployment with zero secrets in logs
- **Status:** verified

- [x] **P3.T1: Sync docs to automatic Coolify deploy** — covers: FR-5, AC-5
  - [x] **P3.T1.1: Update `README.md` API container section, `conductor/tech-stack.md`, and `conductor/workflow.md`**
  - [x] **P3.T1.2: Update `docs/runbooks/live-pvp-launch.md` deploy trigger and troubleshooting notes**
- [x] **P3.T2: Run doc-truth tests and record the post-merge live dispatch check (AC-6)** — covers: FR-5, AC-5, AC-6, NFR-4

**Result:** verified
**Checkpoint:** 18fe7072
**Evidence:** conductor/tracks/20261227-coolify-webhook-deploy/verification/phase-3.md

## Phase R1: Review Fixes

- **Goal:** Resolve review findings F-1, F-2, and F-3 from round 1
- **Depends on:** Phase 3
- **Covers:** F-1 (FR-3, AC-3), F-2 (FR-4, NFR-2), F-3 (FR-5, AC-5)
- **Touches:** `.github/workflows/server-image.yml`, `scripts/deploy/server-image.test.ts`, `docs/runbooks/live-pvp-launch.md`
- **Verification:** `bun run verify && bun run build`, plus `bun test scripts/deploy/server-image.test.ts --timeout 120000` and `bun test scripts/doc-truth.test.ts --timeout 120000`
- **Status:** verified

- [x] **R1.T1: Fail on HTTP 3xx / any non-2xx response** — covers: F-1
- [x] **R1.T2: Replace the comment-coupled `force=false` assertion** — covers: F-2
- [x] **R1.T3: Correct the runbook `latest` tag phrasing** — covers: F-3

**Result:** verified
**Checkpoint:** 39687fb0
**Evidence:** conductor/tracks/20261227-coolify-webhook-deploy/verification/phase-R1.md

## Phase R2: Review Fixes (F-4)

- **Goal:** Resolve round 2 review finding F-4 (pin the failure exits in the Coolify contract test)
- **Depends on:** Phase R1
- **Covers:** F-4 (FR-3, AC-3, AC-4)
- **Touches:** `scripts/deploy/server-image.test.ts`
- **Verification:** `bun run verify && bun run build`, plus `bun test scripts/deploy/server-image.test.ts --timeout 120000`
- **Status:** verified

- [x] **R2.T1: Assert `status=$?`, `exit "$status"`, and the `*)` branch `exit 1`** — covers: F-4

**Result:** verified
**Checkpoint:** 3b36c5d4
**Evidence:** conductor/tracks/20261227-coolify-webhook-deploy/verification/phase-R2.md

## Integrated Verification

- **Command:** `bun run verify && bun run build`
- **Note:** AC-6's live `workflow_dispatch` runs after merge because the webhook step is main-only and cannot be triggered from an unmerged branch.
