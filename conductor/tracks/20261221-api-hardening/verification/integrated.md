# Integrated Verification

- **Track:** `20261221-api-hardening` - Harden ghost and leaderboard APIs: pagination, shared validation, rate limits, and sim-checked trust
- **Date:** 2026-12-21
- **Branch:** `fix/20261221-api-hardening`
- **Base commit:** `9cd59c711445bc61d868c5ac5c308aeed9f2a805`
- **Final phase checkpoint:** `ce46e15dcc4e37187f931b11b39c7cef3fe6485e` (Phase 3 squashed implementation, client, docs, and evidence)
- **Phase state commit:** `075efe49a31bda5a74c95da3043b1565664aa6b8`
- **Result:** verified

## Freshness decision

`git diff --name-only ce46e15d..HEAD -- . ':!conductor'` is empty: no non-conductor file changed since the Phase 3 checkpoint. Per the freshness-reuse rule, every verification layer proven in the Phase 3 primary verification is reused (citing `verification/phase-3.md` and checkpoint `ce46e15d`); only configured layers not already executed are run.

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| static (typecheck/lint) | `bun run check && biome check` (inside `bun run verify`, Phase 3 primary at `ce46e15d`) | 0 | No type errors in 1,957 files across 6 projects; Biome 25 existing warnings, 0 errors |
| unit (full suite) | `bun test --parallel --timeout 120000` (inside `bun run verify`, Phase 3 primary at `ce46e15d`) | 0 | 5,554 pass, 2 skip, 0 fail across 502 files; 734,278 expect() calls |
| determinism | `bun run gate:determinism` (inside `bun run verify`, Phase 3 primary at `ce46e15d`) | 0 | Determinism gate OK; seed-42 voxel/prop regeneration byte-identical |
| build | `bun run build` (Phase 3 primary at `ce46e15d`) | 0 | `@apex/client` production build passed (484 modules) |
| full gate | `bun run verify && bun run build` (Phase 3 primary) | 0 | Complete phase verification gate exited 0 |
| visual | not applicable: no user-facing UI or asset changes | n/a | API/types/docs change only; no UI redesign; client unit tests cover loader, board, Fight, and version-skip paths |

No additional configured layer was outstanding beyond the reused Phase 3 full gate. No new verification command was needed for the doc-only `conductor/workflow.md` update in `075efe49` (non-code documentation).

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | Shared body/auth helpers used by identity, saves, leaderboard, ghost routes; existing error shapes green. | `verification/phase-1.md`; Phase 1 checkpoint `e11fb8e9`; full suite green at `ce46e15d`. | pass |
| AC-2 | Shared per-IP fixed-window limiter; 429 + `Retry-After`; independent IPs; window reset; public exemptions; no side effects over limit. | `verification/phase-1.md`; rate-limit and route tests in full suite at `ce46e15d`. | pass |
| AC-3 | Boot env defaults/custom/invalid handling and app wiring. | `verification/phase-1.md`; env/boot tests in full suite at `ce46e15d`. | pass |
| AC-4 | Migration 0004 fresh/upgraded/no-op; health reports `0004_ghost_preview.sql`; preview persisted; legacy fallback. | `verification/phase-2.md`; Phase 2 checkpoint `247d256b`; full suite green at `ce46e15d`. | pass |
| AC-5 | Compact `/ghosts` rows include preview fields and omit `rival`/`stats`/`events`; single download remains full. | `verification/phase-2.md`; ghost tests in full suite at `ce46e15d`. | pass |
| AC-6 | Both list endpoints enforce limit/offset rules/errors and return correct `total`/`hasMore` with global ranks/ties. | `verification/phase-2.md`; pagination/leaderboard tests in full suite at `ce46e15d`. | pass |
| AC-7 | Current-version sim verification after auth; tampered/invalid returns 400 `invalid_ghost` without storage; wrong passphrase auth first; future version shape-only. | `verification/phase-3.md`; `apps/server/src/ghost/verify.ts`, route/fixture tests in full suite at `ce46e15d`. | pass |
| AC-8 | Client contract/types/tests accept compact previews and paging; loader/snapshot/preview/Fight/version-skip green; no visual redesign. | `verification/phase-3.md`; client API/ghost/board/spar tests in full suite at `ce46e15d`. | pass |
| AC-9 | README, `conductor/workflow.md`, `.env.example` accurately document env, proxy trust, 429, pagination/compact ghost, migration 0004, residual leaderboard trust. | `verification/phase-3.md`; `README.md`, `.env.example`, and primary-owned `conductor/workflow.md` update in `075efe49`. | pass |
| AC-10 | Full `bun run verify && bun run build` green; module cap green; no new dependency; in-process harnesses. | Phase 3 primary gate exit 0 at `ce46e15d`; module-size test in full suite; no `package.json`/`bun.lock` changes. | pass |

## Evidence

- `conductor/tracks/20261221-api-hardening/verification/phase-1.md`
- `conductor/tracks/20261221-api-hardening/verification/phase-2.md`
- `conductor/tracks/20261221-api-hardening/verification/phase-3.md`
- `.conductor/runs/20261221-api-hardening/phase-3-primary-verify.log` (local run log, not committed)
- `conductor/tracks/20261221-api-hardening/plan.md`

## Deviations

- Phase 3 rework 1 restored `conductor/workflow.md` to phase-base content because the phase state-ownership guard forbids subagent edits under `conductor/`; the primary applied the required FR-9 `conductor/workflow.md` documentation update in the Phase 3 completion state commit `075efe49`. The phase guard passed on `eb6c9c1e` before primary-owned reapplication.

## Notes

- Phase 1 checkpoint `e11fb8e9`; Phase 2 checkpoint `247d256b`; Phase 3 checkpoint `ce46e15d`.
- Visual verification is not applicable: the track is an API, types, tests, and documentation change with no user-facing UI or asset changes. Client tests cover compact preview/paging behavior without visual redesign.
