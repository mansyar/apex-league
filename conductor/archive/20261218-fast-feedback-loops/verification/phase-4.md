# Phase 4 Verification — CI workflow scoping and browser job modernization

- **Track:** 20261218-fast-feedback-loops
- **Phase:** 4
- **Date:** 2026-12-18
- **Branch:** `t3/fast-feedback-loops`
- **Base:** `8f6a520a29403c10fbd91672d78a02f04e563310`
- **Head:** `d337cc82` (implementation commit; evidence committed after)

## Result

`verified`

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Unit (red) | `bun test scripts/deploy/workflow.test.ts scripts/deploy/server-image.test.ts` | 1 | TDD red before the YAML edits: 8 failed, 73 passed, 262 `expect()` calls. Failures were exactly the old contracts: missing local Playwright install/cache, old `paths-ignore` on both production workflows, and nightly missing `bun run check`. |
| Unit (green) | `bun test scripts/deploy/workflow.test.ts scripts/deploy/server-image.test.ts` | 0 | 81 passed, 0 failed, 318 `expect()` calls. Parses the real workflow YAML with `Bun.YAML.parse` for trigger/allowlist/job/step assertions while preserving the existing text-level step-body contracts. |
| Static | `bun run check` | 0 | One strict `bun check --no-script`: no type errors in 1,826 files across 6 projects. |
| Static (targeted) | `bunx biome check scripts/deploy/workflow.test.ts scripts/deploy/server-image.test.ts` | 0 | No errors; 14 non-blocking `noTemplateCurlyInString` warnings in the pre-existing workflow-test style (GitHub `${{ ... }}` expressions in string assertions). |
| Phase verification | `bun run verify && bun run build` | 0 | Exact command ran end-to-end at `d337cc82` in the foreground. `bun run check`: 1,826 files / 6 projects. `bun test --parallel --timeout 120000`: 5,133 passed, 1 skipped, 0 failed, 687,764 `expect()` calls, 5,134 tests / 471 files in 93.58 s. `biome check`: 1,128 files, 0 errors, 15 non-blocking warnings (7 pre-existing + 8 new `noTemplateCurlyInString` expression assertions). Determinism gate: all 18 creature GLBs byte-identical plus the 5-prop digest manifest. Build: Vite transformed 449 modules and emitted `apps/client/dist/index.html` plus assets in 445 ms. |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-9 | CI UI jobs use the repo's local Playwright with cached browser binaries; PR/mature shards, tiers, artifact names, scope skips, and the required aggregator name `UI regression (browser matrix)` are preserved. | Both `ui-regression` and `ui-regression-mature` replace the global `@playwright/cli` install with `actions/cache@v4` (`path: ~/.cache/ms-playwright`, key `${{ runner.os }}-playwright-${{ hashFiles('bun.lock') }}`, restore prefix `${{ runner.os }}-playwright-`) followed by `bunx playwright install --with-deps chromium`, all gated on `steps.scope.outputs.code == 'true'`. Pinned Bun `1.4.4` and `bun install --frozen-lockfile` are unchanged. `workflow.test.ts` parses `ci.yml` and asserts: 4 PR scenario shards (`starter-ranch`, `ranch-accordion`, `modal-focus`, `spar-arena`), 3 mature viewport shards (`desktop`, `phone-portrait`, `phone-landscape`), tier wiring (`test:ui:pr` + `UI_SCENARIO`; `test:ui:mature` + `UI_VIEWPORT`), failure artifact names (`ui-regression-failure-${{ matrix.scenario }}`, `ui-regression-mature-failure-${{ matrix.viewport }}`), scope skip predicates, and aggregator job name/needs/always/result semantics. | pass |
| AC-10 | Deploy and Server image react only to explicit allow-lists of their real inputs (no `paths-ignore`); manual dispatch, guards, and one verify per applicable run are preserved. Nightly keeps determinism, typecheck, and full fuzz. | `deploy.yml` and `server-image.yml` use explicit `paths:` allow-lists with `workflow_dispatch` intact; `workflow.test.ts` and `server-image.test.ts` parse both YAML documents and assert the exact lists, no `paths-ignore`, independent trigger sets, manual dispatch, preserved guards/single verify, permissions, tags, and smoke wiring. `nightly.yml` retains cron `17 3 * * *` + manual dispatch and step order `bun install --frozen-lockfile` → `bun run check` → `bun run gate:determinism` → `bun run test:fuzz` (`APEX_FUZZ_SWEEP=full` full seed list). | pass |

## Per-workflow triggers and allow-list rationale

