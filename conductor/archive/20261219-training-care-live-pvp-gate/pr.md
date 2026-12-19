## Summary

Ring Craft no longer dominates training: it is retargeted from `atk`/`def` to `def`/`hp`, so all four programs have distinct primaries `{hp, atk, def, spd}` and DEF finally has a primary program. Sharp form now pays `+2 ATK` only (was `+1`), strengthening the care payoff without touching HP/DEF/SPD or any balance threshold. The production Live PvP chip is additionally gated behind an explicit `VITE_ENABLE_LIVE_PVP` opt-in (`1`/`true`/`yes`, trimmed case-insensitive): production defines neither flag, so the stub stays hidden and inert unless deliberately enabled.

## Track

- **ID:** `20261219-training-care-live-pvp-gate`
- **Type:** `bug`
- **Spec:** [`conductor/archive/20261219-training-care-live-pvp-gate/spec.md`](conductor/archive/20261219-training-care-live-pvp-gate/spec.md)
- **Plan:** [`conductor/archive/20261219-training-care-live-pvp-gate/plan.md`](conductor/archive/20261219-training-care-live-pvp-gate/plan.md)
- **Review:** [`conductor/archive/20261219-training-care-live-pvp-gate/review.md`](conductor/archive/20261219-training-care-live-pvp-gate/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Sim catalog, form, and balance | Retarget Ring Craft to DEF/HP, raise Sharp to +2 ATK only, refresh sharp baselines | verified | `923e6ef6` | Only `GATEKEEPER_WINS` sharp column refreshed; thresholds/seeds unchanged. `SAVE_VERSION` stays 26; v17 `programFor("def") === "power"` pinned by test. |
| 2: Client presentation and Live opt-in | Align HUD/detail copy with sim data; gate Live chip behind `VITE_API_ORIGIN` + `VITE_ENABLE_LIVE_PVP` | verified | `8d5c943d` | New `live/flag.ts` parser; disabled builds create no panel/transport/socket. Primary-recorded Touches amendment: `creature-detail.test.ts` (stale `ATK +1` assertion). |
| 3: Production opt-out, docs, evidence | Test-guard that production never defines the flag; document opt-in; capture desktop/phone visual proof | verified | `9cdf3601` | `conductor/**` truth edits executed by primary in the phase-verify commit (`87ec0453`). |
| R1: Review fixes | Resolve review findings F-1ΓÇªF-4 | verified | `32c9449e` | Cap tests at `HP_TRAINING_CAP` + settlement breakthrough-at-cap test; passing sharp recorded-rate test; save-schema + mock truth fixes. Delta round 2 PASS. |

## Requirements

- [x] `FR-1` ΓÇö Ring Craft is `def` primary / `hp` trickle; four distinct primaries (test: `packages/sim/src/training.test.ts`, `care.test.ts`, `settlement.test.ts`)
- [x] `FR-2` ΓÇö Sharp is `{hp:0, atk:2, def:0, spd:0}` with `+2 ATK.` copy (test: `packages/sim/src/form.test.ts`)
- [x] `FR-3` ΓÇö Balance thresholds unchanged; only sharp baselines refreshed under the new payoff (test: `packages/sim/src/battle/form.balance.test.ts`)
- [x] `FR-4` ΓÇö No save bump; v17 program mapping preserved (test: `packages/sim/src/save.test.ts`)
- [x] `FR-5` ΓÇö Live chip requires non-empty `VITE_API_ORIGIN` and explicit truthy `VITE_ENABLE_LIVE_PVP`, else inert (test: `apps/client/src/live/flag.test.ts`, `invite.test.ts`)
- [x] `FR-6` ΓÇö Production build defines no opt-in flag; docs explain it (test: `scripts/deploy/workflow.test.ts`)
- [x] `FR-7` ΓÇö Explicit stat names, warm Γëñ2-sentence copy, no stale ATK-primary/default-Live claims (tests: `hud/copy.test.ts`, `hud/programs.test.ts`, `detail/training-tab.test.ts`)
- [x] `NFR-1` ΓÇö Deterministic; no new runtime dependency (gate: `gate:determinism`)
- [x] `NFR-2` ΓÇö Save compatibility preserved (`SAVE_VERSION` 26)
- [x] `NFR-3` ΓÇö No balance gate weakened (diff-verified thresholds)
- [x] `NFR-4` ΓÇö Disabled Live creates no panel, transport, socket, or console noise (tests + Phase 3 visual evidence)
- [x] `NFR-5` ΓÇö 12 KB client module caps and a11y preserved (`module-size.test.ts`, `test:ui:smoke`)
- [x] `AC-1`ΓÇô`AC-8` ΓÇö all criteria met; see `review.md` requirements table

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| unit/full | `bun run verify` (`check` + full `bun test` + `biome check` + determinism gate) | pass ΓÇö 5,293 pass / 2 skip / 0 fail | `conductor/archive/20261219-training-care-live-pvp-gate/verification/integrated.md` |
| lint | `biome check` | pass (15 pre-existing warnings, none new) | same |
| build | `bun run build` | pass | same |
| ui smoke | `bun run test:ui:smoke` | pass (3/3 cells, a11y 138 pairs) | `verification/phase-3.md` |
| review | delta re-review round 2 | PASS (F-1ΓÇªF-4 confirmed fixed) | `review.md` |

## Media

Captured during Phase 3 against `bun run dev` at commit `9cdf3601` (client training/form paths unchanged since); default env (`VITE_API_ORIGIN`/`VITE_ENABLE_LIVE_PVP` unset) ΓÇö Live chip absent, console clean.

![Desktop training tab: Ring Craft DEF/HP copy, Sharp ATK +2, no Live chip](https://github.com/user-attachments/assets/2ed69f3c-2960-4f78-8198-d64ccb7cf15a)

![Phone form section: Sharp ATK +2, Ring Craft DEF/HP, no Live chip](https://github.com/user-attachments/assets/8994685c-e74b-43d0-a0de-77f6ca035123)

## Review

- **Verdict:** `PASS`
- **Rounds:** 2
- **Fixed:** 4 findings (2 Medium test-adequacy, 2 Low docs/mock truth)
- **Accepted/deferred:** 0

## Deviations and risks

- One primary-recorded plan amendment: `apps/client/src/creature-detail.test.ts` added to Phase 2 Touches (stale `ATK +1` assertion; source already rendered sim-sourced `+2`). Recorded in `plan.md` and Phase 1 evidence.
- Sharp balance baselines refreshed only in the sharp column (per spec FR-3); all thresholds, seeds, and `test.failing` markers untouched. Pre-existing Phase 8 roster-baseline debt (steady/flat/sluggish pins) intentionally not absorbed.
- No save-schema bump and no data migration: `SAVE_VERSION` remains 26 and the v17 mapping is pinned by test.

## Follow-ups

- none (the Phase 8 roster-baseline track owns the stale steady/flat/sluggish pins)

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>
```

No data rollback needed ΓÇö no save format change; reverting restores the previous catalog, Sharp payoff, and Live gating.

