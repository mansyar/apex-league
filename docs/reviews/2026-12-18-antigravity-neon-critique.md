# Apex League — External Critique (Antigravity Neon)

- **Date:** 2026-12-18
- **Reviewer:** Antigravity `gemini-4-neon` (executed as `gemini-4-neon-high`)
- **Scope:** Read-only review of the repository at `main` / `9e9e4822`
- **Format:** Senior engineering & product review requested from the Conductor control tower; no repository files were modified by the reviewer.
- **Roadmap impact:** Findings are mapped to roadmap items RM-24 through RM-31 in [conductor/roadmap.md](../../conductor/roadmap.md) and summarized at the end of this document.

## Review Criteria

The owner approved these criteria, with **DX and testing architecture as first-class priorities** and a preference for **great, fast DX**:

1. **DX & feedback loops** — setup and time-to-first-run, local dev ergonomics, command clarity, typecheck/lint/test/build cycle times, watch/HMR, error messages/debuggability, CI cycle time, onboarding friction, tooling overhead (Bun workspaces, Biome, Playwright, Conductor).
2. **Testing architecture** — test pyramid/layer design across sim, voxel, server, client, UI regression, and determinism; fixtures/fakes/seeds; isolation and determinism; coverage vs. risk; flakiness/runtime; how easily a contributor can add tests for new behavior; CI sharding and signal.
3. **Game & product quality** — core loop clarity and fun, onboarding, fidelity to "battles are the exam; raising is the game", desktop/mobile UX, accessibility, copy, progression/economy, balance, replay pull.
4. **Architecture & code health** — boundaries between sim/voxel/client/server, determinism and purity, module size/complexity, state and save migrations, coupling/duplication, type safety, extensibility.
5. **Correctness, performance & reliability** — edge cases, save integrity, error handling, runtime/bundle performance.
6. **Backend, security & operations** — Elysia API design and validation, persistence model, trust boundaries/anti-cheat, deployment/CI/observability, dependency and secrets hygiene.
7. **Maintainability & delivery process** — docs vs. reality, Conductor track history and accumulated debt, conventions, release workflow.

---

# Apex League — Senior Engineering & Product Review

## 1. Verdict

Apex League is an unusually disciplined pre-release vertical slice: the deterministic simulation core (`@apex/sim`), 26-version save migration chain, byte-identical voxel determinism gate, and spec-driven engineering rigor are far ahead of most hobby browser games. However, the project is now paying heavy compounding interest on **feedback-loop speed, browser test architecture, and a few concrete correctness/security gaps** introduced as cloud sync and the Live PvP spike bolted onto the slice. Fixing two P0 data/security defects and re-architecting the slow inner/UI test loops will pay back more than any new content wave right now.

- **DX & feedback loops — C+ (Needs focus):** Single-command client boot (`bun run dev`) is great, but the inner test loop (~55 s locally due to 135 voxel fuzz files), double typechecking in `verify`, missing server dev scripts, and triple-CI runs on `main` create constant friction.
- **Testing architecture — B− (Strong logic layer, broken browser layer):** Pure-logic unit, golden, balance, and determinism tests are exemplary. By contrast, the browser UI regression suite shells out synchronously to `@playwright/cli` and plays 16 unseeded cup cycles per viewport (25–50 min/cell in CI).
- **Game & product quality — B (Cohesive fantasy, thin raising bite):** The sports-broadcast-meets-cozy-ranch tone, death-free graduation loop, and 21-species roster are strong, but Ring Craft strictly dominates Power Lifting, good care yields only `+1 ATK`, and an unfinished hardcoded-dummy Live PvP spike is exposed in production builds.
- **Architecture & code health — B+ (Clean boundaries, emerging cap friction):** Sim/client/server separation and pure state/view-model seams are strong. The 12 KB raw-byte module cap has begun causing micro-fragmentation near the cliff while CSS/scripts remain uncapped, and `@apex/voxel` runs synchronously in the browser despite committed GLBs.
- **Correctness, performance & reliability — B− (Real cloud/recovery edges + main-thread hitching):** Local offline play is resilient, but cloud boot sync can overwrite corrupt saves before recovery download and clobber manual imports; synchronous main-thread `voxelize()` freezes frames on arena cast.
- **Backend, security & operations — C+ (Clean foundation, concrete auth/DoS gaps):** Argon2id hashing, strict single-origin CORS, and `:memory:` route tests are well done, but `PUT /trainers/:id` allows unauthenticated renames, `/live` lacks Origin checks and has async room races, SQLite misses WAL/FK pragmas, and no backups exist.
- **Maintainability & delivery process — B− (High rigor, growing doc/repo drag):** Conductor tracks produced high quality, but 112 archived tracks left a 1,116-line `tech-stack.md`, 398 committed PNGs, and multiple stale claims across `README.md` and `workflow.md`.

