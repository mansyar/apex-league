# Phase 1 Verification — Fast local loop, DX scripts, single typecheck

- **Track:** 20261218-fast-feedback-loops
- **Phase:** 1
- **Date:** 2026-12-18
- **Branch:** `t3/fast-feedback-loops`
- **Base:** `8f6a520a29403c10fbd91672d78a02f04e563310`
- **Head:** `8a60a620` (implementation commits; evidence committed after)

## Result

`verified`

## Commands

Warm timings measured on this machine (Windows, Bun 1.4.5, 20 logical CPUs) after a
warm-up run, with a PowerShell stopwatch around the command.

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Static | `bun run check` | 0 | One strict `bun check --no-script` over 6 referenced projects / 1,678 files (workspaces, tests, root `scripts/`, package scripts). Internal time ~483 ms. |
| Unit (fast) | `bun run test:fast` | 0 | Warm wall **6.94 s** (run 6.90 s). 4721 tests / 317 files, 4720 pass, 1 skip, 0 fail. Target ≤~10 s. |
| Full gate | `bun run verify` | 0 | Warm wall **74.32 s**; full suite 5070 tests / 466 files in 65.32 s (5069 pass, 1 skip, 0 fail), Biome checked 1118 files (0 errors, 7 pre-existing warnings), determinism gate OK (all archetypes/stages + 5 props). |
| Build | `bun run build` | 0 | Warm wall **0.65 s**; Vite built 449 modules, `dist/index.html`, CSS and JS bundles. |
| Full lane | `bun run test:phase` | 0 | Points at `bun run test:fast` by contract (`package.json` + contract test). |
| Fuzz slice | `bun test --parallel --timeout 120000 packages/voxel/src/fuzz` | 0 | 139 tests / 135 files, 139 pass, 0 fail, 6.22 s (proves the fuzz suite that `test:fast` ignores). |
| Phase verification | `bun run test:fast && bun run verify && bun run build` | 0 | Exact command ran end-to-end: fast lane 4721/317 → full verify 5070/466 + Biome + determinism gate → Vite build. |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | `bun run test:fast` passes within the local warm target while excluding voxel fuzz, and `bun test` still runs voxel fuzz. | Warm `test:fast` 6.94 s, 4721 tests / 317 files; `test:fast` has `--path-ignore-patterns="**/fuzz/**"` (plus 14 slow gate suites); full verify 5070 tests / 466 files includes the fuzz files; standalone fuzz slice 139 tests / 135 files; `scripts/dx/contracts.test.ts` asserts fast/full scripts. | pass |
| AC-2 | Root `lint`, `format`, `dev:server`, `dev:full` exist and work; automated tests cover dev config, error handling, clean process shutdown. | `package.json` scripts (`lint: biome check`, `format: biome check --write`, `dev:server`, `dev:full`); `scripts/dev/config.test.ts` (5 tests: defaults, overrides, API origin, bad ports, production-path rejection); `scripts/dev/launch.test.ts` (6 tests: server/full spawn, missing process, unexpected exit, SIGINT, SIGTERM force-stop); `scripts/dev/integration.test.ts` (real API on free port, `/health`, SIGINT closes port and removes scratch DB). Lint/format run cleanly. | pass |
| AC-3 | Root `bun run check` validates workspaces, tests, and `scripts/`; contract tests prove Bun globals are rejected in client browser source and accepted in client tests. | `tsconfig.json` references client/test, server, sim, voxel, and `scripts/tsconfig.json`; `bun run check` 1,678 files across 6 projects; `scripts/dx/contracts.test.ts` type-boundary tests run `bun check` against a browser fixture (fails with `Cannot find name 'Bun'`) and a test fixture (passes). | pass |
| AC-4 | `bun run verify` runs one typecheck, full tests including fuzz, Biome, and determinism guard; no duplicate `--check` in verify/fuzz/fast-phase commands; `verify_phase` stays the full gate. | `package.json` `verify` = `bun run check && bun test --parallel --timeout 120000 && biome check && bun run gate:determinism`; `test:fuzz`/`test:phase`/`test:fast` contain no `--check`; contract tests assert one `bun run check` occurrence in verify and full-lane coverage; `conductor/workflow.md` `verify_phase` remains `bun run verify && bun run build` (unchanged). | pass |

## Deviations

- `packages/voxel/src/sha256.ts` (new) and `packages/voxel/src/glb.ts` (changed) — outside the Phase 1 Touches list. Removing Bun types from the client browser project exposed that the shared `@apex/voxel` index re-exports `exportGlb`, which used the Bun-only `Bun.CryptoHasher`. Replaced it with a pure TypeScript FIPS 180-4 SHA-256 implementation so the shared package stays Bun-global-free in browser source; determinism gate and `glb.test.ts` confirm unchanged output hashes.
- `packages/voxel/scripts/determinism-gate.ts` and `packages/voxel/scripts/proportion-report.ts` — outside the Phase 1 Touches list. Included package `scripts/` directories in the strict package tsconfigs and fixed the revealed strict-mode definite-assignment/indexing errors without weakening strictness or changing runtime behavior; determinism gate remains green.
- `bun install --frozen-lockfile` was run to populate missing `node_modules`; `bun.lock` was not modified.

## Notes

- `test:fast` excludes `**/fuzz/**` plus 14 slow gate suites (`balance-report`, voxel `stage`/`falcon`/`proportion`, `gatekeeper-reach`, `telemetry`, `roster`, `saves/routes`, `cup`, `fixture-audit`, `creature`, `rival-roster`, `identity/routes`, `framing`) so the fast lane meets the ~10 s target. The full `bun test` suite and `verify` still run all of them (5070 tests / 466 files vs fast 4721 / 317).
- `bun run lint` (Biome) exits 0 with 7 pre-existing warnings (unused variable in `apps/client/src/battleUI.test.ts:230` and template-placeholder warnings in `scripts/deploy/workflow.test.ts`); no errors and none introduced by this phase.
- Workflow files were not modified (Phase 4 owns CI/nightly changes). NFR-5 pinned Bun/frozen-install workflow contracts remain intact.
- Timings artifacts: `.conductor/evidence/timings-fast.json`, `.conductor/evidence/timings-candidate.json`.
- Archived conductor files remain assume-unchanged and untouched; working tree clean after implementation commits.
