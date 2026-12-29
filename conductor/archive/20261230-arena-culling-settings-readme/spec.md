# Arena Culling, Settings Chrome Polish, and README Roadmap Sync — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

This track closes follow-up `P2-2` and stale roadmap copy after PR #137 and
PR #138: it skips per-frame arena uniform and glow updates while the arena is
hidden in ranch mode, raises sub-11 px typography and aligns controls/cards in
the Settings modal, and refreshes the stale Phase 2 and Phase 4 rows in
`README.md`.

## Problem / Motivation

1. `arena.group.visible` already hides stadium meshes at `blend <= 0.001`, so
   Three.js skips drawing them in ranch mode, yet
   `apps/client/src/scene/frame.ts:135` still calls `arenaSink.update()` every
   ranch frame — executing crowd uniform writes, haze updates, and the
   `glowMaterials` loop while the arena is invisible.
2. In `apps/client/src/base.css`, the Settings modal has sub-11 px copy
   (`.setting-copy span` at `10.5px`, `.settings-box .kit-chip.settings-seg` at
   `9.5px`, `.settings-save-meta` at `8px`), unaligned `.settings-slider-row`
   controls relative to right-aligned preference chips, and slightly mismatched
   padding/radii across `.settings-panel`, `.settings-save`, and
   `.settings-newgame`.
