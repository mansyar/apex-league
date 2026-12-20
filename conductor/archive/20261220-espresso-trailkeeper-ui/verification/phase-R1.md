# Phase R1 Verification — Review Fixes (Round 1)

- **Track:** `20261220-espresso-trailkeeper-ui` — Implement the Espresso Trailkeeper UI overhaul across all screens
- **Phase:** R1 — Review Fixes (findings F1–F4, strict policy)
- **Date:** 2026-12-21
- **Branch:** `t3/espresso-trailkeeper-ui`
- **Base commit:** `682d0e7b5f99cfb0ae831e4759dcc9ed68e6fbf4`
- **Head commit (code):** `4c89c0dc` (`fix(battle): expose battle context line to assistive tech`)
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
|---|---|---|---|
| Types + tests + lint + determinism | `bun run verify` | 0 | `bun run check` (1,923 files across 6 projects, no type errors); full `bun test --parallel --timeout 120000` (5,494 pass / 2 skip / 0 fail, 496 files, 57.25 s — 11 tests / 1 file fewer than Round 1's 5,507/497 after deleting the dead `dock-collapse.test.ts`); `biome check` (1,196 files, 0 errors, 27 pre-existing style warnings); `gate:determinism` OK (66 species + 5 props byte-identical). |
| Build | `bun run build` | 0 | Vite 8.3.4 built `@apex/client`, 480 modules; bundled `karla`/`gloock` woff2 emitted; exit 0. |
| UI regression — PR tier | `bun run test:ui:pr` | 0 | Production build + `ui: RESULT pass 12/12` (starter-ranch, ranch-accordion, modal-focus, spar-arena × desktop / phone-portrait / phone-landscape); a11y 12 cells, 1,029 pairs; `report.json` written. |

Targeted task checks run before committing: `bun test apps/client/src/live/panel.test.ts`
(5 pass), `bun test apps/client/src/hud/panel-accordion.test.ts apps/client/src/ui/kit-tokens.test.ts apps/client/src/hud/shell.test.ts`
(82 pass), `bun test apps/client/src/battleHud.test.ts` (36 pass).

## Findings resolution

| Finding | Disposition | Files | Test |
|---|---|---|---|
| **F1** — Agent-config change in track range outside Touches/deviations | Recorded intent (no revert, no edit). `.opencode/agents/conductor-phase.md` was left untouched — the change is a Tower-authorized 2026-12-20 direct instruction so delegated phase/review subagents inherit the active session model; see **F1 — recorded intent** below. | none (recorded here) | n/a |
| **F2** — Live invite gate note contradicts an enabled build | Replaced the stale mockup gate note in the panel body with the player-facing optionality copy "Live spar is optional and not part of the cup ladder." and renamed its class `.live-gate-note` → `.live-optional-note` (styling kept). Real transport/flag gating in `live/invite.ts` / `live/flag.ts` untouched. | `apps/client/src/live/panel.ts`, `apps/client/src/live/live.css`, `apps/client/src/live/panel.test.ts` | `apps/client/src/live/panel.test.ts` — "an enabled build shows player-facing optionality copy, not the build-flag gate note (F2)" asserts no "gated behind" / "build flag" / "invite hidden" text in the panel and the replacement copy is present. |
| **F3** — Dead migration seams and stale broadcast docblocks | Deleted `hud/dock-collapse.ts` + `hud/dock-collapse.test.ts` (no remaining references; grep confirmed); removed the test-only `preservesAcrossTierChange` export and its predicate-only test block (replaced with two real tier-switch behavior tests); removed `wireLineage`'s unused `onFoldChange` parameter and animationend hook (no production caller); removed `plate()`'s `chamfer` option and `.is-chamfer-*` emission — the dev-only showcase now adds `is-chamfer-left/right` classes directly and `mock.css` keeps its `.mock .kit-plate.is-chamfer-*` dev-gallery rules; refreshed the broadcast-era docblocks in `ui/kit.ts` and `hud.ts` to describe the Espresso primitives/shell. `kit-tokens.test.ts` dead-selector audit stays green. | `apps/client/src/hud/dock-collapse.ts` (deleted), `apps/client/src/hud/dock-collapse.test.ts` (deleted), `apps/client/src/hud/panel-accordion.ts`, `apps/client/src/hud/panel-accordion.test.ts`, `apps/client/src/hud/plates-lineage.ts`, `apps/client/src/ui/kit.ts`, `apps/client/src/mock/showcase.ts`, `apps/client/src/hud.ts` | `bun test apps/client/src/hud/panel-accordion.test.ts apps/client/src/ui/kit-tokens.test.ts apps/client/src/hud/shell.test.ts` — 82 pass; `kit-tokens.test.ts` enforces no `is-chamfer-` / `kit-plate.is-chamfer` in `kit.css`. |
| **F4** — Battle context line hidden from assistive tech | Dropped `aria-hidden="true"` from `buildBattleContext()` so the context line ("Silver Cup · Quarterfinal" / "Spar · Free match") stays in the accessibility tree; visual styling unchanged. | `apps/client/src/battleHudParts.ts`, `apps/client/src/battleHud.test.ts` | `apps/client/src/battleHud.test.ts` — Espresso battle HUD chrome test asserts `context.attributes["aria-hidden"]` is undefined alongside the existing `setContext` text assertion. |

## Commits

- `b9b891df` — `fix(live): replace stale invite gate note with optionality copy` (R1.T2; also carries the `git rm` of `dock-collapse.ts` + test staged for R1.T3 — see Notes)
- `82eb142d` — `fix(ui): remove dead migration seams and refresh Espresso docblocks` (R1.T3 remainder)
- `4c89c0dc` — `fix(battle): expose battle context line to assistive tech` (R1.T4)

## Deviations

None. All code/test changes stayed inside the Phase R1 `Touches` paths.

## Notes

### F1 — recorded intent

Commit `992d26fc` removed the pinned `model: opencode-go/deepseek-v4.1-flash`
line from `.opencode/agents/conductor-phase.md` so the `conductor-phase`
subagent inherits the active session model. This was an explicit direct
instruction from the control tower on 2026-12-20: *"Before launching future
delegated phase/review work, ensure the subagent configuration
(.opencode/agents/conductor-phase.md) uses this model or inherits your current
model instead of the old opencode-go/deepseek-v4.1-flash. Do not interrupt the
currently running Phase 1 executor."* The change is required and authorized;
per the Phase R1 brief it was neither reverted nor edited (the file is denied to
phase subagents). This note records the intent and authorization in the track
scope per the reviewer's accepted disposition ("revert it on
`t3/espresso-trailkeeper-ui` and record the intent in the track notes" —
recorded intent chosen so the authorized Tower instruction remains in effect).

