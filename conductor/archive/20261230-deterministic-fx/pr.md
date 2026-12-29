## Summary

Removes the remaining non-deterministic `Math.random()` calls from battle FX bursts, camera shake, and combatant idle phase; upgrades projectile trail ribbons to camera-facing billboard strips with zero per-frame allocations and XY fallback; and authors bespoke `MOVE_FX` rows for all 12 Wave-6 mastery moves alongside a `CATALOG`↔`MOVE_FX` completeness guard (60/60 specials + `basic`).

## Track

- **ID:** `20261230-deterministic-fx`
- **Type:** `chore`
- **Spec:** [`conductor/archive/20261230-deterministic-fx/spec.md`](conductor/archive/20261230-deterministic-fx/spec.md)
- **Plan:** [`conductor/archive/20261230-deterministic-fx/plan.md`](conductor/archive/20261230-deterministic-fx/plan.md)
- **Review:** [`conductor/archive/20261230-deterministic-fx/review.md`](conductor/archive/20261230-deterministic-fx/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Deterministic Bursts, Shake & Roster Idle Phase | Replace `Math.random()` in `bursts.ts`, `camera/shake.ts`, and `roster.ts` with pure seeded hashes/counters | verified | `33cfc2f1` | Zero deviations |
| 2: Camera-Facing Trail Ribbon Orientation | Orient trail ribbons perpendicular to flight tangent & view ray and thread `viewPosition` from active arena camera | verified | `e908c8be` | Minimal optional `cameraPosition?: () => THREE.Vector3` getter added to `SceneHandle` (`scene/types.ts` +2, `scene.ts` +1) |
| 3: Wave-6 Mastery `MOVE_FX` Rows & `CATALOG` Completeness Guard | Author bespoke `MOVE_FX` rows for 12 Wave-6 mastery moves and enforce 60/60 `CATALOG` coverage | verified | `be8dcd0a` | Explicit 12-id `wave6Ids` allowlist added in `movelab/catalog.test.ts` mirroring `basic` |
| R1: Review Fixes | Resolve Low findings `F1` (`arc > 0` billboard tangent test) and `F2` (inline comment sync) | verified | `447facf3` | Trivial-Fix Fast Path |

## Requirements

- [x] `FR-1` — Deterministic burst scatter & sway phase reset on `disposeAll()` (test: `apps/client/src/fx/bursts.test.ts`)
- [x] `FR-2` — Deterministic camera shake phase reset on `clear()` (test: `apps/client/src/camera/shake.test.ts`)
- [x] `FR-3` — Deterministic combatant idle phase via `phaseHash(HOME_X * away, 0, info.seed)` (test: `apps/client/src/roster.test.ts`)
- [x] `FR-4` — Camera-facing trail ribbon billboard orientation with hoisted scratch vectors & XY fallback (test: `apps/client/src/fx/trail-ribbon.test.ts`)
- [x] `FR-5` — Live `viewPosition` getter threaded from arena camera to `ribbon.update()` (test: `apps/client/src/fx/projectiles.test.ts`)
- [x] `FR-6` — Bespoke `MOVE_FX` rows for all 12 Wave-6 mastery moves across 6 element modules (`fire`, `plant`, `water`, `electric`, `earth`, `wind`)
- [x] `FR-7` — `CATALOG`↔`MOVE_FX` 60/60 completeness guard + updated comment (test: `apps/client/src/move-fx.test.ts`)
- [x] `NFR-1` — All touched non-test client TS modules ≤ 16 KB raw bytes (max: `staging.ts` 14,424 B)
- [x] `NFR-2` — Zero per-frame heap allocations added in `trail-ribbon.ts`, `projectiles.ts`, `bursts.ts`, or `shake.ts`
- [x] `NFR-3` — Frozen paths (`packages/sim/**`, `packages/voxel/**`, `apps/server/**`, `apps/client/src/live/invite.ts`) untouched; determinism gate green
- [x] `AC-1`–`AC-6` — All verified across unit, static, determinism, and visual layers

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| unit (full) | `bun test --parallel --timeout 120000` (via `bun run verify`) | pass | `conductor/archive/20261230-deterministic-fx/verification/integrated.md` (6,250 pass, 2 skip, 0 fail) |
| unit (review-fix) | `bun test apps/client/src/fx/trail-ribbon.test.ts apps/client/src/movelab/catalog.test.ts` | pass | `conductor/archive/20261230-deterministic-fx/verification/phase-R1.md` (14 pass, 0 fail) |
| lint | `bun run lint` | pass | Biome 1,434 files, 0 errors, 25 pre-existing warnings |
| typecheck | `bun run check` | pass | 0 errors in 2,232 files across 6 projects |
| build | `bun run build` | pass | 523 modules transformed (444ms) |
| determinism | `bun run gate:determinism` | pass | 91/91 seed-42 GLBs and prop digests byte-identical |
| visual | `bun run test:ui:smoke` & `spectator-evidence.ts` | pass | 3/3 smoke + desktop/phone clean, 0 console errors, 0 failed requests |

## Media

Captured at commit `be8dcd0a` (no runtime code changes after `be8dcd0a`):

![Spectator arena view — desktop (commit be8dcd0a)](https://github.com/user-attachments/assets/bc2cacec-4f27-4860-86a3-bb67eb1d290f)
![Broadcast arena view — desktop (commit be8dcd0a)](https://github.com/user-attachments/assets/a2f7b1a5-a83f-42fa-9850-7c38d64cb72a)

## Review

- **Verdict:** `PASS`
- **Rounds:** 1
- **Fixed:** 2 findings (`F1`, `F2`)
- **Accepted/deferred:** 0 (see `review.md`)

## Deviations and risks

- `apps/client/src/scene/types.ts` (+2 lines) and `apps/client/src/scene.ts` (+1 line) add optional `cameraPosition?: () => THREE.Vector3` returning the borrowed `camera.position` reference so `main.ts` stays allocation-free and existing stubs remain valid.
- `apps/client/src/movelab/catalog.test.ts` adds an explicit 12-id `wave6Ids` allowlist mirroring the existing `id === "basic"` precedent; all 48-move kit assertions remain untouched.

## Follow-ups

- none

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>
```

No save-schema (`SAVE_VERSION = 27`), server, or Live PvP protocol changes.
