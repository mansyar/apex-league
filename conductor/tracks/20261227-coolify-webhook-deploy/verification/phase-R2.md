# Phase R2 Verification — Review Fixes (F-4)

- **Track:** `20261227-coolify-webhook-deploy`
- **Base:** `4dc2b00e`
- **Finding:** `F-4` (Medium, round 2 delta re-review) — contract assertions in `scripts/deploy/server-image.test.ts` did not pin `exit "$status"` and `exit 1`, so deleting either failure exit in `.github/workflows/server-image.yml` would leave the contract green while breaking the non-2xx failure guarantee.

## Fix

Added three assertions to `a single bounded curl fails the job on non-2xx or timeout` in `scripts/deploy/server-image.test.ts`:

- `expect(body).toContain("status=$?")`
- `expect(body).toContain('exit "$status"')`
- `expect(body).toContain('*) echo "::error::Coolify webhook returned HTTP $code" >&2; cat "$body"; exit 1 ;;')`

## Verification

| Layer | Command | Result |
| --- | --- | --- |
| deploy contract | `bun test scripts/deploy/server-image.test.ts --timeout 120000` | pass (22 pass / 0 fail, 115 expect() calls) |
| full suite + check + lint + determinism | `bun run verify` | pass (6,096 pass / 2 skip / 0 fail across 566 files; 2,147 files typecheck clean; 25 pre-existing Biome warnings; determinism gate OK) |
| build | `bun run build` | pass (`@apex/client build` OK) |

Combined `bun run verify && bun run build` exited `0`.

## Acceptance criteria

- **FR-3 / AC-3 / AC-4:** contract now pins both failure exits (`exit "$status"` for curl errors/timeouts, `exit 1` for non-2xx HTTP codes), so the non-2xx failure guarantee cannot regress without failing the contract test.
- **AC-6:** post-merge live `workflow_dispatch` remains by approved spec/plan design (main-only webhook step).

## Deviations / blockers

- None. Touches limited to `scripts/deploy/server-image.test.ts` plus this evidence file.
