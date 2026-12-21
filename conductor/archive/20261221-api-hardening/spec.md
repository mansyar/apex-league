# Harden ghost and leaderboard APIs: pagination, shared validation, rate limits, and sim-checked trust — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Close the remaining production API gaps from the Antigravity critique (finding #7) and roadmap item RM-30: make `GET /ghosts` return compact, paginated preview rows instead of full replay bundles; paginate `/leaderboard/:category` with a shared query contract; extract duplicated request-validation and passphrase-refusal helpers; verify current-version ghost uploads against `@apex/sim`; and add a per-IP fixed-window rate limiter to all HTTP auth/write routes with boot-time env configuration.

## Problem / Motivation

- `GET /ghosts` returns up to 100 full parsed 256 KiB bundles in one response (worst case ~25 MiB), with no pagination.
- `GET /leaderboard/:category` has no pagination metadata.
- Ghost uploads are shape-checked only; a current-version bundle with forged stats, kit, or event log is stored and listed.
- No rate limiting exists on Argon2/passphrase or write routes, despite the API being publicly deployed.
- `isRecord`, `field`, and `refuse` logic is duplicated across identity, saves, leaderboard, and ghost routes.

## Goals & Success Metrics

- **Goal:** Reduce ghost board payloads to compact previews, add bounded pagination, reject forged current-version ghosts, rate-limit auth/write traffic, and centralize shared validation/auth helpers without changing existing error shapes.
- **Metric:** `GET /ghosts` page contains no `events`/`rival`/`stats`; page size bounded 1–100; 61st covered request per IP in the window returns 429 with `Retry-After`; invalid current-version ghost returns 400 `invalid_ghost`; shared helper modules replace duplicate per-route implementations; `bun run verify && bun run build` passes.

## Scope

### In Scope

- Compact preview rows and offset pagination for `GET /ghosts` and `GET /leaderboard/:category`.
- Server migration `0004` adding a nullable preview column to `ghost_bests`, with fallback for existing rows.
- `@apex/sim` `verifyGhostBundle` verification for current-`SIM_VERSION` ghost uploads.
- Shared body-parsing and passphrase-refusal helper modules.
- Per-IP in-memory rate limiter on all HTTP auth/write routes, configurable via env.
- Client API types/tests compatibility and documentation updates.

### Out of Scope

- Server-side anti-cheat proof for leaderboard scores — scores remain self-reported plausibility-capped values with the residual risk documented.
- Rate limiting `/live` WebSocket auth (hidden in production).
- Coolify proxy configuration changes or new infrastructure dependencies.
- Game save schema changes, save payload parsing, or migration.
- UI redesign or “Load more” controls (board keeps default top-100 display).
- Unrelated roadmap cleanup (e.g. retiring RM-31 or pruning stale branches).

## Bug Details

- **Reproduction steps:**
  1. Populate ghosts up to the board cap and request `GET /ghosts`; observe full bundles with event logs and no paging parameters.
  2. Request `GET /leaderboard/:category`; observe no `limit`/`offset`/`total` support.
  3. Upload a current-version ghost whose stats/kit/events do not match sim replay; it is stored and listed.
  4. Repeatedly hit `POST /trainers/:id/claim` or other passphrase routes from one IP; no 429 occurs and each hits Argon2.
  5. Inspect route files; observe duplicate helper implementations.
