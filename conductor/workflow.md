# Project Workflow — Apex League

## Guiding Principles

1. **The plan is the source of truth.** Every phase, task, result, checkpoint,
   and evidence link lives in `plan.md`.
2. **The tech stack is deliberate.** A change to the stack is recorded in
   `tech-stack.md` before the implementation depends on it.
3. **Verification is agent-executed.** The phase subagent runs the configured
   checks and writes evidence. Routine work is never handed back to the user to
   verify.
4. **Evidence over assertion.** A phase is complete only when the configured
   checks pass and the evidence file exists.
5. **Test-driven development — scoped to logic.** Write the failing test first
   for logic-bearing code only: sim, battle resolution, economy, evolution and
   breeding gates, AI policy, save schema and migration, server endpoints. Pure
   rendering, scene dressing, asset wiring, and DOM layout are verified through
   the visual layer instead of unit tests.
6. **Fast, deterministic tests.** The suite must stay in seconds, not minutes.
   No network calls, no real timers, no heavy fixtures. Seed randomness. A slow
   test is a bug in the test.
7. **The determinism gate is absolute.** Generated voxel artifacts must hash
   byte-identically. Never regenerate or hand-edit a committed GLB to make a
   check pass.
8. **Stay inside the phase contract.** `Touches` defines the expected blast
   radius. A required deviation is allowed, recorded, and reviewed.
9. **No silent debt.** A finding is fixed, explicitly accepted with a reason, or
   tracked. Under the strict review policy, Critical, High, and Medium findings
   are fixed before the PR.
10. **Non-interactive and CI-aware.** Prefer commands that terminate. Use
    `CI=true` for watch-mode tools.

## Workflow Config

```yaml
project:
  type: "bun-monorepo-browser-game"
  languages: ["TypeScript", "CSS", "HTML", "JSON"]
commands:
  setup: "bun install"
  dev: "bun run dev"
  test: "bun test --timeout 120000"
  test_phase: "bun run test:fast"
  coverage: "none"
  lint: "bun run lint"
  format: "bun run format"
  typecheck: "bun run check"
  build: "bun run build"
  visual: "playwright-cli"
  telemetry: "bun run telemetry"
  trace: "bun run trace"
  balance: "bun run balance"
  verify_phase: "bun run verify && bun run build"
coverage:
  gate: "none"
  scope: "project"
verification:
  layers: ["static", "unit", "determinism", "visual"]
  retry: 2
  manual_exceptions: []
git:
  base_branch: "main"
  fetch: true
  commit_style: "conventional"
  task_commits: true
  phase_squash: true
review:
  strict: true
  issues:
    enabled: false
    auto_create: false
    min_severity: "medium"
    group_low: true
    labels: ["tech-debt", "conductor"]
pr:
  enabled: true
  tool: "gh"
  base: "main"
  media: "always"
  watch_ci: true
  watch_timeout_minutes: 15
  merge_method: "merge"
agents:
  phase: "inherit"
  reviewer: "antigravity:gemini-helium"
tower:
  enabled: true
  max_parallel: 3
  report_mode: "queue"
  impl_model: "inherit"
```

## Development Commands

### Setup

```bash
bun install
```

### Daily Development

```bash
# Vite dev server for the client (http://localhost:5173)
bun run dev

# API server only, with a managed scratch SQLite database (http://localhost:3457)
bun run dev:server

# Client and API together
bun run dev:full

# Fast test lane for the inner loop (excludes voxel fuzz and slow gate suites)
bun run test:fast

# Full test suite (includes voxel fuzz)
bun test --timeout 120000

# One strict root typecheck: workspaces, tests, and scripts/
bun run check

# Lint and format (Biome)
bun run lint
bun run format

# Production client build
bun run build

# Voxel artifact determinism
bun run gate:determinism
```

### Before Committing

```bash
bun run verify
```

`bun run verify` is the CI gate: one strict root typecheck, the full parallel
test suite (voxel fuzz included), Biome, and the voxel determinism gate. The
phase verification command adds the production build on top of it.

### Inspecting a fight

Two harnesses exist for battle behaviour, and a screenshot is the last resort,
not the first:

- `bun run telemetry` measures the 14-seed sample against the pacing bounds. It
  is a regression gate, not a per-fight view.
