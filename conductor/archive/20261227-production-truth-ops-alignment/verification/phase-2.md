# Phase 2 Verification — Runbook truth and dated production-check ops log

- **Track:** `20261227-production-truth-ops-alignment` (Production Truth & Ops Alignment)
- **Phase:** 2 — Runbook truth and dated production-check ops log
- **Date:** 2026-12-27
- **Branch:** `chore/20261227-production-truth-ops-alignment`
- **Phase base:** `74a852ff`
- **Head (verified):** `8dcfa883` (`docs(ops): record dated 2026-12-27 Live PvP production check`); P2.T1 is `dc04d3fe` (`docs(runbook): align Live PvP production truth and owner flag`). This evidence commit follows with no source/doc change.
- **Result:** verified

## Summary

Replaced all four retired-origin occurrences in `docs/runbooks/live-pvp-launch.md` with `https://apex-api.ansyar.dev` (§1 prerequisites and health probe, §2 health probe, §5 Cloud-offline troubleshooting row), added the canonical origin to the new "Current production state" note and §6, and updated every flag instruction to the owner-controlled `APEX_ENABLE_LIVE_PVP=1` production state (intro, §1, §5 Live-chip row, §6) with §3 remaining the rollback path.

Updated §4 to point at the archived branch-soak evidence `conductor/archive/20261227-live-pvp-production-launch/verification/phase-3.md` (19/19 steps passed) and to mark the production soak complete. Rewrote §6 from "Keep `APEX_ENABLE_LIVE_PVP` off" into the recorded 2026-12-27 PASS result, current flag state, and a repeatable re-run checklist linking `docs/ops/production-checks.md`.

