# Technology Stack — Apex League

Current-state reference for the runtime, architecture, contracts, and gates.
Edit it in place when a system or module boundary changes; git history holds
earlier revisions.

## Runtime & Tooling

- **Runtime / package manager:** Bun **1.4.4**, pinned in every GitHub workflow
  (`ci.yml`, `deploy.yml`, `nightly.yml`, `server-image.yml`) and the server
  Dockerfile. All scripts run through `bun`.
- **Language:** TypeScript, strict mode, single language across client, server,
  and tooling.
- **Type checking:** `bun run check` (`bun check --no-script`, one strict root
  pass across workspaces, tests, and scripts). Requires Bun 1.4.3+.
- **Lint + format:** Biome (`biome check` / `biome check --write`).
- **Tests:** `bun test` (`bun:test`), seeded and fast; `bun run test:fast` is the
  inner-loop lane (excludes voxel fuzz and slow gate suites).
- **Client build:** Vite (driven by Bun). **3D:** Three.js.
- **Server:** ElysiaJS on Bun; SQLite via `bun:sqlite` + Drizzle ORM.
- **Visual verification:** Playwright — the repo library for the UI regression
  harness, `@playwright/cli` for interactive passes and the deploy smoke.

## Monorepo Layout & Commands

```
apps/
  client/   @apex/client — Vite + Three.js browser app (ranch, arena, HUD, dev pages)
  server/   @apex/server — ElysiaJS API (identity, save sync, boards, ghosts, /live)
packages/
  sim/      @apex/sim    — headless deterministic simulation core
  voxel/    @apex/voxel  — deterministic creature/prop generator and GLB exporter
scripts/    dev launchers, deploy contract tests, UI regression harness, smoke, backup
artifacts/  committed seed-42 GLBs + manifests and prop digest (determinism baselines only)
docs/       save schema, SQLite backup runbook, local cleanup guide, reviews, curated mockups
conductor/  product definition, this reference, workflow, roadmap, tracks
.github/    CI, nightly sweep, Pages deploy, server image publish
```

| Command | Purpose |
|---|---|
| `bun run dev` | Vite dev server (`http://localhost:5173`) |
| `bun run dev:server` | API alone with managed scratch SQLite (`:3457`) |
| `bun run dev:full` | Client and API together |
| `bun run build` | Production client build (`apps/client/dist`) |
| `bun run check` | Strict root typecheck |
| `bun run lint` / `format` | Biome check / check + write |
| `bun test` / `test:fast` / `test:fuzz` | Full suite / inner loop / voxel fuzz slice |
| `bun run test:ui[:smoke\|pr\|mature]` | UI regression harness tiers |
| `bun run gate:determinism` | Regenerate artifacts and require byte-identical hashes |
| `bun run telemetry` / `trace` / `balance` | Battle pacing gate / single-fight trace / balance report |
| `bun run backup:db -- --out <file>` | Consistent SQLite snapshot |
| `bun run verify` | `check` + full parallel tests + Biome + determinism gate |
| `bun run deploy` | `wrangler pages deploy` (CI uses the same script) |

## Simulation (`@apex/sim`)

- Pure, DOM-free, seeded TypeScript. No I/O, no renderer imports, no
  `Math.random`; identical inputs always produce identical outputs.
- **Loop:** day phase with a fixed AP budget (feed, rest, treat, play, assign
  training) and night settlement; weekly optional 8-bracket cups with
  spectator verdicts for rival matches; ladder from Bronze through Silver and
  Gold to Legend with promotion gatekeepers and authored bosses.
