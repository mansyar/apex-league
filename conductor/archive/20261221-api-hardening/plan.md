# Harden ghost and leaderboard APIs: pagination, shared validation, rate limits, and sim-checked trust — Implementation Plan

> **Branch:** `fix/20261221-api-hardening`
> **Base:** `main` @ `9cd59c711445bc61d868c5ac5c308aeed9f2a805`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Shared Request Helpers and Per-IP Rate Limiting

- **Goal:** Shared body/auth helpers replace per-route duplicates with unchanged error shapes, a fixed-window per-IP limiter applies to every HTTP auth/write route, and boot env parses/validates its limits.
- **Depends on:** none
- **Covers:** FR-5, FR-6, FR-7; NFR-2, NFR-4, NFR-6; AC-1, AC-2, AC-3
- **Touches:** `apps/server/src/http/body.ts` (new), `apps/server/src/identity/refuse.ts` (new), `apps/server/src/http/rate-limit.ts` (new), `apps/server/src/{app.ts,env.ts,main.ts}`, `apps/server/src/{identity,saves,leaderboard,ghost}/routes.ts`, server tests
- **Verification:** `bun run verify && bun run build`
- **Status:** verified

- [x] **P1.T1: Extract shared body-parsing and passphrase-refusal helpers** - covers: FR-5
  - [x] **P1.T1.1: Add shared body/auth helpers** preserving route-specific 409 `field` behavior and identity claim rejection shape.
  - [x] **P1.T1.2: Replace duplicated helpers** in identity, saves, leaderboard, and ghost routes; keep existing error-shape tests green.
- [x] **P1.T2: Implement fixed-window per-IP limiter and client-key resolution** - covers: FR-6
  - [x] **P1.T2.1: Add injectable-clock/key-resolver limiter** with one shared bucket, bounded/pruned map, 429 `rate_limited`, and integer `Retry-After`.
  - [x] **P1.T2.2: Add limiter tests** for limit boundary, window reset, independent IPs, proxy header fallback, exempt routes, and no handler/DB/log side effects.
- [x] **P1.T3: Validate boot env and wire limiter across covered HTTP routes** - covers: FR-6, FR-7
  - [x] **P1.T3.1: Parse `RATE_LIMIT_MAX` / `RATE_LIMIT_WINDOW_MS`** with defaults, positive-integer validation, boot failures naming the variable, and wire through `main.ts`/`createApp`.
  - [x] **P1.T3.2: Apply limiter to all eight covered HTTP auth/write routes** before handler/Argon2/DB work; confirm public GETs, `/health`, and `/live` are exempt.

**Result:** verified
**Checkpoint:** e11fb8e9
**Evidence:** conductor/tracks/20261221-api-hardening/verification/phase-1.md

## Phase 2: Compact Ghost Board, Pagination, and Preview Migration

- **Goal:** Migration 0004 persists previews, both list endpoints implement validated limit/offset with global ranks and paging metadata, and `/ghosts` returns compact preview rows.
- **Depends on:** Phase 1
- **Covers:** FR-1, FR-2, FR-3; NFR-1, NFR-3, NFR-5; AC-4, AC-5, AC-6
- **Touches:** `apps/server/migrations/0004_ghost_preview.sql` (new), `apps/server/src/schema.ts`, `apps/server/src/http/pagination.ts` (new), `apps/server/src/ghost/*`, `apps/server/src/leaderboard/*`, `apps/server/src/{migrate,app}.test.ts`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified

- [x] **P2.T1: Add ghost preview migration and store persistence/fallback** — covers: FR-3
  - [x] **P2.T1.1: Create migration 0004 nullable `preview` column** plus Drizzle schema and migration/health/schema test updates.
  - [x] **P2.T1.2: Persist preview on upload, list pages without loading payloads for previewed rows, fallback-parse legacy null rows**, leaving save schema/payload untouched.
- [x] **P2.T2: Add shared pagination contract and leaderboard paging** — covers: FR-2
  - [x] **P2.T2.1: Add shared limit/offset parser** (default 100/max 100/offset 0, 400 invalid codes) and store count/offset queries keeping global competition ranks.
  - [x] **P2.T2.2: Return `{ category, entries, total, limit, offset, hasMore }`** from `/leaderboard/:category` with boundary, tie, invalid, and page-beyond-total tests.
- [x] **P2.T3: Return compact paginated ghost board and preserve single download** — covers: FR-1, FR-2
  - [x] **P2.T3.1: Map `/ghosts` rows to compact previews** with paging metadata and global ranks; keep `/trainers/:id/ghost` full bundle unchanged.
  - [x] **P2.T3.2: Update ghost route/store tests** for omission of stats/rival/events, paging slices/totals/validation, and default first-100 behavior.

**Result:** verified
**Checkpoint:** 247d256b
**Evidence:** conductor/tracks/20261221-api-hardening/verification/phase-2.md

## Phase 3: Sim-Checked Ghost Trust, Client Contract, and Documentation

- **Goal:** Current-version ghost uploads are verified after auth, client contract/tests accept compact previews and paging metadata, and operator docs/env example match implementation.
- **Depends on:** Phase 2
- **Covers:** FR-4, FR-8, FR-9; NFR-2, NFR-4, NFR-6; AC-7, AC-8, AC-9, AC-10
- **Touches:** `apps/server/src/ghost/{verify.ts,routes.ts,fixtures.ts,routes.test.ts}`, `apps/client/src/cloud/{api.ts,ghosts.ts}`, client cloud/board/spar tests, `README.md`, `conductor/workflow.md`, `.env.example`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified

