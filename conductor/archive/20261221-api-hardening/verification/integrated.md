# Integrated Verification

- **Track:** `20261221-api-hardening` - Harden ghost and leaderboard APIs: pagination, shared validation, rate limits, and sim-checked trust
- **Date:** 2026-12-21
- **Branch:** `fix/20261221-api-hardening`
- **Base commit:** `9cd59c711445bc61d868c5ac5c308aeed9f2a805`
- **Final code checkpoint:** `f88efca2e9f89848322e55e744acffb32c1e9a9c` (Phase R2 squashed review-fix implementation, including F1–F5 fixes and evidence)
- **Phase state commit:** `07df11f28c9fe32fa8b06ed41886a63629378923`
- **Result:** verified

## Freshness decision

The original integrated verification reused the Phase 3 gate at `ce46e15d`. Review fix rounds R1 and R2 changed non-conductor files after that checkpoint (pre-parse `onRequest` rate-limit guard, `GET`/`HEAD` save-pull matching, client `BoardPayload` paging fields, removed unused `previewJson`, and associated tests), so this record is updated to the final post-fix gate. At the final code checkpoint `f88efca2`, `git diff --name-only f88efca2..HEAD -- . ':!conductor'` is empty: no non-conductor file changed after the R2 verification surfaced here. Every configured layer is proven by the independent primary `bun run verify && bun run build` run at `f88efca2` (content-equivalent to squashed checkpoint `f88efca2`; logged at `.conductor/runs/20261221-api-hardening/phase-R2-primary-verify.log`) and reused in Round 3 review.

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| full gate | `bun run verify && bun run build` (primary rerun at `7b11987b`, squash-equivalent to `f88efca2`) | 0 | Complete post-review-fix verification gate exited 0 |
| static (typecheck/lint) | `bun run check && biome check` (inside the full gate) | 0 | No type errors in 1,957 files across 6 projects; Biome 25 existing warnings, 0 errors |
| unit (full suite) | `bun test --parallel --timeout 120000` (inside the full gate) | 0 | 5,562 pass, 2 skip, 0 fail across 502 files; 734,379 expect() calls |
| determinism | `bun run gate:determinism` (inside the full gate) | 0 | Determinism gate OK; seed-42 voxel/prop regeneration byte-identical |
| build | `bun run build` (inside the full gate) | 0 | `@apex/client` production build passed (484 modules) |
| targeted rate-limit suites | `bun test apps/server/src/http/rate-limit.test.ts apps/server/src/http/rate-limit-routes.test.ts` | 0 | 23 pass, 0 fail, 423 expect() calls (HEAD fallback, pre-parse guard, CORS, malformed/semantic JSON, evictions) |
| module size | `bun test apps/server/src/module-size.test.ts` | 0 | 5 pass, 0 fail, 17 expect() calls; all server source modules within the 12 KB cap |
| visual | not applicable: no user-facing UI or asset changes | n/a | API/types/docs change only; no UI redesign; client unit tests cover loader, board, Fight, and version-skip paths |