| Workflow | Triggers | Included / rationale | Deliberately excluded |
| --- | --- | --- | --- |
| `.github/workflows/ci.yml` | `pull_request` to `main`, `push` to `main`, `schedule` (`23 3 * * *`), `workflow_dispatch`; no path filter | Broad required PR gate. The `verify` job excludes only `conductor/`, `docs/`, and root `*.md` via its scope step; the browser jobs skip the same docs/conductor paths. Required checks, shard matrices, artifact names, and `UI regression (browser matrix)` stay live. | Nothing at trigger level (NFR-5 required PR checks must not be silently skipped); only docs/conductor are scoped inside jobs. |
| `.github/workflows/deploy.yml` | `push` to `main` with `paths:` + `workflow_dispatch` | Exact allow-list: `.github/workflows/deploy.yml`; `apps/client/**` (Vite build source); `packages/sim/**` and `packages/voxel/**` (workspace packages the client build consumes); `scripts/smoke/**` and `scripts/browser/**` (post-upload smoke check); `package.json`, `bun.lock`, `tsconfig.base.json`, `tsconfig.json`, `biome.json`, `wrangler.jsonc` (verify/build/deploy + Pages configuration). | Server sources/migrations (`apps/server/**`), UI-regression/dev/dx/test-only scripts, `scripts/deploy/**` tests, other workflows, `conductor/**`, `docs/**`, `.opencode/**`, `README.md`, `AGENTS.md`, and `*.png` cannot change the built Pages bundle or deploy smoke, so they do not trigger a production deploy. |
| `.github/workflows/server-image.yml` | `push` to `main` with `paths:` + `workflow_dispatch` | Exact allow-list mirroring the container inputs: `.github/workflows/server-image.yml`; `apps/server/Dockerfile` and `Dockerfile.dockerignore`; `apps/server/src/**` and `apps/server/migrations/**` (runtime sources/migrations); all workspace manifests (`apps/server/package.json`, `apps/client/package.json`, `packages/sim/package.json`, `packages/voxel/package.json`); `packages/sim/src/**` (runtime workspace package); root `package.json` and `bun.lock` (frozen install). | Client sources, `packages/voxel` source (not copied/imported at runtime), scripts, other workflows, `conductor/**`, `docs/**`, `.opencode/**`, `README.md`, `AGENTS.md`, and `*.png` do not enter the Docker build context, so they cannot alter the image. |
| `.github/workflows/nightly.yml` | `schedule` (`17 3 * * *`) + `workflow_dispatch`; no path filter | Nightly sweep: frozen install, explicit `bun run check` (fuzz no longer carries `--check`), `bun run gate:determinism`, and `bun run test:fuzz` with `APEX_FUZZ_SWEEP=full` (full fuzz seed list). | No `bun run verify` (avoids duplicating the type/test/biome/determinism gate); no push/PR trigger, so it never replaces or duplicates required checks. |

## One verify per applicable run

| Workflow | `bun run verify` executions | Accounting |
| --- | --- | --- |
| `ci.yml` | 1 | Exactly one in the `verify` job; `ui-regression`, `ui-regression-mature`, and `ui-regression-summary` do not re-run verify. |
| `deploy.yml` | 1 | Exactly one in `Verify (types, tests, biome, voxel determinism)` before build/deploy/smoke; no other job/step runs verify. |
| `server-image.yml` | 1 | Exactly one before `docker build`; login/push/report do not re-run it. |
| `nightly.yml` | 0 | Runs the explicit `bun run check` + determinism + full fuzz sweep instead; does not duplicate verify. |

No workflow invokes or re-runs another workflow's verify. The four workflows are trigger-independent: PR/push CI gates, main-push production workflows, and scheduled/manual nightly.

## Verification scope limits

- GitHub Actions cannot be executed from this checkout, and no push/PR was performed. YAML correctness is proven by the `Bun.YAML.parse`-backed workflow contract tests plus the local `bun run verify && bun run build` gate; this is not a claim that a GitHub-hosted run occurred.
- The deploy workflow's existing smoke-check installation of global `@playwright/cli@0.1.22` was intentionally preserved: P4.T1.1 targets the CI UI jobs, and the deploy smoke seam remains covered by its existing contract test.

## Deviations

- None outside the declared `Touches` (`.github/workflows/{ci,deploy,server-image,nightly}.yml`, `scripts/deploy/**`). Only those six files were changed for implementation, plus this evidence file.
- No fifth workflow exists: `.github/workflows/` contains exactly `ci.yml`, `deploy.yml`, `nightly.yml`, and `server-image.yml`.
- No Conductor state files, game/sim/client code, `scripts/ui-regression`, or archive files were modified.

## Notes

- TDD: new invariants were encoded in `scripts/deploy/workflow.test.ts` and `scripts/deploy/server-image.test.ts` first; the targeted suite was observed failing (8 failures) against the old YAML, then went green (81 pass) after the workflow edits.
- `Bun.YAML.parse` provides real YAML parsing without adding a dependency; existing text-level helpers remain where the contract intentionally inspects step `run:` bodies.
- Warnings increased from 7 to 15 in `biome check`: 8 new `lint/suspicious/noTemplateCurlyInString` warnings are the same pre-existing test-style pattern for asserting literal GitHub `${{ ... }}` expressions in string/fixture tests. Biome reports 0 errors and verify passes; no generated files or lockfiles were touched.
- No visual layer was required: the phase changes CI workflow definitions and contract tests only, with no player-visible behavior.