- [x] **P3.T1: Verify current-version ghosts against `@apex/sim` after auth** - covers: FR-4
  - [x] **P3.T1.1: Add sim verification helper** for current `SIM_VERSION` after auth, catching replay errors, returning 400 `invalid_ghost`, and leaving non-current versions shape-only.
  - [x] **P3.T1.2: Replace shape-only fixtures with sim-built current bundles** and add forged/tampered/exception/future-version/auth-order regression tests.
- [x] **P3.T2: Update client contract and tests for compact preview rows and paging** - covers: FR-8
  - [x] **P3.T2.1: Document/type compact `GhostBoardEntry.ghost` preview** and add paging fields to `GhostBoardPayload`; adjust fixtures/tests.
  - [x] **P3.T2.2: Verify loader/snapshot/preview/Fight/version-skip paths** with compact previews and paging metadata; no visual redesign.
- [x] **P3.T3: Update operator docs and env example** - covers: FR-9
  - [x] **P3.T3.1: Update README, workflow env/deploy notes, and `.env.example`** with rate-limit vars/defaults, proxy trust, 429 behavior, paging/compact ghost contract, migration 0004, and residual leaderboard self-report trust.
  - [x] **P3.T3.2: Check docs match implementation defaults/routes** and keep the diff scoped to this track.

**Result:** verified
**Checkpoint:** ce46e15d
**Evidence:** conductor/tracks/20261221-api-hardening/verification/phase-3.md

<!--
The primary appends after acceptance:
**Result:** verified
**Checkpoint:** <short-sha>
**Evidence:** conductor/tracks/<track-id>/verification/phase-1.md
-->

## Phase R1: Review Fixes

- **Goal:** Resolve review findings F1, F2, F3, and F4.
- **Depends on:** Phase 3
- **Covers:** F1, F2, F3, F4
- **Touches:** `apps/server/src/app.ts`, `apps/server/src/http/rate-limit.ts`, `apps/server/src/http/rate-limit.test.ts`, `apps/server/src/http/rate-limit-routes.test.ts`, `apps/server/src/identity/routes.ts`, `apps/server/src/saves/routes.ts`, `apps/server/src/leaderboard/routes.ts`, `apps/server/src/ghost/routes.ts`, `apps/server/src/ghost/preview.ts`, `apps/client/src/cloud/api.ts`, `apps/client/src/cloud/api.test.ts`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified

- [x] **R1.T1: Move rate limiting into a pre-parse onRequest guard covering all eight routes** - covers: F1
  - [x] **R1.T1.1: Add Elysia onRequest guard plugin** that matches the eight covered method + trailing-slash-normalized path routes before body parsing, returns 429 `rate_limited` with integer `Retry-After` and preserved CORS headers, and leaves public GETs, `/health`, `/live`, and preflight `OPTIONS` exempt.
  - [x] **R1.T1.2: Mount the guard immediately after `cors`**, remove duplicate per-handler enforcement and limiter wiring from the four route modules, and add malformed/semantically-invalid JSON and CORS-header regression tests.
- [x] **R1.T2: Refresh expired limiter buckets in Map insertion order** - covers: F2
  - [x] **R1.T2.1: Delete a renewed bucket key before re-insertion** and add the `maxEntries: 2` eviction regression test.
- [x] **R1.T3: Add leaderboard paging metadata to client BoardPayload and fixtures** - covers: F3
  - [x] **R1.T3.1: Add `total`, `limit`, `offset`, and `hasMore` fields to `BoardPayload`** and include paging metadata in the `readBoard` wire fixture.
- [x] **R1.T4: Remove unused previewJson export** - covers: F4
  - [x] **R1.T4.1: Remove `previewJson` from `ghost/preview.ts`**; keep all preview parsing tests green.

**Result:** verified
**Checkpoint:** 6a12375d
**Evidence:** conductor/tracks/20261221-api-hardening/verification/phase-R1.md

## Phase R2: Review Fixes

- **Goal:** Resolve review finding F5 (`HEAD` fallback bypass on save pull endpoints).
- **Depends on:** Phase R1
- **Covers:** F5
- **Touches:** `apps/server/src/http/rate-limit.ts`, `apps/server/src/http/rate-limit.test.ts`, `apps/server/src/http/rate-limit-routes.test.ts`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified

- [x] **R2.T1: Rate-limit HEAD requests to save pull endpoints** - covers: F5
  - [x] **R2.T1.1: Match both `GET` and `HEAD`** in `isRateLimitedRoute` for `/trainers/:id/save` and `/trainers/:id/save/displaced` (including trailing slash) so Elysia's `HEAD`→`GET` fallback shares the limiter bucket before auth/Argon2 work.
  - [x] **R2.T1.2: Add matcher and route-level regression tests** proving `HEAD` requests to both endpoints consume the shared bucket and return `429` with integer `Retry-After` once over limit without executing handler/Argon2 work; keep existing tests green.

**Result:** verified
**Checkpoint:** f88efca2
**Evidence:** conductor/tracks/20261221-api-hardening/verification/phase-R2.md
