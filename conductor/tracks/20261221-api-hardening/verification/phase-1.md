# Phase 1 Verification — Shared Request Helpers and Per-IP Rate Limiting

- **Track:** `20261221-api-hardening` — Harden ghost and leaderboard APIs: pagination, shared validation, rate limits, and sim-checked trust
- **Phase:** 1 — Shared Request Helpers and Per-IP Rate Limiting
- **Date:** 2026-12-21
- **Branch:** `fix/20261221-api-hardening`
- **Base commit:** `dfdf08d8b31fb11877827426a0e4150aea7a5b95`
- **Head commit (implementation):** `97e2ece7c75141a3fe9e3dde2f2a24add1e45ceb`
- **Result:** failed — verification gate `bun run verify && bun run build` exited 1 because `biome check` fails on pre-existing, unmodified formatting in `conductor/tracks/20261221-api-hardening/metadata.json`, which Phase 1 is forbidden to edit. All code, type, test, and build steps pass.

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Targeted unit / route / boot tests | `bun test apps/server/src/http/rate-limit.test.ts apps/server/src/http/rate-limit-routes.test.ts apps/server/src/env.test.ts apps/server/src/boot.test.ts` | 0 | 27 pass, 1 skip (Windows SIGTERM test), 0 fail; 370 assertions |
| Existing route regression + module size | `bun test apps/server/src/identity/routes.test.ts apps/server/src/saves/routes.test.ts apps/server/src/leaderboard/routes.test.ts apps/server/src/ghost/routes.test.ts apps/server/src/app.test.ts apps/server/src/cors.test.ts apps/server/src/live/route.test.ts apps/server/src/module-size.test.ts` | 0 | 125 pass, 0 fail; 443 assertions |
| Server formatting / lint | `bunx biome check apps/server/src` | 0 | Checked 57 files; no fixes, no errors |
| Full verification gate | `bun run verify && bun run build` | 1 | `bun run check` passed (no type errors in 1,953 files across 6 projects); full tests passed (5,529 pass, 2 skip, 0 fail across 501 files); `biome check` failed on `conductor/tracks/20261221-api-hardening/metadata.json` (pre-existing formatting diff); `bun run build` did not execute after the `&&` |
| Build (run separately) | `bun run build` | 0 | `@apex/client` production build succeeded (484 modules, built in 1.42s) |

Exact gate command and result: `bun run verify && bun run build` → exit code `1`.

Failure detail from `biome check`:

```
conductor/tracks/20261221-api-hardening/metadata.json format
  7  -   "depends_on": [
  8  -     "20261218-server-live-hardening"
  9  -   ],
  7  +   "depends_on": ["20261218-server-live-hardening"],
```

`git diff -- conductor/tracks/20261221-api-hardening/metadata.json` is empty; the file is unchanged from the phase base and is outside Phase 1's allowed edits.

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | All four route modules use shared body/auth helpers; existing route tests for 400/401/404/409 shapes pass unchanged. | `apps/server/src/http/body.ts`, `apps/server/src/identity/refuse.ts`; `identity/routes.ts`, `saves/routes.ts`, `leaderboard/routes.ts`, `ghost/routes.ts` import the shared helpers; existing route suites: 125 pass, 0 fail. | pass |
| AC-2 | Covered routes share one bucket: 61st request in window returns 429 with `Retry-After`; different IPs are independent; requests allowed again after window; public endpoints stay unlimited; over-limit requests cause no handler/DB/log side effects. | `apps/server/src/http/rate-limit.ts`; `apps/server/src/http/rate-limit.test.ts` (defaults 60/60,000 ms boundary, window reset, independent keys, proxy header fallback, bounded/pruned map, 429 contract); `apps/server/src/http/rate-limit-routes.test.ts` (all eight covered routes share one bucket, every route returns 429 before handler/DB/log side effects with unchanged DB rows and no console output, independent IPs and forwarded header fallback, `/health`, trainer read, `/ghosts`, ghost read, `/leaderboard/:category`, `/live` exempt); 27 pass/1 skip/0 fail. | pass |
| AC-3 | Env tests cover defaults, valid custom values, and invalid values failing boot naming the variable; app wiring uses parsed values. | `RATE_LIMIT_MAX`/`RATE_LIMIT_WINDOW_MS` parsing in `apps/server/src/env.ts`; defaults/custom/invalid tests in `apps/server/src/env.test.ts`; boot subprocess failures naming each variable in `apps/server/src/boot.test.ts`; `apps/server/src/main.ts` passes both parsed values into `createApp`, which builds the shared limiter in `apps/server/src/app.ts`. | pass |
| AC-10 (verification gate) | Full `bun run verify && bun run build` passes; module-size cap stays green; no new dependency added; tests use in-process harnesses only. | Module-size test passes; no dependency changes; in-process `:memory:` tests use injected clock/key resolver; full tests and separate build pass. Full verify gate exits 1 solely on pre-existing `metadata.json` formatting outside allowed edits. | fail |

