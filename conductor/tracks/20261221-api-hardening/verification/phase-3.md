# Phase 3 Verification - Sim-Verified Ghosts, Client Contract, and Operator Docs

- **Track:** `20261221-api-hardening` - Harden ghost and leaderboard APIs: pagination, shared validation, rate limits, and sim-checked trust
- **Phase:** 3 - Sim-Verified Ghosts, Client Contract, and Operator Docs
- **Date:** 2026-12-21
- **Branch:** `fix/20261221-api-hardening`
- **Base commit:** `fa7ee18e07f0be5979950c78def18aecdc6a9bc1`
- **Head commit (implementation):** `8b61e760db891312489cb1093af27c67d9e11187`
- **Result:** verified - full verification gate `bun run verify && bun run build` exited 0; targeted suites exited 0.

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Targeted unit / route / client / module-size tests | `bun test apps/client/src/cloud apps/client/src/board apps/client/src/spar/ghost.test.ts apps/server/src/ghost apps/server/src/http/rate-limit-routes.test.ts apps/server/src/module-size.test.ts` | 0 | 271 pass, 0 fail; 1,188 assertions across 28 files |
| Full verification gate | `bun run verify && bun run build` | 0 | `bun run check` passed (no type errors in 1,957 files across 6 projects); full tests passed (5,554 pass, 2 skip, 0 fail across 502 files); `biome check` passed with 25 existing warnings and 0 errors; determinism gate passed; `@apex/client` production build passed (484 modules, built in 504 ms) |

Exact gate command and result: `bun run verify && bun run build` -> exit code `0`.

Exact targeted command and result: `bun test apps/client/src/cloud apps/client/src/board apps/client/src/spar/ghost.test.ts apps/server/src/ghost apps/server/src/http/rate-limit-routes.test.ts apps/server/src/module-size.test.ts` -> exit code `0`: 271 pass, 0 fail, 1,188 expect() calls across 28 files.

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-7 | Valid current-version sim-built bundle uploads; tampered events/stats/kit or invalid current bundle returns 400 `invalid_ghost` without overwriting; wrong passphrase returns auth error instead of sim error; future sim version stays shape-only stored/listed. | `apps/server/src/ghost/verify.ts` gates current `SIM_VERSION` bundles through `verifyGhostBundle` after auth, catches replay exceptions as invalid, and leaves non-current versions shape-only; `apps/server/src/ghost/routes.ts` rejects a failed replay with 400 `{ error: "invalid_ghost", field: "ghost" }` before `submitGhost`; `apps/server/src/ghost/fixtures.ts` builds real sim bundles via the cup flow and exposes `validGhostBundle()`/`validGhostPreview()`; `apps/server/src/ghost/routes.test.ts` covers valid current upload/board/download, replay-invalid mutations (seed/winner/events/kit/stats) rejected without replacing the stored best, exception-shaped stats returning 400 rather than 500, wrong passphrase returning `wrong_passphrase` before sim validation, shape/size/name-before-auth ordering, and future `SIM_VERSION + 1` with tampered seed stored/listed/downloaded shape-only. Targeted server ghost/rate-limit suites pass. | pass |
| AC-8 | Client loader/board/spar tests pass with compact preview rows and paging metadata; Fight and version-skip paths still work. | `apps/client/src/cloud/api.ts` exports documented `GhostPreview` (`simVersion, seed, day, round, player.name/element/kit`), types `GhostBoardEntry.ghost` as that compact preview, adds `total/limit/offset/hasMore` to `GhostBoardPayload`, and keeps `readGhost` typed as the full `GhostRecord`; `apps/client/src/cloud/ghosts.ts` documents compact/paging tolerance; `apps/client/src/cloud/api.test.ts` covers compact+paged `/ghosts` and full-bundle `/trainers/:id/ghost`; fixtures in `cloud/ghosts.test.ts`, `board/ghost-section.test.ts`, `board/panel.test.ts`, and `spar/ghost.test.ts` use compact previews and paged payloads; loader/snapshot/Fight/version-skip tests pass in the targeted 271-test run. No visual redesign. | pass |
| AC-9 | README/workflow/.env.example accurately document new env vars, defaults, proxy trust, 429, paging/compact ghost contract, migration, and residual score trust. | `README.md` API container section documents `RATE_LIMIT_MAX` (default 60), `RATE_LIMIT_WINDOW_MS` (default 60000), invalid-boot behavior, first-valid `X-Forwarded-For` else socket address / Coolify proxy trust, 429 `{ error: "rate_limited" }` + integer `Retry-After`; list paging limit default/max 100, offset default 0, `invalid_limit`/`invalid_offset`; compact `/ghosts` preview fields vs full `/trainers/:id/ghost`; migration `0004_ghost_preview.sql`; sim replay verification after auth; and residual leaderboard self-report trust. `conductor/workflow.md` mirrors the env/deploy and API contract notes. `.env.example` adds commented rate-limit vars and proxy/429 notes. Values match `apps/server/src/env.ts`, `apps/server/src/http/rate-limit.ts`, `apps/server/src/http/pagination.ts`, and `apps/server/src/ghost/routes.ts`. | pass |
| AC-10 | Full `bun run verify && bun run build` passes; module-size cap stays green; no new dependency added; tests use in-process harnesses only. | Full gate exited 0 with typecheck, 5,554 passing tests (2 skip), biome check (warnings only, 0 errors), determinism gate, and client production build. `apps/server/src/module-size.test.ts` passed inside the 28-file targeted run and full suite; no `package.json`/`bun.lock` changes; new server tests use in-process `:memory:` SQLite, real sim fixtures with fixed seeds, injected clock/resolver, and fake fetch/DOM harnesses without real timers, ports, or network. | pass |

