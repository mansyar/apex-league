# Integrated Verification — 20261227-production-truth-ops-alignment

- **Date:** 2026-12-27
- **Branch:** `chore/20261227-production-truth-ops-alignment`
- **Base:** `755d96c3` (`origin/main`, Merge PR #133) — ancestor verified via `git merge-base --is-ancestor`
- **Integrated HEAD:** `d090070a`
- **Phase checkpoints:** P1 `b64117b9`, P2 `1d36d284`, P3 `beb6eb04`
- **Phase evidence:** [phase-1.md](phase-1.md), [phase-2.md](phase-2.md), [phase-3.md](phase-3.md)

## Scope proof

`git diff --stat 755d96c3..HEAD` lists 15 files: the 5 living docs, `scripts/doc-truth.test.ts`, `docs/ops/production-checks.md`, and Conductor state for this track (`index.md`, `tracks.md`, `tracks/20261227-production-truth-ops-alignment/{spec.md,plan.md,metadata.json,verification/phase-*.md}`). No runtime source, CI workflow, `SAVE_VERSION` (27), `LIVE_PROTOCOL_VERSION` (2), archive, or secret file is modified.

## Integrated commands (all exit 0)

| Command | Result |
| --- | --- |
| `! git grep -q 'apex-api.ansyar-world.top' -- README.md conductor/tech-stack.md conductor/workflow.md docs/runbooks/live-pvp-launch.md .env.example docs/ops/production-checks.md && git grep -c 'https://apex-api.ansyar.dev' -- <same 6 files>` | 0 retired-host matches; canonical counts `.env.example:1`, `README.md:4`, `conductor/tech-stack.md:2`, `conductor/workflow.md:3`, `docs/ops/production-checks.md:3`, `docs/runbooks/live-pvp-launch.md:8` (re-run after doc-sync commit `b9c264c7`, which added one canonical mention to `tech-stack.md`) |
| `bun test scripts/doc-truth.test.ts` | 22 pass / 0 fail, 89 expect() calls |
| `bun run verify && bun run build` | 0 type errors in 2,147 files across 6 projects; 6,102 pass / 2 skip / 0 fail across 566 files (846,241 expects); Biome 0 errors / 25 pre-existing warnings; determinism gate OK; Vite 512 modules built |
| `git status --porcelain` | clean |

POSIX `!` commands were executed with Git's bundled shell (`C:\Program Files\Git\bin\sh.exe`) because Windows PowerShell rejects `!` as a command prefix. Exact commands and results are recorded verbatim in each phase evidence file.

## Acceptance criteria traceability

| AC | Status | Evidence |
| --- | --- | --- |
| AC-1 | PASS | Integrated grep above: zero retired host, canonical origin in all 5 living docs; phase-1.md |
| AC-2 | PASS | `scripts/doc-truth.test.ts` exports single `CANONICAL_API_ORIGIN`, checks 6 targets including `docs/ops/production-checks.md`, case-insensitive escaped retired-host regex, archive exclusion, 5 negative drift fixtures naming responsible files; 22/22 pass; phase-3.md |
| AC-3 | PASS | Runbook §4 cites `conductor/archive/20261227-live-pvp-production-launch/verification/phase-3.md`; §6 states production soak completed with `APEX_ENABLE_LIVE_PVP=1` and canonical origin; troubleshooting uses canonical origin; phase-2.md |
| AC-4 | PASS | `docs/ops/production-checks.md` records dated 2026-12-27 PASS, variables, deploy runs `52024918839`/`52054778159`, health `0004_ghost_preview.sql`, bout/forfeit/rejection results, v1→v2 Coolify recovery, zero errors, secret names only; runbook §6 links it; phase-2.md |
| AC-5 | PASS | README Phase 3 removes the completed production Live PvP check; Phase 4 separates shipped owner-controlled Live PvP from remaining async ghost/matchmaking/ranked, mobile hardware pass, and audio work; phase-1.md |
| AC-6 | PASS | Integrated `bun run verify && bun run build` exit 0; diff scope proof above confirms zero runtime/CI/protocol/version changes and no workflow contract drift |

## Guard override record

Phase 1 deterministic guard flagged `conductor/tech-stack.md` and `conductor/workflow.md` as `conductor/**` state files. Both are explicitly listed in Phase 1 `Touches` and are project documentation, not Conductor state. Primary verified no protected state or secret was changed and recorded the dated override in `verification/phase-1.md` (`## Guard override`). Phases 2 and 3 guards returned `ok: true` with no overrides.

## Verdict

**PASS** — all 6 acceptance criteria satisfied, all 13 tasks done, 3/3 phases verified, clean tree, integrated gate green.
