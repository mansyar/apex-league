# Phase R1 verification

- **Track:** `20261219-training-care-live-pvp-gate`
- **Phase:** R1 (review fixes F-1…F-4)
- **Code commit:** `32c9449ef092c5fc279a1d454ed18fe38875b89f` (`fix(sim): resolve review findings F-1 to F-4`, squashed from the 4 subagent commits on base `713f06e0`)
- **Branch:** `fix/20261219-training-care-live-pvp-gate`

## Findings resolved

- **F-1 (FR-1/AC-2):** `packages/sim/src/care.test.ts` now imports `HP_TRAINING_CAP` and the capped-trickle test seeds `hp: HP_TRAINING_CAP` (13) — the cap actually exercised. New passing test in `packages/sim/src/settlement.test.ts`: "a Ring Craft breakthrough at the HP cap still pays DEF and clamps HP" (ring, `trainingDays: 3`, hp at cap → `trained { hp: HP_TRAINING_CAP, atk: 0, def: 1, spd: 0 }`, `trainingResult: "gained"`).
- **F-2 (FR-3/AC-4):** New passing test in `packages/sim/src/battle/form.balance.test.ts`: "sharp keeps its recorded gatekeeper rate on every boss" asserts `{ won, games }` equals the pinned `GATEKEEPER_WINS[*].sharp` / `GATEKEEPER_GAMES` for every boss, so the refreshed Phase 1 pins are actively enforced. The `test.failing` markers, thresholds, seeds, and non-sharp baselines are untouched (pure-insertion diff).
- **F-3 (FR-7/AC-7):** `docs/save-schema.md` live v26 row now `| ring | Ring Craft | def | hp |`; historical v17→v18 section untouched.
- **F-4 (FR-7):** `apps/client/src/mock/sections.ts` fallback note now `+1 DEF` for the Ring Craft mock row; other branches unchanged.

## Primary verification

The primary inspected the R1 diff hunks (5 Touches files, +38/−3) and re-ran the full plan verification command independently:

- `bun test packages/sim/src/care.test.ts packages/sim/src/settlement.test.ts packages/sim/src/battle/form.balance.test.ts --timeout 120000` → **113 pass / 0 fail** (328 expects), including the two new tests and the corrected capped-trickle test.
- `bun run test:fast` → **4,940 pass / 2 skip / 0 fail** (328 files) — the 3 net-new tests from R1 included, no regressions.
- `bun run check` → pass (1,855 files, 0 errors).
- `bun run lint` → pass (15 pre-existing warnings in untouched files only).

No out-of-Touches files changed; no `test.failing` markers, thresholds, or baselines altered.
