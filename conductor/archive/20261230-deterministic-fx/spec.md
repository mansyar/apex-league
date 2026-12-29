# Deterministic FX, Trail Ribbons, and Wave-6 Move FX Completeness — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

This track removes the remaining non-deterministic `Math.random()` calls from
battle FX, camera shake, and fighter idle phase; updates projectile trail
ribbons so they orient perpendicular to the camera ray instead of collapsing
edge-on under high-angle Spectator or Z-axis flight views; authors bespoke
`MOVE_FX` rows for the 12 Wave-6 mastery moves missing from the table; and adds
a `CATALOG`↔`MOVE_FX` completeness guard so future move waves cannot silently
fall back to element defaults.

## Problem / Motivation

1. `apps/client/src/fx/bursts.ts` draws fragment scatter inputs (`j1..j4`) and
   `swayPhase` from `Math.random()`, breaking deterministic replay visuals across
   identical fights.
2. `apps/client/src/camera/shake.ts` draws `shakePhase` from `Math.random()` on
   creation and on each kick.
3. `apps/client/src/roster.ts` draws combatant idle `phase` from `Math.random()`
   even though each fighter already carries `info.seed` (`faceSeed`).
4. `apps/client/src/fx/trail-ribbon.ts` constructs strictly vertical XY quad
   strips (`y ± w`, normal `+Z`). From the elevated Spectator camera or when
   shots travel along the Z axis, ribbons can appear paper-thin or edge-on.
5. `packages/sim/src/battle/moves.ts` `CATALOG` contains **60** moves (48
   original kit moves + 12 Wave-6 mastery moves), while `MOVE_FX` contains
   **49** rows (`basic` + 48 original kit moves). The 12 Wave-6 mastery moves
   (`solar_flare`, `ashfall`, `petal_barrage`, `canopy_wake`, `coral_surge`,
   `abyssal_pull`, `chain_arc`, `thunder_clap`, `crag_roll`, `bedrock_roar`,
   `cloud_step`, `squall_cut`) silently fall back to element defaults because
   `apps/client/src/movelab/catalog.test.ts` checks only the 48 base kit moves.

## Goals & Success Metrics

- **Goal:** Fully deterministic client battle presentation (except room-code
  generation).
- **Metric:** Zero `Math.random` occurrences in `apps/client/src/fx/bursts.ts`,
  `apps/client/src/camera/shake.ts`, and `apps/client/src/roster.ts`; bit-equal
  burst, shake, and idle-phase replay assertions pass.
- **Goal:** Trail ribbons remain visibly wide across Spectator, Broadcast, and
  Z-axis shots without adding geometry or per-frame allocations.
- **Metric:** Geometric tests prove orthogonal projected width for elevated and
  Z-axis views while preserving `TRAIL_RIBBON_SAMPLES * 2` vertices and
  `(TRAIL_RIBBON_SAMPLES - 1) * 12` indices.
- **Goal:** Complete bespoke `MOVE_FX` coverage for every sim catalog move.
- **Metric:** `CATALOG.every((m) => m.id in MOVE_FX)` passes (60/60 specials +
  `basic` = 61 rows), with existing 48+1 baseline rows unchanged.

## Scope

### In Scope

- Replace `Math.random()` with pure seeded deterministic hash/counter math in
  `apps/client/src/fx/bursts.ts`, `apps/client/src/camera/shake.ts`, and
  `apps/client/src/roster.ts`.
- Add unit determinism tests and static no-`Math.random` source audits for all
  three modules.
- Upgrade `apps/client/src/fx/trail-ribbon.ts` to orient quad width
  perpendicular to both the flight tangent and the vector toward the camera
  (`cameraPos`), with vertical XY fallback when `cameraPos` is omitted or
  collinear, and zero per-frame allocations.
- Thread optional `viewPosition?: () => THREE.Vector3` through
  `apps/client/src/fx/projectiles.ts`, `apps/client/src/staging-fx.ts`,
  `apps/client/src/staging.ts`, and `apps/client/src/main.ts` so the active
  arena camera position drives ribbon orientation.