- `bun run trace --seed N --check` replays one seeded fight headless and prints
  the header, a per-step log and a summary with the final state hash. `--check`
  asserts the invariants (y zero, HP in range, arena bounds, integer arithmetic,
  seed determinism) and exits non-zero naming the one that broke.

When a fight looks wrong, run the trace before reading the source: a phase agent
is expected to prove a battle-behaviour claim with trace output rather than a
description, and to paste the relevant step lines into its evidence file.


## Phase & Task Workflow

Implementation runs one phase at a time through the `conductor-phase`
subagent. The primary agent owns `plan.md`, `metadata.json`, `tracks.md`,
`review.md`, and the PR.

### Task Lifecycle

1. Read the phase contract in `plan.md`, the requirements it cites in
   `spec.md`, and the applicable style guides in `conductor/code_styleguides/`.
2. Work through the phase's tasks in order.
3. For logic-bearing work, write or update the failing test before the
   implementation. For rendering or asset work, plan the visual check instead.
4. Implement the smallest change that satisfies the task.
5. Run the targeted checks for the task.
6. Commit the task with a conventional commit message.
7. Report the task status and commit SHA to the primary agent.

The subagent does **not** edit `plan.md`. The primary marks tasks complete after
it accepts the phase.

### Project-Specific Rules

- **Module size:** every non-test module stays at or under **16 KB raw bytes**
  in `apps/client`, `packages/sim`, the `scripts/ui-regression` harness, and
  client CSS; `apps/server` stays at or under **12 KB**; `packages/voxel` keeps
  **24 KB** (a voxel module is one hand-authored creature model, so it needs
  more room). The caps are enforced by
  `apps/client/src/module-size.test.ts`,
  `packages/sim/src/module-size.test.ts`,
  `scripts/ui-regression/module-size.test.ts`,
  `apps/client/src/css-size.test.ts`,
  `apps/server/src/module-size.test.ts` and
  `packages/voxel/src/module-size.test.ts`. Co-located `*.test.*` files and the
  client's `vite-env.d.ts` are exempt; a decomposition that quietly re-bloats
  fails `bun test`.
- **Save schema:** any change to the persisted shape bumps the version, adds a
  migration, and updates `docs/save-schema.md` in the same phase.
- **Single-sourced contracts:** element hues/glyphs live in
  `apps/client/src/element.ts`; tier names in `apps/client/src/tier-name.ts`.
  Do not add a second source of truth.
- **No new dependency** without a recorded stack decision. Prefer the existing
  Bun + TypeScript + Three.js + Biome surface.

### Deviations

- If the phase goal requires a file outside `Touches`, make the smallest
  necessary change and record it in the report under `deviations`.
- If the work requires a product or design decision, stop and report `blocked`.
- Do not silently expand scope, add a dependency, or migrate unrelated code.

### Phase Completion

1. Run the phase's `Verification` command exactly as written in `plan.md`.
2. Run `verify_phase` when it is configured and different from the phase
   command. Here it is `bun run verify && bun run build`.
3. Run the visual layer when the phase changes anything a player can see.
4. Write the evidence file using the configured evidence path.
5. Return the structured report to the primary agent.
6. Do not merge, rebase, reset, push, open a PR, or edit Conductor state files.

## Verification Strategy

### Layers

Four layers run for this project. Nothing else is required.

- **Static** — typechecks, lint, format, production build.
- **Unit** — `bun:test` suites for logic-bearing modules, co-located as
  `*.test.ts`; typechecking runs through the single root `bun run check`
  step inside `verify`, not inline with `bun:test`.
- **Determinism** — the voxel artifact gate: every committed creature GLB and
  the prop digest manifest must hash identically to the committed artifacts. Runtime
  voxelization/meshing runs in a Web Worker with an LRU geometry cache behind
  the async creature/prop builders; worker-vs-sync byte parity, cache/LRU,
  coalescing, stale-race disposal, and fallback behavior are covered by the
  `apps/client/src/voxel/*.test.ts` suites plus the no-direct-generation audits
  in the roster/gallery suites. The committed GLBs remain determinism
  baselines only — the runtime never loads them.