- **Creatures:** 30 species (5 per element) — 3 starters, 6 ladder-reward lines
  (Silver pays Storm Hound and Whistlefern, Gold Zephyr Falcon and Coral Claw,
  Legend Basalt Tortoise and Moor Cinder), 15 cross-element breeding-discovery
  lines, and 6 same-element mastery lines (Cinder Phoenix, Reef Serpent, Zephyr
  Lynx, Bloom Stag, Thunder Wisp, Basalt Rhino). 21 recipes total (15
  cross-element unchanged and taking precedence, 6 pure same-element mastery
  lookups with no random drift draw), 60 specials, and 60/60 unique branch
  signatures as of 2026-12-27 `20261227-roster-wave-6`. Six elements; baby →
  juvenile → champion evolution with two champion forms per species earned from
  training; four training programs (power, endurance, sprint, ring) paying a
  primary and a third-night trickle stat up to the cap.
- **Battles:** headless continuous battle core with type chart, kits and
  loadouts, doctrine/tactic policy, move cooldowns, projectile/position
  resolution, event log, and deterministic endings. `SIM_VERSION` pins
  replay/ghost compatibility; telemetry bounds and per-seed traces gate
  balance without network or timers. As of 2026-12-30
  (`20261230-battle-readability-telemetry`), `resolveContinuous` also records
  a companion `WeakMap<BattleResult, FightTelemetry>` sidecar
  (`battle/continuous/telemetry.ts`: 5-field `Int16Array` poise/stamina/break
  frames plus chronological `TelemetryHit` records for effectiveness tier,
  `rearCounter`, `poiseBreak`, and move label) without altering the 9-field
  `FightStream`, `BattleResult` serialization, or replay hashes.
- **Meta:** unlimited stable with exactly one active ranch partner (frozen
  while stabled, swap free/instant/lossless, no release path); graduation
  archives careers to the Hall of Fame; breeding inherits stats, traits,
  parentage, and seeded affinity drift; per-tier league rewards queue eggs in
  the nursery; prestige perks and evolution knowledge carry across careers.

## Save Contract

- `packages/sim/src/save/schema.ts` defines `SaveData`
  (`{ version, state, savedAt, session }`) and `SAVE_VERSION = 27`.
- The save is one JSON string under localStorage key `apex.save`; the sim owns
  the schema and the client reads/writes it through the `SaveAdapter` seam.
- `migrate(raw)` walks the ascending chain through per-version step modules
  (`packages/sim/src/save/migrations/v0.ts` … `v26.ts`); never edit a shipped
  step — old saves must migrate identically forever.
- `validateStateShape` plus `validators/` validate every field; corrupt or
  newer saves are rejected (`loadGame` returns null, import refuses with a
  reason) and never rewrite stored bytes. A corrupt `session` is dropped while
  the state survives.
- `docs/save-schema.md` is the field-by-field, migration-by-migration
  reference. Any persisted-shape change bumps the version, adds a migration,
  and updates that document in the same phase.

## Client Architecture

- **Build & UI:** Vite + Three.js, with a DOM/HTML overlay styled in plain CSS
  and driven by typed state bindings — no UI framework. All player-facing
  surfaces share the **Espresso Trailkeeper** system: one token source
  (`apps/client/src/ui/tokens.css`), shared primitives (`ui/kit.ts` +
  `ui/kit.css`), and locally bundled Gloock/Karla fonts (no remote requests).
  Mobile-first breakpoint tiers and safe-area tokens live in `ui/kit.css`.
- **Single-sourced contracts:** element hues and glyphs live in
  `apps/client/src/element.ts`; tier labels in `tier-name.ts`.
- **State & scene:** `store.ts` holds the typed game state; pure, DOM-free
  machines in `scene-logic/` (`evolution`, `feed`, `framing`, `gait`, `math`,
  `pet`, `play`, `rest`, `stage`, `treat`, `walk`, `wander`, `wind`) sit behind
  the `scene-logic.ts` barrel; `ranch/` is the Three.js adapter (mount, mood,
  poses, effects, idle, frame, api, motion composition root).
- **Atmosphere:** `atmosphere/` owns the seeded ranch sky, multi-scale moss
  ground with grounding blob, instanced grass (3,200 tufts), pollen motes, and
  the shared clock. Reduced motion freezes it bit-identically; ranch layers
  hide at one shared blend threshold in the arena.