- Author bespoke `MOVE_FX` rows for the 12 Wave-6 mastery moves across
  `apps/client/src/move-fx/moves/{fire,plant,water,electric,earth,wind}.ts`.
- Add a `CATALOG`↔`MOVE_FX` completeness guard in `apps/client/src/move-fx.test.ts`
  and update the catalog-count comment in `apps/client/src/move-fx/moves.ts`.

### Out of Scope

- `apps/client/src/live/invite.ts` (`newRoomCode(Math.random)`) — room codes
  must stay unpredictable.
- Any edits to `packages/sim/**`, `packages/voxel/**`, or `apps/server/**`.
- Save-schema (`SAVE_VERSION = 27`) or Live protocol
  (`LIVE_PROTOCOL_VERSION = 2`) changes.
- Live PvP UI-regression cells, stadium culling, settings chrome, or README
  phase-table cleanup.
- New dependencies or shader material rewrites.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | `createBurstLayer.spawn()` derives fragment scatter (`j1..j4`) and `swayPhase` deterministically from a pure seeded hash/counter (keyed on spawn counter, particle index, element/ring flag, and quantized position), reset on `disposeAll()`, with zero `Math.random()` calls. | must |
| FR-2 | `createCameraShake` derives `shakePhase` deterministically from a pure counter/phase step (reset on `clear()`), with zero `Math.random()` calls. | must |
| FR-3 | `buildSpot()` in `apps/client/src/roster.ts` derives combatant idle `phase` deterministically from `phaseHash(HOME_X * away, 0, info.seed)`, with zero `Math.random()` calls. | must |
| FR-4 | `buildTrailRibbon.update()` accepts an optional `cameraPos?: THREE.Vector3` and orients each sample's width axis perpendicular to both the flight tangent (including arc slope) and the vector toward `cameraPos`, keeping `TRAIL_RIBBON_SAMPLES * 2` vertices and `(TRAIL_RIBBON_SAMPLES - 1) * 12` indices, with hoisted scratch vectors and zero per-frame heap allocations; when `cameraPos` is omitted or collinear with the tangent, it falls back cleanly to vertical XY (`y ± w`). | must |
| FR-5 | `createProjectileLayer`, `createBattleEffects`, and the staging/arena host accept an optional `viewPosition?: () => THREE.Vector3` getter and pass the active camera position to `ribbon.update()` each frame so Spectator and Broadcast cameras never view trail ribbons edge-on. | must |
| FR-6 | Author bespoke `MOVE_FX` rows for all 12 Wave-6 mastery moves across their six element files: `fire.ts` (`solar_flare`, `ashfall`), `plant.ts` (`petal_barrage`, `canopy_wake`), `water.ts` (`coral_surge`, `abyssal_pull`), `electric.ts` (`chain_arc`, `thunder_clap`), `earth.ts` (`crag_roll`, `bedrock_roar`), and `wind.ts` (`cloud_step`, `squall_cut`), matching each element's grammar and sim stats (`power`/`accuracy`/`cooldown`). | must |
| FR-7 | Add a completeness guard in `apps/client/src/move-fx.test.ts` verifying every move in `CATALOG` (all 60 moves) has a bespoke row in `MOVE_FX` distinct from `DEFAULT_FX` and its element fallback body, while keeping all 48 original `SPECIAL_IDS` and `basic` baseline rows unchanged; update the comment in `apps/client/src/move-fx/moves.ts`. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Every touched non-test client module remains at or under 16 KB raw bytes. |
| NFR-2 | Zero per-frame heap allocations are added inside `trail-ribbon.ts`, `projectiles.ts`, `bursts.ts`, or `shake.ts`. |
| NFR-3 | Frozen boundaries (`packages/sim/**`, `packages/voxel/**`, `apps/server/**`) remain untouched; `bun run gate:determinism` passes byte-identically. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | Two fresh `createBurstLayer` instances given identical `spawn()` sequences produce bit-identical fragment velocities and `swayPhase` values (and reset identically after `disposeAll()`); `bursts.ts` contains no `Math.random`. | FR-1 |
| AC-2 | Two fresh `createCameraShake` instances kicked with identical strengths produce identical camera positions across identical `(t, dt, "arena")` updates (and reset identically after `clear()`); `shake.ts` contains no `Math.random`. | FR-2 |
| AC-3 | Calling `buildSpot` with the same `CastInfo` and `away` returns identical `phase` values; `roster.ts` contains no `Math.random`. | FR-3 |
| AC-4 | With an elevated camera (`(0, 8, 6)` over a `+X` shot) and a side camera (`(4, 1, 0)` over a `+Z` shot), ribbon cross-sections are orthogonal to the view ray and retain full `2 * width` projected span; omitting `cameraPos` matches legacy XY coordinates; vertex/index counts stay unchanged; `viewPosition` is wired in the arena host. | FR-4, FR-5 |
| AC-5 | Every move in `CATALOG` (60/60) exists in `MOVE_FX`, each of the 12 Wave-6 mastery rows is distinct from `DEFAULT_FX` and its element fallback body, and the 48 original `SPECIAL_IDS` + `basic` identity checks still pass. | FR-6, FR-7 |
| AC-6 | `bun run verify && bun run build` exits `0`, all touched modules stay ≤16 KB, frozen paths have empty diff, and visual checks confirm trail ribbons and FX under both Spectator and Broadcast camera views with clean console. | NFR-1, NFR-2, NFR-3 |

