# Real Live PvP: Player-raised rosters, server tick timer, and match-ready casting — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Replace the hardcoded `fire`/`water` dummy fighters and intent-only pumping in the `/live` PvP stack with server-authoritative rosters read from each authenticated trainer's cloud save, a v2 wire protocol carrying a `start` frame with real casting metadata, and an injectable 20 Hz server tick ticker cleaned up on match end, disconnect, and shutdown. `VITE_ENABLE_LIVE_PVP` remains disabled in production builds until post-soak verification completes.

## Problem / Motivation

The `/live` transport, passphrase authentication, exact-origin guard, room concurrency fixes, room cap, and 20/50/20 loop core are already hardened, yet every bout still ignores both players' raised creatures (`sidesForMatch` in `apps/server/src/live/route.ts:67-85` hardcodes `fire`/`water`, `hp: 80`, `atk: 10`, `def: 8`, `spd: 10`, `["basic", "spark", "flare_dart"]`; `castingFor` in `apps/client/src/live/invite.ts:47-69` hardcodes `fire_drake` vs `water_axolotl`), and matches stall whenever neither client sends intents (`apps/server/src/live/loop.ts:118-120`). Real Live PvP is the single largest unshipped product seam sitting on top of an otherwise hardened foundation.

## Goals & Success Metrics

- **Goal:** Both seated trainers fight with their actual cloud-saved active partner.
  - **Metric:** Server resolves `[BattleSide, BattleSide]` via `readSave` + `migrate()` + `@apex/sim` fighter builder; two-socket tests confirm outcomes reflect saved stats, elements, affinities, and loadouts.
- **Goal:** Both clients cast the real opposing species, stage, branch tint, name, and deterministic visual seed.
  - **Metric:** Zero hardcoded `fire_drake`/`water_axolotl` fallbacks remain in `apps/client/src/live/invite.ts`; unit tests prove `castingFor` consumes `start.fighters`.
- **Goal:** Active matches progress smoothly even when clients pause, background, or stop sending intents.
  - **Metric:** Fake-ticker tests confirm zero-intent matches advance to a single terminal `verdict` and release timers on verdict, forfeit, disconnect, and `stopAll()`.
- **Goal:** Preserve deterministic testability, module caps, and the production launch gate.
  - **Metric:** `createMatchLoop`, `createRoomRegistry`, and `createLiveServer` stay timer-free; every server non-test TS file stays ≤ 12 KB; client/sim stay ≤ 16 KB; `VITE_ENABLE_LIVE_PVP` remains unset in production.

## Scope

### In Scope

- `@apex/sim` live protocol v2 (`LIVE_PROTOCOL_VERSION = 2`): `start` server message, `LiveFighterCast`, `no_save` / `invalid_save` error codes, and strict parsing/validation.
- `@apex/sim` pure `Creature → { side: BattleSide, cast: LiveFighterCast }` builder reusing `effectiveStats`, `knownMoves`, `defaultLoadout`, and `getSpecies`.
- `@apex/server` `live/roster.ts`: reads a trainer's cloud save via `readSave(db, trainerId)`, safely parses and migrates via `migrate()`, rejects missing/corrupt/unknown-species saves with typed errors (`no_save` / `invalid_save`), and never mutates stored saves.
- `@apex/server` `live/ticker.ts`: injectable interval ticker (`start`/`stop`/`stopAll`, default 50 ms / 20 Hz) wired in `liveRoutes` and cleared on verdict, forfeit, disconnect, and graceful shutdown.
- `@apex/server` `live/room.ts` & `route.ts`: resolve/snapshot each seated trainer's fighter before starting, emit one `start` message before the step-0 bootstrap `snapshot`, remove hardcoded dummy defaults while preserving an injectable seam for pure unit tests, and keep every file ≤ 12 KB.
- `@apex/client` `live/`: decode `start` frames and reject v1 in `protocol.ts`, map `no_save`/`invalid_save` to warm coach copy in `state.ts`, cast from `start.fighters` in `invite.ts` (buffering/ignoring snapshots received before `start`), and update `panel.ts` error/state handling as needed.
- Documentation sync (`conductor/tech-stack.md` and `conductor/workflow.md` where Live protocol details appear).

