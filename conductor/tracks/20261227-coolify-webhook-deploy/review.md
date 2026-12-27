# Review: Coolify Webhook Backend Deploy

- **Track:** `20261227-coolify-webhook-deploy`
- **Type:** `chore`
- **Branch:** `chore/20261227-coolify-webhook-deploy`
- **Range:** `217569bd48f270724f46237f3711659ba9ad2e22..12f43ce9`
- **Date:** 2026-12-27
- **Verdict:** `PASS WITH FINDINGS`

## Summary

The track cleanly adds the main-only `Notify Coolify` step after verified GHCR
pushes, pins its order, gating, env-only secret wiring, concurrency, and curl
flags in contract tests, and syncs all four living docs with no secret leakage.
All configured checks are fresh and passing per `integrated.md`. Strict mode
(`review.strict=true`) requires resolving the three review findings before the
PR: one Medium gap where `curl --fail-with-body` exits `0` on HTTP `3xx`, and
two Low issues (a comment-coupled `force=false` assertion and one runbook
phrasing inaccuracy).

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| test | `bun test --parallel --timeout 120000` | pass | `integrated.md` @ `12f43ce9` (6,095 pass / 2 skip / 0 fail) |
| deploy contract | `bun test scripts/deploy/server-image.test.ts --timeout 120000` | pass | `verification/phase-2.md` (21 pass) |
| docs truth | `bun test scripts/doc-truth.test.ts --timeout 120000` | pass | `verification/phase-3.md` and primary re-run (16 pass) |
| lint + typecheck | `bun run check` | pass | `integrated.md` @ `12f43ce9` (2,147 files clean; 25 pre-existing Biome warnings) |
| determinism gate | `bun run gate:determinism` | pass | `integrated.md` @ `12f43ce9` |
| build | `bun run build` | pass | `integrated.md` @ `12f43ce9` |

Freshness: `git diff --name-only 12f43ce9..HEAD -- . ':!conductor'` is empty;
results from `integrated.md` are reused.

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1 | `verification/phase-1.md`, `scripts/deploy/server-image.test.ts` | covered |
| FR-2 | P1.T1 | `scripts/deploy/server-image.test.ts` | covered |
| FR-3 | P1.T1, P1.T2, Phase R1 | `scripts/deploy/server-image.test.ts` | covered pending F-1 fix |
| FR-4 | P2.T1, P2.T2, Phase R1 | `scripts/deploy/server-image.test.ts` | covered pending F-2 fix |
| FR-5 | P3.T1 + primary conductor doc sync, Phase R1 | `scripts/doc-truth.test.ts`, `verification/phase-3.md` | covered pending F-3 fix |
| NFR-1 | P1.T1, P2.T2 | `scripts/deploy/server-image.test.ts` | covered |
| NFR-2 | P1.T1, P2.T2 | `scripts/deploy/server-image.test.ts` | covered |
| NFR-3 | P1.T1, P2.T2 | `scripts/deploy/server-image.test.ts` | covered |
| NFR-4 | P1.T1 | `scripts/deploy/server-image.test.ts`, docs | covered |
| AC-1 | P1.T1 | contract tests; post-merge AC-6 live check | covered structurally |
| AC-2 | P1.T1, P2.T2 | `scripts/deploy/server-image.test.ts` | covered structurally |
| AC-3 | P1.T1, Phase R1 | `scripts/deploy/server-image.test.ts` | covered pending F-1 fix |
| AC-4 | P2.T1, P2.T2 | `bun run verify` | covered |
| AC-5 | P3.T1 + primary doc sync | `bun test scripts/doc-truth.test.ts` | covered |
| AC-6 | documented post-merge | `verification/phase-3.md`, `plan.md` | post-merge by design |

## Findings

### Critical

- <none>

### High

- <none>

### Medium

- **F-1 — `curl --fail-with-body` exits `0` on HTTP `3xx`**
  - **File:** `.github/workflows/server-image.yml:117`
  - **What:** `--fail-with-body` only fails on status `>= 400`, so a `3xx` redirect from the webhook endpoint passes the step green without queuing a Coolify deployment.
  - **Why:** FR-3, AC-3, and the updated docs state that a non-`2xx` response fails the CI job; a `301`/`302`/`307`/`308` from a proxy or auth layer would silently pass.
  - **Fix:** Keep the exact curl flags and env-only secret wiring, but capture the response body and `%{http_code}` and fail on anything outside `2xx`, printing the body on `>= 400` failures. Update `scripts/deploy/server-image.test.ts` to assert `%{http_code}` and non-`2xx` rejection.
  - **Requirement:** FR-3, AC-3
  - **Test gap:** Contract test does not verify `3xx`/non-`2xx` rejection.

### Low

- **F-2 — `force=false` assertion matches only comments**
  - **File:** `scripts/deploy/server-image.test.ts:377`
  - **What:** `expect(workflow).toContain("force=false")` matches YAML comments in `server-image.yml:6` and `:107`, not executable config.
  - **Why:** Rewording a comment breaks the test while a real behavior change (overriding the webhook URL in `run:`) is not caught by this assertion.
  - **Fix:** Assert the executable negative invariant (`expect(body).not.toContain("force=true")`) or document that the assertion intentionally pins the documented webhook assumption.
  - **Requirement:** FR-4, NFR-2
  - **Test gap:** None beyond fragile comment-only coupling.

- **F-3 — Runbook phrasing implies `latest` pushes on non-`main`**
  - **File:** `docs/runbooks/live-pvp-launch.md:64`
  - **What:** `pushes the <sha> and latest tags, and on main only POSTs once...` implies `latest` is pushed on non-`main` dispatches too.
  - **Why:** `Push the latest tag` in `server-image.yml:98-102` is also gated on `github.ref == 'refs/heads/main'`.
  - **Fix:** Change to `pushes the <sha> tag (and latest on main), and on main only POSTs once to the Coolify force=false deploy webhook`.
  - **Requirement:** FR-5, AC-5
  - **Test gap:** None (`doc-truth.test.ts` does not parse runbook prose).

## Overrides

- <none>

## Plan compliance

All 3 phases are marked `verified` with checkpoints (`9010e28c`, `43b52bac`,
`18fe7072`) and evidence (`verification/phase-1.md`, `phase-2.md`, `phase-3.md`,
`integrated.md`). All 12 tasks are checked off. Scope and `Touches` match the
diff; primary-owned state/docs commits are within primary ownership.

## Out of scope

- Pre-existing discrepancy: `spec.md` names `https://apex-api.ansyar.dev` while
  all living docs name `https://apex-api.ansyar-world.top`. Not introduced by
  this diff.
- Coolify-side configuration and post-merge live dispatch (AC-6) remain outside
  this branch by approved spec/plan design.

## Debt

- <none — strict mode requires all findings fixed before the PR>

## Doc sync

`pending` — post-review sync after Phase R1 fixes and delta re-review.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS WITH FINDINGS | 0 | 0 | 1 | 2 | 0 (Phase R1 queued) |
