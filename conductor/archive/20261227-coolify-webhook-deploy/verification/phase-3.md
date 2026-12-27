# Phase 3 Verification — Docs sync and live proof

- **Track:** `20261227-coolify-webhook-deploy`
- **Phase:** 3 — Docs sync and live proof
- **Date:** 2026-12-27
- **Branch:** `chore/20261227-coolify-webhook-deploy`
- **Base commit:** `15f63253`
- **Head commit:** `5d6b7605` (task commit; evidence file committed separately on the track branch)
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| docs truth (phase verification) | `bun test scripts/doc-truth.test.ts --timeout 120000` | 0 | 16 pass, 0 fail, 47 `expect()` calls across 1 file; README Bun pin, species count, save version, module caps and workflow verification claims all agree with their sources. |
| static + unit + determinism (`verify_phase`) | `bun run verify && bun run build` | 0 | `bun run check` clean in 2,147 files across 6 projects; `bun test --parallel --timeout 120000` 6,095 pass / 2 skip / 0 fail across 566 files; Biome 25 pre-existing warnings (none introduced); `gate:determinism` OK; `@apex/client build` OK. |

Phase verification command `bun test scripts/doc-truth.test.ts --timeout 120000` exited 0.

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-5 | `bun test scripts/doc-truth.test.ts` passes and docs describe automatic Coolify deploy | `bun test scripts/doc-truth.test.ts --timeout 120000` exited 0 (16 pass / 0 fail). `README.md` ("The API container (Coolify)", "One-time setup") now describes the automatic `Notify Coolify` step after verified `main` builds, the single-attempt `curl --fail-with-body --silent --show-error --max-time 30 -X POST` to the existing `force=false` webhook, main-only gating (non-main dispatch never calls the webhook), HTTP 2xx meaning "queued" rather than finished, and the already-configured `COOLIFY_DEPLOY_WEBHOOK` / `COOLIFY_TOKEN` repository secrets passed only via `env:` (no new secrets, no values in logs). `docs/runbooks/live-pvp-launch.md` (sections 1, 2, 5) records the same trigger, failure behavior (failed webhook fails the CI job with the Coolify response body), and the rule to read `Server image` run logs for variable/secret *names* only, never values. Primary syncs `conductor/tech-stack.md` and `conductor/workflow.md` outside this phase's commit range. | verified |
| AC-6 | One live `workflow_dispatch` on `main` after merge queues a Coolify deployment with no secret leakage in logs | **Post-merge by design:** the `Notify Coolify` step is gated on `github.ref == 'refs/heads/main'` in `.github/workflows/server-image.yml`, so it cannot be exercised from this unmerged branch. Recorded for the primary/owner after merge: `gh workflow run server-image.yml --ref main -R mansyar/apex-league`, then `gh run view <id>` to confirm the `Notify Coolify` step succeeds (HTTP 2xx queued deployment) and that neither `COOLIFY_DEPLOY_WEBHOOK` nor `COOLIFY_TOKEN` appears in the logs. | post-merge (deferred by design) |

Requirement coverage: FR-5 (all four living docs, with `conductor/tech-stack.md` and `conductor/workflow.md` synced by the primary), AC-5, AC-6 (post-merge record), NFR-4 (existing `COOLIFY_DEPLOY_WEBHOOK` and `COOLIFY_TOKEN` secrets only; no new secrets created or documented as required).

## Evidence Paths

- `README.md` (task commit `5d6b7605`: `docs(deploy): Sync living docs with automatic Coolify deploy`)
- `docs/runbooks/live-pvp-launch.md` (same task commit)
- `conductor/tracks/20261227-coolify-webhook-deploy/verification/phase-3.md`

## Deviations

None. Edits stayed within `Touches` (`README.md`, `docs/runbooks/live-pvp-launch.md`) plus this evidence file; `conductor/**` was touched only for this evidence file.

## Notes

- The `One-time setup` line in `README.md` was narrowed to "two client-deploy repository secrets plus one repository variable" with a link to the API container section, so it does not contradict the two already-configured Coolify deploy secrets documented below.
- No secret values, webhook URLs, or tokens were added to any file or log; only secret/variable names appear in the docs.
- AC-6 live proof remains the post-merge owner check (plan.md Integrated Verification note and spec.md AC-6); this phase verified the docs contract and recorded the exact post-merge commands rather than attempting a main-only dispatch from the branch.

## Primary verification

- **Guard:** `python C:\Users\Ansyar\.config\opencode\skills\conductor-implement\scripts\phase_guard.py --track 20261227-coolify-webhook-deploy --phase 3 --reported-commits 5d6b7605,46240778` → `ok: true`, `can_squash: true`, clean tree, no state/secret/Touches violations.
- **`verify_phase`:** `bun run verify && bun run build` → exit 0 (`bun run check` clean in 2,147 files across 6 projects; 6,095 pass / 2 skip / 0 fail across 566 files; Biome 25 pre-existing warnings, none introduced; `gate:determinism` OK; `@apex/client build` OK).
- **ACs:** AC-5 verified via `bun test scripts/doc-truth.test.ts --timeout 120000` (16 pass / 0 fail) and doc review; AC-6 is post-merge by design (main-only webhook), with exact commands recorded above.
- **Primary-owned docs:** `conductor/tech-stack.md` and `conductor/workflow.md` are synced by the primary outside this phase's commit range so the deterministic ownership guard sees only subagent `Touches` plus evidence.
