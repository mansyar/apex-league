# Review: Implement the Espresso Trailkeeper UI overhaul across all screens

- **Track:** `20261220-espresso-trailkeeper-ui`
- **Type:** `feature`
- **Branch:** `t3/espresso-trailkeeper-ui`
- **Range:** `78930218b186dfe078b1121ec77a3ccf02aa5576..ffb96a37`
- **Date:** 2026-12-21
- **Verdict:** `PASS`

## Summary

Round 1 review (large-review strategy: per-phase checkpoint diffs P1–P7 plus the
cross-phase integration diff, 125 files / +13,971 −6,018 outside `conductor/`)
found all 7 phases accounted for, every FR/NFR/AC covered, and the freshness-reused
checks green (`bun run verify`, `bun run build`, `bun run test:ui:pr` 12/12,
smoke 3/3, mature 3/3, 126-state responsive sweep, 28/28 focus audit, parity
diff empty). No Critical, High, or Medium findings. Four Low findings were
raised (F1 agent-config change scope record; F2 stale Live invite gate copy;
F3 dead migration seams / stale broadcast docblocks; F4 battle context line
hidden from assistive tech) and all four were resolved in Phase R1
(`77720802`, evidence `verification/phase-R1.md`).

Round 2 (delta re-review of `682d0e7b..77720802` + targeted HEAD tests 103
pass / 0 fail) confirmed F1–F4 resolved and found no new defects: **PASS** with
zero findings.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| test | `bun test --parallel --timeout 120000` (freshness-reused) | pass — 5,507 pass / 2 skip / 0 fail, 497 files | `verification/phase-7.md` @ `bbe031fd`; `git diff --name-only ffb96a37..HEAD -- . ':!conductor'` empty |
| lint | `biome check` (inside `bun run verify`, reused) | pass — 1,198 files, 0 errors, 27 warnings | `verification/phase-7.md` @ `bbe031fd` |
| typecheck | `bun run check` (inside `bun run verify`, reused) | pass — 1,926 files | `verification/phase-7.md` @ `bbe031fd` |
| build | `bun run build` (reused) | pass — 480 modules, bundled woff2 emitted | `verification/phase-7.md` @ `bbe031fd` |
| determinism | `bun run gate:determinism` (reused) | pass — 66 species + 5 props | `verification/phase-7.md` @ `bbe031fd` |
| visual (UI regression) | `bun run test:ui:pr` (reused) | pass — 12/12, 1,029 pairs | `verification/phase-7.md` @ `bbe031fd` |
| visual (smoke/mature + sweep) | `bun run test:ui:smoke` / `test:ui:mature` / `p6-sweep.mjs` / `p6-focus-audit.mjs` (reused) | pass — 3/3, 3/3, 126 states, 28/28 | `verification/phase-6.md` @ `1becae3d` |
| targeted re-run | `bun test apps/client/src/ui/kit-tokens.test.ts apps/client/src/hud/shell.test.ts apps/client/src/hud/panel-accordion.test.ts apps/client/src/ui/modal.test.ts` | pass — 116 pass / 0 fail | reviewer round 1 @ `ffb96a37` |
| R1 gate (reused) | `bun run verify && bun run build && bun run test:ui:pr` | pass — 5,494 pass / 2 skip / 0 fail, biome 0 errors, determinism OK, build 480 modules, PR tier 12/12 (1,029 pairs) | `verification/phase-R1.md` @ `77720802`; `git diff --name-only 77720802..HEAD -- . ':!conductor'` empty |
| round 2 targeted | `bun test apps/client/src/live/panel.test.ts apps/client/src/battleHud.test.ts apps/client/src/hud/panel-accordion.test.ts apps/client/src/ui/kit-tokens.test.ts` | pass — 103 pass / 0 fail | reviewer round 2 @ `7c2e5b65` |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1–T3 | `ui/kit-tokens.test.ts`, `ui/tokens.css`, `ui/fonts.css`, `index.html`, build woff2 emit | covered |
| FR-2 | P2.T1–T5 | `hud/shell.test.ts`, `dock.test.ts`, `plates.test.ts`, `panel-accordion.test.ts`, `whisper.test.ts`, PR tier, p2/p6 shots | covered |
| FR-3 | P3.T1–T5 | `stable.test.ts`, `creature-detail.test.ts`, `growth-panel.test.ts`, `handbook.test.ts`, `gift.test.ts`, `graduation/modal.test.ts`, `copy-contract.test.ts`, `training-tab.test.ts` | covered |
| FR-4 | P4.T1–T5 | `starter.test.ts`, `battleHud.test.ts`, `spar/panel.test.ts`, `live/panel.test.ts`, `cup/screens/giveup.test.ts`, `spar-arena` cells | covered |
| FR-5 | P5.T1–T4 + P1.T3 | `settings-modal.test.ts`, `hud/settings.test.ts`, `cloud/panel.test.ts`, `board/panel.test.ts`, `board/ghost-section.test.ts`, `recovery.test.ts`, `save-transfer.test.ts`, `ui/modal.test.ts` | covered |
| FR-6 | all phases | copy/contract suites, `kit-tokens.test.ts`, live checks, p6 sweep | covered (Low F2) |
| FR-7 | P2.T4, P3.T5, P4.T5, P5.T4, P6.T1–T2 | `p6-sweep` 126 states, `p6-focus-audit` 28/28, `p6-a11y` 713 pairs, `contrast.test.ts` | covered |
| FR-8 | P1.T2, P1.T4, P6.T3 | `kit-tokens.test.ts` alias/dead-selector/element audit; `ui/element.ts` unchanged | covered (Low F3) |
| FR-9 | P6.T4, P7.T2 | `scripts/ui-regression/**`; `test:ui:pr` 12/12, smoke 3/3, mature 3/3 | covered |
| FR-10 | P7.T1 | `bbe031fd` (`product-guidelines.md`, `tech-stack.md`, `README.md`, `scripts/ui-regression/README.md`) | covered |
| NFR-1 | all phases | parity diff empty for sim/voxel/server/save/scene/atmosphere | covered |
| NFR-2 | P1.T1 | `kit-tokens.test.ts`, build emits bundled woff2, no dep/lockfile diff | covered |
| NFR-3 | P1–P5 splits | `module-size.test.ts` | covered |
| NFR-4 | P6.T2 + phases | `p6-a11y`, `p6-focus-audit`, `contrast.test.ts`, harness a11y | covered |
| NFR-5 | all phases | `bun run build`, sweep console/scroll checks | covered |
| NFR-6 | P1.T2, P6.T3 | `kit-tokens.test.ts` single token source + element hue | covered |
| NFR-7 | all phases | no mockup-only controls, kit audit, p6 sweep | covered |
| AC-1 | P1.T1–T3 | `kit-tokens.test.ts`, boot/failure/primitives screenshots | covered |
| AC-2 | P2.T1–T5 | shell/ribbon/folio/picker tests, live p2 checks, p6 shots | covered |
| AC-3 | P3.T1–T5 | tests + p3/p6 shots | covered |
| AC-4 | P4.T1–T5 | tests + live checks + p4/p6 shots | covered |
| AC-5 | P5.T1–T4 + P1.T3 | tests + live checks + p5/p6 shots | covered |
| AC-6 | all phases | copy contracts, no mockup tooling, screenshots | covered (Low F2) |
| AC-7 | P6.T1 | `p6-sweep.json`: 126 states, 0 failures | covered |
| AC-8 | P6.T2 | `p6-a11y.json`, `p6-focus-audit.json`, harness a11y, `contrast.test.ts` | covered |
| AC-9 | P6.T3 | `kit-tokens.test.ts`; phase-6 legacy audit table | covered (Low F3) |
| AC-10 | P6.T4, P7.T2 | PR 12/12, smoke 3/3, mature 3/3, refreshed screenshots | covered |
| AC-11 | P7.T1 | `bbe031fd` docs commit | covered |
| AC-12 | all phases | `bun run verify`, `bun run build`, parity diff | covered |

