# Review: Fix training dominance, strengthen care payoff, and gate the production Live PvP stub

- **Track:** `20261219-training-care-live-pvp-gate`
- **Type:** `bug`
- **Branch:** `fix/20261219-training-care-live-pvp-gate`
- **Range:** `9e8edaa1210213f0aad8e665b5e75606883054ff..bd5dc61d` (large review: per-phase diffs + cross-phase; `conductor/` excluded from code review)
- **Date:** `2026-12-19T12:07:30+11:00`
- **Verdict:** `PASS` (round 1: PASS WITH FINDINGS; all findings fixed in Phase R1, delta round 2 PASS)

## Summary

All three product defects are fixed correctly in runtime code with no Critical or High findings: Ring Craft is DEF-primary/HP-trickle with distinct primaries `{hp, atk, def, spd}` and the historical v17 mapping preserved; Sharp is `+2 ATK` only with balance thresholds unweakened; and the Live chip now requires both a non-empty `VITE_API_ORIGIN` and explicit truthy `VITE_ENABLE_LIVE_PVP`, returning inert when disabled. Four resolvable findings remain — two Medium test-adequacy gaps (the new capped-HP-trickle test caps the wrong constant, and the refreshed sharp baselines are only asserted inside a `test.failing` block that never reaches them) and two Low doc/mock truth mismatches. Review strict mode is on, so all four go to the Phase R1 fix round; no deferrals.

## Verification

Freshness reuse: `verification/integrated.md` passed every layer on `87ec0453` and zero non-`conductor/` files changed since (`bd5dc61d` added only `integrated.md`), so results were reused per the review skill. Post-R1, integrated verification was re-run fresh on `2cca868a` (5,293 pass) and `integrated.md` refreshed in the post-review sync commit.

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| typecheck | `bun run check` | pass (1,855 files) | `verification/integrated.md` |
| test | `bun test --parallel --timeout 120000` (via `bun run verify`) | pass (5,291 pass / 2 skip / 0 fail) | `verification/integrated.md` |
| lint | `biome check` (via `bun run verify`) | pass (15 pre-existing warnings, none new) | `verification/integrated.md` |
| determinism | `bun run gate:determinism` | pass (byte-identical regeneration) | `verification/integrated.md` |
| build | `bun run build` | pass | `verification/integrated.md` |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1 | `training.test.ts`, `care.test.ts`, `settlement.test.ts` | partial (F-1) |
| FR-2 | P1.T2 | `form.test.ts`, form-seam tests | covered |
| FR-3 | P1.T3 | `battle/form.balance.test.ts` | partial (F-2) |
| FR-4 | P1.T1/P1.T2 | `save.test.ts` (v26, v17 mapping), `form.test.ts` | covered |
| FR-5 | P2.T1 | `live/flag.test.ts`, `live/invite.test.ts` | covered |
| FR-6 | P2.T1, P3.T1.1 | `workflow.test.ts`, `scripts/dev/config.test.ts`, docs | covered |
| FR-7 | P2.T2, P3.T1.2 | copy/HUD tests, README, conductor docs | partial (F-3, F-4) |
| NFR-1 | P1 | determinism gate | covered |
| NFR-2 | P1 | `save.test.ts` | covered |
| NFR-3 | P1.T3 | balance thresholds diff-verified unchanged | covered |
| NFR-4 | P2.T1 | invite inertness tests; Phase 3 visual console evidence | covered |
| NFR-5 | P2 | `module-size.test.ts`; `test:ui:smoke` a11y (Phase 3) | covered |
| AC-1 | P1.T1 | `training.test.ts` | covered |
| AC-2 | P1.T1 | `settlement.test.ts`, `care.test.ts` | partial (F-1) |
| AC-3 | P1.T2 | `form.test.ts`, seam tests | covered |
| AC-4 | P1.T3 | `battle/form.balance.test.ts` passing gates | partial (F-2) |
| AC-5 | P1 | `save.test.ts` | covered |
| AC-6 | P2.T1 | `live/flag.test.ts`, `live/invite.test.ts` | covered |
| AC-7 | P3.T1 | `workflow.test.ts`, `.env.example`, README | covered (F-3 nit) |
| AC-8 | P1–P3 | `verification/integrated.md` | covered |

## Findings

### Critical

- <none>

### High

- <none>

### Medium

