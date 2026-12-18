# Track Review — `20261218-fast-feedback-loops`

- **Track:** `20261218-fast-feedback-loops`
- **Date:** 2026-12-18
- **Head:** `93b90733` (`93b90733740ca56bfb759e0e094728066b079675`)
- **Base:** `8f6a520a` (`8f6a520a29403c10fbd91672d78a02f04e563310`)
- **Reviewer:** `antigravity:gemini-4-neon`
- **Verdict:** **BLOCK** (strict mode)

## Summary

The track delivers a strong, well-tested overhaul of local DX, strict unified typechecking, pure-TS SHA-256 for browser compatibility, an in-process async Playwright harness with deterministic v26 fixture seeding, cached CI Playwright jobs, and accurately scoped production workflow triggers. Zero game, sim, or save-schema behavior changed, all pre-existing UI assertion tables (`ranch.ts`, `spar.ts`) are intact, and commit history follows conventional style with justified deviations.

However, inspection of the settle-wait path behind the disclosed integrated `mature-ranch/desktop` flake uncovered a concrete logic defect in `clickLabelInCup` (`scripts/ui-regression/actions.ts:1026-1056`) that is amplified by the track's new parallel cell execution (`DEFAULT_CELL_CONCURRENCY = 2`). Because fixing this harness weakness (along with two small issues in `conductor/workflow.md:223` and `scripts/dx/contracts.test.ts:123-149`) is small and directly restores reliability of the parallel mature-ranch lane, this review returns **BLOCK** until `F1` is hardened (and recommends fixing `F2`/`F3` in the same pass).

---

## Findings