Created `docs/ops/production-checks.md` with the dated 2026-12-27 production check: variable state (`APEX_ENABLE_LIVE_PVP=1`, `APEX_API_ORIGIN=https://apex-api.ansyar.dev`, `ALLOWED_ORIGIN=https://apex-league.pages.dev`), deploy runs `52024918839` (client) and `52054778159` (backend automatic deploy via PR #133), API health `0004_ghost_preview.sql`, bout/forfeit/rejection results, v1→v2 Coolify redeploy recovery, zero console/page/request errors, and secret hygiene (names only, no values). Both files name the canonical origin and contain zero retired-origin references.

No runtime, test, workflow, or Conductor state file was changed (`SAVE_VERSION` 27 and `LIVE_PROTOCOL_VERSION` 2 untouched); `conductor/archive/**` was not modified.

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| static / phase verification | `& 'C:\Program Files\Git\bin\sh.exe' -c "! git grep -q 'apex-api.ansyar-world.top' -- docs/runbooks/live-pvp-launch.md docs/ops/production-checks.md && git grep -q 'production-checks.md' -- docs/runbooks/live-pvp-launch.md"` | 0 | Exact phase `Verification` via Git's POSIX shell: zero retired-origin matches in both touched docs; runbook links `production-checks.md` (intro, §4, §6) |
| static / doc | `git grep -c 'https://apex-api.ansyar.dev' -- README.md conductor/tech-stack.md conductor/workflow.md docs/runbooks/live-pvp-launch.md .env.example docs/ops/production-checks.md` | 0 | `.env.example:1`, `README.md:4`, `conductor/tech-stack.md:1`, `conductor/workflow.md:3`, `docs/runbooks/live-pvp-launch.md:8`, `docs/ops/production-checks.md:3` — all 5 living docs plus the ops log name the canonical origin |
| static / hygiene | `grep` for webhook URLs, key prefixes, and assigned secret values under `docs/**/*.md` | 1 | No matches; no secret values recorded |
| static / full gate | `bun run verify && bun run build` | 0 | `bun check`: 2,147 files / 6 projects, 0 type errors; `bun test --parallel --timeout 120000`: 6,096 pass, 2 skip, 0 fail (566 files, 846,199 expects); `biome check`: 1,371 files, 0 errors, 25 pre-existing warnings; `gate:determinism`: OK (24 species GLBs + 5 props byte-identical); Vite `build`: 512 modules, exit 0 |

All checks ran synchronously in the foreground and exited before proceeding. `verify_phase` (`bun run verify && bun run build`) is configured in `conductor/workflow.md` and was run in addition to the phase's `Verification` command.

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| FR-1 / AC-1 (Phase 2 scope) | Runbook names `https://apex-api.ansyar.dev` and contains zero retired-origin mentions (Phase 1 covers the other four living docs) | Exact phase verification exit 0 (zero retired-host matches); `git grep -c` = 8 canonical occurrences in `docs/runbooks/live-pvp-launch.md`; combined with Phase 1's 9 occurrences, all 5 living docs pass AC-1 | Pass |
| FR-3 / AC-3 | Runbook §4 points at archived branch-soak evidence, §6 no longer says production soak is unrun or instructs keeping the flag off, all troubleshooting origin references canonical | `docs/runbooks/live-pvp-launch.md` line 217 cites `conductor/archive/20261227-live-pvp-production-launch/verification/phase-3.md`; lines 221–223 mark the production soak complete; lines 10, 80, 252, 262 state `APEX_ENABLE_LIVE_PVP=1` and §6's "Keep ... off" instruction is gone; §5 line 234 uses `GET https://apex-api.ansyar.dev/health` and zero retired-origin matches remain | Pass |
| FR-4 / AC-4 | `docs/ops/production-checks.md` exists with the dated 2026-12-27 result, variables, deploy runs, bout/forfeit/rejection outcomes, v1→v2 recovery, hygiene; runbook §6 links to it; no secret values | `docs/ops/production-checks.md` (58 lines) records 2026-12-27 PASS, `APEX_ENABLE_LIVE_PVP=1`, `APEX_API_ORIGIN=https://apex-api.ansyar.dev`, `ALLOWED_ORIGIN`, runs `52024918839`/`52054778159`, health `0004_ghost_preview.sql`, bout/forfeit/rejection results, v1→v2 Coolify redeploy recovery, zero console/page/request errors, and secret-name-only hygiene; runbook §6 links `[docs/ops/production-checks.md](../ops/production-checks.md)` (line 260); secret-pattern grep exit 1 (no matches) | Pass |
| AC-6 (Phase 2 baseline) | `bun run verify && bun run build` passes with no runtime module changes | Exit 0: 0 type errors, 6,096 pass / 0 fail, Biome 0 errors, determinism OK, Vite build 512 modules; `git diff --stat` shows only `docs/runbooks/live-pvp-launch.md` and new `docs/ops/production-checks.md` | Pass |

## Evidence paths

- `conductor/tracks/20261227-production-truth-ops-alignment/verification/phase-2.md` (this report)
- `docs/runbooks/live-pvp-launch.md` (commit `dc04d3fe`)
- `docs/ops/production-checks.md` (commit `8dcfa883`)
- Branch-soak evidence cited by §4: `conductor/archive/20261227-live-pvp-production-launch/verification/phase-3.md`

## Deviations

None. All changes stayed within `Touches`.

## Notes

- The exact phase `Verification` string uses POSIX `!` negation, which Windows PowerShell rejects; as permitted by the brief, it was executed verbatim under Git's POSIX shell (`'C:\Program Files\Git\bin\sh.exe' -c "..."`) and exited 0.
- The dated ops record transcribes verified facts already in hand; no live service or GitHub API was queried, and no secret values were recorded.
- Pre-existing Biome warnings (25 warnings, 0 errors) are unchanged from the base commit and unrelated to this phase; Vite's >500 kB chunk-size notice is also pre-existing.
- Phase 3 will pin `https://apex-api.ansyar.dev` as a single exported constant in `scripts/doc-truth.test.ts` across the 5 living docs plus `docs/ops/production-checks.md`; both Phase 2 files already satisfy that upcoming guard.

## Primary verification

- Date: 2026-12-27
- Deterministic guard: `python .../phase_guard.py --track 20261227-production-truth-ops-alignment --phase 2 --phase-base 74a852ff --reported-commits dc04d3fe,8dcfa883,b5a22caa` → `ok: true`, `working_tree.clean: true`, `state_violations: []`, `secret_violations: []`, `outside_touches: []`, `squash_guard.can_squash: true`.
- Exact phase `Verification` (via Git's POSIX shell `& 'C:\Program Files\Git\bin\sh.exe' -c "! git grep -q 'apex-api.ansyar-world.top' -- docs/runbooks/live-pvp-launch.md docs/ops/production-checks.md && git grep -q 'production-checks.md' -- docs/runbooks/live-pvp-launch.md"`): exit 0.
- Canonical origin count: `docs/ops/production-checks.md:3`, `docs/runbooks/live-pvp-launch.md:8`; retired-origin grep exit 1 (zero matches).
- Configured `verify_phase` (`bun run verify && bun run build`): exit 0 — 0 type errors across 2,147 files, 6,096 pass / 2 skip / 0 fail across 566 files, Biome 0 errors / 25 pre-existing warnings, determinism gate OK, Vite 512 modules built.
- Evidence reviewed: runbook §4 cites `conductor/archive/20261227-live-pvp-production-launch/verification/phase-3.md`, §6 links `docs/ops/production-checks.md`, troubleshooting and flag text state `APEX_ENABLE_LIVE_PVP=1`; ops log records variables, deploy runs `52024918839`/`52054778159`, health `0004_ghost_preview.sql`, bout/forfeit/rejection results, v1→v2 recovery, and secret-name-only hygiene.
- Verdict: accepted; no guard override required.