- **F-1 — Capped-HP-trickle test caps the wrong constant**
  - **File:** `packages/sim/src/care.test.ts:265`
  - **What:** The new test "a capped HP trickle never blocks Ring Craft" sets `hp: TRAINING_CAP` (6), below HP's actual cap `HP_TRAINING_CAP` (13, `creature.ts:143` via `trainingCap('hp')`).
  - **Why:** AC-2's capped-trickle edge case is never actually exercised; a regression that blocked on a capped trickle would still pass.
  - **Fix:** Use `HP_TRAINING_CAP` (imported from `./creature`) for the hp value; optionally add a matching settlement test at `hp: HP_TRAINING_CAP` confirming DEF still gains while HP clamps.
  - **Requirement:** FR-1, AC-2
  - **Test gap:** this finding itself

- **F-2 — Refreshed sharp baselines asserted only inside `test.failing`**
  - **File:** `packages/sim/src/battle/form.balance.test.ts:487`
  - **What:** `GATEKEEPER_WINS[*].sharp` (refreshed in P1.T3) is referenced only by the `test.failing` recorded-rate test, which throws on the pre-existing koda steady drift before reaching later bosses' sharp cells.
  - **Why:** FR-3/AC-4's refreshed pins are not actively enforced; a sharp regression would stay green under `test.failing`.
  - **Fix:** Add a passing sharp-only recorded-rate test alongside the floor test at line 521 asserting `{won, games}` equals the pinned sharp values for every boss; leave the `test.failing` markers untouched (Phase 8 debt).
  - **Requirement:** FR-3, AC-4
  - **Test gap:** this finding itself

### Low

- **F-3 — `docs/save-schema.md` catalog table still lists Ring Craft as ATK/DEF**
  - **File:** `docs/save-schema.md:76`
  - **What:** The live v26 training-programs table lists `ring | Ring Craft | atk | def`; the catalog is now `def`/`hp`.
  - **Why:** FR-7 requires documentation to stop claiming Ring Craft builds ATK as primary.
  - **Fix:** Update line 76 to `| ring | Ring Craft | def | hp |`. Leave the historical v17→v18 mapping section unchanged.
  - **Requirement:** FR-7, AC-7
  - **Test gap:** none (docs)

- **F-4 — Broadcast mock hardcodes `+1 ATK` for the Ring Craft row**
  - **File:** `apps/client/src/mock/sections.ts:172`
  - **What:** The fallback `id === "endurance" ? "+1 HP" : "+1 ATK"` labels Ring Craft `+1 ATK`, contradicting its own sim-sourced tradeoff line (`DEF +1/night — HP on breakthrough nights`).
  - **Why:** FR-7 copy truth; the mock is a design surface other work copies from.
  - **Fix:** Change the fallback to `"+1 DEF"` for the non-endurance picker row.
  - **Requirement:** FR-7
  - **Test gap:** none identified (mock-only; covered by existing mock tests if any assert the row note)

## Overrides

- <none>

## Plan compliance

All 3 phases verified with evidence (`verification/phase-1.md`, `phase-2.md`, `phase-3.md`), all 21 tasks/subtasks `[x]`, guard passed per phase. The non-`conductor/` diff (23 files) sits inside the union of phase Touches, including one primary-recorded amendment: `apps/client/src/creature-detail.test.ts` added to Phase 2 Touches (stale `ATK +1` assertion; recorded in `plan.md` and Phase 1 evidence). Primary-executed `conductor/**` doc edits were within Phase 3 Touches. No task was silently dropped.

## Out of scope

- Pre-existing Phase 8 roster-baseline debt (`GATEKEEPER_WINS` steady/flat/sluggish columns and `FR12_DISADVANTAGED_CAP_WINS` stale under `test.failing` markers) — owned by the Phase 8 roster track; explicitly not absorbed here (Phase 1 evidence).

## Debt

- <none deferred — strict mode; F-1…F-4 all assigned to Phase R1>

## Doc sync

`updated` (post-review, 2026-12-19) — Phase 3 synced `conductor/workflow.md` (env-var + production deploy truth) and `conductor/tech-stack.md` (dated 2026-12-19 bullet) in `87ec0453`; Phase R1 corrected `docs/save-schema.md` catalog truth (F-3) in `32c9449e`. `conductor/product.md` and `product-guidelines.md` state no training/form/Live facts contradicted by this track (verified at integrated-verification time), so no product-doc changes were needed. Final `doc_sync: complete` is set in the completion (archive) commit.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS WITH FINDINGS | 0 | 0 | 2 | 2 | 4 (Phase R1, `32c9449e`) |
| 2 | PASS | 0 | 0 | 0 | 0 | — (delta re-review of `713f06e0..32c9449e`; F-1…F-4 confirmed fixed, no new findings) |
