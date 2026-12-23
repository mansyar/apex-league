# Phase 2 Verification — Documentation truth and module-cap reconciliation

- **Track:** 20261223-repo-docs-truth
- **Phase:** 2 — Documentation truth and module-cap reconciliation
- **Date:** 2026-12-23
- **Branch:** chore/20261223-repo-docs-truth
- **Base commit:** `3a284672f6f29652548fead19213f643c82bc715` (Phase 1 plan checkpoint; prior phase evidence `f354aac9`)
- **Head commit:** `914056ab7ffd39287c99bca1183c9703e3ded4df` (task commits; evidence committed separately)
- **Result:** verified

## Work completed

### P2.T1 — Current-state technology reference

Rewrote `conductor/tech-stack.md` from 1,285 lines of dated history to a
240-line current-state reference (commit `50b6d4dd`). It covers:

- Bun 1.4.4 runtime pin (CI workflows and server image), TypeScript strict /
  `bun check`, Biome, bun:test, Vite + Three.js, ElysiaJS + Drizzle, Playwright.
- Workspace layout, key commands, client/server/sim/voxel/scripts/artifacts
  boundaries.
- Sim loop, 21-species roster (3 starters, 6 ladder rewards, 12 discovery),
  battles, determinism, meta systems.
- Save contract: `SaveData`, `SAVE_VERSION = 27`, `apex.save`/`SaveAdapter`,
  v0→v27 migration chain, validation/rejection semantics, and
  `docs/save-schema.md` as the authoritative reference.
- Client architecture: scene-logic/ranch boundary, atmosphere, arena budgets,
  FX, creature FX, camera styles, audio, accessibility, cloud/live seams,
  single-sourced contracts (`apps/client/src/element.ts`,
  `apps/client/src/tier-name.ts`).
- Voxel pipeline and committed seed-42 baselines (63 creature GLBs + prop
  digest), runtime worker cache/fallback, server API/limits/security/env,
  quality gates and exact module caps, and live deployment contracts.
- Non-obvious constraints retained: procedural assets, canonical element
  hues/glyphs, module caps, reduced motion, save validation/determinism.

No archive copy of the removed dated history was created.

### P2.T2 — README stale facts

Corrected `README.md` (commit `225e1cd3`):

- Bun runtime prerequisite/pin: `1.4.4` (matches CI and Dockerfile).
- Roster: 21 species, including all twelve breeding-discovery lines and the
  six ladder reward species by tier.
- Hosting/deploy prose: client is live at `https://apex-league.pages.dev/`;
  removed “never run / URL does not resolve” claims and the outdated
  “first deploy will create” wording; noted post-upload smoke check.
- Save release checklist: v23 (or older) migrates to **v27** (was v25), linked
  to `docs/save-schema.md`.
- Repository layout: accurate `scripts/` description and `artifacts/` baseline
  wording.
- Phase 3 roadmap row: backend live with identity, save sync, leaderboards,
  ghost data, and opt-in Live PvP scaffolding; remaining work is wider roster
  and finished Live PvP.

### P2.T3 — Module-cap reconciliation, save schema, roadmap

- `conductor/workflow.md`: module-size rule now states **16 KB** for
  client/sim/UI-harness/CSS, **12 KB** for `apps/server`, **24 KB** for
  `packages/voxel`, cites `apps/server/src/module-size.test.ts`, and updates
  the checklist. Also fixed single-source path to
  `apps/client/src/element.ts` / `tier-name.ts`, removed “eighteen GLBs”
  stale count, replaced dated tech-stack note rule with current-state update
  rule, and corrected client-live wording.
- `apps/server/src/module-size.test.ts`: comment now explains the 12 KB server
  cap and the 16 KB / 12 KB / 24 KB per-area caps. `CAP_BYTES = 12 * 1024`
  unchanged; test still enforces 12 KB.
- Comment/test-name-only cap corrections in client/sim files (see Deviations);
  no cap constants changed.
- `conductor/roadmap.md`: retired RM-31 from `Next` into `Dropped` as
  `resolved: ...` with reason (caps reconciled and CSS/harness split shipped
  in `20261221-ui-harness-structure`); RM-24 and header/footer untouched.
- `docs/save-schema.md` verified against `SAVE_VERSION = 27` and the migration
  chain; updated stale reward-line parentheticals on `Creature.giftEgg` and
  `RetiredRecord.giftEgg` to current six reward species (Storm Hound /
  Whistlefern, Zephyr Falcon / Coral Claw, Basalt Tortoise / Moor Cinder).
- Confirmed no remaining stale cap wording in living docs (`12 KB` appears
  only for server cap, the 12 KB voxel-worker sub-cap, and historical
  `conductor/archive/` / `docs/reviews/` files not edited).

## Verification commands