- **Visual** — a browser pass for any user-facing change: screenshot plus
  console-error check at desktop and phone widths. Two mechanisms exist and
  must not be confused: (a) an interactive `playwright-cli` pass against
  `bun run dev` (the npm package is **`@playwright/cli`**; `playwright-cli` is
  only the bin name, and the unscoped `playwright-cli` is an unrelated 2020
  prototype) — still what the post-deploy smoke in `deploy.yml` uses; and
  (b) the UI regression harness (`bun run test:ui*`), which drives the
  production build with the repo's local Playwright library from an in-process
  loopback server. CI UI jobs install the repo Chromium with browser caching
  and use no global CLI.

Integration, contract, and E2E suites do not exist in this project. The ElysiaJS
server is live on Coolify at `https://apex-api.ansyar-world.top` (SQLite via
`bun:sqlite` + Drizzle, `DATABASE_PATH=/data/apex.sqlite` on the named volume
`apex-data:/data`); route tests run against `:memory:`, so the gate needs
neither a port nor a network.

### Commands

| Layer | Command | Required |
| --- | --- | --- |
| static | `bun run check`, `bun run lint`, `bun run build` | yes |
| unit | `bun test --timeout 120000` (full); `bun run test:fast` (phase loop) | yes |
| determinism | `bun run gate:determinism` | yes |
| visual | `playwright-cli` against `bun run dev`; harness tiers via `bun run test:ui*` | when user-facing |

### Phase Test Tiers

- **Phase test legs** run through `bun run test:fast` (the `test_phase` config
  command; `bun run test:phase` is an alias): the parallel suite excluding
  `**/fuzz/**` and the slow gate suites listed in the root `test:fast` script.
  Warm it measures **~7 s** (4,721 tests) on the DX track's workstation, versus
  ~74 s for the full `verify`. The full `bun test` suite remains the coverage
  contract — fuzz included — and `bun run test:fuzz` runs the fuzz slice
  standalone. Typechecking is the single root `bun run check` inside `verify`;
  there is no duplicate `--check` test pass.
- **Full `verify_phase` (`bun run verify && bun run build`) stays mandatory at
  every phase acceptance** — the fast lane only narrows the in-phase loop,
  never the acceptance gate.
- **CI and the nightly sweep keep uncapped parallelism** (`bun test
  --parallel`): GitHub runners have few cores and bun self-caps to them, and
  the nightly full fuzz sweep wants every worker it can get. Nightly also runs
  the determinism gate and an explicit `bun run check` alongside the full
  suite.

### Services and Fixtures

- **Services:** the Vite dev server, `bun run dev`, at `http://localhost:5173`,
  plus the ElysiaJS API at `http://localhost:3457`. Locally the API runs via
  `bun run dev:server` (managed scratch SQLite, cross-platform) and both
  together via `bun run dev:full`; the manual equivalent is
  `DATABASE_PATH=<scratch> PORT=3457 ALLOWED_ORIGIN=http://localhost:5173 bun apps/server/src/main.ts`.
  The dev server is started for the visual layer and stopped afterwards; the
  API is started only when the touched flow needs cloud save, boards, or
  ghosts.
- **Containers:** the server image (`docker build -f apps/server/Dockerfile .`,
  published to GHCR as `ghcr.io/mansyar/apex-league-server:<sha>` and pulled by
  Coolify in production). Local development runs the API from source; no local
  container is needed.
- **Database:** SQLite. Production persists to the Coolify named volume
  `apex-data:/data` (`DATABASE_PATH=/data/apex.sqlite`, single writer —
  replicas exactly 1). Local development uses the managed scratch SQLite
  database from `bun run dev:server`. The game remains fully playable offline
  with no API origin configured.
- **Fixtures/seed data:** deterministic seeds in unit tests. In the UI
  regression harness, `starter-ranch` deliberately stays on fresh-save
  progression, while `mature-ranch` seeds a fresh copy of the committed,
  deterministic v27 fixture
  (`scripts/ui-regression/fixtures/mature-ranch-v27.json`, generated by
  `bun scripts/ui-regression/fixture.ts` and validated through the real save
  loader) into each clean context before boot. Exported saves under
  `.playwright-cli/` from interactive passes remain scratch evidence, not
  tracked fixtures.