## Findings

### Critical

- none

### High

- none

### Medium

- none

### Low

- **F1 — Agent-config change in track range outside Touches/deviations**
  - **File:** `.opencode/agents/conductor-phase.md:3-4`
  - **What:** Track range `78930218..HEAD` includes commit `992d26fc` deleting the pinned `model: opencode-go/deepseek-v4.1-flash` from the conductor-phase agent config; the file is in no phase `Touches` and not listed under any phase Deviations.
  - **Why:** An unrelated agent/persona configuration change would ship in this UI track's PR, outside the reviewed scope and recorded blast radius.
  - **Fix:** Move the agent-config change to a separate chore commit/branch outside this track, or revert it on `t3/espresso-trailkeeper-ui` and record the intent in the track notes.
  - **Requirement:** none
  - **Test gap:** none
  - **Round 2 status:** resolved — Tower-authorized intent recorded in `verification/phase-R1.md` ("F1 — recorded intent"); Phase R1 `Touches` now names `.opencode/agents/conductor-phase.md`; file untouched in R1.
- **F2 — Live invite gate note contradicts an enabled build**
  - **File:** `apps/client/src/live/panel.ts:143-145`
  - **What:** The Live invite dialog always renders the mockup note "Live PvP is gated behind an explicit build flag. Production ships with the invite hidden.", but this panel is only constructed when the flag is enabled (`createLiveInvite` returns null otherwise in `live/invite.ts:80`).
  - **Why:** Every player who can open the dialog reads copy stating the invite is hidden and exposing internal build-flag policy, contradicting the open surface (FR-6).
  - **Fix:** Remove the gate note from the player-facing panel body (or replace it with a player-facing optionality statement, e.g. "Live spar is optional and not part of the cup ladder.").
  - **Requirement:** FR-6
  - **Test gap:** Add a live panel test asserting the gate note is not rendered in an enabled build.
  - **Round 2 status:** resolved — `live/panel.ts` now renders "Live spar is optional and not part of the cup ladder." (`.live-optional-note` in `live.css`); `live/panel.test.ts` asserts absence of gate wording and presence of replacement copy.