### Other notes

- Task-to-commit hygiene: the `git rm` of `dock-collapse.ts` and its test was
  staged before the R1.T2 commit, so that deletion landed in `b9b891df`; the
  rest of R1.T3 landed in `82eb142d`. No amend was used (amend is disallowed).
- The test/file count drop in `bun run verify` (5,507 → 5,494 pass; 497 → 496
  files; Biome 1,198 → 1,196 files) is exactly the deleted dead
  `dock-collapse.test.ts` (11 tests) and `dock-collapse.ts`.
- `biome check` warnings remain the same 27 pre-existing style-only warnings
  (exit 0).
- 37 archived conductor files with CRLF-only phantom dirt remain
  assume-unchanged locally and were not touched.
- No protected paths (`packages/sim/**`, `packages/voxel/**`, server, save
  schema, Three.js scene/atmosphere files, `docs/mockups/**`) were modified.

## Primary verification

- **Date:** 2026-12-21
- **Commit verified:** `b2864fc2209d9616640583d8616f168fcc60fa68` (range `682d0e7b..b2864fc2`, code head `4c89c0dc`)
- **Command:** `bun run verify && bun run build && bun run test:ui:pr`
- **Exit code:** 0
- **Result:** pass — `bun run verify` exit 0 (full suite, biome 0 errors, determinism gate OK); `bun run build` exit 0; `bun run test:ui:pr` exit 0 — `RESULT pass 12/12`, a11y 12 cells / 1,029 pairs.
- **Guard:** all 13 code/test files within Phase R1 `Touches` (`.opencode/agents/conductor-phase.md` recorded-intent only, untouched); no state or secret violations; no unreported commits; squash guard `can_squash: true`; working tree clean.
- **Findings checked:** F2 replacement copy + test in `live/panel.test.ts`; F3 dead seams removed (`dock-collapse.ts` + test gone, `preservesAcrossTierChange` / `onFoldChange` / `chamfer` removed, docblocks refreshed); F4 `aria-hidden` removed from battle context + `battleHud.test.ts` assertion; F1 recorded intent documented above.
- **Squash:** `b9b891df`, `82eb142d`, `4c89c0dc`, `b2864fc2` squashed at acceptance.