- **Environment variables:** `APEX_API_ORIGIN` (GitHub Variables; the public
  production API origin, injected as `VITE_API_ORIGIN` at Pages build time —
  build-time, not runtime), `APEX_ENABLE_LIVE_PVP` (optional, public GitHub
  variable; injected as `VITE_ENABLE_LIVE_PVP` only in the `main`-only
  production build — unset, empty, or false-like keeps Live hidden; preview
  builds never define either variable), `VITE_API_ORIGIN` (the build constant;
  unset means an offline-only client), `VITE_ENABLE_LIVE_PVP` (explicit Live
  PvP opt-in; only trimmed case-insensitive `1`/`true`/`yes` enable the gate in
  `apps/client/src/live/flag.ts`, and the Live chip additionally requires a
  non-empty `VITE_API_ORIGIN`; see `.env.example` and
  `docs/runbooks/live-pvp-launch.md`), `PORT` (default `3000`), `DATABASE_PATH` (default
  `/data/apex.sqlite` in the image), `ALLOWED_ORIGIN` (Coolify runtime; the one
  exact browser origin, e.g. `https://apex-league.pages.dev` — unset means no
  CORS headers), `RATE_LIMIT_MAX` (requests per client per window on
  rate-limited routes; default `60`), `RATE_LIMIT_WINDOW_MS` (fixed window in
  milliseconds; default `60000`). Invalid rate-limit values fail boot naming
  the variable. Rate-limit buckets key on the first valid `X-Forwarded-For`
  address, else the socket address — this trusts Coolify's proxy to overwrite
  the header, so keep the container behind the proxy and never expose it
  directly. Over-limit requests answer HTTP 429 `{ error: "rate_limited" }`
  with an integer `Retry-After` header in seconds. Local development uses
  `VITE_API_ORIGIN=http://localhost:3457` with
  `ALLOWED_ORIGIN=http://localhost:5173`; see `.env.example`.
- **API list and ghost contract:** `GET /leaderboard/:category` and
  `GET /ghosts` page with `limit` (default `100`, max `100`) and `offset`
  (default `0`), returning `{ total, limit, offset, hasMore }` (leaderboard
  adds `category`); invalid values are HTTP 400 `invalid_limit` or
  `invalid_offset` with the field named, and `limit` is checked first.
  `/ghosts` row `ghost` is the compact preview
  `{ simVersion, seed, day, round, player: { name, element, kit } }` (no
  `rival`, `stats`, or `events`); `GET /trainers/:id/ghost` is the full stored
  ghost download. Migration `0004_ghost_preview.sql` adds the nullable preview
  column and legacy null rows fall back to deriving it from the payload.
  Current-`SIM_VERSION` ghost uploads are verified by replay through
  `@apex/sim` after passphrase auth (tampered/unverifiable bodies return
  `400 invalid_ghost`, field `ghost`, without overwriting); future versions
  stay shape/size-only for forward compatibility. `POST /trainers/:id/scores`
  verifies claims against the trainer's server-held cloud save (via `readSave`,
  `migrate()`, `isValidSaveState()`, and `@apex/sim`'s
  `deriveLeaderboardScores`), failing closed with `409 no_save`/`invalid_save`
  and rejecting claims above the derived total with `400 score_mismatch` (equal
  or lower claims remain allowed for retries and renames).
- **Start/stop commands:** `bun run dev` to start the client, `bun run dev:server`
  for the API alone, or `bun run dev:full` for both; `playwright-cli close` and
  stop the dev server when the pass is done.

### Visual Layer Procedure

1. Start `bun run dev`.
2. `playwright-cli open http://localhost:5173`.
3. Drive the changed flow with snapshot refs.
4. `playwright-cli screenshot --filename=.conductor/evidence/<track-id>/<phase>-desktop.png`.
5. `playwright-cli open --device="iPhone 15" http://localhost:5173`, repeat,
   and capture the phone-width shot.
6. `playwright-cli console` and confirm no new errors.
7. Record the paths and the console result in the evidence file.

The primary agent runs this layer at phase acceptance; the phase subagent may
run it when the phase brief assigns it. A hardware device-lab pass is not part
of phase verification — it remains a roadmap item.

### Pass Criteria

- Every required command exits `0`.
- No coverage percentage is enforced. Logic-bearing behavior must have tests
  that assert success and failure cases.
- Every acceptance criterion has a test or a recorded evidence artifact.
- User-facing changes have desktop and phone screenshots plus a clean console.
- No Critical, High, or Medium review finding remains open (strict policy).

