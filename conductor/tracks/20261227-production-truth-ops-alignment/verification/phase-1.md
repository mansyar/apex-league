# Phase 1 Verification — Canonical origin in contributor docs and README roadmap

- **Track:** `20261227-production-truth-ops-alignment` (Production Truth & Ops Alignment)
- **Phase:** 1 — Canonical origin in contributor docs and README roadmap
- **Date:** 2026-12-27
- **Branch:** `chore/20261227-production-truth-ops-alignment`
- **Phase base:** `2ffe1366`
- **Head (verified):** `acfb63ac` (`docs: pin canonical API origin and align Live PvP roadmap`); this evidence commit follows with no source/doc change
- **Result:** verified

## Summary

Replaced all nine occurrences of the retired origin `https://apex-api.ansyar-world.top` in the four Phase 1 contributor docs with the canonical `https://apex-api.ansyar.dev`: `README.md` (4), `conductor/tech-stack.md` (1), `conductor/workflow.md` (3), `.env.example` (1). The runbook's four remaining occurrences are Phase 2 scope.

Aligned the README roadmap: Phase 3 no longer lists the post-merge production Live PvP check as remaining and records production Live PvP as live behind the owner-controlled `APEX_ENABLE_LIVE_PVP` flag (`1` as of 2026-12-27), with the wider roster toward 40 species remaining; Phase 4 now distinguishes shipped Live PvP v2 from remaining async ghost PvP, matchmaking/ranked, real-device mobile hardware pass, and audio expansion.

No runtime, test, workflow, or Conductor state file was changed (`SAVE_VERSION` 27 and `LIVE_PROTOCOL_VERSION` 2 untouched).

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| setup | `bun install --frozen-lockfile` | 0 | Installed workspace dependencies into the clean worktree; no lockfile or tracked-file change |
| static / doc | `git grep -c 'https://apex-api.ansyar.dev' -- README.md conductor/tech-stack.md conductor/workflow.md .env.example` | 0 | `.env.example:1`, `README.md:4`, `conductor/tech-stack.md:1`, `conductor/workflow.md:3` (9 canonical-origin occurrences; every file names it) |
| static / doc | `git grep -q 'apex-api.ansyar-world.top' -- README.md conductor/tech-stack.md conductor/workflow.md .env.example` | 1 | No matches; the negated clause of the phase verification command holds |
| static / doc | `git grep -c 'https://apex-api.ansyar.dev' -- README.md conductor/tech-stack.md conductor/workflow.md .env.example && ! git grep -q 'apex-api.ansyar-world.top' -- README.md conductor/tech-stack.md conductor/workflow.md .env.example` | 1 (ParserError) | Exact phase command is bash syntax; Windows PowerShell rejects prefix `!` after `&&` (`Missing expression after unary operator '!'`). Both clauses were run verbatim above and together establish the same condition; see Notes |
| static / full gate | `bun run verify && bun run build` | 0 | `bun check`: 2,147 files / 6 projects, 0 type errors; `bun test --parallel --timeout 120000`: 6,096 pass, 2 skip, 0 fail (566 files, 846,199 expects); `biome check`: 1,371 files, 0 errors, 25 pre-existing warnings; `gate:determinism`: OK (24 species GLBs + 5 props byte-identical); Vite `build`: 512 modules, exit 0 |

All checks ran synchronously in the foreground and exited before proceeding. `verify_phase` (`bun run verify && bun run build`) is configured in `conductor/workflow.md` and was run in addition to the phase's `Verification` command. No visual layer was required — this phase changes only documentation and a commented example, with no player-visible code change.

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| FR-1 / AC-1 (Phase 1 scope) | All four Phase 1 contributor docs name `https://apex-api.ansyar.dev` and contain zero retired-origin mentions (full AC-1 includes the runbook, deferred to Phase 2) | `git grep -c` = 9 total across the four files (README 4, tech-stack 1, workflow 3, `.env.example` 1); `git grep -q 'apex-api.ansyar-world.top'` exit 1; `git diff` shows 9 origin replacements only | Pass |
| FR-5 / AC-5 | README Phase 3 no longer lists the production Live PvP check as remaining; Phase 4 distinguishes shipped Live PvP from remaining async ghost/matchmaking/ranked, mobile hardware, and audio work | `README.md` lines 408–409 after edit: Phase 3 states "Production Live PvP is live behind the owner-controlled `APEX_ENABLE_LIVE_PVP` flag (`1` as of 2026-12-27); the wider roster toward 40 species remains"; Phase 4 states "Live PvP v2 is shipped in production behind the owner-controlled `APEX_ENABLE_LIVE_PVP` flag ...; async ghost PvP, matchmaking/ranked, the real-device mobile hardware pass, and audio expansion remain" | Pass |