### Out of Scope

- Enabling `VITE_ENABLE_LIVE_PVP` in production (`deploy.yml` and `scripts/deploy/workflow.test.ts` remain unchanged).
- Picking non-active stable or Hall of Fame creatures (active partner only in this track).
- Positional WASD steering, matchmaking queues, ranked Live Elo, or Live PvP rewards/AP costs.
- New dependencies or save schema bump (`SAVE_VERSION` stays `27`).

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Bump `LIVE_PROTOCOL_VERSION` to `2`. Add `LIVE_KIND.start = "start"` with `{ v: 2, kind: "start", code, seed, fighters: [LiveFighterCast, LiveFighterCast] }` where `LiveFighterCast` contains `{ trainerId, name, speciesId, archetypeId, element, stage, branch, seed, affinity }`. Add `LIVE_ERROR_CODES.noSave = "no_save"` and `LIVE_ERROR_CODES.invalidSave = "invalid_save"`. Update `parseMessage`/`validateMessage` to accept valid `start` frames and reject malformed or v1 frames (`bad_version`). | must |
| FR-2 | Export a pure helper in `packages/sim/src/live/roster.ts` (re-exported via `packages/sim/src/live/index.ts`) that converts a validated `Creature`, trainer identity, and deterministic visual seed into `{ side: BattleSide, cast: LiveFighterCast }` using `effectiveStats(creature)`, `creature.loadout` validated against `knownMoves(creature)` with fallback to `defaultLoadout(creature)`, `creature.element`, optional `creature.affinity`, `creature.branch`, and `species.temperament`. | must |
| FR-3 | Add `apps/server/src/live/roster.ts` to load each trainer's cloud save via `readSave(db, trainerId)`, parse and migrate in memory via `@apex/sim` `migrate()` (catching all errors and validating species existence), and return typed `{ ok: true, fighter }` or `{ ok: false, code: "no_save" | "invalid_save" }`. Wire this loader as the default in `liveRoutes` while keeping an injectable test seam in `createLiveServer`. | must |
| FR-4 | Resolve/snapshot each seated trainer's fighter before starting the match so a mid-room save push cannot race. When both seated trainers are ready, emit exactly one `start` message to both sockets before the step-0 bootstrap `snapshot`, and construct `createMatchLoop` from the resolved `[BattleSide, BattleSide]`. | must |
| FR-5 | Add `apps/server/src/live/ticker.ts` managing active room interval timers (default `50 ms` / 20 Hz calling `pump(code)`). Wire it in `liveRoutes`, clear room timers on verdict, forfeit, or empty audience, and call `stopAll()` during server shutdown. Keep `createMatchLoop` and `createLiveServer` timer-free when no ticker is injected. | must |
| FR-6 | Update `apps/client/src/live/protocol.ts`, `state.ts`, `invite.ts`, and `panel.ts` to decode `start`, enter the arena with `castingFor(start)` built purely from `start.fighters` (zero hardcoded `fire_drake`/`water_axolotl`), guard/buffer snapshots received before `start`, and render coach-voice copy for `no_save` and `invalid_save`. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | **Purity & determinism:** `@apex/sim` stays DOM/I/O-free. Unit tests in sim, server, and client use fake clocks/tickers and `:memory:` SQLite with zero real sleeps, ports, or network calls. |
| NFR-2 | **Security & trust:** Clients never supply stats, kit, species, or stage over `/live`; the server derives fighters solely from authenticated trainers' stored cloud saves. No passphrase ever appears in `start`, `snapshot`, `verdict`, or `error` frames. |
| NFR-3 | **Module size caps:** Every non-test TS file stays ≤ 12 KB in `apps/server` and ≤ 16 KB in `packages/sim` and `apps/client`. |
| NFR-4 | **Production gate & save stability:** `SAVE_VERSION` stays `27`; `VITE_ENABLE_LIVE_PVP` remains undefined in production builds and `scripts/deploy/workflow.test.ts` passes unchanged. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | `LIVE_PROTOCOL_VERSION === 2`; v1 frames return `bad_version`; valid `start` frames round-trip through `parseMessage` and client `decodeServerEvent`; malformed `start` frames are rejected; `no_save` and `invalid_save` are valid error codes. | FR-1 |
| AC-2 | Pure builder tests verify `effectiveStats`, `affinity`, `branch`, `stage`, `element`, `temperament`, and validated `loadout` (falling back to `defaultLoadout` on empty/illegal moves) across starter, evolved, and wave-5 species. | FR-2 |
| AC-3 | `:memory:` SQLite tests verify a trainer with a valid v27 save and a trainer with a valid older migrated save both resolve their real creatures; missing save returns `no_save`; corrupt JSON or unknown species returns `invalid_save` with no leaked room or timer. | FR-3 |
| AC-4 | Two-socket adapter test verifies both trainers receive one `start` message with real fighter metadata before snapshot step 0, fight outcomes reflect the real saved stats/elements rather than hardcoded `fire`/`water` 80 HP dummies, and no passphrases appear on outbound frames. | FR-4 |
| AC-5 | Fake-ticker unit tests verify a started match advances steps, emits snapshots, and delivers exactly one terminal `verdict` with zero incoming `intent` messages; ticker stops on verdict, forfeit, disconnect, and `stopAll()`. | FR-5 |
| AC-6 | Client tests verify `castingFor` uses `start.fighters` (archetype, stage, branch, seed, name — zero hardcoded `fire_drake`/`water_axolotl`), snapshots before `start` do not crash or cast dummies, `state.ts` maps `no_save`/`invalid_save` to coach copy, and visual/UI verification passes cleanly on desktop & phone. | FR-6 |
| AC-7 | `bun run verify && bun run build` passes cleanly (strict root typecheck, full parallel tests, Biome, voxel determinism gate, module-size caps, and unchanged `scripts/deploy/workflow.test.ts`). | NFR-3, NFR-4 |

