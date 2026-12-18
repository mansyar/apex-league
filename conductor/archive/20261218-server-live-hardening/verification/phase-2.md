# Phase 2 verification — Live Origin guard, room concurrency, room cap

## Scope

- `apps/server/src/cors.ts`: added pure `liveOriginAllowed(configured, origin,
  host)` — configured origin is matched exactly after `configuredOrigin()`
  normalization; when unset, accepts only an Origin whose host equals the
  request `Host` (scheme ignored). Missing, opaque `null`, and malformed
  origins are rejected. Added `liveOriginGuard({ allowedOrigin })` Elysia
  plugin using `.onRequest` to return HTTP 403 for a `GET /live` WebSocket
  upgrade with a disallowed Origin, before route selection/upgrade. Non-upgrade
  requests and other routes are untouched; `LIVE_ERROR_CODES` unchanged.
- `apps/server/src/app.ts`: `AppOptions` accepts optional `maxRooms`; passes
  `allowedOrigin` and `maxRooms` into `liveRoutes`.
- `apps/server/src/env.ts`: `DEFAULT_LIVE_MAX_ROOMS = 100` and `liveMaxRooms`
  parser — unset/blank -> 100, positive integer accepted, invalid (zero,
  negative, fractional, non-numeric, overflow) throws naming `LIVE_MAX_ROOMS`.
- `apps/server/src/main.ts`: reads `liveMaxRooms(process.env)` at boot and
  passes it to `createApp`.
- `apps/server/src/live/room.ts`: `RoomRegistryOptions.maxRooms?` (default
  `DEFAULT_LIVE_MAX_ROOMS`); `CreateOutcome` gains `"room_full"`. `create()`
  checks duplicate code and cap before and again after `await identity()`,
  committing synchronously only if still valid. `join()` re-reads the room and
  revalidates existence, duplicate trainer seat, phase, and seat capacity after
  `await identity()`, committing synchronously with no await in between.
  Existing sequential reasons/precedence preserved; `join()` is never
  cap-rejected.
- `apps/server/src/live/route.ts`: `LiveServerOptions` and `liveRoutes`
  options accept optional `maxRooms`; `liveRoutes` accepts optional
  `allowedOrigin`, mounts `liveOriginGuard` ahead of `.ws("/live", ...)`, and
  forwards `maxRooms` to the registry.
- Tests: `cors.test.ts` predicate + HTTP 403 guard cases (configured exact,
  trailing-slash config, mismatch, missing Origin, unset same-origin, foreign,
  non-upgrade unaffected, and a probe app proving rejected upgrades never reach
  the handler / fake authenticate); `env.test.ts` default/blank/positive/invalid
  parsing; `room.test.ts` gated delayed-auth concurrency tests (duplicate create,
  late create not overwriting winner, three concurrent joins -> two seats total,
  concurrent duplicate trainer joins, create+join race, room disappearing
  mid-join) and cap tests (no-store `room_full`, joins allowed, disconnect frees
  slot, default 100, concurrent creates cannot overshoot); `route.test.ts`
  cap error frame / join still works / capacity reopens on disconnect;
  `app.test.ts` app-level missing-Origin `/live` upgrade -> 403.

## Commands

| Command | Result |
| --- | --- |
| `bun test apps/server/src/live/route.test.ts apps/server/src/live/room.test.ts apps/server/src/env.test.ts apps/server/src/app.test.ts apps/server/src/cors.test.ts --timeout 120000` | 76 pass, 0 fail, 397 expect() calls |
| `bun run test:fast` | 4,815 pass, 1 skip, 0 fail across 322 files |
| `bun run check` | no type errors in 1,826 files across 6 projects |
| `bun run lint` | exit 0; 15 pre-existing warnings only (`apps/client/src/battleUI.test.ts`, `scripts/deploy/workflow.test.ts`) |

## Manual review

- Origin guard: mismatched Origin on a `/live` upgrade -> 403 and the probe
  handler/authenticator was never called; configured origin passes with and
  without a trailing slash in configuration; unset configuration accepts a
  same-host Origin; missing/foreign Origin -> 403; normal GET `/live` and
  `/health` are unaffected.
- Delayed-auth concurrency: two concurrent creates for one code -> exactly one
  succeeds, winner's room/seat intact, no duplicate code; three concurrent joins
  -> exactly one guest seated (two seats total), others `room_full`; same trainer
  concurrent joins and concurrent create+join -> one seat only; join whose room
  disappears while authenticating -> `room_not_found`.
- Room cap: at capacity a new create returns `room_full`, stores no room, and
  `codes()` is unchanged; joining an existing room still succeeds; disconnecting
  the last seat frees the slot for a new create; default cap is 100; concurrent
  creates at cap cannot overshoot.