## Evidence paths

- `conductor/tracks/20261227-production-truth-ops-alignment/verification/phase-1.md` (this report)
- Commit `acfb63ac` contains the full Phase 1 diff across `.env.example`, `README.md`, `conductor/tech-stack.md`, `conductor/workflow.md`

## Deviations

None. All changes stayed within `Touches`.

## Notes

- **Shell syntax:** the phase verification command uses POSIX `! command` negation, which Windows PowerShell's parser rejects after `&&` (`ParserError: Missing expression after unary operator '!'`, exit 1). Neither clause failed in Git; `git grep -c` exited 0 with canonical-origin counts in all four files and `git grep -q` for the retired host exited 1 (no matches), which is the exact boolean condition the phase command asserts. No wrapper shell or syntax-changing workaround was used.
- **Environment setup:** the worktree started without `node_modules`, so the first `bun run verify && bun run build` attempt exited 1 with `TS2688` (`Cannot find type definition file for 'vite/client'` / `'bun'`). `bun install --frozen-lockfile` installed the pinned dependencies (Bun 1.4.5 on this machine) without modifying `bun.lock`, and the gate then passed on the first retry (within the 2-retry policy).
- **Pre-existing Biome warnings:** 25 warnings (0 errors) are unchanged from the base commit and unrelated to this phase.
- **Next:** Phase 2 covers the runbook (`docs/runbooks/live-pvp-launch.md`) and `docs/ops/production-checks.md`; Phase 3 pins the canonical origin in `scripts/doc-truth.test.ts`.

## Primary verification

Primary ran independently after the subagent report:

- Exact phase `Verification` via Git's POSIX shell (`'C:\Program Files\Git\bin\sh.exe' -c "git grep -c 'https://apex-api.ansyar.dev' -- README.md conductor/tech-stack.md conductor/workflow.md .env.example && ! git grep -q 'apex-api.ansyar-world.top' -- README.md conductor/tech-stack.md conductor/workflow.md .env.example"`): **exit 0**, counts `.env.example:1`, `README.md:4`, `conductor/tech-stack.md:1`, `conductor/workflow.md:3`, zero retired-host matches.
- `verify_phase` (`bun run verify && bun run build`): **exit 0** — 2,147 files typecheck clean, 6,096 pass / 2 skip / 0 fail across 566 files, Biome 0 errors (25 pre-existing warnings), determinism gate OK, Vite build 512 modules exit 0.
- `git status --porcelain`: clean. Squash guard: reported commits `acfb63ac,7767b319` match range `2ffe1366..HEAD`, no merge or unreported commits, no secret violations, `outside_touches: []`.

## Guard override (plan-mandated `conductor/` documentation)

The deterministic phase inspector reported `ok: false` with one blocker: `Subagent modified forbidden conductor state files: conductor/tech-stack.md, conductor/workflow.md`. Its state ownership rule blanket-flags every `conductor/**` path except the phase evidence file. Both flagged files are **explicitly listed in Phase 1 `Touches`** in `plan.md` and are project documentation, not Conductor state (`conductor/index.md`, `conductor/tracks.md`, `conductor/tracks/*/plan.md`, `metadata.json`, `review.md`, `pr.md`). No protected Conductor state file or secret file was modified (`secret_violations: []`, `outside_touches: []`). Primary records an explicit override for these two plan-mandated files on 2026-12-27; all other guard checks and both verification commands passed.