- **Expected behavior:** Compact paginated board rows; paginated leaderboard; current-version ghosts sim-verified after auth; covered routes rate-limited with 429 + `Retry-After`; one shared helper layer preserves error shapes.
- **Actual behavior:** Full bundles returned unpaginated; shape-only ghost trust; no rate limits; duplicated helpers.
- **Root-cause hypothesis:** Ghost board maps `revive(row.payload)` directly with no query parsing; ghost upload only calls `isPlausibleGhost`; no limiter/env wiring exists; helpers were copy-pasted per route.
- **Regression test:** In-process `:memory:` server tests assert compact board rows, paging fields/validation, migration 0004, sim rejection, 429 behavior, env parsing, and preserved error shapes.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | `GET /ghosts` returns a page of compact preview rows. Each `entries[]` keeps `rank`, `trainerId`, `name`, `updatedAt`, and `ghost` as a compact preview containing `simVersion`, `seed`, `day`, `round`, and `player: { name, element, kit }`; it omits `rival`, `stats`, and `events`. `GET /trainers/:id/ghost` still returns the full bundle. | must |
| FR-2 | Both `GET /ghosts` and `GET /leaderboard/:category` accept `limit` (default 100, max 100) and `offset` (default 0, non-negative integer); invalid values return 400 `{ error: "invalid_limit" \| "invalid_offset", field }`. Responses include `entries`, `total`, `limit`, `offset`, `hasMore` (leaderboard also retains `category`). Ranks stay board-global as in the unpaginated board, `total` is all stored rows, and `hasMore = offset + entries.length < total`. | must |
| FR-3 | Server migration `0004_ghost_preview.sql` adds a nullable `preview` column to `ghost_bests`; uploads persist the compact preview; board listing pages read preview without loading full payloads for previewed rows; legacy rows with null preview derive a preview from payload as fallback. Schema, migration, and health tests move to `0004_ghost_preview.sql`; game save schema and opaque save payloads are untouched. | must |
| FR-4 | On `PUT /trainers/:id/ghost`, shape/size/name validation stays before passphrase. After valid auth, when `ghost.simVersion === SIM_VERSION`, `verifyGhostBundle` must return true (exceptions caught as false) or the route returns 400 `{ error: "invalid_ghost", field: "ghost" }` without storing. Non-current versions remain shape/size-only stored and listed for forward compatibility. | must |
| FR-5 | Extract shared body-parsing (`isRecord`, own-property `field`) and passphrase-refusal helpers used by identity, saves, leaderboard, and ghost routes, preserving every existing status/error shape (including 409 `field` present on saves/ghost, absent on leaderboard, and identity claim’s constant-shape rejection). | must |
| FR-6 | Add an in-memory fixed-window per-IP rate limiter with one shared bucket across: `POST /trainers`, `PUT /trainers/:id`, `POST /trainers/:id/claim`, `PUT /trainers/:id/save`, `GET /trainers/:id/save`, `GET /trainers/:id/save/displaced`, `POST /trainers/:id/scores`, `PUT /trainers/:id/ghost`. Defaults 60 requests/60,000 ms. Over-limit requests return 429 `{ error: "rate_limited" }` plus integer `Retry-After` seconds ≥ 1, before handler/Argon2/DB work. Public reads (`GET /health`, `/trainers/:id`, `/ghosts`, `/trainers/:id/ghost`, `/leaderboard/:category`) and `/live` are exempt. Client key is first valid `X-Forwarded-For` address when present, else socket remote address, injectable for tests; clock injectable; expired windows pruned and map bounded; never logs IP or secrets. | must |
| FR-7 | Boot env parses `RATE_LIMIT_MAX` (default 60) and `RATE_LIMIT_WINDOW_MS` (default 60000): unset/blank uses default; any non-positive/non-safe-integer fails boot naming the variable; `main.ts` passes values into `createApp`/limiter. | must |
| FR-8 | Client API contract/types/tests are updated: `GhostBoardPayload` includes paging fields; `GhostBoardEntry.ghost` is documented as the compact preview; `isGhostBoardEntry`, snapshot loader, preview, Fight, and version-skip paths work with compact preview rows and paging metadata. No visual redesign. | must |
| FR-9 | Documentation and `.env.example` are updated truthfully: README API container/env section, `conductor/workflow.md` env/deployment notes, and `.env.example` describe `RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW_MS`, X-Forwarded-For/Coolify proxy trust, 429 behavior, pagination/compact ghost contract, migration 0004, and residual leaderboard self-report trust. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | No game save schema/wire change; save payloads stay opaque and unparsed; server migration 0004 applies cleanly to fresh and existing 0003 databases and is repeatable with no-op reruns. |
| NFR-2 | Security/privacy: passphrases, secrets, payloads, and client IPs never appear in logs or response bodies; rejection bodies name fields only; current-version ghost simulation runs after auth and before storage. |
| NFR-3 | Performance/reliability: response pages bounded to 100 rows; previewed ghost rows avoid loading payload blobs; sim verification exceptions are caught; limiter memory is bounded/pruned; ranks remain deterministic. |
| NFR-4 | Testability/DX: all tests run in-process with `:memory:` DBs, injected clock/key resolver, no real timers, ports, or network; no new runtime dependencies; server source modules stay under the 12 KB byte cap. |
| NFR-5 | Compatibility: existing default first-100 responses, existing fields, single-ghost full download, future-version ghost store/list behavior, CORS, and health behavior remain intact; health reports 0004 after migration. |
| NFR-6 | Code quality: shared helpers are the single implementation across routes; no unrelated refactor; docs match code names/defaults. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | All four route modules use shared body/auth helpers; existing route tests for 400/401/404/409 shapes pass unchanged. | FR-5 |
| AC-2 | Covered routes share one bucket: 61st request in window returns 429 with `Retry-After`; different IPs are independent; requests allowed again after window; public endpoints stay unlimited; over-limit requests cause no handler/DB/log side effects. | FR-6 |
| AC-3 | Env tests cover defaults, valid custom values, and invalid values failing boot naming the variable; app wiring uses parsed values. | FR-7 |
| AC-4 | Fresh and upgraded 0003 DBs migrate to 0004; Drizzle schema matches SQLite columns; `/health` reports `0004_ghost_preview.sql`; uploads store preview; legacy null-preview rows still list via fallback. | FR-3 |
| AC-5 | `/ghosts` compact rows include preview fields and omit `rival`/`stats`/`events`; single download still returns full bundle. | FR-1 |
| AC-6 | Both list endpoints enforce limit/offset rules and errors, return correct `total`/`hasMore`, and page slices match global ranks/tie behavior of the full board. | FR-2 |
| AC-7 | Valid current-version sim-built bundle uploads; tampered events/stats/kit or invalid current bundle returns 400 `invalid_ghost` without overwriting; wrong passphrase returns auth error instead of sim error; future sim version stays shape-only stored/listed. | FR-4 |
| AC-8 | Client loader/board/spar tests pass with compact preview rows and paging metadata; Fight and version-skip paths still work. | FR-8 |
| AC-9 | README/workflow/.env.example accurately document new env vars, defaults, proxy trust, 429, paging/compact ghost contract, migration, and residual score trust. | FR-9 |
| AC-10 | Full `bun run verify && bun run build` passes; module-size cap stays green; no new dependency added; tests use in-process harnesses only. | NFR-1, NFR-2, NFR-3, NFR-4, NFR-5, NFR-6 |