## Edge Cases

- **Unsynced or offline trainer:** Cloud save missing → `no_save` returned before a room opens/joins or starts; no orphaned room or timer left behind.
- **Older-version cloud save:** Valid v0–v26 save stored on server → migrated in memory via `migrate()` without modifying the stored database row.
- **Corrupt cloud save payload:** Invalid JSON, failed shape validation, or unknown species → `invalid_save`; never throws or tears down the WebSocket server.
- **Mid-room save push race:** Fighters are snapshotted per seated trainer before starting the match so a concurrent `PUT /trainers/:id/save` does not cause seat drift or mismatched casting.
- **One or both clients stall/background:** Ticker continues pumping at 20 Hz until KO/time verdict or forfeit; ticker cancels immediately once finished or torn down.
- **Out-of-order frames on client:** Snapshots arriving before `start` are ignored or buffered until `start` arrives — never casting fallback dummy species.
- **Graceful shutdown with live matches:** `shutdown` calls `stopAll()` on the room ticker before closing Elysia and SQLite.

## Dependencies

- **Tracks:** none (builds on shipped `20261218-server-live-hardening`, `20261219-training-care-live-pvp-gate`, `20261221-api-hardening`).
- **External:** none.

## Open Questions & Assumptions

- **Assumption (visual seed):** `Creature` does not store a dedicated visual seed field, so the server derives a deterministic 32-bit visual seed from `(trainerId, speciesId, roomCode, seat)` (or `(trainerId, speciesId)`) and sends it in `start.fighters` so both clients render identical creature visuals and rarity shimmer without bumping `SAVE_VERSION`.
- **Assumption (production gate):** `VITE_ENABLE_LIVE_PVP` remains off in production pending a separate post-soak approval.

## References

- `packages/sim/src/live/{types,parse,fight,index}.ts`
- `apps/server/src/live/{room,loop,route}.ts`, `apps/server/src/{app,main}.ts`, `apps/server/src/saves/store.ts`
- `apps/client/src/live/{protocol,transport,state,invite,panel}.ts`, `apps/client/src/battleUI.ts`, `apps/client/src/staging.ts`
- `conductor/tech-stack.md`, `conductor/workflow.md`, `scripts/deploy/workflow.test.ts`
