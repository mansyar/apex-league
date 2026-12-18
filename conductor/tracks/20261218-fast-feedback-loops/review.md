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

---

## Round 2 Confirmation Re-Review — `20261218-fast-feedback-loops`

- **Round:** 2 (confirmation re-review)
- **Date:** 2026-12-18
- **Head:** `75909960` (`75909960c7098e23c648542954827025ba14c040`)
- **Base:** `8f6a520a` (`8f6a520a29403c10fbd91672d78a02f04e563310`)
- **Diff Reviewed:** `93b90733..75909960` (7 commits: `51846635`, `a28e680c`, `c5e3e211`, `67699189`, `ff54d394`, `9fe65921`, `75909960`)
- **Reviewer:** `antigravity:gemini-4-neon`
- **Verdict:** **PASS** (strict mode)

### Summary

All blocking findings from Round 1 (**F1**, **F2**, **F3**) and both nits (**F4**, **F5**) are resolved in `93b90733..75909960` with tight scope discipline, conventional commits, zero weakened assertions or deadlines, and no new critical, major, or minor defects. Both `AC-5` and `AC-11` now **PASS**, bringing full acceptance criteria coverage to **11/11 PASS**. One non-blocking wording nit (**F6**) was introduced in the updated AC-4 cell of `verification/integrated.md`.

### Per-Finding Disposition (F1–F5)

