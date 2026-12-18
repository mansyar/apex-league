# Phase 5 Verification — Workflow, agent, and README DX sync

- **Track:** 20261218-fast-feedback-loops
- **Phase:** 5 (primary-executed)
- **Date:** 2026-12-18
- **Branch:** t3/fast-feedback-loops
- **Base:** 8f6a520a29403c10fbd91672d78a02f04e563310 (main)
- **Head:** 8f5bf9c0 (pre-squash; squashed phase checkpoint recorded in plan.md)
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| static+unit+determinism | `bun run verify && bun run build` | 0 | 5,133 pass / 1 skip / 0 fail across 471 files (92.23 s); Biome 0 errors, 15 pre-existing warnings; determinism gate OK; client build OK (449 modules) |
| invariants | stale-claim greps over `scripts/ui-regression/README.md` and `conductor/workflow.md` (`147.9`, `710.5`, `47.9 minutes`, `654.5`, `53–58 s`, `--check --parallel`) | 0 | No matches in either file |
| invariants | `Conductor agent template` + `model:` greps over `.opencode/agents/` | 0 | Template marker `v2.3` present in both agent files; phase model pin `opencode-go/deepseek-v4.1-flash` unchanged; obsolete `--check --parallel` and `playwright-cli *` allow rules removed |

## Acceptance criteria

| AC | Requirement | Evidence |
| --- | --- | --- |
| AC-11 | Workflow config, agent allowlists, and README reflect the new commands/lane/fixtures/CI behavior; template markers and model pins intact; no stale DX claims | `conductor/workflow.md`: `test_phase: "bun run test:fast"`, `lint`/`format` point at root scripts, dev commands document `test:fast`/`dev:server`/`dev:full`, tiers document the fast lane + single root check, fixtures document the committed v26 fixture + fresh starter progression, deployment documents scoped triggers. `.opencode/agents/conductor-phase.md`: fast-lane/UI-tier/lint/format/dev allows added, obsolete `--check` and `playwright-cli` rules removed, no blanket allow. `.opencode/agents/conductor-reviewer.md`: read-only `verify`/`test:fast`/`test:ui:smoke`/`lint` adds. `scripts/ui-regression/README.md`: Seeding section (fixture path, sha256, generator, loader validation), browser-cache CI note, measured Phase-3 timings replacing pre-seeding figures. Invariant greps above confirm markers/pins and absence of stale claims. |

## Deviations

- The interactive visual layer (`playwright-cli` against `bun run dev`, also
  used by the deploy smoke) is intentionally unchanged: FR-5's transport ban
  scopes to the UI regression harness. `workflow.md` now states the two
  mechanisms explicitly so they are not confused.

## Notes

- Phase 5 was primary-executed because the phase-agent policy denies edits
  under `conductor/**` and `.opencode/agents/**` (only `verification/**` is
  carved out).
- Policy values in `workflow.md` (phases, retries, gates, module caps,
  review strictness, PR config) were not changed.