### Evidence

Write a report to:

```text
conductor/tracks/<track-id>/verification/phase-<n>.md
```

Include: title; track, phase, date, branch, base and head commits; result
(`verified`, `failed`, `blocked`, or `partial`); a commands table (layer,
command, exit, summary); an acceptance-criteria table (ID, criterion, evidence,
status); screenshot paths; deviations; and notes.

Put screenshots, traces, and large reports under `.conductor/evidence/`. That
directory is gitignored. The report itself is committed with the track.

### Fallback Ladder

1. Run the full configured layer.
2. If the dev server fails to start, check the port, run `bun install`, retry
   once.
3. If the visual layer still cannot run, run the narrowest reliable subset
   (unit + static + determinism) and mark the phase `partial` with the reason.
4. Stop and ask the user only for credentials, physical hardware, or an external
   approval.

### Retry Policy

- A failed check may be fixed and re-run at most **2** times.
- If it still fails, report `failed` with the command and output.
- Never mark a phase `verified` when a required check did not run.

### Human-Only Exceptions

- **Physical mobile hardware verification** (the device-lab pass) is tracked on
  the roadmap, not as a phase gate.
- **Release hosting setup** (Cloudflare Pages / Fly.io) requires account
  credentials and is performed manually when release work begins.

## Quality Gates

Before a phase is accepted:

- [ ] `bun run check` passes (types)
- [ ] `bun run lint` passes (lint + format)
- [ ] `bun run build` passes
- [ ] `bun test --timeout 120000` (full suite, fuzz included) is green and no
      slower than the previous run; `bun run test:fast` covers the in-phase loop
- [ ] `bun run gate:determinism` passes
- [ ] Logic-bearing code has success and failure tests
- [ ] Modules stay at or under their cap (16 KB client/sim/UI-harness/CSS, 12 KB server, 24 KB voxel)
- [ ] Save-schema changes bump the version, migrate, and update `docs/save-schema.md`
- [ ] User-facing changes have desktop and phone visual evidence
- [ ] Code follows `conductor/code_styleguides/`
- [ ] No secrets, credentials, or PII are introduced
- [ ] Evidence is written to `conductor/tracks/<track-id>/verification/`

## Commit Guidelines

### Message Format

```text
<type>(<scope>): <description>

[optional body]
```

### Types

- `feat`: new feature
- `fix`: bug fix
- `docs`: documentation only
- `style`: formatting
- `refactor`: behavior-preserving change
- `test`: tests only
- `chore`: maintenance
- `assets`: generator, spec, or GLB changes

### Examples

```bash
git commit -m "feat(cup): pay the new tier's AP bundle on a gate win"
git commit -m "refactor(ranch): split gait machine behind the scene-logic barrel"
git commit -m "assets(voxel): regenerate creature artifacts at GENERATOR_VERSION 2"
```

Task-level commits are made by the phase subagent. The primary squashes them
into one phase commit on acceptance unless a foreign commit landed in the range.
The plan update is a separate Conductor state commit.

## Pull Requests & Merging

- A track PR is created from the track branch against `main` with the archived
  `pr.md` as the body. The single completion commit
  (`chore(conductor): Complete and archive track '<track-id>'`) moves the track
  into `conductor/archive/`, records `pr_url` and `pr_state: "open"` in
  `metadata.json`, and is the last commit on the branch.
- Merging uses a merge commit (`gh pr merge --merge`) and requires explicit user
  confirmation plus a `PASS` or `PASS WITH FINDINGS` review verdict.
- **After a merge there is nothing to commit.** (Tower-run local cleanup is
  documented in [`docs/local-cleanup.md`](../docs/local-cleanup.md) and never
  deletes active, unmerged, or parked work.) The merge commit on `main`
  (`Merge pull request #<pr> from <branch>`) IS the merge record. Do not create a
  post-merge `chore(conductor): Record merge` commit, and never leave
  uncommitted Conductor state when switching branches — commit or restore it
  first, then change branches. Post-merge local cleanup follows
  [`docs/local-cleanup.md`](../docs/local-cleanup.md): the tower removes stale
  `.conductor/runs` files and prunes only merged branches and clean inactive
  worktrees (ancestor-checked), while parked, detached, and unmerged work is
  preserved. Beyond that, the core steps are `git checkout main`, pull, and
  delete the merged branch locally and remotely.