- **Arena:** `arena.ts` keeps the `buildArena` facade over `arena/` modules
  (params, pulse, floor, paint, bowl, shell, crowd, haze, grade). Structural
  budgets are pinned (25 renderables, 6 instanced draws, 320 crowd capsules);
  the arena grade fails closed to the plain renderer.
- **FX:** `fx/` builds procedural GLSL shots, trails, bursts, rings, charge
  orbs, floor decals, and flash over shared `EffectLoop`/`HitStop` clocks and a
  ref-counted material cache (`BURST_MAX = 8`, `DECAL_MAX = 6`). As of
  2026-12-30 (`20261230-dense-battle-hitstop-camera`), `dense-runner.ts` gates
  the 50 Hz playhead on `isHitStopActive()`, `HitStop.triggerWindow` provides
  bounded non-stacking dense tiers (`HEAVY_HIT_STOP_MS = 45`,
  `KO_HIT_STOP_MS = 120`, keeping default `HIT_STOP_MS = 90` for scripted
  callers), and `dense-playback.ts` passes attacker element from `FightCasting`
  (`battleUI.ts` `castFighter`) to melee impact bursts with safe neutral
  fallback. As of 2026-12-30 (`20261230-battle-readability-telemetry`),
  `battle-telemetry-parts.ts`, `battle-telemetry.ts`, and
  `battle-telemetry.css` add clamped 3D-to-2D projection (via optional
  `scene.projectWorld` with plate-anchor fallback), a capped
  `pointer-events: none` floating damage/effectiveness/counter/break popup pool
  (`MAX_ACTIVE_POPUPS = 12`), and per-side element-tinted move cut-in banners on
  special startup; `battleHud.ts` adds poise/stamina micro-bars (with `BROKEN`
  highlight, hidden when `telemetryOf` is absent), `arena-hud-lanes.css`
  preserves a compact mobile range chip, and `battle-session.ts` wires live
  `FightTelemetry` for Spar and Cup while keeping Live PvP backward-compatible.
  `creature-fx/` injects gilded shimmer and evolution dissolve/reconstruct into
  the Lambert material seam, including the depth material for shadows.
- **Camera:** `camera/rig.ts` applies `spectator` (fresh default),
  `cinematic`, or `broadcast` framing; `scene-logic/framing.ts` owns the pure
  audience/viewport-aspect math (including containment-guarded
  `safeSpectatorKoZoom` as of 2026-12-30,
  `20261230-dense-battle-hitstop-camera`). `camera/presets.ts` holds
  `MAX_ARENA_SHAKE = 0.075` with exponential decay `ARENA_SHAKE_DECAY = 18`,
  plus scaled full-motion `spectator` shake (`SPECTATOR_SHAKE_SCALE = 0.65`)
  and subtle KO slow-zoom (`SPECTATOR_KO_ZOOM = 0.12`). Reduced motion
  disables shake, flash, and KO zoom across all arena styles and pins the
  steady framing at render time.
- **Audio (2026-12-30, `20261230-webaudio-mixer-soundscape`):** 100% procedural
  Web Audio API synthesis — zero bundled `.ogg` binaries (`public/audio/CREDITS.md`
  documents the engine and every cue/bed id). `audio/mixer.ts` (`WebAudioMixer`)
  owns one lazy gesture-unlocked `AudioContext` with `music`, `ambience`, `sfx`,
  and `duck` gain buses feeding a master `DynamicsCompressorNode` limiter,
  sample-accurate gain ramps, hidden-tab `suspend()`/`resume()`, cached seeded
  noise, and silent no-op fallback. `audio/variation.ts` supplies deterministic
  bounded pitch/gain micro-variation and voice-cap gating; `synth-elements.ts`
  synthesizes all 6 elements (`fire`, `water`, `plant`, `electric`, `earth`,
  `wind`); `synth-stingers.ts` defines the shared `D-major` Apex motif
  (`293.66 Hz`) and milestone/verdict/KO-bell stingers; `synth-sfx.ts` covers
  combat/whiff/crowd/care/UI cues; `synth-beds.ts` schedules cohesive `ranch`
  (86 BPM), `arena` (124 BPM), and `cup` (132 BPM) beds via one-shot lookahead
  timeouts with zero polling intervals. Pure event→cue tables (`cues.ts`,
  `careCues.ts`, `player.ts`, `duck.ts`, `beds.ts`) and imperative seams
  (`playCue.ts`, `musicBeds.ts` + `createMusicBeds`) keep backwards-compatible
  signatures; mute and music/SFX levels persist in v13/v16 settings; reduced
  motion selects softened calm variants and silences instant dumps.
