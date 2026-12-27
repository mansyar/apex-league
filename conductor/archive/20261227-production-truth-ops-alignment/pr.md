## Summary

Aligns all living contributor and operations documentation with the actual production deployment: canonical API origin `https://apex-api.ansyar.dev`, shipped owner-controlled Live PvP state, and a dated production-checks log. Adds a pure, offline contract guard in `scripts/doc-truth.test.ts` that fails on retired-origin or missing-canonical-origin drift. Doc/test-only change with no runtime, CI workflow, `SAVE_VERSION` (27), or `LIVE_PROTOCOL_VERSION` (2) modifications.

## Track

- **ID:** `20261227-production-truth-ops-alignment`
- **Type:** `chore`
- **Spec:** [`conductor/archive/20261227-production-truth-ops-alignment/spec.md`](conductor/archive/20261227-production-truth-ops-alignment/spec.md)
- **Plan:** [`conductor/archive/20261227-production-truth-ops-alignment/plan.md`](conductor/archive/20261227-production-truth-ops-alignment/plan.md)
- **Review:** [`conductor/archive/20261227-production-truth-ops-alignment/review.md`](conductor/archive/20261227-production-truth-ops-alignment/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Canonical origin in contributor docs and README roadmap | Pin `https://apex-api.ansyar.dev` across contributor docs and align roadmap | verified | `b64117b9` | Phase guard false positive on `conductor/**` documentation overridden with dated primary verification in `verification/phase-1.md` |
| 2: Runbook truth and dated production-check ops log | Align runbook with production and record 2026-12-27 checks | verified | `1d36d284` | New `docs/ops/production-checks.md`; archived branch-soak citation; no secrets |
| 3: Pure contract guard and integrated verification | Add exported canonical-origin contract guard | verified | `beb6eb04` | 22/22 targeted tests including 5 negative drift fixtures; archive excluded |

## Requirements

- [x] `FR-1` — 5 living docs name canonical origin and contain zero retired host (`conductor/archive/20261227-production-truth-ops-alignment/verification/integrated.md`)
- [x] `FR-2` — `scripts/doc-truth.test.ts` pins exported canonical constant, fails on both drift modes with responsible filename, handles case/protocol/query variants, excludes `conductor/archive/**`
- [x] `FR-3` — runbook §4/§6/troubleshooting reflect shipped owner-controlled Live PvP and `APEX_ENABLE_LIVE_PVP=1`
- [x] `FR-4` — dated 2026-12-27 `docs/ops/production-checks.md` with variables, deploy runs, health SQL, bout/forfeit/rejection results, v1→v2 recovery, and secret-name-only hygiene
- [x] `FR-5` — README Phase 3/4 roadmap reflects shipped and remaining work
- [x] `NFR-1` — doc/test-only; no runtime, CI, `SAVE_VERSION` (27), or `LIVE_PROTOCOL_VERSION` (2) changes
- [x] `NFR-2` — `conductor/archive/**` immutable and excluded from guard
- [x] `NFR-3` — pure/offline/deterministic, no network calls, tokens, passphrases, or webhook URLs in tests
- [x] `NFR-4` — all existing doc-truth invariants remain green
- [x] `AC-1` .. `AC-6` — all satisfied (trace in `conductor/archive/20261227-production-truth-ops-alignment/verification/integrated.md`)

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| targeted test | `bun test scripts/doc-truth.test.ts` | pass (22/22, 89 expects) | `conductor/archive/20261227-production-truth-ops-alignment/verification/phase-3.md` |
| full test | `bun run verify && bun run build` | pass (6,102 pass / 2 skip / 0 fail across 566 files) | `conductor/archive/20261227-production-truth-ops-alignment/verification/integrated.md` |
| typecheck | `bun run check` | pass (0 errors in 2,147 files) | `conductor/archive/20261227-production-truth-ops-alignment/verification/integrated.md` |
| lint + format | `biome check` | pass (0 errors / 25 pre-existing warnings) | `conductor/archive/20261227-production-truth-ops-alignment/verification/integrated.md` |
| build | `bun run build` | pass (Vite 512 modules) | `conductor/archive/20261227-production-truth-ops-alignment/verification/integrated.md` |

## Review

- **Verdict:** `PASS`
- **Rounds:** 1
- **Fixed:** 0 findings
- **Accepted/deferred:** 0 (see `review.md`)

## Deviations and risks

- Phase 1's deterministic guard treats `conductor/tech-stack.md` and `conductor/workflow.md` as forbidden `conductor/**` state; both are explicitly plan-mandated `Touches` project documentation, so a dated primary override with full verification was recorded in `verification/phase-1.md`.
- POSIX `!` phase verification commands were executed with Git's bundled `sh.exe` on Windows because PowerShell rejects `!` as a command prefix; exact commands and exit codes are in each phase evidence file.

## Follow-ups

- none

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>
```

No migration, feature-flag, or data rollback is needed; this change is documentation and test-only.