- Merge proof for dependency checks and status: the merge commit matching the
  track branch on `main`, or `gh pr view <pr> --json state` returning `MERGED`.
  The `metadata.json` merge fields (`pr_state`, `merged_at`, `merge_commit`)
  are optional historical notes — tracks archived before this rule keep what
  they recorded; new tracks may leave them at their "Record PR" values.

## Documentation Sync

Before a track PR is opened:

- `conductor/tech-stack.md` is updated when a system, module boundary, or save
  version changes.
- `docs/save-schema.md` matches the current persisted shape and migrations.
- `conductor/product.md` roadmap status is updated when a roadmap item lands.
- `conductor/product-guidelines.md` is updated when a visual, tone, or UX rule
  changes.

## Release & Deployment

The client and server are live.
`.github/workflows/deploy.yml` publishes the built client to Cloudflare Pages
when a push to `main` touches the client build/deploy/smoke inputs, and
`.github/workflows/server-image.yml` publishes the API image to GHCR and
notifies Coolify to queue a redeployment when a verified push to `main` touches
the server-image inputs.

- **Trigger.** A push to `main` whose changed paths match the workflow's
  explicit input allowlist, or a manual `workflow_dispatch`. A manual run on
  any other branch lands as a preview deployment, not production; a push to
  any other branch runs nothing at all. The allowlists are asserted by the
  workflow contract tests in `scripts/deploy/`; rationale per path is recorded
  in the DX track's phase-4 evidence. PR gates in `ci.yml` are not path-scoped
  this way — scoping applies only to these two production workflows.
- **The gate.** The deploy job runs `bun run verify` — types, tests, Biome and
  the voxel determinism gate — then `bun run build`, then uploads
  `apps/client/dist`. A failing check fails the run before the upload, so the
  previous deployment stays live.
- **The deploy CLI.** `wrangler`, pinned to exactly `4.152.0` as a root
  devDependency. It runs under Node 22, which the job provisions explicitly
  because wrangler's bin wrapper refuses anything below Node 22.
- **The single declaration site.** `wrangler.jsonc` names the Pages project
  (`apex-league`) and the upload directory (`apps/client/dist`). The workflow
  and the smoke check both read them from there rather than repeating them.
- **Credentials.** Two repository secrets, both the repository owner's to
  create: `CLOUDFLARE_API_TOKEN` (Pages: Edit) and `CLOUDFLARE_ACCOUNT_ID`.
  The job checks for them and fails in seconds, naming the missing one, if
  either is absent.
- **The smoke check.** After the upload, `scripts/smoke/smoke.ts` loads the
  deployed URL in a fresh browser context, drafts a starter, asserts the ranch
  renders, and fails the run on any console error, console warning, or failed
  asset request. It is the release evidence, and it runs against production
  rather than a local build.
- **The first deploy creates the Pages project.** `wrangler pages deploy`
  will not create a missing project non-interactively, so the workflow does it
  when it is absent.
- **A release candidate must pass `bun run verify && bun run build` locally and
  in CI before any upload.**
- **The client deploy is live.** `deploy.yml` is tracked on `main`, the Pages
  project exists, and `https://apex-league.pages.dev/` resolves. The two
  deployment secrets remain owner-managed.
- **The server deploy is live since 2026-10-27.** The API runs at
  `https://apex-api.ansyar-world.top` with
  `ALLOWED_ORIGIN=https://apex-league.pages.dev`. The production Pages build
  injects that origin via the `APEX_API_ORIGIN` repository variable (as
  `VITE_API_ORIGIN` at build time) and fails fast on `main` when it is
  missing; preview builds carry no origin and stay offline-only. The Pages
  build maps the optional public repository variable `APEX_ENABLE_LIVE_PVP` to
  `VITE_ENABLE_LIVE_PVP` on `main` only: trimmed case-insensitive `1`/`true`/
  `yes` enable the Live chip (together with a non-empty API origin), while
  unset, empty, or false-like values keep Live hidden. The variable-gating
  contract is test-guarded in `scripts/deploy/workflow.test.ts`; enabling,
  rollback, the two-trainer soak, and the post-merge owner production check are
  in `docs/runbooks/live-pvp-launch.md`.
