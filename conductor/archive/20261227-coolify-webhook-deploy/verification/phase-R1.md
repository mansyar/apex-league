# Phase R1 Verification — Review Fixes

- **Track:** `20261227-coolify-webhook-deploy`
- **Phase:** R1 — Review Fixes
- **Date:** 2026-12-27
- **Branch:** `chore/20261227-coolify-webhook-deploy`
- **Base commit:** `452f2f72`
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| integrated verify + build | `bun run verify && bun run build` | 0 | `bun run check` clean in 2,147 files across 6 projects; `bun test --parallel --timeout 120000` 6,096 pass / 2 skip / 0 fail across 566 files; Biome 25 pre-existing warnings (none introduced); `gate:determinism` OK; `@apex/client build` OK. |
| deploy contract | `bun test scripts/deploy/server-image.test.ts --timeout 120000` | 0 | 22 pass, 0 fail, 112 `expect()` calls across 1 file (up from 21 pass / 108 `expect()` calls before R1). |
| docs truth | `bun test scripts/doc-truth.test.ts --timeout 120000` | 0 | 16 pass, 0 fail, 47 `expect()` calls across 1 file. |
| parsed step inspection | `bun -e '...Bun.YAML.parse(...)...'` | 0 | `Notify Coolify` `if`, `env`, and multiline `run` body parse cleanly through `Bun.YAML`; env-only secret wiring and the new status guard confirmed. |

All phase verification commands exited 0.

## Review Findings Resolved

- **F-1 (Medium, FR-3 / AC-3) — `curl --fail-with-body` exits `0` on HTTP `3xx`:** resolved in `.github/workflows/server-image.yml` (`Notify Coolify`). The exact curl flags (`curl --fail-with-body --silent --show-error --max-time 30 -X POST`), env-only secret wiring, and single attempt are preserved. The step now creates a temporary body file (`body="$(mktemp)"`, cleaned up by `trap 'rm -f "$body"' EXIT`), captures `-o "$body" -w '%{http_code}'` into `code`, and guards with `case "$code" in 2[0-9][0-9]) ;; *) echo "::error::Coolify webhook returned HTTP $code" >&2; cat "$body"; exit 1 ;; esac`. On curl's own non-zero exit, `|| { status=$?; cat "$body"; exit "$status"; }` prints the captured body and preserves curl's exit code. No secret value or webhook URL is echoed; only the HTTP status code and response body appear on failure. `scripts/deploy/server-image.test.ts` now asserts `%{http_code}`, `-o "$body"`, the `case "$code" in` / `2[0-9][0-9]) ;;` 2xx guard, `::error::Coolify webhook returned HTTP $code`, `cat "$body"`, and no `--retry`.
- **F-2 (Low, FR-4 / NFR-2) — `force=false` assertion matched only comments:** resolved by removing `expect(workflow).toContain("force=false")` and adding a dedicated contract test `no run body overrides the force=false webhook` that asserts the `Notify Coolify` body and every `run:` body contain no `force=true` and never reassign `COOLIFY_DEPLOY_WEBHOOK`. A short inline comment records that `force=false` lives in the existing webhook secret.
- **F-3 (Low, FR-5 / AC-5) — runbook implied `latest` pushes on non-`main`:** resolved in `docs/runbooks/live-pvp-launch.md` section 1 to `pushes the <sha> tag (and latest on main), and on main only POSTs once to the Coolify force=false deploy webhook`, matching `.github/workflows/server-image.yml` (`Push the latest tag` is gated on `github.ref == 'refs/heads/main'`) and `README.md`.

## Acceptance Criteria Coverage

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-3 | A non-2xx response or timeout fails the job and logs contain no token or webhook URL | `.github/workflows/server-image.yml` 2xx `case` guard + curl-exit body printing; `scripts/deploy/server-image.test.ts` asserts `%{http_code}`, 2xx guard, body printing, env-only secrets, no `--retry`; 22/22 deploy contract tests pass | verified structurally |
| AC-4 | `bun run verify` passes, including contract assertions that fail on regression | `bun run verify && bun run build` exit 0 (6,096 pass / 2 skip / 0 fail); deploy contract 22/22 pass | verified |
| AC-5 | `bun test scripts/doc-truth.test.ts` passes and docs describe automatic Coolify deploy | `bun test scripts/doc-truth.test.ts --timeout 120000` exit 0 (16 pass / 0 fail); runbook `latest` phrasing corrected | verified |

Requirement coverage: FR-3, FR-4, FR-5, NFR-1, NFR-2, NFR-3, NFR-4 retained; F-1/F-2/F-3 resolved. AC-1, AC-2, AC-6 remain covered as in prior phases (AC-6 post-merge by design).

## Evidence Paths

- `.github/workflows/server-image.yml` (`Notify Coolify` step)
- `scripts/deploy/server-image.test.ts` (`the verified main image notifies Coolify` suite)
- `docs/runbooks/live-pvp-launch.md` (section 1, `Server image auto-deploy is understood`)
- `conductor/tracks/20261227-coolify-webhook-deploy/verification/phase-R1.md`

## Deviations

None. Edits stayed within `Touches` (`.github/workflows/server-image.yml`, `scripts/deploy/server-image.test.ts`, `docs/runbooks/live-pvp-launch.md`) plus this evidence file; no `conductor/**` state files were edited.

## Notes

- Shell guard uses bash (GitHub Actions default for `run:`), `-eo pipefail`; the `||` branch protects the assignment from `errexit`, `status=$?` preserves curl's exit code, and the `EXIT` trap's `rm -f` does not override the exit status.
- A `3xx` response now fails with the `::error::` annotation and response body even though `--fail-with-body` alone would exit `0`; `4xx`/`5xx` and timeouts fail with curl's status and the captured body.
- No secret values, webhook URLs, or tokens were added to any file or log; only secret names appear in workflow source and docs.
- AC-6 live `workflow_dispatch` remains the post-merge owner check per `plan.md` and `spec.md`.

## Primary verification

- **Diff inspection:** `git diff 452f2f72..HEAD -- . ':!conductor'` reviewed in full; `git diff --check` clean; no secret values or URLs introduced.
- **`verify_phase`:** `bun run verify && bun run build` exited 0 on the final tree (`bun run check` clean in 2,147 files across 6 projects; 6,096 pass / 2 skip / 0 fail across 566 files, 846,196 `expect()` calls; Biome 25 pre-existing warnings, none introduced; `gate:determinism` OK; `@apex/client build` OK).
- **Findings:** F-1 (Medium), F-2 (Low), F-3 (Low) individually confirmed resolved against the diff and contract tests (22 pass / 0 fail); doc-truth 16 pass / 0 fail.
- **Touches:** `.github/workflows/server-image.yml`, `scripts/deploy/server-image.test.ts`, `docs/runbooks/live-pvp-launch.md`, plus this evidence file; no `conductor/**` state files touched by the fixer.