- **F3 — Dead migration seams and stale broadcast docblocks**
  - **File:** `apps/client/src/hud/dock-collapse.ts:1-60`
  - **What:** Phase 6 left production-dead migration seams behind: `hud/dock-collapse.ts` is imported only by its own test; `preservesAcrossTierChange` in `hud/panel-accordion.ts:41-46` is used only by tests; `wireLineage`'s `onFoldChange` callback path in `hud/plates-lineage.ts:69-99` has no caller; `plate()`'s `chamfer` option (`ui/kit.ts:52-66`) still emits `.is-chamfer-*` classes that no player CSS defines; and `ui/kit.ts:1-13,57-80,149-174` and `hud.ts:148-153` still describe the removed broadcast kit.
  - **Why:** Dead modules/options and stale documentation obscure the "one Espresso system remains" contract (FR-8 / general.md Documentation), and future readers can reintroduce removed styling via a still-advertised API.
  - **Fix:** Delete `hud/dock-collapse.ts` + its test (or mark them explicitly as a seam), drop the test-only `preservesAcrossTierChange` export and the unused `onFoldChange` parameter, remove the `chamfer` option from `plate()` (dev showcase can carry its own classes), and refresh the broadcast-era docblocks in `ui/kit.ts` and `hud.ts`.
  - **Requirement:** FR-8
  - **Test gap:** none
  - **Round 2 status:** resolved — `dock-collapse.ts` + test deleted; `preservesAcrossTierChange` removed with behavioral tier-switch tests; `onFoldChange` removed; `plate()` `chamfer` removed (dev showcase adds classes directly; `mock.css` rules retained); `ui/kit.ts` and `hud.ts` docblocks refreshed; `kit-tokens.test.ts` green.
- **F4 — Battle context line hidden from assistive tech**
  - **File:** `apps/client/src/battleHudParts.ts:83-87`
  - **What:** The new battle context line (cup name/round, e.g. "Silver Cup · Quarterfinal", or "Spar · Free match") is stamped with `aria-hidden="true"`, so assistive tech never receives the round/context fact.
  - **Why:** Meaningful game state is removed from the accessibility tree with no alternative announcement, weakening NFR-4.
  - **Fix:** Drop `aria-hidden="true"` from the context element (or give it an appropriate accessible label / include the context in the battle HUD's status announcement) so screen readers receive the cup round and spar context.
  - **Requirement:** NFR-4
  - **Test gap:** none
  - **Round 2 status:** resolved — `buildBattleContext()` no longer sets `aria-hidden`; `battleHud.test.ts` asserts `aria-hidden` is undefined on the context line.

## Overrides

- none

## Plan compliance

- All 7 phases carry `Status: verified`, `Result: verified`, a checkpoint matching
  the brief (`ea649ebb`, `20b41823`, `e41295ee`, `2789fb16`, `2de130e1`,
  `1becae3d`, `bbe031fd`) and an evidence file (`phase-1.md`…`phase-7.md`).
  No unchecked tasks (30/30 top-level tasks `[x]`; 91/91 checkboxes).
- Phase R1 (Review Fixes, checkpoint `77720802`, evidence `phase-R1.md`) is
  complete: R1.T1–R1.T4 `[x]`, 4/4 findings resolved, gate re-run green.
- Deviations match phase reports (P3 root tests; P4 `battleHudParts.ts` + root
  tests; P5 `settings-modal-parts.ts`, `save-transfer.ts`, root tests; P6
  `hud/plates-creature.ts`, `mock/showcase.ts`, `spar/setup.ts`,
  `cup/results.ts`, `biome.json`).
- One file in the track range is in no `Touches` or deviation list:
  `.opencode/agents/conductor-phase.md` (F1) — fixed/recorded in Phase R1.
- P7.T2.1 reused the Phase 6 sweep screenshots on the identical client tree —
  acceptable reuse.

## Out of scope

- F1 is the only out-of-scope file outside reported deviations; resolved in
  Phase R1 (recorded intent).
- F3 residual dead code left after legacy cleanup.

## Debt

- none

## Doc sync

`none` — documentation was synchronized in `bbe031fd` (Phase 7:
`product-guidelines.md` Espresso amendment, `tech-stack.md` Client UI layer,
`README.md` look-and-feel, `scripts/ui-regression/README.md` Espresso DOM
seams). The Phase R1 fixes (`77720802`: Live invite optionality copy, dead
migration-seam removal, battle context a11y) did not change documented
contracts, so no further doc updates were needed after review. Verified
`77720802` with the full gate (`bun run verify && bun run build && bun run
test:ui:pr`, exit 0 — see `verification/phase-R1.md` and updated
`verification/integrated.md`).

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS WITH FINDINGS | 0 | 0 | 0 | 4 | 0 |
| 2 | PASS | 0 | 0 | 0 | 0 | 4 |
