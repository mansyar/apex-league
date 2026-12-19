# Phase 1 Verification — Training catalog, Sharp form, and balance baselines

Track: `20261219-training-care-live-pvp-gate`
Branch: `fix/20261219-training-care-live-pvp-gate`
Phase base: `3725cf55b0d1dcb16806f754329a8e8e65135cb2` (in-progress marking)
Phase commit: `923e6ef6a325dae5ab2a6cff0ca6bb3c4faf39e8` (squashed from subagent commits 9d0e19fe, 592273e3, 896c92e4)
Covers: FR-1, FR-2, FR-3, FR-4, NFR-1, NFR-2, NFR-3, AC-1, AC-2, AC-3, AC-4, AC-5

## Changes

- `packages/sim/src/training.ts` — Ring Craft retargeted: `primary: "atk"` / `trickle: "def"` → `primary: "def"` / `trickle: "hp"`; blurb updated to "Sparring builds DEF, with HP on breakthrough nights and mood and bond on paying nights."
- `packages/sim/src/form.ts` — Sharp `FORM_DELTAS` `{hp:0, atk:1, def:0, spd:0}` → `{hp:0, atk:2, def:0, spd:0}`; `FORM_COPY` line updated to "+2 ATK." Steady 0 / Flat −1 / Sluggish −2 and the ATK floor unchanged; module stays dependency-free and deterministic; no new save field.
- `packages/sim/src/battle/form.balance.test.ts` — `GATEKEEPER_WINS` sharp column refreshed to deterministic results (koda 36, hesse 36, marlow 36, delmar 36, fenn 36, thessa 30 of 36) plus header comment. No threshold weakened: `FR12_GRIND_FLOOR` 0.35, `FR12_BAND_MIN` 0.4, `FR12_BAND_MAX` 0.7, `TIER_FLOOR` 0.15, seeds, ladder, `GATEKEEPER_GAMES`, monotonicity and floor assertions untouched; all `test.failing` markers intact.
- Tests updated in `training.test.ts`, `care.test.ts`, `settlement.test.ts`, `reward-catchup.test.ts`, `form.test.ts`, `battle/form-seam.test.ts`, `cup/form-seam.test.ts`: distinct primaries {hp, atk, def, spd}, pinned historical `programFor("def") === "power"`, DEF-cap rejection before AP, capped HP trickle non-blocking, ATK-capped creature can train Ring Craft, Sharp `{hp:0, atk:2, def:0, spd:0}`.

Save compatibility: `SAVE_VERSION` unchanged at 26; no save/migration files changed (P1.T3.2 confirmed; v17 migration test passes).

## Primary verification

Run independently by the primary agent after `bun install` in the worktree:

- `bun test packages/sim/src/training.test.ts packages/sim/src/care.test.ts packages/sim/src/settlement.test.ts packages/sim/src/form.test.ts packages/sim/src/battle/form.balance.test.ts packages/sim/src/battle/form-seam.test.ts packages/sim/src/cup/form-seam.test.ts packages/sim/src/reward-catchup.test.ts --timeout 120000` → **183 pass / 0 fail** (8 files, 672 expect() calls).
- `bun run check` → pass, no type errors (1,852 files, 6 projects).
- `bun run lint` → pass (1,146 files checked, 15 pre-existing warnings, no fixes).
- `bun run test:fast` → 4896 pass / 11 fail. All 11 failures are client assertions in Phase 2-owned files (`apps/client/src/hud/programs.test.ts` ×7, `apps/client/src/detail/training-tab.test.ts` ×2, `apps/client/src/hud/copy.test.ts` ×1, `apps/client/src/creature-detail.test.ts` ×1) still asserting the old Ring Craft ATK/DEF catalog and Sharp +1 copy. Confirmed by running those four files directly: 137 pass / 11 fail. These are Phase 2 Touches (P2.T2) and cannot be fixed inside Phase 1 scope; `test:fast` is expected to go fully green after Phase 2.
- Diff scope vs phase base: exactly the 10 Phase 1 Touches files (157 insertions, 43 deletions). No `conductor/**` (except this evidence file), no `.env*`, no save files.

## Debt recorded (not absorbed)

Pre-existing stale pins in `form.balance.test.ts`: `GATEKEEPER_WINS` steady/flat/sluggish columns and `FR12_DISADVANTAGED_CAP_WINS` already drifted from deterministic output before this track (e.g. actual koda disadvantaged plant_ox steady 36/36 vs pinned 23/36; fenn/thessa sluggish actual 1/36 and 0/36), held under the Phase 8 roster-baseline `test.failing` markers. Updating those belongs to that track, not this Sharp refresh (P1.T3.2).

## Verdict

Phase 1 verified in sim scope. Remaining `test:fast` failures are Phase 2-owned client tests.
