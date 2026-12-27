# Phase 1 Verification — Wire the Coolify deploy step

- **Track:** `20261227-coolify-webhook-deploy`
- **Phase:** 1 — Wire the Coolify deploy step
- **Date:** 2026-12-27
- **Branch:** `chore/20261227-coolify-webhook-deploy`
- **Base commit:** `aafe90e3`
- **Head commit:** `d20586f3`
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| setup | `bun install --frozen-lockfile` | 0 | Restored missing dev dependencies (`@types/bun`, `vite/client`, Biome, etc.); lockfile unchanged. |
| static | `bun -e '<Bun.YAML.parse + step/secret-hygiene assertions>'` (P1.T2) | 0 | YAML parses; step order `Verify -> Build the image -> Log in to GHCR -> Push the SHA tag -> Push the latest tag -> Report the published tag -> Notify Coolify`; `if: github.ref == 'refs/heads/main'`; both secrets wired only in `env:`; no `${{ secrets.` in any `run:` body; exact `curl --fail-with-body --silent --show-error --max-time 30 -X POST` and `Authorization: Bearer $COOLIFY_TOKEN`; no `--retry`; concurrency group unchanged. |
| static | `bun run check` | 0 | No type errors in 2,147 files across 6 projects. |
| unit | `bun run test:fast` | 0 | 5,696 pass, 2 skip, 0 fail across 396 files (includes `scripts/deploy/server-image.test.ts`). |

Phase verification command `bun run check && bun run test:fast` exited 0.

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | On a main server-image push or main dispatch, the GHCR SHA image is pushed and then the Coolify webhook returns HTTP 2xx with a queued deployment | `.github/workflows/server-image.yml` `Notify Coolify` step is last in the job, gated on `github.ref == 'refs/heads/main'`, after `bun run verify`, `docker build`, SHA push and `latest` push; single `curl --fail-with-body --silent --show-error --max-time 30 -X POST` to `$COOLIFY_DEPLOY_WEBHOOK` with `Authorization: Bearer $COOLIFY_TOKEN`. Live HTTP 2xx / queued deployment is post-merge proof in AC-6 (Phase 3). | verified (static wiring; live in AC-6) |
| AC-2 | A non-main `workflow_dispatch` makes no webhook call | Step `if: github.ref == 'refs/heads/main'` on `Notify Coolify` only; confirmed by `Bun.YAML.parse` assertion. | verified |
| AC-3 | A non-2xx response or timeout fails the job and logs contain no token or webhook URL | `--fail-with-body` fails on non-2xx and prints the response body; `--max-time 30` bounds hangs; `--silent --show-error` avoids verbose request dumping; env-only secret wiring with zero `${{ secrets.` interpolation in every `run:` body (asserted across all steps). Live log hygiene proof is AC-6 (Phase 3). | verified (static wiring; live in AC-6) |

Requirement coverage: FR-1, FR-2, FR-3, NFR-1, NFR-2, NFR-3 (and NFR-4 via the existing secret names, with no new secrets added).

## Evidence Paths

- `.github/workflows/server-image.yml` (task commit `d20586f3`: `chore(deploy): notify Coolify on verified main server images`)
- `conductor/tracks/20261227-coolify-webhook-deploy/verification/phase-1.md`

## Deviations

None. Changes stayed within `Touches` (`.github/workflows/server-image.yml`) plus this evidence file.

## Notes

- `bun run check` initially failed with TS2688 (`Cannot find type definition file for 'vite/client'` / `'bun'`) because dev dependencies were not installed in the checkout. `bun install --frozen-lockfile` restored them without changing `bun.lock`, and the phase verification command then passed on the first run.
- `force=false` is already part of the configured `COOLIFY_DEPLOY_WEBHOOK` secret; the step adds no retries and relies on the existing `concurrency: server-image-${{ github.ref }}` (cancel-in-progress) to avoid duplicate deploy queues.
- The deploy step's curl prints only the Coolify response body on failure; neither `$COOLIFY_DEPLOY_WEBHOOK` nor `$COOLIFY_TOKEN` is echoed.
- Live behavior (AC-1 HTTP 2xx / queued deployment, AC-6 log hygiene) cannot be exercised from an unmerged branch and is scheduled for Phase 3 after merge.

## Primary verification

- **Guard:** `phase_guard.py --track 20261227-coolify-webhook-deploy --phase 1 --reported-commits d20586f3,fee9cfea` → `ok: true`, `can_squash: true`, clean working tree, `state_violations: []`, `secret_violations: []`, `outside_touches: []`.
- **Independent command:** `bun run verify && bun run build` → exit 0 (`bun run check` 2,147 files clean; `bun test` 6,091 pass / 2 skip / 0 fail across 566 files; `biome check` 25 pre-existing warnings, no errors; `gate:determinism` OK; `@apex/client build` OK).
- **AC confirmation:** AC-2 (main-only `if: github.ref == 'refs/heads/main'`), AC-3 static wiring (`--fail-with-body`, `--silent --show-error`, `--max-time 30`, env-only secrets, no `${{ secrets.` inside `run:` bodies), and AC-1 static step ordering after verify/build/SHA push/latest push confirmed in `.github/workflows/server-image.yml`. Live HTTP 2xx / log-hygiene proof deferred to Phase 3 (AC-6, post-merge).
- **Result:** verified; no rework needed.
