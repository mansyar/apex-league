# Real Live PvP: Player-raised rosters, server tick timer, and match-ready casting — Implementation Plan

> **Branch:** `feat/20261225-live-pvp-rosters-tick`
> **Base:** `main` @ `1a3f316358c9bd61a0ed3a8bf38ec031551eeaa8`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Sim protocol v2 and pure fighter builder

- **Goal:** Ship `LIVE_PROTOCOL_VERSION = 2` with the `start` frame, `no_save`/`invalid_save` error codes, and a pure `Creature → { side: BattleSide, cast: LiveFighterCast }` builder.
- **Depends on:** none
- **Covers:** FR-1, FR-2, NFR-1, NFR-2, NFR-3, AC-1, AC-2
- **Touches:** `packages/sim/src/live/types.ts`, `packages/sim/src/live/parse.ts`, `packages/sim/src/live/roster.ts`, `packages/sim/src/live/index.ts`, `packages/sim/src/live/*.test.ts`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 68844afb
- **Evidence:** conductor/tracks/20261225-live-pvp-rosters-tick/verification/phase-1.md

- [x] **P1.T1: Bump live protocol to v2 with `start` frame and save error codes** — covers: FR-1, AC-1
  - [x] **P1.T1.1:** Write failing protocol tests for `LIVE_PROTOCOL_VERSION = 2`, v1 rejection (`bad_version`), valid/malformed `start` frames, and `no_save` / `invalid_save` error codes.
  - [x] **P1.T1.2:** Update `types.ts` and `parse.ts` to define `LiveFighterCast`, `StartMessage`, `LIVE_KIND.start`, and the new error codes, passing all tests.
- [x] **P1.T2: Add pure sim fighter builder from `Creature`** — covers: FR-2, AC-2
  - [x] **P1.T2.1:** Write failing unit tests covering starters, evolved branches, affinity drift, wave-5 species, legal `loadout`, and fallback to `defaultLoadout` on empty/illegal moves.
  - [x] **P1.T2.2:** Implement `packages/sim/src/live/roster.ts` reusing `effectiveStats`, `knownMoves`, `defaultLoadout`, and `getSpecies`, and export through `packages/sim/src/live/index.ts`.

## Phase 2: Server roster lookup, match-start sequencing, and production tick ticker

- **Goal:** Resolve real cloud-saved fighters server-side, emit one `start` frame before snapshot step 0, and drive live rooms with an injectable 20 Hz ticker cleaned up on finish/disconnect/shutdown.
- **Depends on:** Phase 1
- **Covers:** FR-3, FR-4, FR-5, NFR-1, NFR-2, NFR-3, AC-3, AC-4, AC-5
- **Touches:** `apps/server/src/live/roster.ts`, `apps/server/src/live/ticker.ts`, `apps/server/src/live/room.ts`, `apps/server/src/live/route.ts`, `apps/server/src/live/*.test.ts`, `apps/server/src/app.ts`, `apps/server/src/main.ts`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 2443628b
- **Evidence:** conductor/tracks/20261225-live-pvp-rosters-tick/verification/phase-2.md

- [x] **P2.T1: Add server-authoritative cloud-save roster loader** — covers: FR-3, AC-3
  - [x] **P2.T1.1:** Write failing `:memory:` SQLite tests for valid v27 saves, migrated older saves, missing save (`no_save`), corrupt JSON (`invalid_save`), and unknown species (`invalid_save`).
  - [x] **P2.T1.2:** Implement `apps/server/src/live/roster.ts` using `readSave`, safe `migrate()`, and the sim fighter builder (never throwing or mutating stored saves).
- [x] **P2.T2: Add injectable 20 Hz room ticker** — covers: FR-5, AC-5
  - [x] **P2.T2.1:** Write failing fake-timer tests confirming ticks advance matches with zero incoming intents and stop on verdict, forfeit, disconnect, and `stopAll()`.
  - [x] **P2.T2.2:** Implement `apps/server/src/live/ticker.ts` (≤ 12 KB) with clean `start`/`stop`/`stopAll` lifecycle.
- [x] **P2.T3: Wire roster snapshot, `start` frame, and ticker cleanup into room/route/shutdown** — covers: FR-3, FR-4, FR-5, NFR-2, NFR-3, AC-3, AC-4, AC-5
  - [x] **P2.T3.1:** Update `room.ts`, `route.ts` (removing hardcoded `sidesForMatch` dummies while keeping the injectable test seam and staying ≤ 12 KB per file), `app.ts`, and `main.ts` shutdown cleanup.
  - [x] **P2.T3.2:** Add/update two-socket adapter tests verifying `start` precedes bootstrap `snapshot`, real stats/elements drive outcomes, `no_save`/`invalid_save` leave no leaked room/ticker, and no passphrases appear on outbound frames.