---

## 2. Top Findings (Ranked P0 / P1 / P2)

### 1. [P0] Unauthenticated trainer rename & Live WebSocket security/concurrency bugs
- **Criterion:** Backend, security & operations
- **Finding:** Any caller with a public `trainerId` can overwrite a passphrase-protected trainer's display name without authenticating. Meanwhile, `/live` skips WebSocket `Origin` validation, has async TOCTOU races in room creation/joining, and SQLite runs without `foreign_keys` or `WAL`.
- **Evidence (verified):**
  - [identity/routes.ts:58-106](../../apps/server/src/identity/routes.ts#L58-L106) only requires `currentPassphrase` when `hasPassphrase && trainer.hasPassphrase` (line 85), leaving name-only `PUT /trainers/:id` unauthenticated even though `trainerId` is publicly broadcast by [leaderboard/store.ts:103](../../apps/server/src/leaderboard/store.ts#L103) and [ghost/routes.ts:116](../../apps/server/src/ghost/routes.ts#L116).
  - [live/route.ts:315-322](../../apps/server/src/live/route.ts#L315-L322) never checks request `Origin` on upgrade (browsers do not enforce HTTP CORS on WebSockets).
  - [live/room.ts:140-168](../../apps/server/src/live/room.ts#L140-L168) checks `rooms.has(code)` / `room.seats.length >= 2` *before* `await identity(claim)` (Argon2id) and mutates *after* without re-checking — concurrent `create` overwrites an active room and concurrent `join` can seat 3+ trainers.
  - [db.ts:37-55](../../apps/server/src/db.ts#L37-L55) sets no SQLite PRAGMAs (`foreign_keys` defaults to `OFF`, disabling Drizzle's `onDelete: "cascade"`).
- **Impact:** Anyone scraping `/leaderboard/*` or `/ghosts` can vandalize trainer names; cross-site WebSocket abuse or concurrent joins corrupt server memory/rooms; FK cascades are silently unenforced.
- **Recommendation:** Require `currentPassphrase` for *any* `PUT /trainers/:id` mutation when `trainer.hasPassphrase` is true; validate `Origin` on `/live` upgrade and re-check room/seat invariants after `await identity(claim)` (plus cap max open rooms); set `PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;` in `openDatabase`.
- **Effort:** S

### 2. [P0] Cloud sync breaks corrupt-save recovery and silently reverts manual save imports
- **Criterion:** Correctness, performance & reliability
- **Finding:** On a corrupt local save, cloud boot sync runs anyway and can overwrite the broken `localStorage` payload before the player can download it. Similarly, importing a save file bypasses cloud sync and gets overwritten on reload by a newer-timestamp cloud save.
- **Evidence (verified):**
  - [main.ts:99-125](../../apps/client/src/main.ts#L99-L125) opens the recovery modal intending to preserve raw broken bytes, yet [main.ts:321-334](../../apps/client/src/main.ts#L321-L334) unconditionally invokes `cloud?.sync.start()`. Because `loadSave(storage)` returns `null` for corrupt JSON, [cloud/sync.ts:122-135](../../apps/client/src/cloud/sync.ts#L122-L135) adopts the cloud save and persists over `apex.save`.
  - [main.ts:203-209](../../apps/client/src/main.ts#L203-L209) writes imported saves directly to `storage` with the file's historical `data.savedAt` and reloads; on boot `reconcile()` sees `local.savedAt < record.savedAt` and reverts to the cloud copy.
  - [cloud/sync.ts:105-109](../../apps/client/src/cloud/sync.ts#L105-L109) maps all non-`offline`/non-`unauthorized` errors (e.g., 413 `payload_too_large` or 500) to `{ kind: "ahead" }`.
- **Impact:** Violates the release checklist's corrupt-boot contract, makes save import silently appear broken for signed-in users, and misreports server errors as sync conflicts.
- **Recommendation:** Guard `cloud?.sync.start()` behind `if (!corruptBoot)`; stamp imported saves with `Date.now()` and route through `cloud?.adapter ?? storage`; add a distinct `"error"`/`"rejected"` variant to `CloudStatus`.
- **Effort:** S

### 3. [P1] UI regression harness runs 25–50 min/cell via synchronous CLI shell-outs and unseeded play
- **Criterion:** Testing architecture (and DX)
- **Finding:** The browser regression suite is a ~3,355-line custom runner that spawns `@playwright/cli` via `Bun.spawnSync` (`CELL_CONCURRENCY = 1`), writes 40+ JS snippet files to disk, and plays up to 16 full weekly cup cycles by hand to test mature-ranch layout.
- **Evidence (verified):**
  - [scripts/ui-regression/run.ts:89-102](../../scripts/ui-regression/run.ts#L89-L102) (1,884 LOC) and [scripts/ui-regression/ranch.ts](../../scripts/ui-regression/ranch.ts) (1,471 LOC) drive Chromium through `Bun.spawnSync` despite `playwright: ^1.64.1` already being a devDependency in [packages/voxel/package.json:12](../../packages/voxel/package.json#L12).
  - [scripts/ui-regression/README.md:66-72,208-213](../../scripts/ui-regression/README.md#L66-L72) and [ci.yml:251-253](../../.github/workflows/ci.yml#L251-L253) record 47.9 min locally (15 cells) and **1,489–3,007 s (25–50 min) per mature viewport** in CI, with `MAX_CUP_CYCLES = 16` explicitly described as "a coin flip".
  - [ci.yml:224-236,320-330](../../.github/workflows/ci.yml#L224-L236) reinstalls `@playwright/cli`, downloads Chromium + OS deps, and rebuilds `@apex/client` from scratch on every shard (4 PR shards / 3 mature shards).
- **Impact:** Slow, flaky browser verification discourages contributors from running UI checks locally (even 3-cell smoke is ~2.5 min) and burns >2 hours of CI runner time per `main` push.
- **Recommendation:** Port the harness to Playwright's in-process Node/Bun API with parallel browser contexts; seed `mature-ranch` via deterministic v26 save JSON injected into `localStorage` (retaining 1 short E2E progression smoke test); build `@apex/client` once and cache Playwright browsers in CI.
- **Effort:** M

### 4. [P1] Slow 55 s local unit-test loop, missing dev scripts, double typecheck, and unchecked `scripts/`
- **Criterion:** DX & feedback loops
- **Finding:** Every local `bun test` / `bun run verify` pays ~55 seconds running 135 partitioned voxel fuzz files and typechecks workspaces twice, while `scripts/` is excluded from `bun run check`, `apps/server` has no `dev` script, and pushes to `main` run `verify` three times across separate workflows.
- **Evidence (verified):**
  - `packages/voxel/src/fuzz/` contains 135 boilerplate files (e.g., [boundary.axolotl.00-09.test.ts:11-13](../../packages/voxel/src/fuzz/boundary.axolotl.00-09.test.ts#L11-L13)) that run inside `bun test` and `bun run test:phase`, driving the 53–58 s floor noted in [workflow.md:244](../../conductor/workflow.md#L244).
  - [package.json:9-25](../../package.json#L9-L25) runs `bun run check && bun test --check` in `verify` (double typecheck), has no `test:fast`, `lint`, `format`, `dev:server`, or `dev:full`; [apps/server/package.json:6-8](../../apps/server/package.json#L6-L8) exposes only `check`, forcing devs to paste a 4-var command from [workflow.md:258-260](../../conductor/workflow.md#L258-L260).
  - [apps/client/tsconfig.json:5](../../apps/client/tsconfig.json#L5) includes `"types": ["bun", "vite/client"]` (allowing Bun globals to compile in browser source), and no `tsconfig.json` covers `scripts/`.
  - [ci.yml:125](../../.github/workflows/ci.yml#L125), [deploy.yml:128](../../.github/workflows/deploy.yml#L128), and [server-image.yml:70](../../.github/workflows/server-image.yml#L70) all re-run `bun run verify` independently on `push: main`, and `deploy.yml`/`server-image.yml` trigger on each other's changes.
- **Impact:** Sluggish edit-test-verify inner loop; high friction for full-stack local dev; browser code can silently compile with Bun-only globals while `scripts/` silently skips `bun run check`.
- **Recommendation:** Add `test:fast` (sim/server/client, excluding `packages/voxel/src/fuzz`), `dev:server`, `dev:full`, `lint`, and `format` root scripts; drop redundant `--check` from `verify`'s `bun test` (or vice versa); add `scripts/tsconfig.json` and separate test-only Bun types from client app `src/`; scope `deploy.yml` and `server-image.yml` path filters to their real inputs.
- **Effort:** M

### 5. [P1] Raising choices undercut "Raising is the game" — dominated training, thin care payoff, and exposed PvP stub
- **Criterion:** Game & product quality
- **Finding:** One of the four training programs is strictly dominated, `DEF` has no primary training program, top-tier daily care barely moves combat stats, and a hardcoded-dummy Live PvP spike is visible in production builds.
- **Evidence (verified):**
  - [training.ts:33-62](../../packages/sim/src/training.ts#L33-L62) & [settlement.ts:187-188,241,248](../../packages/sim/src/settlement.ts#L187-L188): **Ring Craft** (`primary: "atk"`, `trickle: "def"`, cost 10 energy, `+5 mood`, `+2 bond`) strictly dominates **Power Lifting** (`primary: "atk"`, `trickle: "def"`, cost 10 energy, zero bonus). No program trains `def` as primary, contradicting [branches.ts:30](../../packages/sim/src/branches.ts#L30) (`"Defense favors endurance and ring work"`).
  - [form.ts:47-53](../../packages/sim/src/form.ts#L47-L53): Peak care (`Sharp`, score ≥ 65) adds only `+1 ATK` over baseline (`Steady`, score 40) — ~5–8% of champion ATK — with zero effect on HP/DEF/SPD.
  - [main.ts:233-239](../../apps/client/src/main.ts#L233-L239), [live/invite.ts:47-69,146-149](../../apps/client/src/live/invite.ts#L47-L69), and [live/route.ts:66-82](../../apps/server/src/live/route.ts#L66-L82): Because `deploy.yml:137` injects `VITE_API_ORIGIN` on `main`, the Live chip ships live in production despite [tech-stack.md:521](../../conductor/tech-stack.md#L521) calling it "dev-only" — and every match ignores both players' raised pets to fight hardcoded `fire_drake` vs `water_axolotl` dummies (`hp: 80, atk: 10`, Fire moves on both sides) with no server tick timer ([live/loop.ts:118-120](../../apps/server/src/live/loop.ts#L118-L120)).
- **Impact:** Players quickly discover Power Lifting is a trap and DEF cannot be focused; diligent daily care feels underwhelming in cups; clicking Live in production breaks the core fantasy with dummy pets.
- **Recommendation:** Give Ring Craft `def` primary (fixing both the dominance bug and the `branches.ts` contract) or differentiate Power Lifting's stat/energy profile; gate `createLiveInvite` behind an explicit `VITE_ENABLE_LIVE_PVP` flag until real roster casting and a server tick loop land; consider giving `Sharp` form a slightly more felt edge (e.g., `+2 ATK` or small poise/cooldown edge within balance bands).
- **Effort:** S–M

### 6. [P1] Runtime synchronous voxelization freezes the main thread and contradicts committed-GLB docs
- **Criterion:** Correctness, performance & reliability (and Architecture)
- **Finding:** Despite committing 63 GLBs (~11.6 MB) in `artifacts/` and documenting that creatures are "not generated at runtime", the client bundles `@apex/voxel` and runs `voxelize()` + `meshGrid()` synchronously on the main thread at ranch boot and before every battle.
- **Evidence (verified):**
  - [creature.ts:24-29](../../apps/client/src/creature.ts#L24-L29), [roster.ts:49-54](../../apps/client/src/roster.ts#L49-L54), [prop.ts:6](../../apps/client/src/prop.ts#L6), and [ranch/mount.ts:1](../../apps/client/src/ranch/mount.ts#L1) execute `voxelize()` + `meshGrid()` synchronously in the browser.
  - [tech-stack.md:34](../../conductor/tech-stack.md#L34) measures median `voxelize()` at 137 ms on desktop (so two arena fighters block the UI thread ~275–400 ms on desktop, inferred ~600–1200 ms on mobile), while [tech-stack.md:586-587](../../conductor/tech-stack.md#L586-L587) claims GLBs are not generated at runtime.
- **Impact:** Noticeable UI hitches on battle entry, ranch swaps, and mobile boot; larger client JS bundle.
- **Recommendation:** Offload `voxelize()` + `meshGrid()` to a dedicated Web Worker with an in-memory geometry cache keyed by `(archetypeId, seed, stage)` (keeping seed variation for breeding previews), and update `tech-stack.md` to reflect that `artifacts/*.glb` are CI determinism baselines rather than runtime assets.
- **Effort:** M

### 7. [P2] Unpaginated `GET /ghosts` (up to ~25 MiB), unvalidated ghost/score trust, and no rate limiting
- **Criterion:** Backend, security & operations
- **Finding:** `GET /ghosts` returns up to 100 full ghost bundles (256 KiB each) in one unpaginated JSON payload, routes duplicate hand-rolled body parsing, ghost stats/leaderboard scores are client-trusted without sim validation, and Argon2id routes have no rate limit.
- **Evidence (verified):**
  - [ghost/routes.ts:113-121](../../apps/server/src/ghost/routes.ts#L113-L121) & [ghost/caps.ts:22,36-45](../../apps/server/src/ghost/caps.ts#L22): returns 100 `JSON.parse`'d bundles at once (worst case ~25 MiB) and only checks `isRecord(value.stats)` rather than legal species stat/move bounds.
  - [leaderboard/routes.ts:56-60](../../apps/server/src/leaderboard/routes.ts#L56-L60) & [leaderboard/categories.ts:35-40](../../apps/server/src/leaderboard/categories.ts#L35-L40): accepts any self-reported integer up to `10_000`–`1_000_000`.
  - All four route files (`identity`, `saves`, `leaderboard`, `ghost`) copy-paste `isRecord`/`field`/`refuse` instead of shared middleware or Elysia's TypeBox `t.Object`.
- **Impact:** Bandwidth/memory spike on `/ghosts` once populated; trivial CPU DoS by flooding Argon2 endpoints; easily spoofed boards/ghosts once public.
- **Recommendation:** Serve compact metadata rows on `GET /ghosts` (fetch full bundle on demand via `GET /trainers/:id/ghost`); extract shared auth/body helpers; add basic per-IP rate limiting on Argon2 routes (or at Coolify's proxy); validate ghost side stats/kits against `@apex/sim` (already an `@apex/server` dependency).
- **Effort:** M

### 8. [P2] Rigid 12 KB raw-byte module cap creates cliff friction while leaving CSS and scripts uncapped
- **Criterion:** Architecture & code health (and DX)
- **Finding:** Enforcing an exact 12,288-byte limit (including comments/whitespace) on every TS file in `apps/client` and `packages/sim` leaves ~15 core files within 10–250 bytes of failing, while giant CSS and harness files escape governance completely.
- **Evidence (verified):**
  - [apps/client/src/module-size.test.ts:24](../../apps/client/src/module-size.test.ts#L24) & [packages/sim/src/module-size.test.ts:28](../../packages/sim/src/module-size.test.ts#L28) enforce 12,288 B. Files at the cliff include `main.ts` (12,280 B), `stable.ts` (12,279 B), `cloud/sync.ts` (12,272 B), `advance.ts` (12,261 B), `controller-profile.ts` (12,260 B), `hud-screen.ts` (12,240 B), and `contact.ts` (12,234 B).
  - Uncapped files: `apps/client/src/ranch.css` (47.6 KB), `kit.css` (27.0 KB), `cup.css` (25.8 KB), and `scripts/ui-regression/run.ts` (1,884 LOC).
- **Impact:** Routine 3-line fixes or helpful comments fail `bun test`, incentivizing comment deletion and hyper-fragmentation (265 source files in `apps/client`).
- **Recommendation:** Raise the hard ceiling to ~16 KB (or count non-comment lines) so healthy modules have headroom without re-bloating, and break up `ranch.css` and `scripts/ui-regression/` along screen boundaries.
- **Effort:** S

### 9. [P2] Documentation drift, 1,116-line `tech-stack.md`, and 398 tracked verification PNGs
- **Criterion:** Maintainability & delivery process
- **Finding:** Top-level docs disagree with code on Bun version, save version, species count, and deploy state; `tech-stack.md` has grown into a 60 KB append-only log; and 398 verification screenshots remain tracked in git alongside 44 stray root PNGs.
- **Evidence (verified):**
  - [README.md:97](../../README.md#L97) lists `Bun 1.3+` (whereas [tech-stack.md:11-20](../../conductor/tech-stack.md#L11-L20) warns Bun `1.4.2` silently skipped `bun check` with exit 0 — requiring `1.4.3+` / pinned `1.4.4`); [README.md:151-152](../../README.md#L151-L152) says client deploy "has never run" (vs live in [workflow.md:466-468](../../conductor/workflow.md#L466-L468)); [README.md:266](../../README.md#L266) says save `v25` (vs `SAVE_VERSION = 26` in [schema.ts:5](../../packages/sim/src/save/schema.ts#L5)); [README.md:313](../../README.md#L313) says 15 species (codebase ships 21). [workflow.md:139,215](../../conductor/workflow.md#L139) cites "14-seed sample" (now 42) and "eighteen creature GLBs" (now 63).
  - `git ls-files '*.png'` returns **398** tracked files (matching roadmap `RM-24`); `conductor/` holds 1,404 tracked files; `conductor/tech-stack.md` is 1,116 lines.
- **Impact:** Misleads new contributors (especially the Bun 1.3 vs 1.4.4 trap), wastes agent/human context reading a 60 KB stack doc, and bloats clones.
- **Recommendation:** Complete `RM-24` (untrack verification PNGs, delete stray root PNGs); condense `tech-stack.md` into a concise current-state reference (~200 lines); add a lightweight doc-truth unit test asserting `README.md` matches `SAVE_VERSION`, `ALL_SPECIES.length`, and the CI Bun pin.
- **Effort:** S

### 10. [P2] Zero SQLite backup strategy and abrupt container shutdown
- **Criterion:** Backend, security & operations
- **Finding:** Production SQLite persistence has no automated backup and `main.ts` exits without closing the database or active WebSockets on `SIGTERM`.
- **Evidence (verified):** [workflow.md:499](../../conductor/workflow.md#L499) notes `"No automated backup exists yet, so a volume loss is unrecoverable"`; [apps/server/src/main.ts:11-25](../../apps/server/src/main.ts#L11-L25) registers no `SIGINT`/`SIGTERM` shutdown hook.
- **Impact:** A Coolify volume misconfiguration permanently loses all player cloud saves/leaderboards; ungraceful termination during writes risks SQLite corruption.
- **Recommendation:** Pair WAL mode (#1) with a `SIGTERM`/`SIGINT` handler calling `db.close()`, and configure periodic off-volume SQLite backups (e.g., Litestream or a cron `sqlite3 .backup` to object storage) before inviting external players.
- **Effort:** S

---

## 3. Strengths Worth Protecting

- **Exemplary simulation purity & determinism (`@apex/sim`):** Zero DOM/I/O, seeded RNG seams, integer-safe continuous battle physics, 26-step tested save migrations ([docs/save-schema.md](../save-schema.md)), and automated telemetry/balance gates (`bun run telemetry`, `trace`, `balance`).
- **Real accessibility & mobile engineering:** Shared modal focus-trap with `inert`/`aria-hidden` reference-counted background isolation, reduced-motion coverage across 3D/CSS/audio, and automated WCAG AA contrast assertions ([scripts/ui-regression/README.md:144-185](../../scripts/ui-regression/README.md#L144-L185)).
- **Thoughtful server testability & safety defaults:** Injectable `createApp({ db, allowedOrigin })` enables fast `:memory:` route tests with zero ports; Argon2id + decoy-hash timing protection; strict exact-match single-origin CORS (`cors.ts`, never `*`); opaque save storage so server never blocks client schema upgrades.
- **Post-deploy production smoke gate:** [deploy.yml:200-201](../../.github/workflows/deploy.yml#L200-L201) verifies the real deployed Cloudflare Pages URL for console errors and failed assets after upload.

---

## 4. Assumptions & Open Questions

- **Live PvP intent:** Was exposing the hardcoded-dummy Live PvP chip on `https://apex-league.pages.dev/` intentional as an internal test surface, or an accidental side effect of keying off `VITE_API_ORIGIN`?
- **Passphrase storage model:** Storing plaintext trainer passphrases in `localStorage` ([credentials.ts:48-58](../../apps/client/src/cloud/credentials.ts#L48-L58)) is a reasonable pre-release simplicity choice given zero PII and no accounts, assuming strict XSS discipline (no `innerHTML` with untrusted trainer/creature names — worth double-checking on boards/ghosts).
- **CI runner budget:** Inferred that GitHub Actions free/hobby minutes matter; if self-hosted runners are used, the 2+ hr mature-tier cost is less painful financially, though still a major feedback-loop drag.
- **Runtime voxelization intent:** Confirm whether live seed-jitter previews (breeding/nursery) require runtime generation in the browser — if yes, Web Worker + cache is the right path rather than switching to GLB loading.

---

## 5. Three Suggested Next Tracks / Quick Wins

1. **Quick Win — Security, Save Safety & Prod Hygiene (Effort: S, ~1–2 days):** Fix `PUT /trainers/:id` auth, `/live` Origin + room-race guards, SQLite `WAL` + `foreign_keys` + `SIGTERM`, guard `corruptBoot` and save-import against cloud clobbering, hide the Live PvP spike behind `VITE_ENABLE_LIVE_PVP`, and fix Ring Craft vs Power Lifting (`def` primary).
2. **High-Leverage DX Track — Fast Inner Loop & In-Process Playwright Harness (Effort: M):** Split `test:fast` from voxel fuzz, add `dev:server`/`dev:full`/`lint`/`format` scripts, fix `tsconfig` boundaries (`scripts/` + client Bun types), deduplicate CI `verify` across workflows, and migrate `scripts/ui-regression/` to in-process `playwright` with seeded v26 mature-ranch fixtures (cutting UI regression from ~48 min to a few minutes).
3. **Polish & Performance Track — Workerized Voxel Mesh Cache + Repo/Doc Truth Pass (Effort: S–M):** Move runtime `voxelize()`/`meshGrid()` into a Web Worker with an LRU geometry cache, execute `RM-24` (untrack 398 PNGs), condense `tech-stack.md`, and pin `README.md` constants via a unit test.

---

## Roadmap Disposition (Conductor)

The critique was folded into the forward-looking roadmap in [conductor/roadmap.md](../../conductor/roadmap.md) as follows. All items retain `origin: user`; no track has been promoted yet.

| Critique item | Roadmap item | Bucket / priority | Consolidation decision |
| --- | --- | --- | --- |
| #1 Server auth, `/live` Origin/races, SQLite pragmas + #10 backups & graceful shutdown | **RM-25** — Harden server auth, Live PvP concurrency, SQLite pragmas, backups, and graceful shutdown | Now / high | One server-hardening track: DB durability/backup and server security share the same service boundary. |
| #2 Cloud save recovery/import | **RM-26** — Protect cloud save boot and import flows from corrupt-save overwrite and clobbering | Now / high | Standalone client/cloud-sync bug fix; release blocker. |
| #5 Raising product fixes + expose Live stub | **RM-27** — Fix training dominance, strengthen care payoff, and gate the production Live PvP stub | Now / high | Product correctness quick win; pairs with RM-25's `/live` hardening. |
| #3 Browser test harness + #4 DX inner loop | **RM-28** — Speed up local and CI feedback loops with a fast test lane and in-process Playwright UI tests | Now / high | Combined as one feedback-loop track (the reviewer's suggested DX track). |
| #6 Runtime synchronous voxelization | **RM-29** — Move runtime voxelization and meshing to a Web Worker with geometry caching | Next / high | Performance/architecture follow-up. |
| #7 Ghost/leaderboard API hardening | **RM-30** — Harden ghost and leaderboard APIs: pagination, shared validation, rate limits, and sim-checked trust | Next / medium (depends on RM-25) | Reuses server hardening/auth and rate-limit plumbing from RM-25. |
| #8 12 KB module cap friction | **RM-31** — Rework the 12 KB module-size cap and split oversized CSS and harness modules | Next / medium (depends on RM-28) | Splitting the UI harness follows the RM-28 rewrite. |
| #9 Docs drift / tech-stack / PNGs (and pre-existing RM-24) | **RM-24** (refined) — Clean repo and documentation truth: untrack verification screenshots, condense tech-stack.md, and test README constants | Next / medium | Widened the existing RM-24 idea to cover all repo/documentation truth work. |
| Existing user ideas (RM-2, RM-9, RM-21, RM-3) | Unchanged | Later / existing priorities | Content expansion and low-yield polish stay parked behind the feedback-loop and release-hardening work. |