## Edge Cases

- **Collinear view vector:** When the camera sits directly along the projectile's
  flight tangent (cross product near zero, `lengthSq < 1e-8`), `trail-ribbon.ts`
  falls back to vertical up `(0, 1, 0)` (or `(1, 0, 0)` if flight is vertical)
  with no `NaN` vertices or normals.
- **Zero-length shot direction:** `dir` of length `0` at spawn or coincident
  fighters leaves finite positions without dividing by zero.
- **Burst FIFO eviction and `disposeAll()`:** Seed counter resets cleanly on
  `disposeAll()` without leaking state across fights.
- **Wave-6 move grammar:** High-accuracy `power: 14 / cooldown: 1` rows
  (`solar_flare`, `petal_barrage`, `coral_surge`, `chain_arc`, `crag_roll`,
  `cloud_step`) should read crisp and snappy; `power: 15 / accuracy: 80 /
  cooldown: 2` rows (`ashfall`, `canopy_wake`, `abyssal_pull`, `thunder_clap`,
  `bedrock_roar`, `squall_cut`) should read heavier with stronger windup/burst
  presence. Note that `apps/client/src/movelab/catalog.test.ts` pins the 48
  base kit moves from `ALL_SPECIES`; do not weaken that test.

## Dependencies

- **Tracks:** none (`20261229-live-pvp-presentation-parity` merged at `6d660a038de4b34431a0bcd831d779eacd8ccebc`).
- **External:** none.

## Open Questions & Assumptions

- **Assumption:** `apps/client/src/live/invite.ts:458` (`newRoomCode(Math.random)`)
  intentionally remains non-deterministic for room-code unpredictability and is
  excluded from determinism audits.
- **Assumption:** `buildSpot` keeps its existing parameters (`info`, `away`,
  `arenaGroup`, `opts`); `info.seed` and `HOME_X * away` provide sufficient
  deterministic phase separation.
- **Assumption:** `trail-ribbon.ts` keeps `TRAIL_RIBBON_SAMPLES * 2` vertices
  and `(TRAIL_RIBBON_SAMPLES - 1) * 12` indices via camera-facing billboard
  orientation with XY fallback rather than doubling geometry into crossed quads.

## References

- `packages/sim/src/battle/moves.ts` (`CATALOG`, 60 moves)
- `apps/client/src/scene-logic/math.ts` (`phaseHash`)
- `apps/client/src/fx/fx-math.ts` (`burstVelocity`)
- `apps/client/src/move-fx.test.ts` (48+1 baseline identity pins)