## Phase 3: Client v2 decoding, real-creature casting, coach copy, and visual/doc sync

- **Goal:** Decode v2 `start` frames, cast real fighters into the arena with zero hardcoded fallback species, map save errors to coach copy, verify visually, and sync docs.
- **Depends on:** Phase 2
- **Covers:** FR-6, NFR-3, NFR-4, AC-6, AC-7
- **Touches:** `apps/client/src/live/protocol.ts`, `apps/client/src/live/state.ts`, `apps/client/src/live/invite.ts`, `apps/client/src/live/panel.ts`, `apps/client/src/live/*.test.ts`, `apps/client/src/battleUI.ts`, `conductor/tech-stack.md`, `conductor/workflow.md`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 4e8c83d8
- **Evidence:** conductor/tracks/20261225-live-pvp-rosters-tick/verification/phase-3.md

- [x] **P3.T1: Decode v2 `start` frames and add save-error copy** — covers: FR-6, AC-6
  - [x] **P3.T1.1:** Write failing client tests for `decodeServerEvent` on `start` (valid/malformed/v1) and `errorCopy` for `no_save` / `invalid_save`.
  - [x] **P3.T1.2:** Update `apps/client/src/live/protocol.ts` and `state.ts` (keeping modules ≤ 16 KB).
- [x] **P3.T2: Cast arena fighters from `start.fighters`** — covers: FR-6, AC-6
  - [x] **P3.T2.1:** Write failing tests confirming `castingFor` uses `start.fighters` (archetype, stage, branch, seed, name — zero hardcoded `fire_drake`/`water_axolotl`) and ignores/buffers snapshots before `start`.
  - [x] **P3.T2.2:** Update `apps/client/src/live/invite.ts` (and `panel.ts` / `battleUI.ts` as needed) to pass real `LiveFighterCast` metadata into `castFighter` / `arena.enterArena`.
- [x] **P3.T3: Visual verification and documentation sync** — covers: NFR-4, AC-7
  - [x] **P3.T3.1:** Run UI smoke / desktop + phone visual verification with clean console (default flag-off build plus local live-panel smoke if feasible; confirm `scripts/deploy/workflow.test.ts` stays green).
  - [x] **P3.T3.2:** Update `conductor/tech-stack.md` (and `conductor/workflow.md` if Live protocol details appear) to document Live PvP v2, server-authoritative cloud-save rosters, and the 20 Hz ticker (still behind `VITE_ENABLE_LIVE_PVP`).

## Phase R1: Review Fixes

- **Goal:** Resolve review findings F1, F2, F3, F4, F5, and F6.
- **Depends on:** Phase 3
- **Covers:** F1, F2, F3, F4, F5, F6
- **Touches:** `packages/sim/src/live/roster.ts`, `packages/sim/src/live/roster.test.ts`, `apps/server/src/live/route.ts`, `apps/server/src/live/route.test.ts`, `apps/server/src/live/ticker.ts`, `apps/client/src/live/invite.ts`, `apps/client/src/live/invite.test.ts`, `apps/client/src/live/state.ts`, `apps/client/src/live/state.test.ts`
- **Verification:** `bun run check && bun test packages/sim/src/live/ apps/server/src/live/ apps/client/src/live/ apps/server/src/module-size.test.ts apps/client/src/module-size.test.ts packages/sim/src/module-size.test.ts scripts/deploy/workflow.test.ts && bunx biome check && bun run build`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** ef9e9185
- **Evidence:** conductor/tracks/20261225-live-pvp-rosters-tick/verification/phase-R1.md

- [x] **R1.T1: Resolve F1 (`resolveLiveLoadout` `undefined` crash)** — covers: F1
- [x] **R1.T2: Resolve F2 (unknown `speciesId` in `start` frame)** — covers: F2
- [x] **R1.T3: Resolve F3, F4, F5 (server fail-closed `!fighters`, standalone `liveRoutes` `onStop`, `createRoomTicker` overloads)** — covers: F3, F4, F5
- [x] **R1.T4: Resolve F6 (`verdictCopy` when `selfSeat === null`)** — covers: F6