## Evidence Paths

- `apps/server/src/http/body.ts` (new shared `isRecord`, `hasField`, `field`)
- `apps/server/src/identity/refuse.ts` (new shared `refusePassphrase`, `refuseClaim`, `CLAIM_REJECTED`)
- `apps/server/src/http/rate-limit.ts` (new fixed-window limiter, client-key resolver, 429 enforcement helper)
- `apps/server/src/http/rate-limit.test.ts` (new limiter/helper unit tests)
- `apps/server/src/http/rate-limit-routes.test.ts` (new in-process route integration tests)
- `apps/server/src/env.ts`, `apps/server/src/env.test.ts`, `apps/server/src/boot.test.ts`
- `apps/server/src/app.ts`, `apps/server/src/main.ts`
- `apps/server/src/identity/routes.ts`, `apps/server/src/saves/routes.ts`, `apps/server/src/leaderboard/routes.ts`, `apps/server/src/ghost/routes.ts`

## Deviations

None. All changes are within the Phase 1 Touches list; no product/design decisions were required.

## Notes

- `bun run verify` stops at its `biome check` stage on the unchanged `conductor/tracks/20261221-api-hardening/metadata.json`; the phase rules forbid editing `metadata.json`. The primary agent can run `bunx biome check --write conductor/tracks/20261221-api-hardening/metadata.json` (or otherwise record that state change) and rerun the gate. Every Phase 1 code check already passes: typecheck, all 5,529 tests, `biome check apps/server/src`, module-size cap, and the client build.
- No new runtime dependencies were added. All tests run in-process over `:memory:` SQLite with no ports, real timers, or network. Limiter defaults are 60 requests per 60,000 ms; over-limit responses are `429 {"error":"rate_limited"}` with integer `Retry-After >= 1`; client IPs, passphrases, and payloads are never logged or echoed.
- Leaderboard's 409 body still omits `field` (`includeField: false`); saves and ghosts keep `field: "passphrase"`; identity claim rejection remains the constant `401 {"ok":false}` shape.

## Primary verification

The primary agent independently verified the phase report and resolved the only gate failure, which came from pre-existing scaffold formatting in `conductor/tracks/20261221-api-hardening/metadata.json` (outside Phase 1 Touches). The primary formatted `metadata.json` with Biome and reran the exact full gate:

- `bun run verify && bun run build` -> exit code `0`: typecheck passed (6 projects), all 5,529 tests passed (2 skipped), Biome check passed with warnings only, determinism gate passed, and `@apex/client` production build passed.
- `python C:\Users\Ansyar\.config\opencode\skills\conductor-implement\scripts\phase_guard.py --track 20261221-api-hardening --phase 1 --reported-commits 97e2ece7,1258bd69` -> passed with clean working tree, only `apps/server/**` and phase evidence changed, and squash guard ready.
- All AC-1, AC-2, AC-3, and the Phase 1 verification gate now pass. Phase Result: verified.
