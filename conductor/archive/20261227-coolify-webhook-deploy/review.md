# Review: Coolify Webhook Backend Deploy

- **Track:** `20261227-coolify-webhook-deploy`
- **Type:** `chore`
- **Branch:** `chore/20261227-coolify-webhook-deploy`
- **Range:** `217569bd48f270724f46237f3711659ba9ad2e22..2b88c1df`
- **Date:** 2026-12-27
- **Verdict:** `PASS`

## Summary

The track adds the main-only `Notify Coolify` step after verified GHCR pushes,
pins its order, gating, env-only secret wiring, concurrency, curl flags, and
non-2xx failure exits in contract tests, and syncs all four living docs with no
secret leakage. All configured checks pass on the final tree per `integrated.md`.
Round 1 found F-1 (Medium), F-2 (Low), F-3 (Low); Phase R1 resolved all three.
Round 2 delta re-review found F-4 (Medium, test-assertion gap on the non-2xx
failure exits); Phase R2 resolved it and the final confirmation pass returned
`PASS` with zero findings.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| test | `bun test --parallel --timeout 120000` | pass | `integrated.md` @ `3b36c5d4` (6,096 pass / 2 skip / 0 fail) |
| deploy contract | `bun test scripts/deploy/server-image.test.ts --timeout 120000` | pass | `integrated.md` @ `3b36c5d4` (22 pass / 0 fail, 115 `expect()` calls) |
| docs truth | `bun test scripts/doc-truth.test.ts --timeout 120000` | pass | `integrated.md` @ `3b36c5d4` (16 pass / 0 fail) |
| lint + typecheck | `bun run check` | pass | `integrated.md` @ `3b36c5d4` (2,147 files clean; 25 pre-existing Biome warnings) |
| determinism gate | `bun run gate:determinism` | pass | `integrated.md` @ `3b36c5d4` |
| build | `bun run build` | pass | `integrated.md` @ `3b36c5d4` |

Freshness: `git diff --name-only 3b36c5d4..2b88c1df` contains only `conductor/`
state and evidence files; all reported check results are fresh.

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1, Phase R1 | `verification/phase-1.md`, `scripts/deploy/server-image.test.ts` | covered |
| FR-2 | P1.T1, Phase R1 | `scripts/deploy/server-image.test.ts` | covered |
| FR-3 | P1.T1, P1.T2, Phases R1–R2 | `scripts/deploy/server-image.test.ts` | covered |
| FR-4 | P2.T1, P2.T2, Phases R1–R2 | `scripts/deploy/server-image.test.ts` | covered |
| FR-5 | P3.T1 + primary conductor doc sync, Phase R1 | `scripts/doc-truth.test.ts`, `verification/phase-3.md` | covered |
| NFR-1 | P1.T1, P2.T2, Phase R1 | `scripts/deploy/server-image.test.ts` | covered |
| NFR-2 | P1.T1, P2.T2, Phase R1 | `scripts/deploy/server-image.test.ts` | covered |
| NFR-3 | P1.T1, P2.T2, Phase R1 | `scripts/deploy/server-image.test.ts` | covered |
| NFR-4 | P1.T1 | `scripts/deploy/server-image.test.ts`, docs | covered |
| AC-1 | P1.T1, Phase R1 | contract tests; post-merge AC-6 live check | covered structurally |
| AC-2 | P1.T1, P2.T2, Phase R1 | `scripts/deploy/server-image.test.ts` | covered structurally |
| AC-3 | P1.T1, Phases R1–R2 | `scripts/deploy/server-image.test.ts` | covered structurally |
| AC-4 | P2.T1, P2.T2, Phases R1–R2 | `bun run verify` | covered |
| AC-5 | P3.T1 + primary doc sync, Phase R1 | `bun test scripts/doc-truth.test.ts` | covered |
| AC-6 | documented post-merge | `verification/phase-3.md`, `plan.md` | post-merge by design |

## Findings

### Critical

- <none>

### High

- <none>

### Medium