- **Automatic Coolify deploy.** After `bun run verify`, the Docker build, and
  the SHA/`latest` GHCR pushes succeed on `main`, `server-image.yml` runs
  `Notify Coolify`: a single `curl --fail-with-body --silent --show-error
  --max-time 30 -X POST` to the existing `force=false` webhook with
  `Authorization: Bearer $COOLIFY_TOKEN`. It uses the already-configured
  `COOLIFY_DEPLOY_WEBHOOK` and `COOLIFY_TOKEN` repository secrets through `env:`
  only (never `${{ secrets.* }}` in a `run:` body, no new secrets). A non-2xx
  response or timeout fails the CI job with the Coolify response body; HTTP 2xx
  means the deployment is queued, not finished, and non-`main`
  `workflow_dispatch` runs never call the webhook. The step order, main-only
  condition, and secret hygiene are pinned by
  `scripts/deploy/server-image.test.ts`.

## Emergency Procedures

This project is a browser game with a static client and a live API on
Coolify. Incident response is still track-flow-first: there is no expedited
hotfix path.

- **Critical bug after a merge to `main`:** follow the normal track flow —
  create a fix track against `main`, write a failing regression test, land the
  minimal fix, and run the full verification strategy. There is no expedited
  hotfix path: a merged regression reaches production on the next green upload,
  and until that upload succeeds Pages keeps the previous deployment live, so a
  bad merge is bounded by the gate rather than by a rollback button.
- **API down:** check `GET https://apex-api.ansyar-world.top/health` first —
  it is unauthenticated and reports the applied migration. Then read the
  Coolify logs: the boot line names the database path and the effective origin
  (`allowed origin https://apex-league.pages.dev`). `cannot open the database
  at /data/apex.sqlite` means the `/data` volume is missing or root-owned —
  reattach `apex-data:/data` (named volume) or `chown -R 1000:1000` a bind
  mount, then restart. The client degrades to offline-only while the API is
  unreachable, so no locally-held progress is lost.
- **Data loss:** browser local storage is the offline copy; server state lives
  in the Coolify `apex-data` volume. Never redeploy without the volume
  attached — without it every deploy starts from an empty database and every
  player's saves are gone. Take backups with `bun run backup:db -- --out
  <file>` (source defaults to `DATABASE_PATH`; the snapshot is consistent,
  WAL-inclusive, integrity-checked, and refuses to overwrite), copy them
  off-volume on a schedule, and follow `docs/runbooks/sqlite-backup.md` for
  retention and restore verification. The database boots with foreign keys
  on, `busy_timeout=5000` and WAL; `LIVE_MAX_ROOMS` (default 100) caps open
  realtime rooms; SIGINT/SIGTERM shut the server down once, cleanly, logging
  the outcome. Save-schema regressions are caught by the determinism and
  unit layers plus `docs/save-schema.md` migrations.
- **Security:** no secrets or credentials belong in the repo. The two client
  deploy secrets (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`) and the two
  existing Coolify deploy secrets (`COOLIFY_DEPLOY_WEBHOOK`, `COOLIFY_TOKEN`)
  live in repository secrets only, are referenced through `env:` blocks, and are
  never printed; `deploy.yml` fails by name when either client secret is missing. `APEX_API_ORIGIN` and the
  optional `APEX_ENABLE_LIVE_PVP` are public values and therefore repository
  *variables*, not secrets, likewise referenced through `env:` and never
  interpolated into `run:` bodies. The
  external surfaces are static hosting and the live API. `ALLOWED_ORIGIN` is a
  single exact origin, never `*`: a CORS failure in the browser almost always
  means the Pages URL and `ALLOWED_ORIGIN` have drifted apart.

## Definition of Done

A track is complete when:

1. Every phase is `verified` with a checkpoint and evidence.
2. The integrated verification on the track branch passes.
3. Review is `PASS` or `PASS WITH FINDINGS` with no Critical, High, or Medium
   finding left open.
4. Documentation sync is complete.
5. The registry and `metadata.json` show the track as complete.
6. The branch is pushed and a PR against `main` is open (or `pr_state` records
   why it could not be created).

## Continuous Improvement

- Review this workflow after each track; a hobby project should not carry
  ceremony that no longer pays rent.
- Update commands and layers when the tooling changes.
- Record recurring review findings as process improvements.