- **Accessibility:** keyboard paths for every overlay with focus return, a
  shared polite/atomic announcer, reduced-motion support for both the in-app
  setting and `prefers-reduced-motion`, and rendered contrast checks in the UI
  harness.
- **Cloud/Live client:** `cloud/` handles identity, save sync, leaderboards,
  ghosts, pending import, and status; `live/` holds the opt-in Live PvP v2
  protocol/transport/panel/presentation layer behind `VITE_API_ORIGIN` plus
  `VITE_ENABLE_LIVE_PVP` (decoding `start` casting frames, buffering pre-start
  snapshots, mapping `no_save`/`invalid_save`/`duplicate_code` to coach copy
  with retry unlock, and achieving Spar/Cup presentation parity via pure
  `step-adapter.ts` `FightStream`-diff synthesis, a dedicated
  `.live-arena-overlay` mounting `BattleHud` (`"Live spar"` context,
  bidirectional `streamGapMm` rangefinder, verdict stamp), docked/restored
  `.hud-rail` controls, elemental `staging.applyStep` FX + optional
  `audio.playStepCue`, and a compact bottom-lane fighting bar guarded by
  `scripts/ui-regression/spar-probe.ts`).

## Voxel Pipeline (`@apex/voxel`)

- Pure deterministic TypeScript: archetype template + seeded DNA → SDF parts →
  voxel grid → per-part greedy mesh → vertex colors/AO/surface classes → GLB
  with a rigid named-node hierarchy. `GENERATOR_VERSION = 2`; no DOM, Three.js,
  or I/O in the package. Ranch prop archetypes use the same generator.
- Committed seed-42 artifacts under `artifacts/` (creature GLBs, manifests,
  `props-42.json`) are **determinism baselines only** — the runtime never loads
  them. Never hand-edit or regenerate a GLB to pass a check.
- Runtime geometry is built off-thread in `apps/client/src/voxel/`: transferable
  protocol, shared `computeGeometry`, worker entry, and a broker with an LRU
  cache (default 64, keyed by kind/asset/seed/stage/grid), in-flight
  coalescing, cancellation, latest-wins disposal of superseded groups, and a
  one-warning synchronous fallback. Worker output is byte-identical to the
  synchronous builders, which remain the parity reference.

## Server & Shared API (`@apex/server`)

- `createApp({ db, allowedOrigin, ... })` builds the HTTP surface from an
  injected database so route tests run against `:memory:` with no port or
  network.
- **Routes:** trainer identity/passphrase auth, save sync (with displaced-save
  copy), leaderboards, ghosts, `GET /health` (unauthenticated, reports
  `schemaVersion`), and the `/live` WebSocket route (protocol v2 JSON,
  two-seat room, server-authoritative cloud-save rosters via `readSave` +
  `migrate()` with `no_save`/`invalid_save` rejections, `start` frame carrying
  real fighter casting metadata before step-0 `snapshot`, injectable 20 Hz room
  ticker cleaned up on verdict/forfeit/disconnect/shutdown, 20 Hz intent / 50 Hz
  sim / 20 Hz dense snapshots, one terminal verdict; thin adapter over a
  transport-agnostic core).