3. `README.md` still lists **Phase 2 — League depth** as `In progress` even
   though only Phase 3's wider roster remains, and **Phase 4 — Post-MVP** does
   not yet reflect Live PvP presentation parity (PR #137) or deterministic FX /
   Wave-6 `MOVE_FX` completeness (PR #138).

## Goals & Success Metrics

- **Goal:** Zero wasted arena uniform/glow updates while in ranch mode.
- **Metric:** Unit tests in `apps/client/src/scene/frame.test.ts` and
  `apps/client/src/arena/arena-build.test.ts` prove `update()` is skipped while
  hidden and resumes cleanly without jumping on re-entry.
- **Goal:** Crisp, readable, aligned Settings modal across desktop and phone.
- **Metric:** All audited Settings text ≥ 11 px; slider rows right-aligned;
  consistent panel padding/radius; `base.css` ≤ 16,384 raw bytes; clean desktop
  and phone visual captures.
- **Goal:** Accurate `README.md` roadmap status.
- **Metric:** Phase 2 marked `Done`; Phase 4 reflects PR #137 and PR #138;
  `scripts/doc-truth.test.ts` exits `0`.

## Scope

### In Scope

- Gate `arenaSink.update()` in `apps/client/src/scene/frame.ts` (via optional
  visibility flag or `group.visible` on `ArenaFrameSink` in
  `apps/client/src/scene/types.ts`) and guard `apps/client/src/arena.ts` so
  hidden arena frames perform no crowd/haze/glow work while preserving clean
  clock/pulse re-entry when shown again.
- Polish Settings modal typography (≥ 11 px), slider alignment, and panel
  padding/radius consistency in `apps/client/src/base.css`.
- Update the Phase 2 and Phase 4 rows in `README.md`.

### Out of Scope

- Changes to `packages/sim/**`, `packages/voxel/**`, or `apps/server/**`.
- Save-schema (`SAVE_VERSION = 27`) or Live protocol
  (`LIVE_PROTOCOL_VERSION = 2`) changes.
- Live PvP UI-regression cells, Roster Wave 7, or new dependencies.
- Structural changes to `settings-modal.ts` or `settings-modal-parts.ts` DOM
  (CSS-only polish unless a test hook proves insufficient).

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | While the arena is hidden (`group.visible === false`, `blend <= 0.001`), `scene/frame.ts` skips `arenaSink.update()` (and `arena.ts` short-circuits hidden `update()` calls when called directly with `blendValue <= 0.001`, syncing `lastTime` cleanly on show so re-entry never jumps pulse decay). | must |
| FR-2 | In `apps/client/src/base.css`, raise `.setting-copy span`, `.settings-box .kit-chip.settings-seg`, and `.settings-save-meta` to at least `11px`; right-align `.settings-slider-row` (`justify-content: flex-end`) on desktop; and normalize card padding and border-radius (`16px`) across `.settings-panel`, `.settings-save`, and `.settings-newgame` without introducing mobile overflow. | must |
| FR-3 | Update `README.md` roadmap rows: mark **Phase 2 — League depth** as `Done` (noting the wider roster lives in Phase 3) and update **Phase 4 — Post-MVP** to note Live PvP presentation parity (PR #137) and deterministic FX / Wave-6 `MOVE_FX` completeness (PR #138), keeping all `scripts/doc-truth.test.ts` invariants green. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | `apps/client/src/base.css` and all touched non-test client modules remain at or under 16,384 raw bytes. |
| NFR-2 | Zero per-frame allocations introduced in `scene/frame.ts` or `arena.ts`. |
| NFR-3 | Frozen boundaries (`packages/sim/**`, `packages/voxel/**`, `apps/server/**`) remain untouched; `bun run gate:determinism` passes byte-identically. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | `frame.test.ts` proves `arenaSink.update()` is not called when `arenaSink.group.visible === false` (or `mode === "ranch"` while hidden) and IS called when visible; `arena-build.test.ts` proves `arena.update()` skips crowd/haze/glow work at `blend === 0` and resumes cleanly when `setBlend(1)` is called. | FR-1 |
| AC-2 | `base.css` sets ≥ 11 px font size on `.setting-copy span`, `.settings-seg`, and `.settings-save-meta`, right-aligns `.settings-slider-row` on desktop, matches card padding/radius across the three Settings sections, stays ≤ 16,384 raw bytes, and renders cleanly at desktop and phone widths (`393×852`, `852×393`) with 0 console errors and no horizontal overflow. | FR-2 |
| AC-3 | `README.md` marks Phase 2 as `Done`, reflects PR #137 and PR #138 in Phase 4, and `scripts/doc-truth.test.ts` passes. | FR-3 |
| AC-4 | `bun run verify && bun run build` exits `0` with empty diff on `packages/sim`, `packages/voxel`, and `apps/server`. | NFR-1, NFR-2, NFR-3 |

## Edge Cases

- **Pulse/time jump on arena re-entry:** When transitioning from `blend === 0`
  back to `blend > 0.001`, `lastTime` must reset to `null` (or re-anchor) when
  hidden so the elapsed ranch duration is not subtracted as a huge `dt` spike
  in `stepArenaPulse()`.
- **Existing tests calling `handle.update()` before `setBlend(1)`:** Audit
  `apps/client/src/arena/*.test.ts` — keep existing test helpers passing
  (tests that inspect hidden updates should either call `setBlend(1)` first or
  only assert the cull behavior explicitly in `arena-build.test.ts`).
- **Lightweight `scene/frame.test.ts` stubs:** Any `ArenaFrameSink` mock
  without `group` should remain source-compatible (treat optional
  `isVisible?: () => boolean` or `group?: { visible: boolean }` as visible if
  absent, so existing callers never break).

## Dependencies

- **Tracks:** none (`20261230-deterministic-fx` merged at `9c764faadd64b6ad38b1ccfd1f1d9677fef1ddee`).
- **External:** none.

## Open Questions & Assumptions

- **Assumption:** Keeping `ArenaFrameSink`'s visibility seam optional preserves
  compatibility with lightweight test stubs while letting real `ArenaHandle`
  expose `group.visible`.
- **Assumption:** Settings polish stays CSS-only in `apps/client/src/base.css`
  since all DOM hooks already exist.

## References

- `docs/reviews/2026-12-29-antigravity-neon-arena-critique.md` (`P2-2`)
- `scripts/doc-truth.test.ts`