| Command | Exit | Result |
| --- | --- | --- |
| `bun run verify && bun run build` (foreground, synchronous) | 0 | `verify`: `bun check` no type errors in 2,094 files across 6 projects; `bun test --parallel --timeout 120000` **5912 pass, 2 skip, 0 fail** (764,205 expects, 5,914 tests across 538 files); Biome check passed with 25 existing warnings (no errors; no fixes applied); determinism gate regenerated 63 creature GLBs + 5 props byte-identical. `build`: Vite 8.3.4 built 507 modules, `@apex/client` exit 0 (542 ms). |
| `python C:\Users\Ansyar\.config\opencode\skills\conductor-status\scripts\status.py --doctor` | 0 | `errors: 0`, `warnings: 0` on clean tree after task commits. |

Environment note: local Bun executed tests as v1.4.5; repo pin remains 1.4.4
in CI/Dockerfile and docs.

## Acceptance criteria

| AC | Evidence | Verdict |
| --- | --- | --- |
| AC-4 — `tech-stack.md` is ~200–250 lines of current-state reference, no dated-history duplication/archive, retains non-obvious constraints | `conductor/tech-stack.md` is 240 lines, rewritten in commit `50b6d4dd`; covers runtime, layout, sim/save, client, voxel, server, gates, deployment and constraints; no archive copy | pass |
| AC-5 — README stale constants/status corrected | `README.md` commit `225e1cd3`: Bun 1.4.4, 21 species / twelve discovery lines, live `https://apex-league.pages.dev/`, save v27 + schema link, current backend/remaining scope, accurate layout | pass |
| AC-6 — caps/comments accurate (16 KB / 12 KB / 24 KB), server test 12 KB unchanged, RM-31 retired in roadmap format | `conductor/workflow.md` rule + checklist cite all caps/tests; `apps/server/src/module-size.test.ts` 12 KB constant/test unchanged; comment-only updates in listed files; `conductor/roadmap.md` RM-31 moved to `Dropped` with resolved reason; doctor clean | pass |

## Evidence paths

- `conductor/tech-stack.md`
- `README.md`
- `conductor/workflow.md`
- `conductor/roadmap.md`
- `docs/save-schema.md`
- `apps/server/src/module-size.test.ts`
- `conductor/tracks/20261223-repo-docs-truth/verification/phase-2.md`

## Deviations

- Comment/test-title-only cap wording updates outside the original Touches
  list, required by FR-6/AC-6 (“comments accurately describe caps”):
  `apps/client/src/battleHudParts.ts`, `apps/client/src/battlePause.ts`,
  `apps/client/src/battleUI.ts`, `apps/client/src/choreo_wave.ts`,
  `apps/client/src/detail/path.ts`, `apps/client/src/detail/stats-panel.ts`,
  `apps/client/src/detail/training-tab.ts`,
  `apps/client/src/graduation/nursery-parts.ts`,
  `apps/client/src/growth-panel.ts`,
  `apps/client/src/settings-modal-parts.ts`,
  `apps/client/src/stable-rename.ts`,
  `apps/client/src/voxel/module-cap.test.ts` (test title only; 12 KB
  sub-cap constant unchanged),
  `packages/sim/src/battle/continuous/controller-aim.ts`,
  `packages/sim/src/battle/continuous/controller-moves.ts`,
  `packages/sim/src/battle/continuous/controller-threat.ts`.
  No behavior changes.
- `conductor/workflow.md` additionally corrected stale in-scope truth found
  during reconciliation: `ui/element.ts` → `apps/client/src/element.ts`,
  “eighteen creature GLBs” → all committed creature GLBs, dated tech-stack
  note → current-state update rule, and client-live status line.
- `docs/save-schema.md` reward-name parentheticals updated to current roster
  wording; schema/migrations/validators were already current at v27.

## Notes

- No edits to `plan.md`, `spec.md`, `metadata.json`, `tracks.md`,
  `index.md`, product docs, `review.md`, or `pr.md`.
- No branch switch/push/merge/rebase/reset/tag/stash; commits are conventional
  and non-amended.
- `conductor/product.md` still says save v26 but was read-only per phase rules.
- Biome warnings are pre-existing and not introduced by this documentation/
  comment phase; gate exited 0.

## Primary verification

Run by the orchestrator in the primary worktree on the committed phase tree
before squashing:

- `bun run verify && bun run build` — exit 0.
  - `bun run check`: no type errors in 2,094 files across 6 projects.
  - `bun test --parallel --timeout 120000`: **5,912 pass, 2 skip, 0 fail**
    (764,205 expects, 5,914 tests across 538 files, 100.42s).
  - `biome check`: 1,325 files, 25 pre-existing warnings, 0 errors.
  - `bun run gate:determinism`: 63 creature GLBs and 5 prop digests regenerated
    byte-identical.
  - `bun run build`: Vite built 507 modules, `@apex/client` exit 0.
- Phase guard (`phase_guard.py --track 20261223-repo-docs-truth --phase 2
  --reported-commits 50b6d4dd,225e1cd3,914056ab,f1c0c16a`): working tree clean,
  `squash_guard.can_squash: true`, no secret violations; one blocker is the
  expected outside-Touches comment/test-title cap corrections recorded in
  Deviations, and conductor docs flagged by state ownership are explicit
  Phase 2 Touches deliverables accepted per plan.
