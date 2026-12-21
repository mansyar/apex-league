## Summary

Hardens the Apex League API against the remaining production gaps from finding #7 / RM-30. It returns compact, paginated ghost board rows with a persisted preview migration, paginates leaderboards with a shared validated query contract, extracts shared body-parsing and passphrase-refusal helpers, replay-verifies current-version ghost uploads through `@apex/sim` after auth, and adds a configurable pre-parse per-IP fixed-window rate limiter to all eight HTTP auth/write routes.

## Track

- **ID:** `20261221-api-hardening`
- **Type:** `bug`
- **Spec:** [`conductor/archive/20261221-api-hardening/spec.md`](conductor/archive/20261221-api-hardening/spec.md)
- **Plan:** [`conductor/archive/20261221-api-hardening/plan.md`](conductor/archive/20261221-api-hardening/plan.md)
- **Review:** [`conductor/archive/20261221-api-hardening/review.md`](conductor/archive/20261221-api-hardening/review.md)
- **Integrated verification:** [`conductor/archive/20261221-api-hardening/verification/integrated.md`](conductor/archive/20261221-api-hardening/verification/integrated.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Shared Request Helpers and Per-IP Rate Limiting | Shared body/auth helpers, env parsing, and per-IP fixed-window limiter | verified | `e11fb8e9` | `RATE_LIMIT_MAX` default 60, `RATE_LIMIT_WINDOW_MS` default 60000; invalid values fail boot naming the variable. Primary fixed pre-existing metadata formatting before the gate rerun. |
| 2: Compact Ghost Board, Pagination, and Preview Migration | Migration 0004, compact paginated `/ghosts`, paginated leaderboard with global ranks | verified | `247d256b` | Added `0004_ghost_preview.sql` nullable `preview`, payload fallback for legacy rows, shared pagination parser (default/max 100, offset 0), and `{entries,total,limit,offset,hasMore}`. |
| 3: Sim-Checked Ghost Trust, Client Contract, and Documentation | Current-version sim verification, client compact preview/paging types, docs | verified | `ce46e15d` | Reused `@apex/sim` `verifyGhostBundle` after auth (400 `invalid_ghost` without storage); non-current versions shape-only; Rework 1 restored `workflow.md` for primary ownership. |
| R1: Review Fixes | Fix review F1–F4 | verified | `6a12375d` | Moved rate limiting into a pre-parse `onRequest` guard with CORS on 429; fixed map eviction order; added `BoardPayload` paging fields; removed unused `previewJson`. Updated `board/fetch.test.ts` fixture for new required fields. |
| R2: Review Fixes | Fix review F5 | verified | `f88efca2` | Matched both `GET` and `HEAD` for save pull endpoints so Elysia's HEAD fallback shares the rate-limit bucket; added matcher and route regression tests. |

## Requirements

- [x] `FR-1` — `GET /ghosts` returns compact preview rows (`simVersion`, `seed`, `day`, `round`, `player:{name,element,kit}`) omitting `rival`/`stats`/`events`; `GET /trainers/:id/ghost` remains the full bundle (tests: `apps/server/src/ghost/store.test.ts`, `ghost/routes.test.ts`).
- [x] `FR-2` — Both list endpoints validate `limit` (default 100, max 100) and `offset` (default 0) with 400 `invalid_limit`/`invalid_offset`, return `{entries,total,limit,offset,hasMore}` with global competition ranks, and preserve leaderboard `category` (`http/pagination.test.ts`, leaderboard/ghost route and store tests).
- [x] `FR-3` — Migration `0004_ghost_preview.sql` adds nullable `preview`; uploads persist preview; listing reads preview without payloads; legacy null previews fall back to payload parsing; health reports `0004_ghost_preview.sql` (`migrate.test.ts`, `ghost/schema.test.ts`, `ghost/store.test.ts`, `app.test.ts`, `db.test.ts`, `boot.test.ts`).
- [x] `FR-4` — Current-`SIM_VERSION` ghost uploads verify through `@apex/sim` `verifyGhostBundle` after auth; tampered/unverifiable returns 400 `{error:"invalid_ghost",field:"ghost"}` without storing; future versions stay shape-only (`ghost/verify.ts`, `ghost/routes.test.ts`).
- [x] `FR-5` — Shared body-parsing and passphrase-refusal helpers used by identity, saves, leaderboard, and ghost routes with preserved error shapes (`http/body.ts`, `identity/refuse.ts`, route tests).
- [x] `FR-6` — Pre-parse per-IP fixed-window limiter with one shared bucket across the eight covered routes, 429 `{error:"rate_limited"}` + integer `Retry-After`, proxy-aware client key, injectable clock/key resolver, bounded/pruned map, exempt public GETs/health/live, no IP/secret logging (`http/rate-limit.ts`, `http/rate-limit-routes.test.ts`).
- [x] `FR-7` — Boot env parses `RATE_LIMIT_MAX` and `RATE_LIMIT_WINDOW_MS` with defaults and positive-safe-integer validation naming invalid variables (`env.ts`, `env.test.ts`, `boot.test.ts`).
- [x] `FR-8` — Client contract/types/tests accept compact preview rows and paging metadata; loader/snapshot/preview/Fight/version-skip paths covered; no visual redesign (`client/src/cloud/api.ts`, `cloud/ghosts.ts`, board/spar tests).
- [x] `FR-9` — README, `conductor/workflow.md`, and `.env.example` document rate-limit env/defaults, proxy trust, 429 behavior, pagination/compact ghost contract, migration 0004, sim verification, and residual leaderboard self-report trust.
- [x] `NFR-1` — No game save schema/wire change; migration 0004 clean fresh/upgrade/no-op.
- [x] `NFR-2` — No secrets/payloads/IPs in logs or bodies; ghost sim verification runs after auth and before storage.
- [x] `NFR-3` — Bounded pages/limiter memory, payload-free previewed rows, caught sim exceptions, deterministic ranks.
- [x] `NFR-4` — In-process tests, injected clock/resolver, no new runtime dependencies, server source modules under 12 KB cap.
- [x] `NFR-5` — Default first-100 responses, existing error shapes, full single-ghost download, future-version behavior, CORS, and health behavior preserved.
- [x] `NFR-6` — Shared helpers are the single implementation; no unrelated refactor; docs match code names/defaults.
- [x] `AC-1` — Shared helpers used by all four route modules; existing route status/error shapes pass.
- [x] `AC-2` — Covered routes share one bucket; 429 + `Retry-After`; independent IPs/window rollover/public exemptions; no handler/DB/log side effects; malformed bodies consume the bucket; HEAD save-pull fallback covered.
- [x] `AC-3` — Env defaults/custom/invalid boot tests and app wiring.
- [x] `AC-4` — Fresh/upgraded 0003→0004 migration, schema/health update, preview persistence, legacy fallback.
- [x] `AC-5` — Compact `/ghosts` rows omit `rival`/`stats`/`events`; single download remains full.
- [x] `AC-6` — Limit/offset validation, paging metadata, global ranks/ties, and client paging contract across both list endpoints.
- [x] `AC-7` — Valid current-version sim bundle uploads; tampered/invalid returns 400 without overwriting; wrong passphrase auth first; future version shape-only stored/listed.
- [x] `AC-8` — Client loader/board/spar tests pass with compact previews and paging; Fight/version-skip paths intact.
- [x] `AC-9` — README/workflow/`.env.example` accurately document new env vars, defaults, proxy trust, 429, paging/compact ghost contract, migration, residual score trust.
- [x] `AC-10` — Full `bun run verify && bun run build` green; module-size cap green; no new dependency; in-process harnesses only.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| static (typecheck/lint) | `bun run verify && bun run build` | pass — no type errors in 1,957 files across 6 projects; Biome 25 existing warnings, 0 errors | [`verification/integrated.md`](conductor/archive/20261221-api-hardening/verification/integrated.md) |
| unit | `bun run verify && bun run build` | pass — 5,562 pass, 2 skip, 0 fail across 502 files; 734,379 expect calls | [`verification/phase-R2.md`](conductor/archive/20261221-api-hardening/verification/phase-R2.md) |
| determinism | `bun run verify && bun run build` | pass — determinism gate OK | [`verification/integrated.md`](conductor/archive/20261221-api-hardening/verification/integrated.md) |
| build | `bun run verify && bun run build` | pass — `@apex/client` build passed (484 modules) | [`verification/phase-R2.md`](conductor/archive/20261221-api-hardening/verification/phase-R2.md) |
| full gate | `bun run verify && bun run build` | pass (exit 0) after final review fixes | [`verification/phase-R2.md`](conductor/archive/20261221-api-hardening/verification/phase-R2.md) |
| visual | not applicable — no user-facing UI/assets changed | n/a | Client changes are API types/docs/tests only |

## Review

- **Verdict:** `PASS`
- **Rounds:** 3 (Round 1 BLOCK: F1–F4; Round 2 BLOCK: F5; Round 3 PASS with zero findings)
- **Fixed:** 5 findings
- **Accepted/deferred:** 0

## Deviations and risks

- Phase R1 added `apps/client/src/board/fetch.test.ts` to fixture updates because adding required `BoardPayload` paging fields broke its typecheck; reviewed and accepted as a non-blocking deviation.
- Under unrelated heavy CPU contention, the pre-existing `apps/client/src/roster.test.ts` 20s Bun parallel timeout failed transiently in earlier local gate attempts; the isolated suite passed and the exact gate subsequently passed with no code changes. The final R2 gate passed on the first attempt.
- Leaderboard scores remain client self-reported plausibility-capped values; residual trust boundary is documented in README/workflow.
- The rate-limit client key trusts the first valid `X-Forwarded-For` address; the API must stay behind the Coolify proxy as documented.
- Limiter state is per-process in-memory for the single-replica deployment and resets on restart.

## Follow-ups

- none

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>

# Squash commit
git revert --no-edit <squash-commit>
```

Migration `0004_ghost_preview.sql` adds a nullable `preview` column to `ghost_bests`. Reverting the application code is safe with the column present because legacy/preview-null rows fall back to parsing `payload`; no destructive data migration is needed. The migration remains recorded in the schema ledger after a code revert.