- **Database:** committed SQL under `apps/server/migrations/`
  (`0001_init.sql` … `0004_ghost_preview.sql`) is the schema; a ledger runner
  applies pending files transactionally at boot. Drizzle tables mirror the SQL
  and a schema test pins the match. File-backed DB runs with foreign keys,
  5s busy timeout, and WAL; `openDatabase` throws at boot if it cannot create
  the file.
- **Contracts:** `GET /leaderboard/:category` and `GET /ghosts` page with
  `limit` (default/max 100) and `offset` (default 0), return
  `{ total, limit, offset, hasMore }`, and answer 400 `invalid_limit` /
  `invalid_offset` naming the field (`limit` first). `/ghosts` rows carry a
  compact preview (`simVersion`, `seed`, `day`, `round`, `player`), while
  `GET /trainers/:id/ghost` serves the full bundle; legacy null previews derive
  from the payload. Current-`SIM_VERSION` ghost uploads replay-verify through
  `@apex/sim` after passphrase auth (tampered → 400 `invalid_ghost`); future
  versions stay shape/size only. `POST /trainers/:id/scores` verifies claims
  against the trainer's server-held cloud save (via `readSave`, `migrate()`,
  `isValidSaveState()`, and `@apex/sim`'s `deriveLeaderboardScores`), failing
  closed with `409 no_save`/`invalid_save` and rejecting claims above the
  derived total with `400 score_mismatch` (equal or lower claims remain allowed
  for retries and renames).
- **Security & limits:** hand-written CORS compares exactly one
  `ALLOWED_ORIGIN` and echoes `Vary: Origin`; unset means no CORS headers, never
  `*`; the same exact match guards `/live` upgrades. A fixed-window per-client
  limiter keys on the first valid `X-Forwarded-For` else socket address,
  defaults `RATE_LIMIT_MAX=60` / `RATE_LIMIT_WINDOW_MS=60000`, and answers 429
  `rate_limited` with integer `Retry-After`. Invalid integer config fails boot
  naming the variable. `LIVE_MAX_ROOMS` defaults to 100 (over cap → `room_full`).
- **Environment:** `DATABASE_PATH` (image default `/data/apex.sqlite`), `PORT`
  (image default 3000), `ALLOWED_ORIGIN`, `LIVE_MAX_ROOMS`, `RATE_LIMIT_MAX`,
  `RATE_LIMIT_WINDOW_MS`; client build-time `VITE_API_ORIGIN` (GitHub variable
  `APEX_API_ORIGIN`), `VITE_ENABLE_LIVE_PVP` (GitHub variable
  `APEX_ENABLE_LIVE_PVP`, optional and public; production build maps it on
  `main` only, unset/false-like keeps Live hidden, preview builds never set it).

## Quality Gates

- `bun run verify` is the definition of done before any commit: one strict root
  typecheck, the full parallel test suite (voxel fuzz included), Biome, and the
  voxel determinism gate. Phase acceptance adds `bun run build`.
- **Module-size caps** (raw bytes, not lines; enforced by tests on every
  `bun test`; co-located `*.test.*` suites are exempt, plus the client's
  `vite-env.d.ts`; no name allowlist):
  - client non-test TS — **16 KB** (`apps/client/src/module-size.test.ts`)
  - sim non-test TS — **16 KB** (`packages/sim/src/module-size.test.ts`)
  - UI-regression harness non-test TS — **16 KB**
    (`scripts/ui-regression/module-size.test.ts`)
  - client CSS — **16 KB** (`apps/client/src/css-size.test.ts`)
  - server non-test TS — **12 KB** (`apps/server/src/module-size.test.ts`)
  - voxel non-test TS — **24 KB** (`packages/voxel/src/module-size.test.ts`)
  - The five client voxel worker modules additionally carry their own stricter
    12 KB sub-guard (`apps/client/src/voxel/module-cap.test.ts`).
- **Determinism:** generated GLBs and the prop digest manifest must hash
  byte-identically; runtime voxel output must match sync generation; sim tests
  seed all randomness. Battle pacing bounds live in the telemetry/balance
  suites.