- **F-1 — `curl --fail-with-body` exits `0` on HTTP `3xx`** (fixed in Phase R1,
  checkpoint `39687fb0`)
  - **File:** `.github/workflows/server-image.yml:117`
  - **What:** `--fail-with-body` only fails on status `>= 400`, so a `3xx` redirect from the webhook endpoint passes the step green without queuing a Coolify deployment.
  - **Why:** FR-3, AC-3, and the updated docs state that a non-`2xx` response fails the CI job; a `301`/`302`/`307`/`308` from a proxy or auth layer would silently pass.
  - **Resolution:** Kept the exact curl flags, env-only secrets, and single attempt while capturing `-o "$body" -w '%{http_code}'`, failing via `|| { status=$?; cat "$body"; exit "$status"; }` and rejecting anything outside `2[0-9][0-9]` with `::error::`, body output, and `exit 1`. Contract assertions pin the status capture and failure exits (F-4).
  - **Requirement:** FR-3, AC-3

- **F-4 — Contract test omitted failure-exit assertions** (fixed in Phase R2,
  checkpoint `3b36c5d4`)
  - **File:** `scripts/deploy/server-image.test.ts:378-382`
  - **What:** The F-1 contract assertions checked `%{http_code}`, the `case` guard, `::error::`, and `cat "$body"`, but not `exit "$status"` or `exit 1`.
  - **Why:** Deleting either exit line kept the test green while breaking the non-2xx failure guarantee.
  - **Resolution:** Added assertions for `status=$?`, `exit "$status"`, and the `*)` wildcard branch containing `exit 1`; round 3 confirmation pass returned `PASS` with no findings.
  - **Requirement:** FR-3, AC-3, AC-4

### Low

- **F-2 — `force=false` assertion matched only comments** (fixed in Phase R1,
  checkpoint `39687fb0`)
  - **File:** `scripts/deploy/server-image.test.ts:385-397`
  - **What:** `expect(workflow).toContain("force=false")` matched YAML comments rather than executable config.
  - **Resolution:** Replaced with executable invariants: no `force=true` in the deploy body or any `run:` body, and no reassignment of `COOLIFY_DEPLOY_WEBHOOK`.
  - **Requirement:** FR-4, NFR-2

- **F-3 — Runbook phrasing implies `latest` pushes on non-`main`** (fixed in Phase R1, checkpoint `39687fb0`)
  - **File:** `docs/runbooks/live-pvp-launch.md:63-67`
  - **Resolution:** Corrected to `pushes the <sha> tag (and latest on main), and on main only POSTs once to the Coolify force=false deploy webhook`.
  - **Requirement:** FR-5, AC-5

## Overrides

- <none>

## Plan compliance

All 3 phases are marked `verified` with checkpoints (`9010e28c`, `43b52bac`,
`18fe7072`), and review-fix phases R1 (`39687fb0`) and R2 (`3b36c5d4`) are
verified with evidence (`verification/phase-1.md`, `phase-2.md`, `phase-3.md`,
`phase-R1.md`, `phase-R2.md`, `integrated.md`). All 12 tasks are checked off.
Scope and `Touches` match the diff; primary-owned state/docs commits are within
primary ownership.

## Out of scope

- Pre-existing discrepancy: `spec.md` names `https://apex-api.ansyar.dev` while
  all living docs name `https://apex-api.ansyar-world.top`. Not introduced by
  this diff.
- Coolify-side configuration and post-merge live dispatch (AC-6) remain outside
  this branch by approved spec/plan design.

## Debt

- <none>

## Doc sync

`complete` — all four living docs (`README.md`, `conductor/tech-stack.md`,
`conductor/workflow.md`, `docs/runbooks/live-pvp-launch.md`) describe automatic
main-only Coolify deploy, the existing `COOLIFY_DEPLOY_WEBHOOK`/`COOLIFY_TOKEN`
secrets via `env:` only, no new secrets, single-attempt curl, and failed-webhook
CI behavior. Post-review sync performed in the final review commit.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS WITH FINDINGS | 0 | 0 | 1 | 2 | 0 (Phase R1 queued) |
| 2 | PASS WITH FINDINGS | 0 | 0 | 1 | 0 | F-1, F-2, F-3 (Phase R2 queued for F-4) |
| 3 | PASS | 0 | 0 | 0 | 0 | F-4 |