### F1 — Major: `clickLabelInCup` dead-waits 5 s per retry on an impossible condition when clicking inside `.cup-overlay` (root amplifier of integrated `mature-ranch/desktop` flake)
- **Severity:** major
- **Location:** [actions.ts:1010-1057](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/scripts/ui-regression/actions.ts#L1010-L1057), [actions.ts:1129](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/scripts/ui-regression/actions.ts#L1129), [actions.ts:1161](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/scripts/ui-regression/actions.ts#L1161)
- **Evidence:**
  1. `playCup` calls `clickLabelInCup(".cup-cta-go", "step into the arena")` while `.cup-overlay` (`position: fixed; inset: 0`, [cup.css:7-9](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/apps/client/src/cup.css#L7-L9)) is open.
  2. When `node.click({ timeout: 5000 })` throws under concurrent WebGL load, the `catch` block (`actions.ts:1026-1049`) runs `document.elementFromPoint(at.x, at.y)` and checks `inCup: Boolean(node.closest(".cup-overlay"))`. Because `.cup-cta-go` itself lives *inside* `.cup-overlay`, `hit.inCup` is unconditionally `true` whenever clicking a cup CTA. It then executes:
     ```ts
     waitForFunction((at) => {
       const node = document.elementFromPoint(at.x, at.y)
       return !node?.closest(".cup-overlay")
     }, point, { timeout: 5000 })
     ```
     That predicate can **never** become true while the cup screen is open, so every transient click retry unconditionally burns 5,000 ms (plus the 5,000 ms click timeout = 10 s/attempt), shrinking the 30 s deadline to ~3 retries.
  3. `playCup` passes unscoped `".cup-cta-go"` (unlike `cup-bracket-go` / `cup-coach-go` at `actions.ts:1349, 1355` which scope to `.cup-screen-bracket:not(.is-hidden)` / `.cup-screen-coach:not(.is-hidden)`), and `catch {` (`actions.ts:1013`) discards the real Playwright error, producing only `"the step into the arena control never settled for a click"`.
  4. Although `clickLabelInCup` was ported verbatim from base `ranch.ts`, Phase 2 introduced parallel cell execution (`DEFAULT_CELL_CONCURRENCY = 2`), which increases CPU/WebGL contention during `bun run test:ui:mature` and directly triggered this failure on attempt 1 of integrated verification ([integrated.md:17](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/conductor/tracks/20261218-fast-feedback-loops/verification/integrated.md#L17)). (Note: CI mature shards run 1 cell per job via `UI_VIEWPORT`, so CI avoids cross-cell mature contention, whereas local `test:ui:mature` and `test:ui` hit it.)
- **Required action:**
  1. Scope the selectors in `playCup` (`actions.ts:1129` -> `.cup-screen-bracket:not(.is-hidden) .cup-cta-go`; `actions.ts:1161` -> `.cup-screen-coach:not(.is-hidden) .cup-cta-go`).
  2. Only run the `!node?.closest(".cup-overlay")` wait when the target control itself is *outside* `.cup-overlay` (i.e. clicking `.cup-button` on the ranch while a dismissing cup overlay clears). When clicking a CTA inside `.cup-overlay`, check whether the hit element is inside the target node/button (or still covered by another sibling), yield briefly instead of dead-waiting 5 s on an impossible predicate, and include the last Playwright click error message in the final timeout diagnostic so failures are actionable (NFR-6).
  3. Re-run `bun run test:ui:mature` (and harness unit tests) to verify clean stability without weakening any assertion.

### F2 — Minor: Stale typechecking claim left in `conductor/workflow.md`
- **Severity:** minor
- **Location:** [workflow.md:222-223](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/conductor/workflow.md#L222-L223)
- **Evidence:** Lines 222–223 still state:
  > `- **Unit** — bun:test suites for logic-bearing modules, co-located as *.test.ts and run with typechecking enabled.`
  This contradicts [workflow.md:260-261](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/conductor/workflow.md#L260-L261) (`Typechecking is the single root bun run check inside verify; there is no duplicate --check test pass.`), FR-4, and AC-11 ("no stale DX claims remain").
- **Required action:** Update line 223 to state that typechecking runs through the single root `bun run check` step rather than inline with `bun:test`.

### F3 — Minor: Parallel race and working-tree mutation in `scripts/dx/contracts.test.ts`
- **Severity:** minor
- **Location:** [contracts.test.ts:123-149](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/scripts/dx/contracts.test.ts#L123-L149)
- **Evidence:** The two client type-boundary tests create and delete `apps/client/src/__type_boundary_browser__.ts` and `apps/client/src/__type_boundary_test__.test.ts` directly inside the live repo tree during `bun test --parallel`. Concurrently, [module-size.test.ts:48-55](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/apps/client/src/module-size.test.ts#L48-L55) walks `apps/client/src/` with `readdirSync` followed by an unguarded `statSync(full)`. If `contracts.test.ts` unlinks the temp file between `readdirSync` and `statSync`, `module-size.test.ts` throws `ENOENT`; an interrupted test run can also leave an untracked file in `apps/client/src/`. (Compare `module-size.test.ts:129-131`, which explicitly uses `tmpdir()` to avoid mutating the checkout.)
- **Required action:** Keep the temp fixture files in `mkdtempSync(join(tmpdir(), ...))` with a small temp tsconfig extending `apps/client/tsconfig.json` / `tsconfig.test.json` (and `include` pointing at the temp fixture), so the test never writes into the working tree.

### F4 — Nit: Non-recursive scan and minor guard gaps in `transport-guard.test.ts`
- **Severity:** nit
- **Location:** [transport-guard.test.ts:12-31](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/scripts/ui-regression/transport-guard.test.ts#L12-L31)
- **Evidence:** `readdirSync(harnessDir)` only scans top-level `scripts/ui-regression/*.ts` (non-recursive) and checks `node:child_process`, `Bun.spawn`, and `spawnSync`, but not bare `"child_process"` or `Bun.$`. An independent recursive audit of `scripts/ui-regression/` confirmed zero indirect spawns, `Bun.$`, or unauthorized file writes exist today (`fixture.ts:308` is gated behind `if (import.meta.main)`).
- **Required action:** Optional — make the directory walk recursive and add `Bun\\.\\$` / `["']child_process["']` patterns.

### F5 — Nit: Minor doc/comment sync nits across workflows, README, and `integrated.md`
- **Severity:** nit
- **Location:**
  - [ci.yml:2](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/.github/workflows/ci.yml#L2), [deploy.yml:4](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/.github/workflows/deploy.yml#L4): header comments still say `typed bun test` / `typed tests` (and `ci.yml:142-143, 258-259` still cite pre-seeding cell timings).
  - [README.md:86](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/scripts/ui-regression/README.md#L86): cites `bunx playwright install chromium` for CI jobs, whereas `ci.yml:234, 340` runs `bunx playwright install --with-deps chromium`.
  - [integrated.md:28-30](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/conductor/tracks/20261218-fast-feedback-loops/verification/integrated.md#L28-L30): AC-2/AC-3/AC-4 row descriptions are shifted relative to `spec.md` (`phase-1.md` maps them accurately).
  - [workflow.test.ts](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/scripts/deploy/workflow.test.ts): 8 new non-blocking Biome `noTemplateCurlyInString` warnings (total 7 -> 15; Biome exits 0; disclosed in `phase-4.md`).
- **Required action:** Optional polish.

---

## Deep-Dive Verification Notes by Focus Area

1. **Phase 1 (Fast lane, DX scripts, root typecheck, SHA-256, dev scripts):**
   - `test:fast` excludes `**/fuzz/**` plus 14 disclosed slow gate suites (`phase-1.md:46`); ran cleanly (4,784 pass / 1 skip / 0 fail across 322 files in 11.58 s cold/concurrent). Plain `bun test` and `bun run verify` keep all suites without `--path-ignore-patterns`.
   - Root [tsconfig.json](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/tsconfig.json) references all 6 projects (`apps/client` browser + test, `apps/server`, `packages/sim`, `packages/voxel`, `scripts/tsconfig.json`) with [tsconfig.base.json](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/tsconfig.base.json) strictness untouched (`strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `verbatimModuleSyntax`). Verified via `git ls-files` that no workspace or `scripts/` `.ts` file escapes coverage (only pre-existing `artifacts/*.ts` demo files sit outside).
   - Client/Bun separation is sound (`apps/client/tsconfig.json` removes `"bun"` type permissions for browser source); the dev scripts (`bun run dev:server`/`dev:full`) use a managed scratch SQLite DB, refuse `/data/*` production paths, override `DATABASE_PATH` cleanly, and tear down process trees (`taskkill /T /F` on Windows, negative-PID process groups on POSIX) plus `-wal/-shm/-journal` files on exit/signals; unit + live integration tests pass.
   - Deviations (`sha256.ts`, `glb.ts`, `determinism-gate.ts`, `proportion-report.ts`) are minimal, justified, and disclosed.

2. **Phase 2 (In-process Playwright harness core):**
   - Genuinely in-process: `browser.ts` dynamically imports local `playwright` (`devDependencies` in root `package.json`, 1-line `bun.lock` update), `server.ts` serves `apps/client/dist` via `Bun.serve` on `127.0.0.1:0` with path-traversal guard and no SPA fallback.
   - Per-cell context isolation (`browser.newContext`), deterministic matrix-order report assembly (`ordered[index]`, `a11yOrdered[index]`), and `finally` cleanup for context/browser/server are all verified in `run.ts` and `harness.test.ts`.
   - Zero assertions weakened: `ranch.ts` and `spar.ts` decision functions are byte-identical to base `8f6a520a`; only string-generated action builders moved into `actions.ts` / `spar-actions.ts`.
   - Transport-guard audit passed with no CLI/spawn loopholes in harness code; deploy smoke seam (`scripts/smoke/`, `scripts/browser/cli.ts`) preserved intact.

3. **Phase 3 (Committed v26 fixture & mature speed):**
   - [mature-ranch-v26.json](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/scripts/ui-regression/fixtures/mature-ranch-v26.json) is synthetic, PII-free, Silver-capable (`Fixture Ember`, day 56, phase `cup`, `claimedTiers: []`, `stable: []`), generated via `createInitialState`/`chooseStarter`/`saveGame` and validated via `migrate` + `isValidSaveState` + `loadSave` + `loadBoot` before browser launch.
   - Byte/SHA-256 regeneration determinism verified by `fixture.test.ts` (passes).
   - `starter-ranch` stays on empty storage with fresh-save progression; `matureViolations` assertions are untouched; each seeded context receives a fresh `storageState` copy so the committed fixture file is never mutated.

4. **Phase 4 (CI workflows & production scoping):**
   - `ci.yml` UI jobs (`ui-regression`, `ui-regression-mature`) cache `~/.cache/ms-playwright` keyed on `${{ runner.os }}-playwright-${{ hashFiles('bun.lock') }}`, install repo Playwright via `bunx playwright install --with-deps chromium`, retain Bun `1.4.4`, `--frozen-lockfile`, 4 PR scenario shards, 3 mature viewport shards, scope skips, failure artifact names, and exact aggregator name `UI regression (browser matrix)`.
   - `deploy.yml` and `server-image.yml` replace `paths-ignore` with explicit `paths:` allowlists verified 1-to-1 against `apps/server/Dockerfile` (`COPY` inputs) and client build/smoke inputs, keeping `workflow_dispatch`, canonical repo guards, and single `bun run verify`.
   - `deploy.yml`'s pinned `@playwright/cli@0.1.22` in the post-deploy smoke step is the sanctioned deploy seam exception.
   - `nightly.yml` runs `bun run check` -> `bun run gate:determinism` -> `bun run test:fuzz` (`APEX_FUZZ_SWEEP=full`).
   - All 81 workflow/server-image contract tests (using `Bun.YAML.parse`) pass.

5. **Phase 5 (Docs, agents, README sync):**
   - Template markers (`<!-- Conductor agent template: v2.3 -->`), model pin (`opencode-go/deepseek-v4.1-flash`), deny rules, and policy settings are preserved; no blanket shell allows added; reviewer additions are read-only.
   - `conductor/tech-stack.md` was updated accurately in `93b90733`. One stale sentence remains in `conductor/workflow.md:223` (F2).

6. **Integrated flake judgment:**
   - **Not an acceptable flake to ship as-is** — code inspection shows a concrete, fixable retry bug in `clickLabelInCup` (`F1`) rather than irreducible browser noise. Harden before merge.

---

## Requirements Coverage

| ID | Status | Justification |
| --- | --- | --- |
| AC-1 | **PASS** | `bun run test:fast` passed (4,784 pass / 1 skip / 0 fail in 11.58 s cold; 6.94 s warm recorded in Phase 1) excluding `**/fuzz/**` + disclosed slow gates; `bun test` and `verify` retain full coverage including fuzz. |
| AC-2 | **PASS** | Root `lint`, `format`, `dev:server`, and `dev:full` exist and work; `scripts/dev/{config,launch,integration}.test.ts` (12 tests) verify config validation, error handling, scratch SQLite removal, and clean signal/port shutdown. |
| AC-3 | **PASS** | Root `bun run check` validates 1,826 files across all 6 referenced projects under strict settings; `scripts/dx/contracts.test.ts` proves `Bun` globals fail in `apps/client/tsconfig.json` and pass in `tsconfig.test.json`. |
| AC-4 | **PASS** | `package.json` `verify` runs one `bun run check`, full `bun test --parallel --timeout 120000`, `biome check`, and `bun run gate:determinism`; no `--check` remains in `verify`/`test:fuzz`/`test:fast`/`test:phase`; `verify_phase` stays full. |
| AC-5 | **FAIL** | In-process Playwright, `Bun.serve` loopback server, isolated contexts, deterministic ordering, and transport guards are implemented and verified, **but** parallel cell reliability is undermined by the `clickLabelInCup` dead-wait bug (`F1`) that triggered on integrated `test:ui:mature` attempt 1 (NFR-6). |
| AC-6 | **PASS** | `mature-ranch` boots from deterministic, PII-free v26 `fixtures/mature-ranch-v26.json` validated through `migrate`/`isValidSaveState`/`loadSave`/`loadBoot` before browser launch; `starter-ranch` stays on fresh progression; `fixture.test.ts` passes. |
| AC-7 | **PASS** | All 15 cells, tiers (`smoke`/`pr`/`mature`/`all`), filters, `UI_FORCE_FAIL`, report/a11y schemas, evidence paths, setup-error exit codes, and unchanged `ranch.ts`/`spar.ts` assertions are covered by 201 passing harness unit tests and Phase 3 full-matrix evidence. |
| AC-8 | **PASS** | Recorded local measurements meet all targets vs baseline: smoke ~23 s (≤ ~60 s), PR shard ~32 s (≤ ~5 min), mature cells 54–104 s (≤ ~5 min vs ~11 min pre-seeding), full matrix ~225 s. |
| AC-9 | **PASS** | `ci.yml` UI jobs use repo Playwright with `actions/cache@v4` keyed on `bun.lock`, no global `@playwright/cli`, and preserve 4 PR shards, 3 mature shards, artifact names, scope skips, and `UI regression (browser matrix)` aggregator (verified by 81 contract tests). |
| AC-10 | **PASS** | `deploy.yml` and `server-image.yml` use explicit `paths:` allowlists matching their real build/Docker inputs with `workflow_dispatch` intact; `nightly.yml` runs `bun run check`, `gate:determinism`, and `test:fuzz`. |
| AC-11 | **FAIL** | Agent allowlists, template markers (`v2.3`), model pin, `tech-stack.md`, and `scripts/ui-regression/README.md` are synced, **but** `conductor/workflow.md:223` retains the stale claim that unit tests run "with typechecking enabled" (`F2`). |

---

## Commands Run (Read-Only)

| Command | Exit | Outcome |
| --- | --- | --- |
| `git rev-parse HEAD; git log --oneline 8f6a520a..HEAD; git diff --stat 8f6a520a..HEAD` | 0 | Verified HEAD `93b90733`, 15 conventional commits, 70 files changed (+7,619 / -2,464). |
| `bun -e '...sha256Hex vs Bun.CryptoHasher("sha256")...'` | 0 | `ALL 10 SHA256 VECTORS MATCH` (empty, NIST vectors, 55/56/63/64/1000B boundaries, UTF-8, binary). |
| `bun run check` | 0 | `No type errors in 1,826 files across 6 projects [950.67ms]`. |
| `bun test scripts/dx scripts/dev` | 0 | 19 pass, 0 fail (94 `expect()` calls, 2.88 s), including live `dev:server` integration test. |
| `bun run test:fast` | 0 | 4,784 pass, 1 pre-existing skip, 0 fail across 322 files (11.58 s cold/concurrent). |
| `bun test scripts/ui-regression` | 0 | 201 pass, 0 fail (1,368 `expect()` calls, 535 ms) — fixture determinism, harness, server, browser, transport guards. |
| `bun test scripts/deploy/workflow.test.ts scripts/deploy/server-image.test.ts` | 0 | 81 pass, 0 fail (318 `expect()` calls, 82 ms). |
| `bun run lint` | 0 | Biome clean (0 errors, 15 non-blocking warnings: 1 unused var in `battleUI.test.ts` + 14 `noTemplateCurlyInString` in `workflow.test.ts`). |
| `bun run gate:determinism` | 0 | All 18 creature GLBs byte-identical + 5 props seed 42 digests match. |
| `git status --short` | 0 | Clean working tree (no modifications made). |

**Verification limits (explicit):** Live browser runs (`test:ui:smoke`, `test:ui:mature`, `test:ui:pr`) and the full ~95 s `bun run verify` were not re-executed during this read-only review (relied on committed Phase 2/3/4/5 and integrated verification logs plus targeted unit/static/determinism runs above). GitHub Actions workflows cannot be executed locally; YAML structure and invariants were verified via `Bun.YAML.parse`-backed contract tests and manual inspection against `apps/server/Dockerfile`.
