# Phase 4 Verification - Launch runbook and docs sync

- **Track:** `20261227-live-pvp-production-launch` (Live PvP Production Launch)
- **Phase:** 4 - Launch runbook and docs sync
- **Date:** 2026-12-27
- **Branch:** `feat/20261227-live-pvp-production-launch`
- **Phase base:** `a9403980`
- **Head (docs, verified):** `b4814558` (`docs(live): add production launch runbook and sync opt-in docs`) plus this evidence commit
- **Result:** verified

## Files changed

- `docs/runbooks/live-pvp-launch.md` (new) - owner-ready runbook: prerequisites
  (Pages project/`APEX_API_ORIGIN`, optional public `APEX_ENABLE_LIVE_PVP`, branch
  protection/deploy flow, both-truthy-flag-and-non-empty-origin requirement),
  enabling, disabling/rollback, two-trainer soak procedure and expected outcomes
  (pointing to Phase 3 evidence, explicitly stating the production soak is
  pending), troubleshooting table, and the post-merge owner production check.
- `README.md` - replaced the stale "Production builds never define
  `VITE_ENABLE_LIVE_PVP`" bullet with the `APEX_ENABLE_LIVE_PVP` opt-in
  description, linked the runbook, and updated the Phase 3 roadmap sentence.
- `conductor/workflow.md` - **synced in the immediately following primary doc-sync commit** (deferred out of the phase subagent diff so the state-ownership rule under `conductor/**` stays clean): `APEX_ENABLE_LIVE_PVP` under environment variables, production deploy state (replaced "The Pages build defines no `VITE_ENABLE_LIVE_PVP`, so production Live PvP stays hidden"), security (public variable through `env:`), linked the runbook.
- `conductor/tech-stack.md` - **synced in the immediately following primary doc-sync commit** for the same reason: updated the client env list and client config bullet to the optional `APEX_ENABLE_LIVE_PVP` mapping (`main`-only production build, unset/false-like hidden, previews never set it).
- `conductor/product-guidelines.md` - **left untouched**: Phase 2/3 fixed
  behavior (invite bar collapse, single verdict announcement, closed/unlock
  recovery, focus return) without changing copy/UX guidance principles.

## Commands

| Command | Exit | Result |
| --- | --- | --- |
| `bun run verify` | 0 | `check`: no type errors in 2,147 files across 6 projects (722ms); `bun test`: 6,091 pass, 2 skip, 0 fail (846,139 expects, 566 files, 86.61s); `biome check`: 1,369 files, 0 errors, 25 pre-existing warnings; `gate:determinism`: OK (all committed GLBs and props byte-identical) |
| `bun run build` | 0 | `@apex/client build`: Vite 8.3.4, 512 modules transformed, built in 440ms; existing >500 kB chunk-size advisory only; dist emitted |

The chain `bun run verify && bun run build` was run synchronously in the
foreground after the final doc edits (docs commit `b4814558`).

## Requirements

| ID | Status | Evidence |
| --- | --- | --- |
| FR-5 | Pass | `docs/runbooks/live-pvp-launch.md` covers prerequisites (live API origin, `ALLOWED_ORIGIN`, signed-in trainers with cloud-synced saves), enabling via `APEX_ENABLE_LIVE_PVP` (truthy `1`/`true`/`yes` trimmed case-insensitive; deploy trigger by `main` push path allow-list or `workflow_dispatch` on `main`), disabling/rollback (unset/false-like + redeploy, reload note, emergency code rollback), two-trainer soak procedure with expected outcomes and Phase 3 evidence pointer, troubleshooting (`no_save`, `invalid_save`, `room_full`, `bad_passphrase`, `room_not_found`, `bad_code`, `malformed`, `duplicate_join`, socket close, 429/rate limit, missing chip/offline), and the post-merge owner production check. README/workflow/tech-stack now describe the opt-in variable and link the runbook. |
| AC-5 | Pass | Runbook exists with all required sections; stale-text grep below shows no "production never defines `VITE_ENABLE_LIVE_PVP`" claim remains in `README.md`, `conductor/workflow.md`, or `conductor/tech-stack.md` (remaining "Preview builds never define" lines refer to previews, which is accurate). |
| AC-6 | Pass | `bun run verify && bun run build` exit `0`; `gate:determinism` OK; module-size caps covered by the test suite; `SAVE_VERSION` = `27` (`packages/sim/src/save/schema.ts:5`), `LIVE_PROTOCOL_VERSION` = `2` (`packages/sim/src/live/types.ts:17`) unchanged. |
| NFR-4 | Pass | Verification followed `conductor/workflow.md` layers: `bun run check`, `bun test` (full suite), `biome check`, `bun run gate:determinism` via `bun run verify`, then `bun run build`. No deploy run; no new dependencies. |