#### F1 (Major) — **RESOLVED**
- **Commits:** `51846635`, `9fe65921`
- **Evidence:**
  - **Scoped cup CTAs:** `playCup` now scopes both `"step into the arena"` calls to the active screen: `.cup-screen-bracket:not(.is-hidden) .cup-cta-go` ([actions.ts:1206-1209](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/scripts/ui-regression/actions.ts#L1206-L1209)) and `.cup-screen-coach:not(.is-hidden) .cup-cta-go` ([actions.ts:1243-1246](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/scripts/ui-regression/actions.ts#L1243-L1246)).
  - **No in-overlay dead-wait:** `clickLabelInCup` distinguishes targets outside `.cup-overlay` from targets inside `.cup-overlay` via `targetInCup` ([actions.ts:1038-1069](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/scripts/ui-regression/actions.ts#L1038-L1069)). Outside-overlay targets keep the original overlay-clear wait under `if (!hit.targetInCup && hit.inCup)` ([actions.ts:1070-1087](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/scripts/ui-regression/actions.ts#L1070-L1087)); in-overlay targets wait up to `2000 ms` for `document.elementFromPoint` to land on `target` or a descendant ([actions.ts:1088-1123](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/scripts/ui-regression/actions.ts#L1088-L1123)) — resolving immediately on the first tick if the point is already on the CTA rather than burning 5 s on an impossible predicate.
  - **Bounded catch-path `boundingBox`:** `LocatorLike.boundingBox(options?: TimeoutOptions)` ([browser.ts:66](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/scripts/ui-regression/browser.ts#L66)) and `node.boundingBox({ timeout: 3000 })` wrapped in `try/catch` ([actions.ts:1024-1033](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/scripts/ui-regression/actions.ts#L1024-L1033)) prevent a re-rendered/detached CTA from burning Playwright's default 30 s locator timeout and bypassing the retry loop / diagnostic.
  - **Diagnostic preserved & assertions intact:** `lastClickError` captures the Playwright click error and reports it in the final settle timeout message ([actions.ts:994](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/scripts/ui-regression/actions.ts#L994), [actions.ts:1130-1133](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/scripts/ui-regression/actions.ts#L1130-L1133)). The 30 s deadline, 5 s click timeout, absence of `force: true`/`waitForTimeout`, and all `ranch.ts`/`spar.ts` violation tables are unchanged. Regression test added at [ranch.test.ts:670-685](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/scripts/ui-regression/ranch.test.ts#L670-L685).
- **Mature-tier instability judgment (acceptable to ship — does not block):**
  - The Round 1 block was caused by a concrete, reproducible harness retry-loop bug, which is now fixed and verified by unit assertions.
  - The fix agent's desktop `performing-click-action` timeout proves the new `lastClickError` diagnostic works as intended: Playwright dispatched the click and waited on Chromium's saturated main thread under heavy concurrent host load rather than dead-waiting on a broken overlay predicate.
  - The `.ogg` `requestfailed` failures on phone cells during those 3 loaded attempts are not caused by a server defect (`scripts/ui-regression/server.ts` serves files identically to `scripts/smoke/serve.ts`) and must **not** be suppressed in `transportViolations` (doing so would weaken asset-failure coverage under NFR-4). Under heavy CPU/WebGL contention, Chromium's `<audio>` element can abort/time out an audio cue fetch, tripping Playwright's `requestfailed` listener.
  - Critically, the primary's independent post-fix rerun of `bun run test:ui:mature` passed **3/3** cleanly (`phone-portrait` 79.5 s, `desktop` 102.2 s, `phone-landscape` 66.2 s; corroborated by the on-disk `report.json` evidence showing `failed: 0` requests across all 3 cells), matching earlier Phase 3 (2× mature + 15/15 full matrix) and integrated rerun passes.
  - Furthermore, CI mature shards (`ui-regression-mature` in `ci.yml`) run **1 cell per job** (`UI_VIEWPORT`), eliminating cross-cell mature WebGL contention in CI, while local developers on loaded machines have `UI_CONCURRENCY=1` documented as an escape hatch. Shipping with F1 fixed and this load-contention class documented as a residual risk is the right call.

#### F2 (Minor) — **RESOLVED**
- **Commit:** `c5e3e211`
- **Evidence:** [workflow.md:222-224](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/conductor/workflow.md#L222-L224) now states that typechecking runs through the single root `bun run check` step inside `verify`, not inline with `bun:test`. This matches workflow.md:260-262, FR-4, and AC-11. A repository grep confirmed no remaining live stale claims of inline `--check` or typed `bun test`.

#### F3 (Minor) — **RESOLVED**
- **Commit:** `a28e680c`
- **Evidence:** Both client type-boundary tests in [contracts.test.ts:124-185](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/scripts/dx/contracts.test.ts#L124-L185) now create isolated temp directories via `mkdtempSync(join(tmpdir(), "apex-type-boundary-"))` with `try/finally` cleanup, writing zero files into `apps/client/src/`. Running `contracts.test.ts` and `module-size.test.ts` concurrently under `bun test --parallel` passed 12/12 with zero tree mutation.
- **`typeRoots` deviation judgment (does NOT weaken the boundary proof):** Both temp tsconfigs set identical `compilerOptions.typeRoots` pointing to `<REPO>/node_modules/@types` (verified to contain `bun`) and `<REPO>/apps/client/node_modules` (verified to contain `vite`) while inheriting `types` verbatim from the client configs. Because `node_modules/@types/bun` **is** on `typeRoots`, the browser-boundary test only rejects `Bun.version` because `apps/client/tsconfig.json` explicitly restricts `"types": ["vite/client"]`. If `"bun"` were added to `apps/client/tsconfig.json` or `"types"` were deleted from it, `@types/bun` would resolve from `typeRoots`, the fixture would compile cleanly, and the contract test would catch the regression. Meanwhile the test-config test exits `0` with the same `typeRoots`, proving both `"bun"` and `"vite/client"` resolve cleanly out of tree.

#### F4 (Nit) — **RESOLVED**
- **Commit:** `67699189`
- **Evidence:** [transport-guard.test.ts:12-26](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/scripts/ui-regression/transport-guard.test.ts#L12-L26) introduces recursive `walkHarness(dir, prefix)` covering nested directories (such as `fixtures/`). Forbidden rules at [transport-guard.test.ts:30-47](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/scripts/ui-regression/transport-guard.test.ts#L30-L47) add `Bun.$` and bare `child_process`. The deploy smoke seam test remains intact and all 4 tests pass.

#### F5 (Nit) — **RESOLVED** (see F6 below for one wording slip in `integrated.md:30`)
- **Commits:** `ff54d394`, `75909960`
- **Evidence:**
  - [ci.yml:2-3](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/.github/workflows/ci.yml#L2-L3) and [deploy.yml:4-7](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/.github/workflows/deploy.yml#L4-L7) now describe `bun run verify` accurately (the single root `bun run check` typecheck, `bun test`, Biome, and the voxel determinism gate).
  - [ci.yml:136](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/.github/workflows/ci.yml#L136), [ci.yml:141-143](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/.github/workflows/ci.yml#L141-L143), and [ci.yml:257-259](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/.github/workflows/ci.yml#L257-L259) remove stale pre-seeding cell timings and cite the seeded ~54–104 s local mature figures.
  - [README.md:86](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/scripts/ui-regression/README.md#L86) now cites `bunx playwright install --with-deps chromium` matching `ci.yml`.
  - [integrated.md:28-30](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/conductor/tracks/20261218-fast-feedback-loops/verification/integrated.md#L28-L30) realigns AC-2, AC-3, and AC-4 rows with spec.md:81-83 (apart from the nit noted in F6).

### New Findings Introduced by Fix Commits

#### F6 — Nit: Inaccurate `test:phase` phrasing in `verification/integrated.md` AC-4 row
- **Severity:** nit (non-blocking)
- **Location:** [integrated.md:30](file:///C:/Users/Ansyar/.t3/worktrees/battle-pets/t3-d6ac7449-25a70849dfdad304/conductor/tracks/20261218-fast-feedback-loops/verification/integrated.md#L30) (introduced in `75909960`)
- **Evidence:** Line 30 writes `` `test:phase`/`verify_phase` stay full ``. Per spec.md FR-1/FR-4, `package.json`, and contracts.test.ts:60, `test:phase` points to `bun run test:fast` (the fast lane), whereas only `verify_phase` stays the full gate (`bun run verify && bun run build`). Live docs, `package.json`, `verification/phase-1.md`, and tests are all accurate, so this is a non-blocking wording nit in the historical verification table. (Fixed by the primary in the round-2 recording commit.)
- **Note (non-finding observation):** `hitInsideTarget` in actions.ts:1063-1065 is computed and returned from `page.evaluate` without being branched on directly; this is harmless because the `waitForFunction` predicate immediately resolves on its first tick when the hit point is already inside the target.

### Updated Requirements Coverage (Changed Rows)

| ID | Round 1 | Round 2 | Justification |
| --- | --- | --- | --- |
| AC-5 | FAIL | **PASS** | `clickLabelInCup` dead-wait bug removed, cup CTAs scoped, catch-path `boundingBox` bounded, `lastClickError` surfaced, recursive transport guards pass, and post-fix `test:ui:mature` passed 3/3. |
| AC-11 | FAIL | **PASS** | `conductor/workflow.md:222-224`, `ci.yml`, `deploy.yml`, and `scripts/ui-regression/README.md` are synced with zero remaining stale DX claims. |

*(AC-1 through AC-4 and AC-6 through AC-10 remain **PASS** from Round 1.)*

### Residual Risks Accepted

1. **Local parallel mature-ranch load contention:** Running `bun run test:ui:mature` at `DEFAULT_CELL_CONCURRENCY = 2` on a heavily loaded Windows workstation can still occasionally experience transient Chromium `<audio>` `.ogg` `requestfailed` aborts or main-thread click stalls (`performing-click-action`). Accepted because: (a) F1's harness logic defect is fixed and diagnostics now surface exact Playwright errors, (b) uncontended post-fix `test:ui:mature` passed 3/3 cleanly, (c) CI runs 1 mature cell per job (`UI_VIEWPORT`), and (d) local callers can pass `UI_CONCURRENCY=1` when running alongside heavy background work. (Optional future roadmap item: adding HTTP `Range` / `206 Partial Content` support to `scripts/ui-regression/server.ts` if `<audio>` range aborts ever appear in CI.)
2. **Pre-existing non-blocking Biome warnings:** 15 warnings remain (1 unused variable in `apps/client/src/battleUI.test.ts` + 14 `noTemplateCurlyInString` warnings in `scripts/deploy/workflow.test.ts`); Biome exits 0 with 0 errors.
3. **CI workflow live execution:** GitHub Actions YAML cannot be executed locally; verified via `Bun.YAML.parse`-backed contract tests (81/81 pass).

### Commands Run (Read-Only)

| Command | Exit | Outcome |
| --- | --- | --- |
| `git status --short; git log --oneline --decorate 93b90733..HEAD` | 0 | Verified HEAD `75909960`, 7 focused conventional commits, clean working tree. |
| `git diff --stat 93b90733..HEAD` & `git show 51846635 9fe65921 c5e3e211 a28e680c 67699189 ff54d394` & `git show 75909960 -- .../integrated.md` | 0 | Audited all 11 touched files (+345 / -50) line-by-line; verified scope discipline and unchanged assertion tables. |
| `bun run check` | 0 | `No type errors in 1,826 files across 6 projects [951.29ms]`. |
| `bun test scripts/dx scripts/ui-regression scripts/deploy/workflow.test.ts scripts/deploy/server-image.test.ts` | 0 | 290 pass, 0 fail (1,761 `expect()` calls across 15 files, 740 ms) — includes new F1, F3, F4 tests and all workflow/harness guards. |
| `bun test --parallel scripts/dx/contracts.test.ts apps/client/src/module-size.test.ts` | 0 | 12 pass, 0 fail (51 `expect()` calls, 337 ms) — verified parallel safety with no writes to `apps/client/src/`. |
| `bun run lint` | 0 | Biome clean: 1,128 files checked, 0 errors, 15 pre-existing non-blocking warnings. |
| `Get-ChildItem node_modules/@types -Name; Get-ChildItem apps/client/node_modules -Name` | 0 | Confirmed `bun` in `node_modules/@types` and `vite` in `apps/client/node_modules` (validating F3 `typeRoots` proof). |
| `git grep -n -i -E 'typed (bun )?test\|typechecking enabled\|--check' conductor/ .github/workflows/ scripts/ui-regression/README.md` | 0 | Confirmed zero remaining stale inline-typecheck claims in live docs or workflows. |
| `git rev-parse HEAD; git status --short` | 0 | Confirmed HEAD `75909960c7098e23c648542954827025ba14c040` and clean working tree (read-only). |

**Verification limits:** Live browser suites (`test:ui:smoke`, `test:ui:mature`) were not re-executed in Round 2; this review relies on the fix agent's smoke 3/3 pass and the primary agent's independent post-fix `test:ui:mature` 3/3 pass (corroborated by the on-disk `report.json` evidence).