- **Doc truth (2026-12-27, `20261227-production-truth-ops-alignment`):** `scripts/doc-truth.test.ts` pins `https://apex-api.ansyar.dev` as one exported canonical production API origin and fails on retired-origin or missing-canonical-origin drift (including case/protocol/query variants) across the five living docs plus `docs/ops/production-checks.md`; `conductor/archive/**` stays excluded so historical evidence remains immutable.
- **Visual:** user-facing changes get a desktop and phone pass plus clean
  console; the UI regression harness also checks rendered contrast and dialog
  contracts. Cloud tests use `:memory:` storage and no network.
- **Wrong-fight debugging:** `bun run trace --seed N --check` before reading
  source; `bun run telemetry` is a regression gate, not a per-fight view.
- **Non-obvious constraints:** assets are procedural (no runtime textures,
  remote fonts, or network audio); canonical element hues/glyphs stay in
  `apps/client/src/element.ts`; reduced motion is honored everywhere; save
  changes always bump, migrate, and document; no new dependency without a
  recorded stack decision.

## Deployment

- **Client — Cloudflare Pages (live):** `https://apex-league.pages.dev/`,
  published by `.github/workflows/deploy.yml` on pushes to `main` that touch
  the deploy allowlist (plus `workflow_dispatch`). `wrangler` is pinned to
  `4.152.0` and runs under Node 22 in the job; `wrangler.jsonc` is the single
  declaration of project name (`apex-league`) and output (`apps/client/dist`).
  The job runs `bun run verify`, builds, deploys, then `scripts/smoke/smoke.ts`
  drafts a starter, asserts the ranch renders, and fails on console errors,
  warnings, or failed assets. Required secrets: `CLOUDFLARE_API_TOKEN`,
  `CLOUDFLARE_ACCOUNT_ID`.
- **Client config:** production builds inject `APEX_API_ORIGIN` as
  `VITE_API_ORIGIN` and fail fast on `main` if missing; previews carry no
  origin and stay offline-only. The `main`-only production build maps the
  optional public repository variable `APEX_ENABLE_LIVE_PVP` to
  `VITE_ENABLE_LIVE_PVP` (truthy trimmed case-insensitive `1`/`true`/`yes` plus
  a non-empty origin exposes the Live chip; unset/false-like keeps it hidden),
  and preview builds never set either variable.
  `ALLOWED_ORIGIN=https://apex-league.pages.dev`.
- **Server — GHCR image on Coolify (live since 2026-10-27):**
  `apps/server/Dockerfile` builds from the repo root as a two-stage,
  non-root (uid 1000) `oven/bun:1.4.4` image with no compile stage;
  `.github/workflows/server-image.yml` runs `bun run verify`, then publishes
  `ghcr.io/mansyar/apex-league-server:<sha>` (and `latest`) on pushes to
  `main`. After those pushes succeed on `main`, a `Notify Coolify` step POSTs
  once to the existing `force=false` deploy webhook using the already-configured
  `COOLIFY_DEPLOY_WEBHOOK` and `COOLIFY_TOKEN` repository secrets via `env:`
  only; a non-2xx response or 30s timeout fails the CI job, and non-`main`
  dispatches never call the webhook. Coolify pins the SHA tag and terminates TLS
  at `https://apex-api.ansyar.dev`; the API listens on `PORT=3000`.
- **Persistence & recovery:** SQLite at `DATABASE_PATH=/data/apex.sqlite` on
  the named volume `apex-data:/data` (single writer — replicas exactly 1);
  never redeploy without the volume. `bun run backup:db -- --out <file>` takes
  an integrity-checked snapshot; retention and restore live in
  `docs/runbooks/sqlite-backup.md`. SIGINT/SIGTERM shut down once cleanly.
- **Docs sync before a track PR:** update `conductor/tech-stack.md` when a
  system boundary changes, `docs/save-schema.md` with any save shape change,
  and product/guidelines docs when roadmap status or UX rules change.