## Stale-text grep evidence

- After the primary doc-sync commit that re-applies `conductor/workflow.md` and `conductor/tech-stack.md` and fixes `.env.example`, `Select-String -Path README.md,conductor/workflow.md,conductor/tech-stack.md -Pattern 'never defines|never define|defines no .*VITE_ENABLE|never in production|production Live PvP stays hidden'` -> only two matches, both accurate statements restricted to **preview** builds:
  - `README.md:192`: "Preview builds never define" (either variable)
  - `conductor/workflow.md:317`: "builds never define either variable)" — the tail of "preview builds never define either variable"
- Repo-wide `rg` for `production deploy never defines|Production builds never define|Production never defines|never defines this variable` (excluding archived/track docs and `node_modules`) found one out-of-Touches file:
  - `.env.example:25`: `# are set; production deploy never defines this variable.` (and line 22 calls Live an "unfinished Live PvP spike"). **Reported as a note; not edited because `.env.example` is outside Phase 4 Touches.**
- Implementation confirmation: `.github/workflows/deploy.yml` `Build (production)` maps `VITE_ENABLE_LIVE_PVP: ${{ vars.APEX_ENABLE_LIVE_PVP }}` on `main` only; `Build (preview)` sets no `env:`; `scripts/deploy/workflow.test.ts` variable-gating describe passes in the full suite; `apps/client/src/live/flag.ts` truthy set is `1`/`true`/`yes` (trimmed, case-insensitive) and `livePvpEnabled` requires a non-empty API origin.

## Notes and deviations

- **Out-of-Touches stale claim (`.env.example`):** line 25 still says "production deploy never defines this variable" and line 22 calls Live an "unfinished Live PvP spike". Left untouched in the phase subagent diff per Phase 4 Touches; the primary doc-sync commit immediately after the Phase 4 checkpoint updates `.env.example` too so no stale claim remains in the repo.
- **Deferred conductor docs:** `conductor/workflow.md` and `conductor/tech-stack.md` were edited by the phase subagent, then restored to the phase base before the Phase 4 checkpoint because the state-ownership rule forbids phase diffs under `conductor/**` other than the evidence file; the primary re-applies those exact edits (plus `.env.example`) in the immediately following `docs(conductor): Synchronize docs for track '20261227-live-pvp-production-launch'` commit, before integrated verification.
- **No production deploy, no variable change, no soak run** in this phase; the post-merge owner production check is documented in the runbook section 6 and remains pending until the owner runs it.
- `conductor/product-guidelines.md` was inspected and left unchanged (Phase 2/3 changed behavior/copy strings, not UX guidance principles).
- No source code, tests, or `.github/workflows/deploy.yml` changed in this phase.

## Primary verification

- **Date:** 2026-12-27
- **Head:** this Phase 4 checkpoint commit (on top of cab5ad45; conductor docs deferred to the immediate primary doc-sync commit).
- **Commands:** `bun run verify && bun run build` - exit `0`
  - `bun run check`: 2,147 files / 6 projects clean
  - `bun test --parallel --timeout 120000`: 6,091 pass, 2 skip, 0 fail (566 files)
  - `biome check`: 0 errors, 25 pre-existing warnings
  - `bun run gate:determinism`: OK
  - `bun run build`: 512 modules, built in 429ms
- **State ownership:** conductor/workflow.md and conductor/tech-stack.md were restored to the phase base for this checkpoint so the phase diff contains no conductor/** changes other than this evidence file; the primary doc-sync commit immediately after re-applies those docs plus .env.example before integrated verification.
- **Verdict:** verified (pending the immediate doc-sync commit for the full AC-5 stale-text check across all three docs).