## Edge Cases

- `limit` blank vs invalid; boundaries 1 and 100, 0/101/non-integer; `offset` negative/decimal/huge; offset beyond `total` returns empty entries with `total` intact and `hasMore: false`.
- Leaderboard ties across page boundaries keep competition ranks; ghost recency ties still break by trainer id; rows inserted between page requests may shift offsets (documented offset semantics).
- Legacy ghost rows with null preview; old malformed payload fallback never crashes board; future-version preview; current-version tampered/forged event log, stats, kit, or invalid element; verifier throwing is treated as invalid.
- Rate limit: request exactly at limit; rollover after window; missing/malformed/multi-hop `X-Forwarded-For`; separate IPs; malformed bodies still consume the bucket before validation; passphrase header GET routes covered; no secrets/IP logged.
- Migration 0004 on populated 0003 DB; repeat migration no-op; health expectation updates; save payload opacity tests stay green.

## Dependencies

- **Tracks:** `20261218-server-live-hardening` (RM-25, archived, PR #112 merged) — prior server auth/Live hardening; dependency is satisfied.
- **External:** none planned. `@apex/sim` is already a workspace dependency of `@apex/server`; Coolify’s proxy supplies `X-Forwarded-For`.

## Open Questions & Assumptions

- **Assumption:** `GET /ghosts` keeps the `ghost` key holding the compact preview so existing client preview/Fight logic works; full bundle is only on `GET /trainers/:id/ghost`.
- **Assumption:** Pagination supports offsets beyond the first 100 (`total` counts all stored rows; each page max 100), while the board UI keeps calling the default and showing top-100.
- **Assumption:** Leaderboard values remain self-reported plausibility caps; no server game-state proof exists, and that residual risk is documented.
- **Assumption:** `/live` WebSocket auth is outside this track; only HTTP auth/write routes are rate-limited.
- **Assumption:** Limiter is per-process in-memory for the single-replica deployment; counters reset on restart; no new store dependency.
- **Assumption:** First `X-Forwarded-For` address is trusted because the API is only reachable through the Coolify proxy; direct origin exposure requires fixing proxy reachability.
- **Assumption:** Migration 0004 adds a nullable preview column; existing rows fall back to payload parsing until rewritten.
- **Question:** none unresolved.

## References

- `docs/reviews/2026-12-18-antigravity-neon-critique.md` finding #7.
- `conductor/roadmap.md` RM-30.
- `conductor/archive/20261218-server-live-hardening/` (RM-25, PR #112).
- Current server routes/stores/tests under `apps/server/src/`.
- Client cloud/board/spar modules under `apps/client/src/`.
- `README.md` API container section; `conductor/workflow.md` environment section; `.env.example`.
