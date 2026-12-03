# Track: Battle log noise and pause/replay controls

- [Specification](./spec.md)
- [Implementation Plan](./plan.md)
- [Metadata](./metadata.json)

## At a glance

- **Type:** feature
- **Priority:** medium
- **Branch:** `feat/20261203-battle-log-playback`
- **Base:** `main` @ `67eec3c2`
- **Depends on:** none

## Why this track

Bouts cannot be paused even though the playback driver has implemented
`setPaused` and `replay` and `runtime.ts` already forwards pause into the scene,
staging, spar and cup; the cup has no replay at all; and the spar log appends one
raw line per beat, so repeats and bookkeeping lines bury the moments that
mattered. This track exposes the pause the engine already has on both battle
shells, gives every finished bout a replay, and turns the log into a summarised,
bounded recount.

## Artifacts

- `spec.md` — FR-1..FR-8, NFR-1..NFR-4, AC-1..AC-9.
- `plan.md` — three phases: pure log model, pause/replay wiring on both chromes,
  log rendering plus browser and gate proof.
- `verification/` — created by the first phase that produces evidence.