## Evidence Paths

- `apps/server/src/ghost/verify.ts` (new `isSimVerifiedGhost` helper)
- `apps/server/src/ghost/routes.ts`, `apps/server/src/ghost/routes.test.ts`
- `apps/server/src/ghost/fixtures.ts`, `apps/server/src/ghost/store.test.ts`
- `apps/client/src/cloud/api.ts`, `apps/client/src/cloud/api.test.ts`
- `apps/client/src/cloud/ghosts.ts`, `apps/client/src/cloud/ghosts.test.ts`
- `apps/client/src/board/ghost-section.test.ts`, `apps/client/src/board/panel.test.ts`
- `apps/client/src/spar/ghost.test.ts`
- `README.md`, `conductor/workflow.md`, `.env.example`

## Deviations

- `apps/server/src/ghost/store.test.ts` - changed the local `previewFor(seed)` fixture expectation from hardcoded old-shape values to the typed `validGhostPreview(seed)` from the new sim-built fixture; required because the shared ghost fixture moved to a current-version real sim bundle and the store tests type-check board entries against the server's `GhostPreview` type. No production behavior changed.

## Notes

- Upload order stays: rate limit -> passphrase field presence -> ghost shape -> ghost size -> name -> trainer passphrase auth -> current-version sim replay verification -> store. Shape/size/name failures never reach passphrase verification; wrong passphrase never reaches sim verification.
- Verification helper treats non-objects and non-current `simVersion` values as shape-only (`true`) so future client bundles remain forward-compatible; for `ghost.simVersion === SIM_VERSION` it runs `verifyGhostBundle` inside try/catch and returns false on any replay error or mismatch.
- The real sim-built fixture is currently `SIM_VERSION` 4 with seed 718, day 7, round 3, player `Ember Drake` (fire, kit `spark`/`flame_charge`). Tests derive expectations through `validGhostPreview(seed)` rather than duplicating stale literals.
- The first full gate run failed typecheck because the fixture helper returned `Record<string, unknown>` instead of `GhostPreview`; fixed in `34c52270`. The second failed Biome formatting on four files after typecheck/tests had passed; fixed in `8b61e760`. The third full gate passed with exit code 0.
- No UI files changed, so no visual screenshots were required for this phase; client tests cover compact previews, paging payloads, loader/snapshot fallback, Fight wiring, and version-skip rendering.
- No new dependencies were added; tests run synchronously in-process.

## Primary verification

- State ownership guard: `phase_guard.py --track 20261221-api-hardening --phase 3` on rework head `eb6c9c1e` returned `ok: true`: working tree clean, no `conductor/**` state violations (only the phase evidence file changed under `conductor/`), no secret violations, evidence present with this heading, and `can_squash: true`. Rework 1 restored `conductor/workflow.md` to phase-base content; the primary applied the workflow documentation update under state ownership in the phase state commit, as verified by the guard.
- Independent full gate run: `bun run verify && bun run build` -> exit code `0`: `bun run check` no type errors in 1,957 files across 6 projects; full tests 5,554 pass, 2 skip, 0 fail, 734,278 expect() calls across 502 files; `biome check` 25 warnings, 0 errors; determinism gate passed; `@apex/client` production build passed (484 modules).
- Squashed phase checkpoint: `ce46e15d` (15 implementation/client/docs/evidence files; `conductor/workflow.md` applied by primary in the state commit).
- All AC-7, AC-8, AC-9 (README, workflow, `.env.example`), and AC-10 pass. Phase Result: verified.