No additional configured layer was outstanding beyond the full post-review-fix gate. The post-review documentation sync was state/doc-only (`review.md` Doc sync `none`, metadata `doc_sync: none`); no product/spec/tech-stack/guideline document changed and no verification layer was affected.

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | Shared body/auth helpers used by identity, saves, leaderboard, ghost routes; existing error shapes green. | `verification/phase-1.md`; Phase 1 checkpoint `e11fb8e9`; full suite green at `f88efca2`. | pass |
| AC-2 | Shared per-IP fixed-window limiter; 429 + `Retry-After`; independent IPs; window reset; public exemptions; no side effects over limit; malformed bodies still consume the bucket; `HEAD` save pull fallback covered. | `verification/phase-1.md`, `verification/phase-R1.md`, `verification/phase-R2.md`; rate-limit/route tests in full suite at `f88efca2` (23 targeted pass, 423 expect calls). | pass |
| AC-3 | Boot env defaults/custom/invalid handling and app wiring. | `verification/phase-1.md`; env/boot tests in full suite at `f88efca2`. | pass |
| AC-4 | Migration 0004 fresh/upgraded/no-op; health reports `0004_ghost_preview.sql`; preview persisted; legacy fallback. | `verification/phase-2.md`; Phase 2 checkpoint `247d256b`; full suite green at `f88efca2`. | pass |
| AC-5 | Compact `/ghosts` rows include preview fields and omit `rival`/`stats`/`events`; single download remains full. | `verification/phase-2.md`; ghost tests in full suite at `f88efca2`. | pass |
| AC-6 | Both list endpoints enforce limit/offset rules/errors and return correct `total`/`hasMore` with global ranks/ties. | `verification/phase-2.md`; `verification/phase-R1.md`; pagination/leaderboard/client tests in full suite at `f88efca2`. | pass |
| AC-7 | Current-version sim verification after auth; tampered/invalid returns 400 `invalid_ghost` without storage; wrong passphrase auth first; future version shape-only. | `verification/phase-3.md`; `apps/server/src/ghost/verify.ts`, route/fixture tests in full suite at `f88efca2`. | pass |
| AC-8 | Client contract/types/tests accept compact previews and paging; loader/snapshot/preview/Fight/version-skip green; no visual redesign. | `verification/phase-3.md`, `verification/phase-R1.md`; client API/ghost/board/spar tests in full suite at `f88efca2`. | pass |
| AC-9 | README, `conductor/workflow.md`, `.env.example` accurately document env, proxy trust, 429, pagination/compact ghost, migration 0004, residual leaderboard trust. | `verification/phase-3.md`; `README.md`, `.env.example`, and primary-owned `conductor/workflow.md` update in `075efe49`. | pass |
| AC-10 | Full `bun run verify && bun run build` green; module cap green; no new dependency; in-process harnesses. | Independent post-review gate exit 0 at `f88efca2`: 5,562 pass / 2 skip / 0 fail; module-size test green; no `package.json`/`bun.lock` changes. | pass |

## Evidence

- `conductor/tracks/20261221-api-hardening/verification/phase-1.md`
- `conductor/tracks/20261221-api-hardening/verification/phase-2.md`
- `conductor/tracks/20261221-api-hardening/verification/phase-3.md`
- `conductor/tracks/20261221-api-hardening/verification/phase-R1.md`
- `conductor/tracks/20261221-api-hardening/verification/phase-R2.md`
- `conductor/tracks/20261221-api-hardening/review.md`
- `.conductor/runs/20261221-api-hardening/phase-R1-primary-verify.log` (local run log, not committed)
- `.conductor/runs/20261221-api-hardening/phase-R2-primary-verify.log` (local run log, not committed)
- `conductor/tracks/20261221-api-hardening/plan.md`

## Deviations

- Phase 3 rework 1 restored `conductor/workflow.md` to phase-base content because the phase state-ownership guard forbids subagent edits under `conductor/`; the primary applied the required FR-9 `conductor/workflow.md` documentation update in the Phase 3 completion state commit `075efe49`. The phase guard passed on `eb6c9c1e` before primary-owned reapplication.
- Phase R1 added `apps/client/src/board/fetch.test.ts` to the client fixture updates because the new required `BoardPayload` paging fields made that existing board fixture fail typecheck; verified as a documented non-blocking deviation and confirmed by Round 2/3 review.
- Under unrelated heavy CPU contention, the pre-existing `apps/client/src/roster.test.ts` 20s Bun parallel timeout failed transiently in earlier local gate attempts; the isolated suite passed and the exact gate subsequently passed with no code changes. The final R2 gate passed on the first attempt.
- Review fix rounds: Round 1 BLOCK (F1–F4) fixed in Phase R1; Round 2 BLOCK (F5) fixed in Phase R2; Round 3 PASS with zero findings.

## Notes

- Checkpoints: Phase 1 `e11fb8e9`; Phase 2 `247d256b`; Phase 3 `ce46e15d`; Phase R1 `6a12375d`; Phase R2 `f88efca2`. Review: Round 3 `PASS` (`ec5696cb` record commit).
- Visual verification is not applicable: the track is an API, types, tests, and documentation change with no user-facing UI or asset changes. Client tests cover compact preview/paging behavior without visual redesign.
