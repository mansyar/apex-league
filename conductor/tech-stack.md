# Technology Stack — Apex League

## Runtime & Tooling
- **Runtime / package manager**: Bun. CI pins **1.4.4** in all three workflows
  (`ci.yml`, `deploy.yml`, `nightly.yml`) and local dev tracks the same stable.
  All scripts run through `bun`.
- **Language**: TypeScript, strict mode. Single language across client, server,
  and tooling.
- **Type checking**: `bun check` (script: `"check": "bun check"`). Runs in CI
  and before every commit; `tsc` reserved for emitting `.d.ts` only.
  *2026-10-26 — `bun check` needs Bun **1.4.3 or newer**, and the CI pin was
  raised from 1.4.2 to 1.4.4 for that reason. On 1.4.2 the command does not
  exist: the workspace `check` script fails to spawn, prints
  `E2BIG: /usr/bin/bash: Argument list too long`, and then **exits 0**, so
  `bun run verify` passed with the `types` layer never running. Every CI run
  before this change reported green while checking no types at all. Local dev
  moved to 1.4.4 in the same change. `scripts/deploy/workflow.test.ts` now
  pins the floor (a workflow pinned below 1.4.3 fails a required check) and
  that all three workflows agree on one version. `@types/bun` was raised to
  `^1.4.4` to match the runtime.*
- **Lint + format**: Biome (`biome check --write`). Single tool replaces
  ESLint+Prettier.
- **Tests**: `bun test` (bun:test). Pure-logic suites (battle resolution, sim
  economy, evolution gates) are DOM-free and run in CI; `bun run test:fast` is
  the fast lane (full suite minus voxel fuzz and slow gate suites) and
  `bun run verify` gates types + tests in one step — one strict root typecheck
  via `bun run check`, the full `bun test` including fuzz, Biome, and the
  determinism gate. *2026-10-10: `--parallel` adopted with the
  voxel fuzz suite partitioned into small files (58s → ~11.5s wall; full test
  leg ~14s, floor-bound by per-seed voxelize CPU — a voxelize-perf follow-up
  track is the accepted path below the original 10s target).*
- *2026-11-25: `20261125-voxelize-performance-pass` delivered a semantics-preserving
  voxelize/SDF/mesher pass. Direct claimed-voxel emission removes the second grid
  scan, scalar SDF arithmetic removes temporary vectors, smooth unions evaluate
  each child once per sample, and shared visible-face slices remove repeated
  mesher scans. On the fixed 21-archetype × 3-stage seed-42 corpus, a sample-level
  paired benchmark measured median `voxelize()` falling from 181.06 ms to 137.27 ms
  (24.19%); alternating package-gate pairs measured a 17.17% median wall reduction.
  Every voxel, mesh, committed GLB/manifest, prop digest, mesh baseline, and battle
  hash remains byte-identical. No cache or worker is used. Residual risk is timing
  variance from machine load; paired measurements retain that context and the
  shipped pipeline has no timing or debug overhead.*
- *2026-12-19: `20261219-workerized-voxel-cache` moved runtime voxelization and
  meshing off the main thread. `apps/client/src/voxel/` holds the transferable
  request/response protocol, the shared pure `computeGeometry` pipeline, the
  module Worker entry, and a main-thread broker with an LRU cache (default 64,
  keyed by kind/asset/seed/stage/grid), in-flight coalescing, cancellation, and
  a one-warning synchronous fallback when no Worker is available. Ranch,
  arena, dressing, gallery, and preview now build through the async
  `buildCreatureGroupAsync`/`buildPropGroupAsync` seam with latest-wins
  disposal of superseded groups; the synchronous builders remain as the
  fallback and parity reference. Output is byte-identical: the determinism
  gate still hashes the committed GLBs/manifests as baselines (they are not
  runtime assets), and no new dependency was added. Primary timing evidence
  (track verification/phase-4.md): synchronous creature compute medians of
  ~225–285 ms (the long task now off-thread in browsers), ~8.5 ms for a large
  prop, cache hits ~0.02 ms. This supersedes the "No cache or worker is used"
  note above for the client runtime only; the `@apex/voxel` generator itself
  is unchanged.*

## Client
- **Build/dev server**: Vite (driven by Bun) — HMR, static output.
- **3D rendering**: Three.js — ranch scene and battle arena.
- **UI layer**: DOM/HTML overlay styled with plain CSS, driven by TypeScript
  state bindings (no UI framework at MVP; revisit if HUD complexity demands
  it). All player-facing surfaces use the Espresso Trailkeeper system: one
  token source `apps/client/src/ui/tokens.css` (palette, derived surfaces,
  typography, spacing, radius, shadow), locally bundled Gloock/Karla fonts in
  `ui/fonts.css` + `apps/client/src/assets/fonts/` (`font-display: swap`, no
  remote font requests), and shared imperative primitives
  (`apps/client/src/ui/kit.ts` + `ui/kit.css`). Per-surface CSS files
  (ranch/spar/cup/starter/battle-hud/graduation/nursery/live/cloud/board)
  consume the tokens; `ui/element.ts` single-sources element glyphs + hues.
  *(2026-12-20: Espresso Trailkeeper UI overhaul landed
  (`20261220-espresso-trailkeeper-ui`) — replaces the broadcast kit across
  every screen, adds the ranch top bar and Compass Ribbon, removes superseded
  broadcast CSS and bridge aliases, and migrates the UI regression harness to
  the Espresso DOM.)*
- **Responsive layout**: mobile-first breakpoint tiers (base phone,
  ≥480, ≥768, ≥1024, ≥1200) documented in `ui/kit.css`, which also
  carries the fluid type-scale and safe-area tokens; surfaces write
  their own media queries against those widths. Overlays use
  `100dvh`/safe-area insets; arena camera framing is portrait-aware via
  `scene-logic.ts` `arenaFramingAdjust` (TDD'd projection tests).
- **Scene module layout**: ranch motion is decomposed by machine, not by
  convenience. `apps/client/src/scene-logic/` holds the pure, DOM-free
  machines (`evolution`, `feed`, `framing`, `gait`, `math`, `pet`, `play`,
  `rest`, `stage`, `treat`, `walk`, `wander`, `wind`) behind one stable
  barrel (`scene-logic.ts`); `apps/client/src/ranch/` holds the Three.js
  adapter split into `types`, `state`, `mount`, `mood`, `poses`, `effects`,
  `idle`, `frame`, `api`, and the `motion` composition root. Every module
  stays at or under **16 KB raw bytes** - `apps/client/src/module-size.test.ts`
  enforces the cap and `apps/client/src/scene-logic.test.ts` pins the barrel
  surface, so a decomposition that quietly re-bloats fails `bun test`
  (ranch_decomposition_20261018). Ranch atmosphere lives in
  `apps/client/src/atmosphere/` (`palette`, `shader-utils`, `controller`,
  `sky`, `ground`, `grass`, `pollen`): one seeded clock drives every
  shader, reduced motion freezes it bit-identically, and all ranch layers
  hide at the same blend threshold so the arena never shows them.
  *(2026-12-20: GLSL living ranch landed (`20261220-glsl-living-ranch`) —
  bold custom sky (indigo→violet/rose→ember, the `RANCH_SKY` horizon seam
  kept single-sourced with the fog), custom multi-scale moss ground with a
  tracking grounding blob, retuned warm ranch rig (creature vertex
  colors/AO and silhouette readability unchanged; `NoToneMapping` kept),
  full-density instanced grass (3,200 tufts, one draw call) framing a
  clear central clearing, and 900 drifting pollen motes. Densities are
  fixed constants on every viewport — no DPR/viewport branching; headless
  SwiftShader frame times are recorded as evidence only (no CI timing
  gate), and on real GPUs the field is two draw calls. Future perf work
  should re-measure on hardware before thinning.)*
  *(2026-12-21: GLSL elemental FX layer landed
  (`20261221-glsl-elemental-fx`) - `apps/client/src/fx/` owns the battle
  effect layers (Fresnel projectile cores + flowing trail ribbons, impact
  bursts/rings, charge orb, procedural floor decals, flash) wired through
  `createBattleEffects` over one `EffectLoop`/`HitStop`. Each layer advances
  its own `ShaderClock` from `EffectLoop` elapsed dt and freezes identically
  under hit-stop, hidden-tab pause, and reduced motion; reduced motion also
  skips new bursts, decals, and charge orbs while keeping existing visuals
  visible. Shader materials come from the ref-counted `FxMaterialCache` with
  finite `kind|mode|tint|seed|ring|blending|neutral` keys (the neutral base
  color separates fallback variants); released variants stay cached across
  sequential spawns until layer teardown (`releaseAll()`/`disposeAll()`), and
  live ring bursts reserve free seed slots to avoid material aliasing. Element
  modes/hues/tints derive from the existing
  element color contract, with a neutral fallback mode. Shot identities still
  resolve through `SHOT_LOOKS`/`MOVE_SHOT_LOOK`; caps stay `BURST_MAX=8`,
  `DECAL_MAX=6`; no new dependencies, textures, or assets, and every
  non-test module stays under 16 KB. `scripts/ui-regression/fx-evidence.ts`
  captures seeded spar FX beats, six-element + fallback coverage, and
  desktop/phone reduced-motion cells with frame-time reports under gitignored
  `.conductor/evidence/`.)*
  *(2026-12-21: GLSL broadcast arena landed
  (`20261221-glsl-arena-pass`) - `apps/client/src/arena.ts` keeps the public
  `buildArena(scene): ArenaHandle` seam (`group.name="arena"`,
  `setBlend(k)`, `update(time, reducedMotion)`, `pulse(strength)`,
  `pulseEnergy()`, idempotent `dispose()`) over nine focused modules in
  `apps/client/src/arena/`: `params` (single-source palette, rig, seating
  bands, budgets), `pulse`, `floor`, `paint`, `bowl`, `shell`, `crowd`, `haze`
  and `grade`. Static bowl/shell geometry is merged by material into lathe
  pieces; repeated truss/light-bank/scoreboard fixtures and the 320-capsule
  four-band crowd are InstancedMeshes; six flat paint layers sit below the
  existing decal base. The arena floor is a procedural Lambert material
  (`arena-floor-lambert-v1`), haze is three texture-free shader layers
  (alpha-blended haze shell plus additive light cones and motes), crowd sway/bob and glow are driven by
  shader/material uniforms from one bounded pulse state, and the grade is an
  arena-only `ShaderPass` (`arena-grade-v1`) adding subtle teal/amber
  split-tone, contrast/saturation lift, soft vignette and fine grain. Shared
  atmosphere time feeds `arena.update`; reduced motion freezes ambient time,
  zeroes pulses/flaring while keeping static haze/grade visible, hidden-tab
  resume steps with `dt=0` (no snap), and swaps stay instant. Fallback is
  fail-closed: `attachArenaGrade` returns `null` on a null/failing composer and
  `renderSceneFrame` drops a failing arena composer/grade to the plain
  renderer. The facade owns geometry/material/Points/shadow disposal exactly
  once and clears/detaches the group; no dependencies, textures, assets, timers
  or listeners were added. Structural budgets are pinned in tests: 25
  renderables (cap 48), 6 instanced draws (cap 6), crowd capacity 320 (cap
  512), every non-test module under 16 KB. `scripts/ui-regression/arena-evidence.ts`
  captures fixed 1280x800 desktop, 393x852 phone and both reduced-motion cells
  at idle/impact into gitignored `.conductor/evidence/` with
  `arena-evidence/v1` JSON.)*
  *(2026-12-22: GLSL creature evolution dissolve/reconstruct and gilded
  shimmer landed (`20261222-glsl-evolution-shimmer`) - `apps/client/src/creature-fx/`
  owns the procedural shader seam: `looks` maps only the `gilded` rarity,
  `glsl` holds texture-free GLSL chunks (local-position vertex varying,
  dissolve erosion with discard and Fresnel edge, glint/sheen shimmer,
  procedural hash/Fresnel), `clock` exposes the shared
  `CREATURE_FX_TIME_UNIFORM`/`CREATURE_FX_REDUCED_UNIFORM` fed from the
  atmosphere time in `scene/frame.ts` (frozen when reduced motion is on,
  invalid/negative time ignored, reset on frame dispose), and `material`
  injects via `onBeforeCompile` with distinct program keys
  (`creature-fx-lambert-v1-gilded`, `creature-fx-dissolve-lambert-v1`,
  `creature-fx-depth-v1`), per-rig dissolve/reconstruct uniforms, and disposal
  that restores hooks and previous `customDepthMaterial`, clears markers and
  bumps material version so cached programs refresh. The vertex hook biases
  the voxel-grid local position inward along the face normal by 0.01 so shared
  voxel faces hash to one cell; a rig-shared `MeshDepthMaterial`
  (`RGBADepthPacking`) receives the same erosion/discard so dissolved bodies
  do not cast a solid silhouette shadow. The
  gilded look keeps shimmer plus dissolve; non-gilded creatures use the
  dissolve-only seam and otherwise keep the stock Lambert program, while
  preview/gallery hosts never attach FX. `ranch/evolution-fx.ts` is the pure
  envelope (glow-driven dissolve, swap hold, 0.6s reconstruct, dt clamped
  0..0.1, reduced-motion instant swap and cancel/clear/day-straddle/failed
  handoff restoring the visible rig); `ranch/mount.ts`, `ranch/frame.ts` and
  `ranch/api.ts` mount and dispose the handles without per-frame allocations
  or scene-graph searches. The arena attaches gilded shimmer on both sides,
  keeps branch tint and hit-flash base restoration, and `disposeFighter`
  releases handles and materials on swap/clear/teardown. No new
  dependencies, textures, assets, or listeners; `creature-fx-evidence.ts`
  (15,535 B), the extracted `creature-fx-capture.ts` helper (2,699 B) and the
  rest of the UI-regression suite stay under 16 KB. `scene-sync` exposes
  `onReadyChange`, which `main.ts` maps to `#app[data-ranch-ready="true"]`
  only after the latest creature rig and async prop scatter settle, so probes
  wait for a populated clearing instead of a fixed sleep; reduced-motion
  arena-idle cells replay-then-pause to clear the instant Victory stamp.
  `scripts/ui-regression/creature-fx-evidence.ts` and
  `creature-fx-nongilded-evidence.ts` capture desktop/phone and both
  reduced-motion cells at idle/evolution beats into gitignored
  `.conductor/evidence/20261222-glsl-evolution-shimmer/` as
  `creature-fx-evidence/v1` JSON.)*
  *(2026-12-23: Fixed wide Spectator arena camera landed
  (`20261222-arena-spectator-view`) - `apps/client/src/scene-logic/framing.ts`
  adds pure `spectatorFraming(aspect)` (the establishing angle plus
  `arenaFramingAdjust` viewport-aspect compensation capped at 1.5x radius and
  +12 deg FOV) and `camera/rig.ts` applies it as `ArenaStyle = "spectator"`
  with no entry beat, director tracking, shake, or cuts, re-applying the pose
  on update/resize and cutting straight to it on style switch. Save v27 widens
  `settings.arenaCamera` to `"spectator" | "cinematic" | "broadcast"` with
  fresh default `"spectator"`; `migrations/v26.ts` is a non-destructive
  version-only step that preserves existing Cinematic/Broadcast choices and all
  other fields, and the save validator accepts all three modes. Settings renders
  the `.camera-chip` "Arena camera" row unconditionally whenever Settings opens
  (the old arena-only hiding is removed) with visible and accessible
  current/next labels cycling Spectator -> Cinematic -> Broadcast ->
  Spectator; `scene-sync` commits the mode immediately to the live arena and
  persists it. `scripts/ui-regression/spectator-evidence.ts` (with
  `spectator-evidence-model.ts`, `spectator-evidence-browser.ts`,
  `spectator-evidence-arena.ts`, and `spectator-evidence-png.ts`) captures
  desktop 1280x800 and phone 393x852 Settings screenshots, three-mode cycles,
  reload persistence, seeded Spectator/Cinematic/Broadcast bouts with rAF
  frame-time/console reports, and mid-battle Settings proof for both Spar and
  Cup bouts under gitignored
  `.conductor/evidence/20261222-arena-spectator-view/` as
  `spectator-evidence/v1` JSON.)*
- **State**: central typed game-state store; deterministic sim core separated
  from rendering so battles can run headless (future PvP/ghosts depend on this).
  *2026-10-10: battle core landed in `@apex/sim/battle` — type chart, damage,
  moves/kits/loadout, action clock, projectile resolver, tactic/temperament
  policy, endings, event log, exhibition helper (DOM-free, seeded, snapshot-
  pure); the client Spar panel consumes it without a framework.
  2026-10-10: combat prep landed — `effectiveStats` (rolled + trained),
  unlock-gated kit slicing with 2-4 loadout helpers, save v4 migration crediting
  6 trained days, spar kit gate/picker, fresh-unlock coach callout.*
  2026-10-11: cup day landed - pure `makeBracket`/`resolveCup`/`applyCupRewards`
  in `@apex/sim` (seeded from day + save, mutation-pure), `enterCup` one-sitting
  resolution in the phase machine, save v5 (`cupsWon`, `lastCupDay` with
  v4→v5 migration), full-screen client cup panel with ~1.5s pacing and a
  droopy-idle early-exit hook in the ranch scene.*
  *2026-10-11: hardening pass landed - the central typed game-state store is
  now real: `apps/client/src/store.ts` (`createGameStore`, `commit(state)` =
  persist → notify hud/spar/cup in fixed order); `main.ts` has no
  per-handler fanout. `saveGame` returns a boolean and never throws
  (save-failure surfaces as a HUD notice). Reduced-motion OS reads
  single-sourced in `apps/client/src/motion.ts` (hardened double-report).*
  *2026-10-11: live cup landed - hybrid-resolution session API in `@apex/sim`
  (`prepareCup` opens a session with the player-independent subtree
  pre-resolved byte-identically to `resolveCup`; `resolvePlayerMatch` resolves
  the player's match live from the picked kit + tactic; `completeCup`/
  `forfeitCup`/`finalizeCup` close it), the shared `playbackDriver` extracted
  from spar (timer chain, speed toggle, reduced-motion dump, slow replay -
  no DOM) now powers both Spar and the cup arena, and the client cup flow
  became DOM broadcast screens (strict-order bracket walk, coaching room,
  forfeit modal, results) with commit-at-first-fight phase bookkeeping.
  No save-schema change (v6 stays); `enterCup` remains as the headless
  one-sitting reference.*
  *2026-10-12: hardening rebased onto the live cup - all store commits flow
  through `commit()` including the cup's `onCommit`/`onFinalize`; the cup's
  double-KO advances the higher-remaining-HP slot (`doubleKoWinner`);
  `finalizeCup` maps placement → outcome at the machine boundary; the
  one-sitting cup panel's pace pill (superseded by the arena fast-forward
  control) and the `beginCup` retirement were conceded to the live-cup
  architecture (`beginCup`/`endCup` restored).*
  *2026-10-12: save-safety & QoL pass — save v7 (`CupSession | null` slot
  riding the save so refresh mid-walk never strands rewards;
  `settings.seenHints` ledger), `loadBoot` distinguishes absent vs corrupt
  saves at boot (corrupt → calm kit-notice banner above the starter screen),
  `SaveAdapter` gains `removeItem` + `clearSave` powers the confirm-gated
  "New game" reset, `renameCreature` (trim / ≤16 cap / empty → species
  default, cup-blocked), and `markHintSeen` drives the persisted onboarding
  callout chain (day-1 AP, day-5 training tier, cup-eve). The cup arena cast
  is now stage-aware (`visualSeedOf(stats, stage)`) so a juvenile fights as
  the same individual the ranch shows.*
- *2026-10-12: Bronze ladder landed — save v8 adds the `ladder` slice
  (`{points, subTier}`) with a fresh-start v7→v8 migration (no backfill;
  live cup session forwarded untouched) and load-time validation of
  points/subTier. `@apex/sim/ladder` keeps the placement model pure:
  champion +3 / runner-up +2 / semifinal +1, automatic climbs through
  Bronze III→II→I at 6/12 points, forfeits and losses earn zero — wired
  into both cup paths (`enterCup` legacy and `finalizeCup` live) and
  forwarded through `advanceDay`. The client surfaces the standing as a
  rank plate in the score bug (progress-to-next-sub-tier, aria-labeled),
  the cup entry chip, a promotion-aware results row, and a coach-ticker
  climb announcement that reuses the hint ledger for the Silver teaser.*
-   *2026-10-12: battle animation overhaul landed (track
  `battle_animation_overhaul_20261012`). Sim side: `BattleEvent` grew
  `stagger`/`knockback` kinds plus an optional `actorKey` (stable side key
  so mirror matches stage correctly); heavy/super-effective blows stagger
  (>= 35% max HP, or super-effective >= 15%, with a 3-tick re-stagger grace)
  and knock melee-range fighters apart (the range shift costs a closing
  action); policy prefers the most cinematic lethal special. The playback
  contract is enriched additively: `PLAYBACK_PHASES`
  (windup/contact/recovery per step kind), reaction kinds
  (glance/stagger/knockback/down), dodge direction, terminal `ko` flags -
  battle outcomes untouched. Client side, all pure and unit-tested:
  `anim.ts` (easing/phase/keyframe-track/pose-composition/spring
  primitives), `choreo.ts` (per-archetype `BodyProfile` body language +
  reaction library), `director.ts` (camera-director decision logic from a
  per-step-kind shot table). Battle presentation is split into four client
  modules: `move-fx.ts` holds the declarative registries - `MOVE_FX`
  (per-move launch choreography, shots, muzzle and arrival bursts;
  point-blank specials replay the launch compressed with a micro-flight so
  every special reads at every range) and `SHOT_LOOK` (per-element shot
  identity) - so new moves and elements are single-entry additions;
  `staging-seed.ts` owns `visualSeedOf` (stat+stage folded to a stable
  look seed); `staging-fx.ts` owns every transient effect (hit flash,
  projectiles, element bursts, floor decals, charge orb) behind ONE
  `EffectLoop` frame scheduler plus a `HitStop` object that is the single
  owner of hit-stop time, so the driver clock and the effect clock can
  never disagree; `staging.ts` stays the driver (creature casting,
  `runStep`, action clock). Shared spar-vs-cup screen logic lives in
  `battleUI.ts` (pure helpers + DOM factories) and GPU teardown in
  `scene-utils.ts::disposeObject3D`.
  `playbackDriver` paces the KO signature (2.5x dilation around
  the terminal blow + a stamp-settle hold). The arena camera is
  broadcast/cinematic (director intents ease between framings; bloom post
  pass, element particles, hit decals, big-hit vignette); the style is a
  saved v9 setting with live mid-battle switching, auto-pinned to broadcast
  under reduced motion.*
-   *2026-10-29: fire move identity landed (track
  `20261028-fire-move-identity`). Client side only — sim, save schema (v25),
  and dependencies untouched. Per-row `MOVE_SHOT_LOOK` override mechanism
  (`lookFor(element, moveId?)`, threaded through `spawn`/`spawnProjectile`
  signatures) with four fire geometry pieces (`fork`, `chunk`, `needle`,
  `jet`) plus `spear` (`buildSpearCore` in `fx/shot-spear.ts`): spark
  zigzag, cinder lobbed chunk, flare pierce needle, blaze gathered comet,
  2.5x grounded fire-tower wall, zero-shot body-first charge/dive, lance
  pass-through with exit burst. Attacker body transit
  (`steps/fire-transit.ts`, pace-scaled, reduced-motion dampened) carries
  flame envelopes through crossings. Dead `buildGather` removed in review.
  All modules within the 12 KB cap; 8 Move Lab GIFs + grayscale pass as
  evidence; user GIF sign-off recorded.*
-   *2026-10-28: elemental identity pass landed (track
   `20261028-elemental-identity`). Client side only — sim, save schema (v25),
   and dependencies untouched. Every catalog move now owns a bespoke
   `MOVE_FX` row (48 specials: per-element shot grammar, verb-family bodies
   for barrier/dash/eruption/cone/volley/beam, tier-scaled treatments, 0-shot
   foe-targeted guard eruptions); unauthored ids fall back to six authored
   per-element bodies. Wind decoupled onto its own `streak`/`streaks`
   geometry/trail (no shared parts with water/plant); earth's grit tint is
   the single-sourced neutral `EARTH_DUST_TINT`. Grayscale readability
   verified per element. New dev-only `movelab/` rig (dynamic `import()`
   behind `?movelab=1`, own bundle chunk) drives the staging stack directly
   for deterministic visual evidence; excluded from the production bundle.*
-   *2026-10-12: cup engine consolidated (track
  `cup_engine_consolidation_20261012`) — the legacy one-sitting path
  (`enterCup`, `resolveCup`, `runRound`, `playerSide`, `CupResult`/
  `CupRoundResult`) is deleted; the live session path
  (`prepareCup`/`resolvePlayerMatch`/`completeCup`/`forfeitCup`/
  `finalizeCup`) is the sole resolver and `resolvePairing` is
  rival-vs-rival only. Contract goldens (`cup-contracts.test.ts`) now pin
  the draw stream, seed formula, placement table and double-KO tiebreak;
  the temporary parity bridge was removed after proving byte-identical
  behavior. Net −520 LOC; save schema unchanged (no migration).*
-   *2026-10-13: legacy & breeding landed (track `legacy_breeding_20261013`)
  — the sim's first cross-generation seam, pure and unit-tested in
  `packages/sim/src/legacy.ts`: `canGraduate` with the precedence
  `no-creature > cup-phase > not-champion > too-young > eligible`
  (`GRADUATION_DAY = 60`, a direction-only hint from day 55),
  `inheritedFloor` (50% of the parent's effective stat, clamped to the
  species bounds, +1 per stat from the Established line),
  `createInheritedCreature` (never below the floor, warm-bond start at the
  Warm bloodline milestone, seed-reproducible) and the mutation-pure
  `graduate` succession; `lineagePrestige = generation + cupsWon` drives the
  milestones. Save v10 adds the `lineage` slice (`generation` +
  `hallOfFame`) with load-time validation and a v9→v10 migration. The client
  adds the graduation flow (confirm modal → ranch send-off ceremony → egg
  screen → successor hatch) plus the lineage plate, Hall of Fame panel and
  the milestone callouts — the ceremony reuses the evolution machinery and
  is reduced-motion aware. No new dependency; the determinism gate is
  untouched.*

-   *2026-10-17: UI-layer refactor landed (track
  `ui_layer_refactor_20261016`) — the client's three oversized presentation
  modules were decomposed behavior-identically behind golden tests. `hud.ts`
  (1394 lines) became `hud/` (copy.ts = the pure copy engine incl. the hint
  table via `selectHint` and the `statusLine` ticker precedence; plates.ts =
  score-bug/lineage/creature-plate builders + `ladderRead`/`apPipPlan`/
  `conditionDelta`/`statCell` view-models; dock.ts = command dock +
  `trainButtonState`/`pickerEntry`; settings.ts = pref chips + reset modal +
  `prefChipView`/`capturePrefChips`), with `hud.ts` kept as a thin
  `update()` fanout that re-exports the old import surface (main.ts and the
  mock page untouched). `spar.ts` delegates its kit-gate/loadout/stats math to
  `spar/loadout-vm.ts` and the log-toggle mapping to `spar/log.ts`. Arena
  effects split into `fx/` (loop.ts = `HitStop`+`EffectLoop`, fx-data.ts =
  constants + element burst physics + decal/trail params, fx-math.ts = flash/
  arc/pulse/sway/decal curves, shot-geometry.ts = mesh factories, flash.ts +
  decal.ts = pref-gated layers), leaving `staging-fx.ts` (442 lines) as pure
  wiring with the `BattleEffects` seam unchanged. All extracted pure modules
  are golden-tested; DOM wiring stays untested per the workflow's logic-only
  TDD rule. CSS: the kit-namespaced modal block (`kit-modal*`,
  `kit-button-danger`) moved from `ranch.css` to `ui/kit.css` (it is
  consumed by every surface), and two declaration-identical focus rules joined
  the shared `:focus-visible` group — drift-free, proven by stylesheet-rule +
  computed-style baselines. Post-track sizes: hud.ts 467, spar.ts 460,
  staging-fx.ts 447 (out-of-scope cup.ts 876 / scene-logic.ts 812 /
  ranch-motion.ts 548 unchanged).*

-   *2026-10-18: Gold & Legend ladder extension landed (track
  `gold_legend_ladder_20261017`) — the ladder is now four tiers: Bronze
  6/12, Silver 18/24, **Gold 30/36, and the Legend plateau** (no ceiling;
  `subTier` pinned at I). Promotion generalized via a `NEXT_TIER` map —
  a Promotion Cup champion ascends one tier until Legend, which never
  promotes. Save v14 adds the `legendTitles` tally (additive v13→v14
  migration; storage validation accepts all four tiers). Tier rewards:
  `TIER_AP_BONUS` stacks the champion cup bonus at `advanceDay` time
  (Gold champion +1 extra AP = +2 total, Legend +2 = +3 total), applied
  after placement in `finalizeCup` so a gate cup pays the NEW tier's
  bundle — this also surfaced and fixed a latent live-path bug where
  `finalizeCup` never passed the cup kind to `applyCupPlacement`, so
  gate-cup champions had never flipped tiers through the live flow. The
  boss registry is tier-scoped (`BossTier`, milestones repeat across
  tiers): six authored rivals — Koda (Bronze→Silver gate), Hesse (Silver
  III checkpoint), Marlow (Silver I apex), Delmar (Silver→Gold gate),
  Fenn (Gold III checkpoint), Thessa (Gold I apex + Legend gate) — all
  probe-tuned to the FR12 bands (fresh disadvantaged species 0%, ≥35% at
  cap). Client: `ladderRead` emits `tierClass` + a ★ titles segment,
  `tier-name.ts` is the one tier-name map (score bug, entry chip, bracket
  head, results rows), results AP rows are tier-stacked with a
  `★ Legend title N` row, `climbAnnouncement(prev, next)` keys the coach
  ticker on the full standing (catching the Gold I → Legend I flip), and
  the hint ledger gains gold/legend teasers + three gatekeeper scalp
  callouts; the Handbook states four-tier truth.*
-   *2026-10-18: Dynasty breeding landed (track `dynasty_breeding_20261018`) —
  no new dependencies or stack deviations. Sim additions stay pure: `traits.ts`
  (four canonical lineage traits derived from the highest trained stat),
  `breeding.ts` (pool/pair validation, the dual-parent floor
  `round(0.5*stronger + 0.1*weaker)` + trait/milestone bonuses, one seeded
  `+1..+2` mutation, `graduateWithPair`), and save v15 (additive v14→v15
  migration adds empty `traits`/`parents` to the active creature and every Hall
  record; storage validates both arrays). Client additions are DOM-only:
  `graduation/nursery-vm.ts` (pure selection/preview state) and
  `graduation/nursery.ts` (overlay built from the shared kit, no new palette);
  the seeded preview seed is handed to the sim unchanged, so previewed stats
  are the hatched stats. No per-frame work was added.*
-   *2026-10-18: Release polish landed (track `release_polish_20261018`) — no
  new dependencies. Save v16 is additive: `settings.musicVolume`/`sfxVolume`
  (0–1, default 1.0, strict validation) persist the audio mix; `save/transfer.ts`
  builds session-free exports and validates imports (malformed / future-version /
  invalid reasons, newer files refused, live save untouched on failure), and
  `readRawSave` keeps a corrupt payload downloadable until an explicit reset.
  The audio gate passes an SFX gain to the cue seam and the music beds follow
  their own level within the existing mute contract. Accessibility is shared
  rather than per-overlay: `ui/focus.ts` owns the trap (disabled controls
  skipped, escaped focus recovered, pure wrap rules tested) and
  `body.is-reduced` now carries the saved motion preference to CSS surfaces;
  cup entry/coach/results are focus-managed full screens. No per-frame work was
  added.*

-   *2026-10-18: Ranch decomposition landed (track
  `ranch_decomposition_20261018`) — the two over-cap scene files became
  per-machine modules. `scene-logic.ts` (43.1 KB) is now a barrel over 13
  pure modules (`evolution`, `feed`, `framing`, `gait`, `math`, `pet`,
  `play`, `rest`, `stage`, `treat`, `walk`, `wander`, `wind`); the
  `ranch-motion.ts` closure (39.8 KB) became `ranch/` with an explicit
  `RanchState` object (`types`, `state`, `mount`, `mood`, `poses`,
  `effects`, `idle`, `frame`, `api`, plus the 0.9 KB `motion` composition
  root). Behaviour-preserving: no save-schema, `@apex/sim`, or public-API
  change, and the determinism gate stays byte-identical. The 12 KB
  per-module cap is enforced by `module-size.test.ts` and the barrel
  surface is pinned by `scene-logic.test.ts`; the largest modules are
  `ranch/api.ts` at 9.4 KB and `scene-logic/gait.ts` at 8.3 KB.*

-   *2026-10-19: Learnable move pool landed (track `move_pool_20261018`) —
  every playable species now knows **six** moves (indices 0-1 from birth,
  index 2 at three trained days or on evolution, indices 3-5 at six trained
  days) while a fighter still fields at most four. `knownMoves`/`knownCount`
  replace `tierCount`, and `defaultLoadout` slices the first four, so a
  pre-pool save with `loadout: null` (v15 or earlier) resolves to the same ids
  it always did. Move
  knowledge is **derived, never stored**: `requiredTierDays(stage)` over
  `species.kit` is the only gate table, which is why this track needed no save
  bump (v16 belongs to the audio mix, not the pool; see
  `docs/save-schema.md`). Rival kits are deterministic, not
  authored: `rivalKit` draws four distinct moves from the six using an RNG
  derived from the existing battle/cup seed under a distinct constant, so the
  parent stream is untouched and a fixed seed still fields the same four —
  spar and cup goldens were re-baselined once for that reason (Phase 2).
  Boss kits stay hand-authored, one wider-pool row each, and are re-tuned
  against the probe bands. Client: picker, coaching room, creature detail and
  a Handbook Moves tab all render the six rows from `species.kit`; `move-fx`
  adds bespoke reads only for the heavy finishers (Pyre Lance, Root Quake,
  Maelstrom) while the steady moves inherit element `SHOT_LOOK` plus
  `DEFAULT_FX`. Catalog and gate rules are TDD-pinned; the Phase 5 matrix
  reproduces kit2/3/4 rates byte-identically and the three six-move mirrors sit
  within 4 points of the four-move baseline.*

-   *2026-10-24 — Post-cup morning-after ritual (track
  `20261024-postcup-morning-after`): after every completed cup, the first ranch
  arrival plays a short outcome-aware ceremony derived purely from the
  finalized in-memory cup session plus persisted milestone firsts — **no sim or
  save-schema change** (save stays **v25**). The classification lives in a new
  pure client module `apps/client/src/morning-after/` (`deriveMorningAfter`
  over `title` / `gatekeep` / `exit` / `withdrawn` classes and persisted-first
  amplifiers); the ceremony beats/pose/glow machine lives in
  `apps/client/src/scene-logic/morning-after.ts` with its one-per-day
  client-held ledger in `scene-logic/morning-after-ledger.ts` (minted at cup
  finalize, consumed once on arrival, cleared at night settle, **never
  persisted** — reloads skip the ritual gracefully and evolution-reveal days
  yield to it while the debrief still renders through the existing ticker).
  Ranch (`ranch/state.ts`, `ranch/api.ts`), HUD debrief gate
  (`hud/copy-morning-after.ts`), pet handling and audio care cues read the
  ceremony state; copy is single-sourced in `copy.ts`. No new dependencies;
  module caps respected; the ritual is dt-driven with zero timers.*
-   *2026-10-25 — Mobile layout pass (track `20261025-mobile-layout-pass`): the
  UI kit gains two width tiers (phone ≤767.98px with 40px touch floors,
  tablet 768–1023.98px) plus an orientation-gated landscape-short block used
  by `kit.css` and `ranch.css`; ranch panels become mutually exclusive on
  phone widths via `:has()`; dock collapse is a pure client-held session
  seam in `apps/client/src/hud/dock-collapse.ts` (collapsed by default on
  phone widths only, nothing persisted — save stays **v25**); cup, battle,
  spar and the secondary surfaces are adapted inside their existing
  stylesheets; the measurable bar is recorded as UX Principle 8 in
  product-guidelines.md. CSS-only adaptation except that one small module;
  no new dependencies; no sim or save-schema change.*

-   *2026-10-26 — Species roster expansion (track
  `20261025-species-roster-expansion`): the roster grows 6 → 9 species with
  three reward lines (Fernstag plant @ Silver, Reefclaw water @ Gold,
  Cindermoor fire @ Legend) sharing the existing six-move kit vocabulary;
  **no sim seam redesign and no save-schema change** (save stays **v25**) —
  acquisition reuses `claimedTiers` / `pendingRewards` with boot-time
  catch-up. Rival generation needed no change: `makeBracket` already draws
  from `obtainableSpecies(tier)`, so each tier's field now fields its opened
  reward pool, while Bronze keeps the three-starter pool byte-identical.
  The six authored gatekeeper kits stay hand-authored, one wider-pool row
  each, re-checked against the probe bands (`tactics.balance.test.ts`,
  `bosses.balance.test.ts`, `form.balance.test.ts`,
  `species-roster.balance.test.ts` — no assertions weakened and no pinned
  tally moved). A new `cup/gatekeeper-reach.test.ts` drives the production
  `prepareCup` → `resolvePlayerMatch` path and pins learnings lesson 13: an
  authored gatekeeper must reach its stage and be fought for real, which is
  why every refreshed pairing was also played end-to-end in the browser.*

-   *2026-11-26 — Stage-scaled animation and ranch body profiles (track
   `20261126-stage-scaled-animation-ranch-profiles`): the `choreo.ts`
   `BodyProfile` table is now the single profile source for both battle
   surfaces. `apps/client/src/stage-motion.ts` composes
   `profileFor(archetype) × stageScale(stage)` for arena **presentation
   amplitudes only** (frequencies and `bodyScaleFor` physical footprint stay
   verbatim; a missing `CastInfo.stage` is neutral `1`).
   `apps/client/src/ranch/profile.ts` derives stateless amplitude/tempo
   factors per frame from the same table, the existing stage ladder and the
   calm/reduced-motion flag, multiplying authored ceremony poses and pose
   clocks in feed/rest/treat/play/pet/evolution/morning-after — triggers,
   order, callbacks, machine `dt`, scale journeys and audio cue ids are
   untouched. `ranch/mount.ts` now records the rig archetype on rebuild so
   mid-ceremony swaps read the right identity. Client-only; no dependency,
   save-schema, voxel/determinism-hash, sim-payload or audio change; desktop/
   iPhone captures record ranch and arena contrast.*

-   *2026-11-26 — Verdict presentation dedup (track
   `20261126-verdict-presentation-dedup`): new
   `apps/client/src/verdict/copy.ts` is the single source for spar/cup/battle
   stamp title and sub strings and consumes already-derived inputs; it
   recomputes no battle state. `apps/client/src/verdict/stamp.ts` builds the
   shared four-div stamp DOM with configurable classes, optional
   `role="status"`/`aria-live="polite"` and a `parentChildren` option so cup
   results keep their original flat siblings under `.cup-result-card`.
   `battle-session.ts`, `battleHud.ts`, `cup/view-models.ts` and
   `cup/screens/results.ts` delegate copy/DOM construction to those modules;
   exact wording, classes, animation restart, combined announcement and the
   out-of-scope live invite surface are unchanged. Client-only refactor; no
   sim, save, voxel/determinism, CSS, audio, dependency or generated-file
   change; desktop and forced iPhone 15 captures cover spar, cup battle and
   cup results stamps.*

- *2026-11-27 — HUD pointer ownership and spar modal input (track
  `20261127-hud-pointer-modal-input`): `ui/modal.ts` gained opt-in
  `background` isolation for one or more `HTMLElement` targets. It snapshots
  each target's exact prior `inert`/`aria-hidden` state, reference-counts
  nested opens, restores on the last close before cleanup/focus return, and
  leaves existing callers unchanged when the option is omitted. Ranch HUD
  wrappers now pass pointer events through their transparent boxes while
  actual chips/panels, the creature plate, Rename and SPAR explicitly own
  their hit areas. `spar.ts` uses the shared `openModal`/`closeModal`/
  `isModalOpen` lifecycle for the complete setup → fight → result lifetime;
  `sparModalBackground` isolates the app root's other children at open time,
  the overlay is a labelled `role="dialog"` at `--z-modal`, focus hands off to
  the battle log toggle during a fight, and dismissal restores focus and
  isolation state. Client-only presentation fix; no sim, state, save,
  balance, audio, voxel, dependency, generated-file or copy change. Unit and
  Playwright CLI proof covers desktop 1440×900, portrait 393×852 and landscape
  852×393; the pre-existing internally-scrolling spar setup sizing is
  unchanged.*

- *2026-11-27/28 — Arena readability pass (track
  `20261127-arena-readability-pass`, review Round 1 + corrective): `roster.ts`
  now records each cast rig's measured `bodyHeight` and `bodyRadius` after the
  frozen footprint normalization. Those values flow through
  staging/director/rig into `trackedActionFraming`, which solves a telephoto
  action shot from whole-body footprint corners, preserves the measured-height
  8% / 32 CSS-pixel rest floor, and searches bounded three-quarter azimuths to
  keep both silhouettes distinct (explicit fallback when 0.38 is geometrically
  unreachable). Containment samples add an animated-pose envelope (head plus
  0.2 world units, balanced aim) because live bodies rise above rest boxes;
  readability stays pinned to rest height. Arena lifecycle hard-cuts pose and
  lens together (no easing crop); entry holds a deterministic 750 ms wide
  establishing beat, and reduced motion skips the beat for readable tracked
  broadcast action with no shake/flash/director motion. A separate wide
  establishing shot owns the all-arena-corners requirement. Cinematic
  multipliers remain widening-only. Arena-only floor/stand/lighting/fog values
  were retuned for contrast and `.battle-hud-name` now wraps/shrinks full
  names instead of ellipsis. Simulation coordinates, legal bounds, fighter
  scale, ranch lighting/post-processing, audio, voxel/determinism, save/state,
  dependencies and generated files remain frozen. Desktop/portrait/landscape
  captures, an exhaustive 252,000-projection containment probe and the short
  PR GIF document the result; transient lunge-beat fighter stacking and the
  landscape HUD line-box metric remain recorded visual findings.*

- 2026-12-03 - Battle log playback (track `20261203-battle-log-playback`):
  one shared pause presenter (`battlePause.ts`, re-exported by `battleUI.ts`)
  drives both battle chromes off the single `BattleSession`; its label and
  `aria-pressed` flip together, the verdict disables it, and a reduced-motion
  instant dump hides it. Every finished bout, spar or cup, offers `Replay`,
  which restarts the run (and its log) in a running, pausable state. The spar
  log renders `spar/log-model.ts`'s pure rows through `spar/log-view.ts`:
  consecutive identical lines collapse into an `xN` `<button aria-expanded>`
  whose expanded members stay in the DOM, hold-only lines (`hesitates.`) are
  dropped, and the list is capped at 120 rows with one `N earlier lines`
  stand-in; autoscroll follows only a reader already at the bottom. Client-only
  presentation; no sim, save-schema, determinism, dependency or generated-file
  change.

## Server
- **Framework**: ElysiaJS on Bun, in `apps/server` (endpoints: trainer
  identity, save sync, leaderboards, ghost data — the last two landed
  2026-10-26/27: per-trainer-best score boards and ghost store with top-100
  listings, plausibility caps, and offline snapshots; the client captures a
  championship ghost at cup finalize (`captureCupGhost` → `queueGhost`,
  flushed after the save push).
- **Database**: SQLite via `bun:sqlite`, accessed through Drizzle ORM for a
  typed schema; schema kept Postgres-migratable. Migrations are committed SQL
  under `apps/server/migrations/`, applied by a ledger runner at boot.
- *2026-10-26 — Container and Coolify (track `20261026-backend-foundation`):
  the API ships as a two-stage image, `apps/server/Dockerfile`, built from the
  repository root because Bun's isolated linker installs `elysia` and
  `drizzle-orm` into `apps/server/node_modules` and `bun install
  --frozen-lockfile` needs the root `bun.lock`. There is deliberately no compile
  stage — `main.ts` is executed by Bun, so nothing emits JavaScript. The runtime
  stage is `oven/bun:1.4.4` (pinned like the workflows, never `latest`), drops
  to the base image's `bun` user (uid 1000), and takes `DATABASE_PATH` (default
  `/data/apex.sqlite`), `PORT` and `ALLOWED_ORIGIN` from the environment. `/data`
  is created and chowned to uid 1000 in the image, so a named volume seeded from
  it is writable at boot; a host bind mount must be `chown`ed to 1000 first, or
  `openDatabase` throws and the container dies rather than serving saves it
  cannot persist. CORS is hand-written (~110 lines, `apps/server/src/cors.ts`)
  rather than `@elysiajs/cors`: exactly one configured origin, compared exactly
  and echoed with `Vary: Origin`, no credentials mode, and **no `ALLOWED_ORIGIN`
  means no CORS headers at all** — never `*`. `OPTIONS` is answered 204 with
  `content-type` and `x-trainer-passphrase` allowed, because a pull sends its
  passphrase as a header and would otherwise be blocked before it was sent.
  `.github/workflows/server-image.yml` runs `bun run verify` before the build and
  pushes `ghcr.io/<owner>/apex-league-server:<sha>` (plus `latest` on `main`)
  with `packages: write` and the built-in token passed through `env:`, never
  interpolated into a `run:` body. Coolify pulls the SHA tag and owns the deploy
  cadence. `scripts/deploy/server-image.test.ts` pins all of that. The image was
  built and run locally on 2026-10-26: uid 1000, `/health` 200 with
  `schemaVersion 0001_init.sql`, a preflight from the configured origin 204 with
  all three access-control headers, and both a foreign origin and the
  `apex-league.pages.dev.evil.test` lookalike refused.
- *2026-11-23 — Documentation truth sweep (track `20261123-doc-truth-sweep`):
  the Coolify `Server image` workflow ran on `main` on 2026-11-20
  (run `44803326527`) and the SHA-tagged image was redeployed. The earlier
  "configuration-complete and has not run" statement is superseded. Current
  `https://apex-api.ansyar-world.top/health` returns 200 with
  `schemaVersion 0003_ghost.sql`.*
- *2026-11-20 — Live PvP foundation (track `20261119-live-pvp-foundation`):
  the Elysia app now serves a WebSocket `/live` route alongside the HTTP
  endpoints. It is registered on the injectable `createApp({db, allowedOrigin})`
  app and exercised in memory (no port, no network). The transport is a thin
  adapter over a transport-agnostic room/loop core: a versioned JSON protocol,
  a two-seat room state machine, and an authoritative 20 Hz intent / 50 Hz sim /
  20 Hz dense-stream-snapshot loop with one terminal verdict. The live stream
  reuses the existing `FightStream` dense format and arena renderer — no new
  runtime dependency, no second visual protocol, no `SIM_VERSION` or save
  change. `apps/server/src/main.ts` now boots with `app.listen(port)` instead of
  `Bun.serve({port, fetch})` so Elysia's WebSocket handler upgrades `/live` in a
  real browser. The client adds `apps/client/src/live/` (pure protocol/state,
  transport adapter, spar-invite panel) behind a dev-only `VITE_API_ORIGIN`;
  when the origin is unset the live chip is omitted and the ranch is untouched.
  `apps/server/tsconfig.json` gains the same `@apex/sim` path mapping the client
  already had. No new script, dependency, CORS or deployment config.*
- *2026-11-20 — Live PvP production acceptance (track
  `20261120-live-pvp-production-acceptance`): the published server image now
  declares `@apex/sim` as an `@apex/server` workspace dependency in
  `apps/server/package.json` with a matching `bun.lock` entry; the Dockerfile
  copies `packages/sim/src` into the runtime stage and `Dockerfile.dockerignore`
  keeps it in the build context. `scripts/deploy/server-image.test.ts` proves
  the contract fails without those changes. This fixed the container boot error
  `Cannot find module '@apex/sim'`; the owner redeployed SHA `8c773f54` and the
  live `/live` upgrade was proven in two real browsers against the deployed
  origins. The invite panel resets on reopen after a bout so a second invite
  needs no page reload. No `$LIVE_PROTOCOL_VERSION`, `SIM_VERSION`, save schema,
  balance, pacing, CORS or deploy-configuration change; the only manifest change
  is the approved sim dependency declaration.*
- *2026-11-20 — D-2 Kite band reachability (track
  `20261120-kite-band-reachability`): a speed-aware Kite clamp in
  `controller-reach.ts` keeps a slow Kite's floor inside a gap it can actually
  hold against a faster Press body; the fight cap, median band and telemetry
  bound move 40 s → 45 s; `SIM_VERSION` is 4 with ghost pins 4/5 so v3/v5
  bundles are refused and v4 replays byte-identically. To keep every pacing
  fence unchanged except the approved cap, `water_axolotl` def min moved 8 → 6
  and `dune_jerboa` atk 20 → 18. `capShare` fell from 30.8% (517/1680) to
  22.0% (370/1680) with all 34 gates green and both species back inside the
  unchanged 45–55% design band. No dependency, save schema, protocol, API,
  CORS or deploy change; no fence other than the 45 s cap moved.*
- *2026-11-20 — Telemetry fixture debt reconciliation (track
  `20261120-telemetry-fixture-debt`): `fixture-audit` now prints the live matrix
  comparison `1680 / 580 / 370` and the derived `+12.5 points` instead of the stale
  840-fight arithmetic; its historical 2026-11-12 figures are kept only as an
  explicitly labelled note. D-3 is closed as met by the D-2 cap side effect at
  `11/42 (26.2%)` and D-4 as diagnosed and bounded; telemetry bounds and the
  42-pairing fixture are unchanged, and no gate, fence, controller, species,
  `SIM_VERSION` (4), ghost pins (4/5), save schema, protocol or dependency changed.
  Battle hash remains `0xff6f3d62`, balance stays 34/34 green at `370/1680 (22.0%)`,
  and the audit remains a diagnostic with no pass/fail gate.*
- *2026-11-24 — Telemetry Fixture Re-stratification (track
  `20261124-telemetry-fixture-restratification`): `bun run telemetry` now uses
  midpoint stats and press doctrine over the unchanged 42 stride-11 pairings,
  one seed each. `--smoke` is a CLI flag on the same script (no `package.json`
  change) that keeps the historical reference + split sample, ungated.
  `engagementMax 4500→8000` and `distinctPositions 20→16` are the only bound
  changes; the matrix (1680 fights, `370/1680 (22.0%)` cap share), the D-1
  ≤1/3 fence and its standing-debt status, and battle hash `0xff6f3d62` are
  unchanged. In `fixture-audit`, cell A is the historical smoke sample and
  cell D is the representative gate. The full 14-row before/after bound table
  is authoritative in
  `conductor/archive/20261124-telemetry-fixture-restratification/spec.md`
  §Frozen bound derivation and `verification/integrated.md` §3. Module caps
  and allowlists are unchanged.*
- *2026-12-21 — API hardening (track `20261221-api-hardening`): shared
  body-parsing and passphrase-refusal helpers serve identity, saves,
  leaderboard, and ghost routes; an in-memory fixed-window per-IP limiter
  (`RATE_LIMIT_MAX` default 60, `RATE_LIMIT_WINDOW_MS` default 60000) guards
  the eight HTTP auth/write routes and answers 429 `rate_limited` with integer
  `Retry-After`; `GET /ghosts` and `GET /leaderboard/:category` accept
  `limit`/`offset` (default/max 100, default offset 0) and return paging
  metadata with global ranks; `/ghosts` rows are compact previews while
  `GET /trainers/:id/ghost` stays the full bundle; migration
  `0004_ghost_preview.sql` adds a nullable preview column with payload
  fallback for legacy rows; current-`SIM_VERSION` ghost uploads replay-verify
  through `@apex/sim` `verifyGhostBundle` after auth (400 `invalid_ghost`
  without storage), with future versions shape-only. No new dependency or
  save-schema change; env/API contract documented in `README.md`,
  `conductor/workflow.md`, and `.env.example`.*

## Asset Pipeline
- **Creatures and ranch props**: species and scenery defined as versioned JSON
  data ("voxel DNA") - a deterministic **pure-TypeScript** generator (run by Bun
  at build time) builds part-labeled voxel meshes (SDF parts → voxel grid →
  greedy mesh) and exports GLB with a rigid hierarchy contract: named nodes +
  pivots, animated procedurally in three.js (no skinning, no baked clips).
  Ranch prop archetypes (tufts, bushes, landmark trees, rocks, food pile) use
  the same generator and are digested by the determinism gate.
  *2026-10-09 deviation: replaced the originally planned Blender Python
  generator — the part-hierarchy rig makes weight painting unnecessary,
  and pure TS keeps the stack single-language, CI-hash-verifiable, and
  browser-capable for runtime seed variants (e.g. live breeding previews).*
  Generator scripts and DNA specs are checked into the repo; generated
  GLBs are committed, not generated at runtime.
  *2026-10-19 extension (`creature_readability_20261018`): the surface pass is
  still pure TS and still part of the same deterministic pipeline — no new
  dependency, no runtime work. Ambient occlusion is baked per-vertex at mesh
  time (four quantised levels, 0.72 floor, quad triangulation flipped to the
  darker diagonal) and folded into the glTF `COLOR_0` attribute together with
  the per-voxel surface classes (zones + seeded dappling) and the face kit's
  painted features, so the client keeps one unlit-ish Lambert material per
  part and adds no shadow pass; eyes are separate named parts under `head`
  with their own pivots, which is what makes the idle lid a `scale.y` write
  rather than a skinning or morph-target feature. `GENERATOR_VERSION` is 2
  and the committed artifacts/manifests are regenerated from it; the GLB
  budget test is a 320 KiB tripwire (largest shipped artifact 244 KiB), and
  the determinism gate still hashes all nine creature artifacts and the prop
  digest manifest.*
  *2026-10-20 extension (`20261020-branching-evolution-champion-forms`): earned
  champion forms need no new geometry or artifacts. Each branch carries an
  `accentHue` in the sim catalog, and the client writes one near-white
  `material.color` multiplier per mesh at build time (`branchTint` /
  `applyBranchTint`, threaded through the ranch rebuild path and
  `FightCasting`/`CastInfo` for the arena). Vertex colours keep the coat and AO,
  `legacy` is never tinted, and the count of meshes, materials and draw calls
  is unchanged, so the nine GLBs and the determinism gate stay byte-identical.*
  *2026-10-21 extension (`20261021-electric-species-line`): a fourth archetype
  (`storm_hound`) ships three stage artifacts, taking the gate to twelve
  creature GLBs — the nine pre-existing ones regenerate byte-identical. The
  archetype is authored in the same template → seeded DNA → SDF → voxel →
  mesh pipeline, with a proportion budget calibrated on a 200-seed × 3-stage
  audit-lattice sweep; the branch forms of the reward line stay accent tints,
  so no further geometry is committed.*
- **Icons**: 2D UI portraits rendered offline from the same GLBs
  (headless three.js render step).
- **Audio** *(audio_foundation_20261017, 2026-10-17)*: CC0 assets bundled
  under `apps/client/public/audio` (no runtime network fetch):
  Kenney impact-sounds / sci-fi-sounds / music-jingles for SFX and verdict
  jingles; OpenGameArt CC0 loops (nihilocrat "Peasantry", XCVG/Ville
  Nousiainen "Fast fight" loop, transcoded to OGG) for the two music beds.
  Every file is mapped in `public/audio/CREDITS.md`. Implementation shape:
  DOM-free `cues.ts` event→cue mapping + gate-checked `player.ts`
  (pure, bun-tested) over an imperative `playCue.ts`/`musicBeds.ts` seam
  (manual-verify tier); mute persists in save v13 (`settings.muted`) alongside
  the v16 music/SFX levels, sound defaults ON with first-gesture unlock; reduced motion swaps calm-mix
  variants for SFX and silences instant dumps. *(ranch_rituals_20261018,
  2026-10-18: the same gate now carries the care cues — a pure event→cue
  table (`audio/careCues.ts`) over the existing player, with
  `care-feed`/`care-rest`/`care-treat`/`care-play`, `care-pet` and a
  `dawn-chime`, all CC0 and mapped in CREDITS.md. No new dependency and no
  save-schema change.)* *(polish_showcase_20261117, 2026-11-17, track
  `20261117-polish-showcase`: ten presentation cues — UI navigate/confirm,
  cup transition, evolution and graduation, each with a calm variant —
  extend the pure `cues.ts` gate table and fold into `cueUrls.ts`; a third
  music bed `music/cup.ogg` and the ten SFX come from Kenney UI Audio (CC0,
  in-pack `License.txt`) and OpenGameArt "8-Bit Victory Loop" by Wolfgang_
  (CC0), all attributed in `CREDITS.md` with an automated completeness test.
  A pure `audio/duck.ts` `DuckEnvelope` dips music under KO/verdict/cup/
  evolution/graduation punctuation only — never routine UI clicks — and
  restores the exact user volume via a single existing 100 ms ticker; the
  crossfade and volume sliders are untouched. On the accessibility side a
  single shared polite/atomic `ui/announcer.ts` region covers verdict,
  advancement and save/load with a pure, coalescing policy; existing polite
  regions in `battleHud.ts` already cover KO. No sim, save, voxel or
  dependency changes; determinism gate byte-identical.)*

-   *2026-10-20: Evolution threshold discovery landed (track
  `20261020-evolution-discovery-ui`) - save v17 is additive:
  `evolutionKnowledge { juvenile, champion }` records which evolution gates the
  player has seen cleared, and it is save-wide and permanent. `advanceDay`
  compares the creature's stage across `settleCreature` and marks a gate only on
  a real stage change (baby→juvenile sets one, juvenile→champion sets both), so
  a blocked gate or a quiet night never unlocks anything. The v16→v17 migration
  never trusts a pre-existing payload field: it infers from the persisted stage
  (juvenile ⇒ juvenile known, champion ⇒ both, none ⇒ none), which also covers
  veterans mid-ladder. `isValidSaveState` now rejects a missing or non-boolean
  record, so load and import validate the same shape. The panel side is a new
  pure module `apps/client/src/growth.ts` (6.5 KB) that maps the active gate to
  labelled rows and mirrors `evaluateEvolution`'s constants rather than
  restating them; undiscovered gates render digit-free coach copy, discovered
  gates render `current / target`. `apps/client/src/growth-panel.ts` (4.8 KB)
  stamps that view into a `role="group"` section with a shape-distinct glyph
  plus a status word and owns the repaint seam (`createGrowthHost`, which
  remembers the last state, no-ops while closed, and swaps only its own
  children), so `creature-detail.ts` (9.3 KB) keeps layout only and both
  modules stay under the 12 KB cap. `hud.update` calls `creatureDetail.sync` so
  an open panel repaints in place when a settlement resolves.
  `apps/client/src/size-probe.test.ts` pins those three sizes because
  `module-size.test.ts` still scans only `scene-logic/` and `ranch/`. No new
  dependency, no generator or artifact change, and the Hall of Fame surface is
  untouched.*

- **2026-10-20 (track `20261020-detail-modal-tabs`):** The partner-details
  modal is now three pages — Stats (stat rows + context), Growth (the gate
  section), Moves (the kit) — behind one shared tab controller. New
  `apps/client/src/ui/tabs.ts` owns the tablist contract (`role=tablist`/`tab`/
  `tabpanel`, ids `<prefix>-tab-<i>`/`-panel-<i>`, `aria-controls`/
  `aria-labelledby`, roving tabindex, ArrowLeft/Right with wrap, Home/End,
  `is-outline` on inactive tabs); the Coach's Handbook was migrated onto it and
  its own tab block deleted. `creature-detail.ts` uses a pinned shell
  (`.creature-detail-box`, anchored to the top, same 4-row grid and
  `min(86dvh, 720px)` cap as `.handbook-box`), so only `.detail-panel`
  scrolls and the header and tab strip stay put when a shorter page is picked;
  the selected tab is marked
  by a filled plate, heavier weight and an inset bar, never colour alone. `open`
  always lands on Stats, `sync` keeps Growth current from the remembered state
  and repaints it on re-entry. No save change, no new dependency, no animation;
  `creature-detail.ts` is 10,818 B against the 12,288 B cap.

- `2026-10-20` - **Client module decomposition** (`20261020-client-decomposition`):
  the client's eleven over-cap production modules were split along the seams they
  already mixed, with every original file kept as the same public surface. Composition
  moved out of `main.ts` (25,204 → 8,690 B) into `app/{scene-sync,audio,arena,screens,
  hud-screen,screen-deps,runtime}.ts`, preserving the boot and `store.subscribe` order.
  The HUD became `hud/{types,shell,update,hints}.ts` plus one module per plate and per
  copy domain; `scene.ts`, `staging-fx.ts` and `orbit-camera.ts` became facades over
  `scene/{types,dressing,pet,frame}.ts`, `fx/{projectiles,bursts,charge}.ts` and
  `camera/{types,presets,input,shake,rig}.ts`. The cup, spar, graduation and dev-harness
  modules split into `cup/screens/`, `spar/`, `graduation/` and `mock/`. No save change,
  no dependency change, no rendering or copy change; the determinism gate is unchanged.
- `2026-10-20` - **Client size guard, whole tree** (`20261020-client-decomposition`
  Phase 5): `apps/client/src/module-size.test.ts` now walks every `.ts`, `.tsx` and
  `.mts` file under `apps/client/src` recursively and fails on anything over 12,288 bytes,
  reporting each offender as `hud.ts - 15121 B (2833 B over the 12288 B cap)`, largest
  first, under a header naming the cap and a footer naming the exemptions. The walk
  follows linked folders too and measures `.ts`, `.tsx` and `.mts`; the only exemptions
  are co-located `*.test.*` suites and the Vite shim `vite-env.d.ts`, so there is no allowlist by
  name. The interim four-file `size-probe.test.ts` from `20261020-evolution-discovery-ui`
  is retired. A self-cleaning negative control builds an oversized `oversized.tsx` in an
  OS temp folder, asserts the guard rejects it, and removes the folder in a `finally`,
  so the rule itself is tested rather than only the clean tree and a killed run cannot
  leave an offender behind. Modules near the line: `battleHud.ts` 12,064 B,
  `staging.ts` 11,640 B, `graduation/nursery.ts` 11,613 B.
- `2026-10-20` - **Training programs and form** (`20261020-training-programs-form`):
  the single training focus became four catalog programs - Power Lifting (ATK, DEF
  trickle), Endurance Circuit (HP, DEF), Sprint Work (SPD, ATK) and Ring Craft (ATK,
  DEF, plus mood and bond on a paying night). A paying night costs 10 energy and needs
  30 energy before recovery; a sick or starving night pays nothing and costs nothing.
  Every third trained night also adds +1 to the program's trickle stat, both capped at
  +6, and `TrainingResult` gained `"exhausted"`. `form.ts` derives a tier from
  `0.6*mood + 0.4*bond` (sharp >= 65, steady 40-64, flat 20-39, sluggish < 20), pins a
  partner under 80 health to sluggish, and applies an ATK-only delta (sharp +1,
  steady 0, flat -1, sluggish -2, ATK floored at 1); SPD is deliberately untouched
  because a single SPD point flips initiative. `battleStats` is the single seam between
  `effectiveStats` and the resolver: the owned spar side, the cup entry snapshot, the
  coach room, the spar prep card and the Training tab all read it, so a displayed ATK
  cannot disagree with the fight. Save v18 replaces `trainingFocus` with
  `trainingProgram` (hp to endurance, atk/def to power, spd to sprint). No dependency
  change; `handbook.ts` split into `handbook/{common,chart,ladder,moves,raising}.ts` to
  stay under the 12,288 B cap.
- `2026-12-19` - **Training catalog rebalance & Live PvP explicit opt-in**
  (`20261219-training-care-live-pvp-gate`): Ring Craft is now DEF primary / HP
  trickle (distinct primaries hp/atk/def/spd; historical v17 `programFor("def")`
  still maps to power); Sharp is ATK +2 only (steady 0, flat -1, sluggish -2
  unchanged), with the `GATEKEEPER_WINS` sharp column refreshed at unchanged
  grind/band/tier thresholds. The client Live chip additionally requires
  explicit `VITE_ENABLE_LIVE_PVP` (trimmed case-insensitive `1`/`true`/`yes`)
  on top of a non-empty `VITE_API_ORIGIN` (`apps/client/src/live/flag.ts`);
  production defines no such flag (test-guarded), disabled builds create no
  Live panel/transport/socket, and the server `/live` handling is unchanged.
  No save bump (`SAVE_VERSION` stays 26).
- `2026-10-21` - **Type affinity drift & prestige perks** (`20261021-affinity-drift-prestige-perks`):
  save v20 adds an additive `affinity: Element | null` to the active creature and
  `RetiredRecord` — v19→v20 stamps `null` with no backfill, and load/import validation
  rejects a secondary equal to the primary or an unknown element. Breeding gains a seeded
  15% drift roll (own salted RNG constant) that attaches the other parent's element as a
  secondary affinity; same-element parents never roll, and the nursery preview reads the
  same roll so previewed = hatched. The resolver's incoming-only cancel-to-neutral rule
  collapses an ×2-vs-primary + ×0.5-vs-secondary matchup to ×1 — rivals and bosses never
  carry secondaries, so boss win-rate bands are unchanged. `lineagePerks` gains two
  cumulative milestones: Refined Blood (prestige ≥ 7) raises the stronger-parent
  inheritance floor to 0.55, and Champion Stable (prestige ≥ 9) grants +1 max AP for the
  hatchling's first 5 in-game days (derived from hatch-day data, no extra save field) and
  widens the mutation band to +1..+3 via a milestone-gated extra draw that keeps
  pre-perk RNG streams byte-identical. The client surfaces the roll in the nursery
  preview, a dual-element crest on the plate and detail modal, a coach ticker drift
  callout, and Handbook docs; `creature-detail.ts` was slimmed by extracting
  `detail/kit-rows.ts` to hold the module cap. No new dependency; the determinism gate
  is untouched.
- `2026-10-21` - **Electric species line** (`20261021-electric-species-line`): a fourth
  species (`electric_hound`, storm hound) ships as the first reward line — a fast-striker
  SPD specialist with six kit moves plus two signature specials written against the
  existing effect vocabulary, and two champion branches whose forms are accent tints over
  the stage meshes. Acquisition is a pure gift egg: the Storm Gift is granted once when a
  non-forfeit cup finalizes at Silver or above (`stormGiftClaimed`), and the egg has
  `affinity: null` with no drift draw, so the species is always electric. Save v21 adds
  the claim flag and `giftEgg`, with a linear migration. Generated rival pools take an
  optional species list; `prepareCup` widens the field to the reward line only from Silver
  up, keeping every Bronze bracket byte-identical to the pre-track draw. The client needed
  no species special-casing — the handbook's Moves page iterates the whole catalog, and
  ranch/plate/detail resolve `archetypeId` — aside from a phone-only handbook reflow
  (wrapping tabs, two-row move lines) that a 393 px pass exposed. No new dependency; the
  gate now hashes twelve creature GLBs, all byte-identical.
  *Review round 1 (same track):* the grant now delivers an egg instead of a flag.
  Save v22 adds `pendingGift` - the granted species plus the roll seed - so the
  egg survives a reload, the nursery can preview the exact individual, and the
  hatch rolls that same seed (`stormGiftPreview` / `hatchGiftEgg`); the hatch
  archives the outgoing partner in the Hall of Fame before the hound takes the
  ranch. A v21 save that had already claimed the gift receives the egg it was
  promised through the v21 → v22 migration. The client gained a Storm Gift card
  (`apps/client/src/gift.ts`): a ranch chip that shows only while an egg waits,
  a card that previews the rolled stats, and a reward row on the cup results
  screen. The species catalog now carries an explicit `rewardFromTier` per
  species, so the rival pool reads the contract instead of the locked-species
  array; breeding creates any known species through the unchecked seam, so a
  hound pair breeds a hound while the starter gate stays shut. The storm hound
  gained the same boundary/budget/determinism fuzz partitions as the other
  archetypes, and the two heavy face tests were split per archetype so their
  20 s budgets hold again. No new dependency.
- `2026-10-22` - **Stable & partner reserve** (`20261022-stable-partner-reserve`): the
  ranch keeps one partner and every other pet the player owns waits in the stable.
  Two linear save steps: v23 adds `ageDays` to the creature (the pet's own age - the
  world day used to be the effective age) with a v22 → v23 migration that stamps the
  world day on the active pet, and v24 adds `state.stable` with a v23 → v24 migration
  that stamps an empty stable. The growth gates (juvenile, champion, graduation) read
  the pet's own age, and only the active pet is settled at night, so a pet waiting in
  the stable neither ages nor decays. The sim seams are pure and consume no RNG:
  `packages/sim/src/stable.ts` (`sendToStable` / `bringToRanch` - free, instant,
  lossless, refused during a live cup by the day-phase lock), `graduateFromStable`
  in `legacy.ts`, and the gift hatch that installs the hound in the stable and leaves
  the ranch pet in place. The client gained the Stable chip and modal
  (`apps/client/src/stable.ts`), an age row in the partner-details modal, a gift card
  that says the hound waits in the stable, and a graduation screen that offers the
  waiting pets as successors. No new dependency; no new voxel artifacts; the
  determinism gate still hashes twelve creature GLBs, all byte-identical. Gate on the
  branch head: `bun run check` clean (voxel 71, sim 102, client 309 files), 2,323 tests
  pass / 1 skip / 0 fail across 173 files, `biome check` clean on 503 files,
  `bun run build` green, and the visual pass re-run at 1440x900 and 393x852 with a
  clean console.
  *Review rounds (same track):* round 1 closed the gaps between the spec and
  what shipped - a waiting pet can now be renamed from the stable modal
  (`renameStablePet` in `packages/sim/src/stable.ts`, a pure seam with the
  same trim/clamp and `cup-phase` refusal as `renameCreature`, and a rename
  control in `apps/client/src/stable-rename.ts`), the Stable chip stays
  visible while the stable is empty so the modal's empty state is reachable,
  the growth panel calls the pet's own age "Age", and `evaluateEvolution`
  dropped the day argument it no longer read. FR-8 was narrowed to the
  delivered successor options (a stashed pet or a starter); the pending gift
  is a pure gift with no inherited floor, so it waits in the stable like any
  other pet. Round 2 dressed the rename editor in the house kit (the field
  mirrors `.creature-name-input`, the row mirrors `.creature-name-edit`, and
  the pencil wears the house's own `rename-button` class so the phone tier's
  44 px floor reaches it). The final gate: 2,323 tests pass / 1 skip / 0 fail,
  the largest client module 12,263 B against the 12,288 B cap, and the visual
  pass at 12 flows / 154 assertions, console clean.

- `2026-10-22` - **Sim & voxel size guards + save-migration split**
  (`20261022-sim-voxel-size-guard`): the 12 KB module cap now covers
  `packages/sim` as well as `apps/client`, and `packages/voxel` gets its own
  24 KB cap — a voxel module is one hand-authored creature model, so the
  client's "a module that has stopped owning one concern" rationale does not
  describe them; none exceeds it today (largest `axolotl.ts` 20,598 B).
  `packages/sim/src/module-size.test.ts` and
  `packages/voxel/src/module-size.test.ts` mirror the client guard: a
  recursive byte-size walk, no name allowlist, only `*.test.*` exempt, and a
  self-cleaning negative control that proves each guard can fail. Six sim
  modules were over 12 KB and were split along the seams they already had:
  `save/migrate.ts` 40,587 → 1,370 B (the 24 versioned steps moved to one
  module each under `packages/sim/src/save/migrations/`, composed in order by
  that folder's barrel), `battle/clock.ts` 20,933 → 2,798 B, `save/storage.ts`
  20,271 → 4,520 B, `legacy.ts` 17,229 → 1,970 B, `breeding.ts` 16,930 →
  1,839 B, `cup/session.ts` 12,661 → 1,150 B. No behaviour change, no
  save-schema change (`SAVE_VERSION` stays 24), no dependency change, no
  existing test edited; the determinism gate is unchanged.

- `2026-10-23` - **Earth & wind species line** (`20261023-earth-wind-species-line`):
  the roster reaches one species per element. Two species join as tier rewards -
  `wind_falcon` (**Zephyr Falcon**) unlocks at Gold, `earth_tortoise` (**Basalt
  Tortoise**) at Legend - each with a full three-stage lifecycle, champion branch
  forms (Squall Diver / Aerie Warden, Landslide Ram / Rampart Keeper) and an
  eight-move pool (six kit rows plus two signatures) on the existing effect
  vocabulary. The one-time Storm Gift generalizes into a per-tier league reward
  record: save v25 replaces `stormGiftClaimed` / `pendingGift` with `claimedTiers`
  plus a `pendingRewards` queue (the v24 → v25 step maps the old boolean and egg
  onto the Silver claim slot and the queue head), `grantLeagueRewards` pays every
  tier the ladder has reached exactly once on a non-forfeit finalize, and the
  hatch stays a pure egg (affinity null, no drift RNG draw, preview equals
  hatch). Two voxel archetypes join the registry (`falcon`, `tortoise`) with
  proportion budgets, face plans, stage signatures and fuzz suites; the
  determinism gate now hashes eighteen creature GLBs, all byte-identical - the
  twelve pre-existing ones unchanged. The lifecycle is proven end to end for
  both reward species (finalize → queue hatch → care nights → champion branch
  → clock-driven cup win) and the visual pass covers ranch, nursery, handbook,
  detail, coaching and battle HUD at desktop and iPhone 15 widths with a clean
  console.

- `2026-10-24` - **Test suite speedup** (`20261023-test-suite-speedup`): the
  phase test leg drops 206 s → 53 s via two levers. The `test_phase` workflow
  command runs the suite under `bun test --check --parallel=4 --timeout 120000`
  (a deliberate 4-worker cap: the dev machine runs ~3 projects at once, and the
  measured worker sweep showed a cap only costs speed on heavy files, so seeds
  must shrink too). Every voxel fuzz suite now slices its seeds: a fixed,
  documented first-quarter smoke slice runs in the PR gate (89 of 303 seeds)
  while the full lists run nightly through the new `test:fuzz` script
  (`APEX_FUZZ_SWEEP=full bun test --check --parallel … packages/voxel/src/fuzz`,
  POSIX-prefix form, runtime-proven cross-platform) wired as one `Fuzz sweep`
  step in nightly.yml beside the determinism gate. Assertions are never
  weakened — the sweep restores exactly the sliced expects (+92); slices are
  deterministic and documented in each suite header; the three module-size
  guards' negative controls are proven to fire under parallel workers. Final
  numbers: phase leg 53 s (target ≤ 150 s), `bun run verify` 77 s (≤ 120 s),
  full nightly sweep 41 s, CI unchanged.
- `2026-10-24` - **Battle choreography for all creatures** (`20261024-battle-choreography-all-creatures`):
  every arena archetype now has an authored identity on all three choreography layers. The
  `BodyProfile` table in `choreo.ts` covers all six archetypes (`storm_hound`, `falcon`,
  `tortoise` were riding `DEFAULT_PROFILE`) and gains three attack-character knobs
  (`windupMult`/`recoilMult`/`strikeMult` - amplitude only; timing and the sim-agreeing
  slide/dash stay global pins defended by the new `battle-timing.test.ts`). `move-fx.ts`
  is split into a barrel over `move-fx/looks.ts` (per-element `SHOT_LOOKS`: Earth = new
  non-luminous `boulder` geometry + `dust` trail, Wind = stretched high-spin flat-arc
  teardrop, electric promoted to an explicit fallback-equal row) and `move-fx/moves.ts`
  (per-element `MOVE_FX` tables; `quake_stomp`/`cyclone_dive` got bespoke finishers) with
  the export surface proven unchanged. The battle stage is now fully deterministic - the
  one `Math.random()` under `apps/client/src/steps/` was replaced by a pure seeded
  `contactJitter` on `anim.ts` primitives, wired at all five `contactReaction` call sites.
  Timing constants (`CONTACT_T`, projectile life/arc, every `PLAYBACK_PHASES` row) are
  test-pinned. Visual pass: 6 archetypes x 4 moments x 2 viewports with a clean console
  and the reduced-motion instant dump re-proven.

- `2026-11-26` — **Falcon silhouette polish** (`20261126-falcon-silhouette-polish`):
  `packages/voxel/src/falcon.ts` adds four named rigged parts — `wingFeatherLeft`,
  `wingFeatherRight`, `tailFeatherLeft`, `tailFeatherRight` — as base-silhouette
  feathers in every stage, with stable pivots, colors and parents. The wing blade
  and tail fan are sharpened for speedster readability. Template id/version, DNA
  bounds, palette hue `165`, gilded weight `32`, budget ranges, juvenile
  `pinionBud*` and champion `crownPlume*` signatures, other archetypes and prop
  digests are unchanged. The six `falcon-42` GLB/manifest pairs were regenerated
  with the canonical exporter and re-proven byte-identical; real-UI desktop and
  forced iPhone captures cover ranch stage progression and arena spars.

- `2026-11-28` — **Spar setup arm-then-start** (`20261128-spar-setup-flow`):
  tactic/rule/kit taps in the Spar modal now arm a selection instead of
  launching — `spar/panel.ts` exposes a `SparSetupSeam` (`launch` + live
  `armed()`/`rule()` reads) with Press pre-armed on every fresh setup
  (`markArmedTactic` in `spar/setup.ts`, re-armed in `presentSetup`), and a
  sticky Start footer names the armed tactic + active rule with a single
  `Start bout` control wired to the existing `runBattle` path. Ghost bouts
  share the panel via `ghostSparSetup` and inherit the flow. Scroll: the
  page stays locked while the panel scrolls internally (more specific
  `.spar-overlay .spar-panel` selector plus `box-sizing: border-box` so
  `max-height` includes padding); footer in-frame at 393×852, 852×393 and
  1440×900 with zero page scroll and a clean console. Module caps still
  green; spar + ghost r-matrix stills live under the track's
  `verification/`.

- `2026-11-28` — **Ranch inline state lines** (`20261128-ranch-hierarchy`):
  dock care/train buttons and spar/cup/stable chips now paint state, cost
  and disabled reason as persistent visible text (`careButtonLine()` and
  `trainButtonState().line` in `hud/dock.ts`, `sparChipState()` in
  `spar/panel.ts`, additive `chipView().state` in `cup/view-models.ts`,
  `stableChipState()` in `stable.ts`) rendered through `.kit-button-state`
  / `.kit-chip-state` lines (wrapping, viewport-capped) instead of
  hover-only tooltips; wording reuses `REJECTION_COPY` / refusal copy
  verbatim. Advance Day carries an eve-of-advance `p.advance-summary`
  (`advanceSummaryLine()` in `app/hud-screen.ts`, current facts only —
  never predicts budgets or evolutions). Grouping is borders/emphasis
  with frozen DOM order; full gate + 393x852/852x393/1440x900 matrix green.

- `2026-11-29` — **Mobile ranch panel accordion** (`20261128-ranch-overflow-dock`):
  `hud/panel-accordion.ts` is a pure, DOM-free owner for the creature plate,
  More overflow, and Actions dock. Phone (`<=767.98px`) and short-landscape
  (`landscape` and `<=500px` height) tiers keep one panel open with priority
  Actions > creature > More; desktop/tablet panels remain independent.
  `hud/shell.ts` routes transitions through one controller -> dock-session ->
  DOM/ARIA -> focus -> render path, preserves session state across
  mobile-related viewport changes, and keeps More/picker Escape behavior.
  `overflow.ts` exposes an apply seam; `dock-collapse.ts` can adopt controller
  state. `ranch.css` explicitly seats the phone `.hud-stack` grid area and
  restores dock pointer ownership so More chips and short-landscape Actions
  receive their intended hits. Focus recovery keeps a registered surface control
  focused only while it still has layout and is not CSS-hidden; hidden controls
  hand focus to the surviving open surface. Full gate/build plus the final
  47-snapshot/38-check browser matrix are green at 393x852, 852x393, and 1440x900.

- `2026-12-01` - **Reusable responsive UI regression harness**
  (`20261130-responsive-ui-regression`): `bun run test:ui` drives the production
  bundle (`apps/client/dist`) in real Chromium across five scenarios x three
  viewports (15 cells) - `starter-ranch`, `mature-ranch` (a real Silver league
  played through the in-game controls), `ranch-accordion` (six opening orders),
  `modal-focus`, `spar-arena` - each in a fresh browser context with empty
  storage. Cells assert geometry, hit targets, panel exclusivity, focus entry/
  trap/return, touch semantics, console cleanliness, failed requests, and
  horizontal overflow; failures exit nonzero with `report.json` plus per-cell
  and mid-flow PNGs. Narrow with `UI_SCENARIO`/`UI_VIEWPORT`; prove the failure
  path with `UI_FORCE_FAIL=<scenario>/<viewport>`. `scripts/browser/cli.ts`
  wraps the scoped `@playwright/cli@0.1.22`, `scripts/ui-regression/server.ts`
  serves the build from a child process (a same-process server deadlocks
  `Bun.spawnSync`), and CI runs it separately from the fast `Verify` gate with a
  job-local documentation-only scope decision and failure-artifact upload. The
  single `ui-regression` job described here was tiered and sharded on
  `2026-12-03`; that entry supersedes this job shape. Consecutive in-game days and
  whole cups are batched per browser round trip; measured runtime in the single
  full job was ~36 min for all 15 cells locally (`mature-ranch` ~9-10 min per viewport on the workstation)
  and up to ~55 min when the
  weekly cups go badly, recorded as an NFR-4 deviation rather than hidden by
  weaker assertions. Weekly league cups only pay on a win, so the mature cell is
  allowed up to 16 cycles and stops the moment the Silver gift appears.

- `2026-12-03` - **Tiered, sharded UI regression matrix**
  (`20261203-ci-matrix-shards`): the 15-cell matrix is now selected by
  `--tier smoke|pr|mature|all` (default `all`; `test:ui` still runs all 15),
  and `UI_SCENARIO`/`UI_VIEWPORT` take comma-separated lists that intersect
  the tier rather than widening it; `package.json` exposes `test:ui:smoke`,
  `test:ui:pr` and `test:ui:mature`. The smoke tier is exactly
  `starter-ranch/desktop`, `ranch-accordion/phone-portrait` and
  `spar-arena/phone-portrait`. CI shards the 12 non-mature cells into four
  scenario jobs, not three: the recorded runner cell times put
  `starter-ranch` at 149.5 s and `ranch-accordion` at 458.2 s, so a three-way
  split that merged them would sit on the edge of the 10-minute target, while
  four shards keep the worst at ~7.6 min of cell time. The 3 mature cells run
  one job per viewport on `push: main` and the nightly `23 3 * * *` schedule,
  never on a pull request (on the standard GitHub runner the worst recorded viewport is 3006.8 s ~ 50.1 min, under
  the 60-minute bound). `UI regression (browser matrix)` stays the
  branch-protection context via the `ui-regression-summary` aggregator,
  because a bare matrix reports numbered jobs and would leave the required
  check unsatisfied. Browser jobs are skipped only when every changed path is
  `conductor/**`, `docs/**` or a top-level `*.md`; there is no `paths-ignore`,
  so the check is always created and `Verify` runs on every pull request outside `conductor/`. Measured locally on
  a 20-core / 32 GB workstation at `c8b293f5`: smoke 147.9 s with a cold build
  (NFR-5 <= 3 min), one PR shard (`modal-focus`) 179.8 s, one mature viewport
  (`desktop`) 710.5 s.

- `2026-12-03` - **Rendered accessibility baseline**
  (`20261203-accessibility-baseline`): the UI regression harness collects every
  visible text node's composited foreground/background pair per cell — including
  `:hover`/`:focus-visible` rules, kit-plate gradient fills and the modal scrim —
  and fails a cell when a non-exempt pair is under WCAG AA (4.5:1 body, 3:1
  large). Samples accumulate across a cell so open dialogs are measured, not just
  the final ranch; Partner details is sampled on all four tabs. Disabled
  controls are the named 1.4.3 exemption, and the standard visually-hidden
  pattern (1px, clipped, overflow hidden) is skipped rather than measured.
  `ui/modal.ts` exports `modalBackground(overlay)`, which isolates only visible
  siblings so a hidden nested dialog is not inert before it opens; every
  production `openModal` call passes it, and the reset-confirm, graduation
  confirm and Hall shells now carry `aria-labelledby` ids. `bun run test:ui`
  therefore asserts contrast and the dialog contract in the same 15 cells.

- `2026-12-21` - **UI harness structure, CSS split and 16 KB caps**
  (`20261221-ui-harness-structure`): `dismissCallout` now uses a bounded
  retry loop with a 2 s settle wait and detects a repainted next hint instead
  of failing on an intermediate visible state, with deterministic fake
  `PageLike` coverage. Client/sim TS, non-test `scripts/ui-regression` TS and
  client CSS guards enforce 16 KB raw bytes (voxel keeps 24 KB; tests are
  exempt everywhere and the client's `vite-env.d.ts` is exempt), and boundary/negative controls prove each guard
  fires. Oversized harness modules (`run.ts`, `actions.ts`, `a11y-probe.ts`,
  `cloud-error.ts`) and stylesheets (`ranch`, `graduation`, `cup`, `ui/kit`,
  `spar`) split along cohesive seams preserving exports/CLI, cascade order and
  `ui/tokens.css` as the single token source. No dependency, gameplay, save,
  sim, voxel or server behavior change.

## Quality Gates
- `bun check` clean, `biome check` clean, `bun test` green - required before
  any commit lands (see workflow.md).
- **Module size caps**, each enforced by a guard test that runs on every
  `bun test`:
  - `apps/client/src` non-test TS - 16,384 B (`apps/client/src/module-size.test.ts`)
  - `packages/sim/src` non-test TS - 16,384 B (`packages/sim/src/module-size.test.ts`)
  - `scripts/ui-regression` non-test TS - 16,384 B (`scripts/ui-regression/module-size.test.ts`)
  - `apps/client/src` non-test CSS - 16,384 B (`apps/client/src/css-size.test.ts`)
  - `packages/voxel/src` - 24,576 B (`packages/voxel/src/module-size.test.ts`)
  The rule is raw file bytes, not lines. Only co-located `*.test.*` suites and
  the client's `vite-env.d.ts` are exempt - there is no allowlist by name. A voxel module
  is one hand-authored creature model, so it gets 24 KB; a logic, harness or
  stylesheet module gets 16 KB.

## Deployment
- **Client — Cloudflare Pages.** The client is a static bundle
  (`apps/client/dist`), uploaded by `.github/workflows/deploy.yml` on push to
  `main`; the production URL is `https://apex-league.pages.dev/`.
- **Server — container image, deployed to Coolify.** `apps/server/Dockerfile`
  builds a two-stage, non-root image published to GHCR by
  `.github/workflows/server-image.yml` on push to `main`, tagged with the commit
  SHA; a Coolify application pulls that tag and terminates TLS on its own
  subdomain. Leaderboards and ghost data ship with the same image (score
  submit + ranked-list routes, ghost upload/download + top-100 routes, all
  behind committed-SQL migrations and plausibility caps).
-   *2026-10-26 - Release funnel (track `20261026-release-funnel`): the client
    deploy is configuration now rather than a target. `deploy.yml` runs on push
    to `main` (plus `workflow_dispatch`) and uploads `apps/client/dist` with
    `wrangler pages deploy`, behind the same gate that protects pull requests -
    `bun run verify` (types, tests, Biome, the voxel determinism gate) runs
    before the build and the upload, so a drifted GLB or a failing test cannot
    reach production; a `concurrency` group per ref cancels a superseded run.
    Two repository secrets are required, both the repository owner's to create:
    `CLOUDFLARE_API_TOKEN` (Pages: Edit) and `CLOUDFLARE_ACCOUNT_ID`.
    `wrangler` is a root devDependency pinned to exactly `4.152.0` (no range
    operator), and it stays out of the client bundle - the built asset names
    are unchanged by it. `wrangler.jsonc` is the single declaration site for
    the Pages project name (`apex-league`) and the upload directory
    (`apps/client/dist`); the workflow and the smoke check both read them from
    there instead of repeating them. The first deploy creates the Pages project
    if it does not exist (wrangler will not do it non-interactively), so no
    manual `pages project create` is needed. After the upload,
    `scripts/smoke/smoke.ts` loads the deployed URL in a fresh browser context,
    drafts a starter, asserts the ranch canvas and HUD render, and fails the run
    on any console error/warning or failed asset request. The 2026-10-26 claim
    that the client deploy "has not run yet" is superseded.
-   *2026-11-23 — Documentation truth sweep (track `20261123-doc-truth-sweep`):
    the client `Deploy` workflow ran on `main` on 2026-11-20
    (runs `44803326606` and `44708870397`) and `https://apex-league.pages.dev/`
    resolves with HTTP 200. The deployed bundle `/assets/index-B6REQeQ0.js`
    (1,107,393 bytes) contains `Live PvP`, `Room code`, `/live`, and
    `apex-api.ansyar-world.top`; `https://apex-api.ansyar-world.top/health`
    returns 200 with `schemaVersion 0003_ghost.sql`. The earlier "has not run
    yet / stays deferred" wording is superseded for both client and server.*
-   *2026-10-27 - Prod API wiring (track `20261027-prod-api-wiring`): the
    server half is LIVE at `https://apex-api.ansyar-world.top` (Coolify,
    `ALLOWED_ORIGIN=https://apex-league.pages.dev`, SQLite on the named volume
    `apex-data:/data`). `deploy.yml` injects the origin from the
    `APEX_API_ORIGIN` repository variable as `VITE_API_ORIGIN` at build time on
    `main` and fails fast when it is missing; preview builds carry no origin
    and stay offline-only. The 2026-10-26 note above ("has not run yet / stays
    deferred") is superseded for the server.*
-   *2026-11-18 - Crab fuzz boundary fix (track `20261118-crab-fuzz-boundary`):
    the crab leg foot floor is now `footY = 1.9 * bg + 1.0`, tying clearance to
    the capsule radius so the leg bottom stays 1.0 above `y = 0` for every
    girth; leg radii and the coarse audit lattice are unchanged. Seeds 24 and
    37, previously red only on the nightly full sweep but hidden from PR smoke
    slices, are now named always-on regression assertions in the two crab
    boundary shards; the PR-visible chunk keeps its three-seed prefix and
    `APEX_FUZZ_SWEEP=full` still covers all ten seeds per shard. All three
    seed-42 crab GLB/manifest pairs were regenerated through `export-artifact.ts`
    and the determinism gate is byte-identical (15 species plus 5 props). Full
    sweep 97 pass / 0 fail; `SIM_VERSION` and the battle hash `0xff6f3d62`
    unchanged; no product/guideline change.*
-   *2026-11-18 - Roster wave 1 (track `20261118-roster-wave-1`): three
    breeding-discovery lines (Dune Jerboa earth/jerboa, Spark Ray
    electric/ray, Gale Moth wind/moth) and their three fixed unordered recipes,
    six branch forms, and three voxel archetypes are added through the existing
    sim/catalog/registry seams; nine new seed-42 GLB/manifest pairs are authored
    with `determinism-gate.ts --write-missing` and the 45 existing pairs remain
    byte-identical. All 18 species pass the unchanged hard balance gate;
    `SIM_VERSION`, save schema, balance thresholds, pacing fences and the D-1
    debt pin remain unchanged - the pacing diagnostic fixture is pinned to the
    baseline 15-species roster. The telemetry sample's mirror-hop start is 9
    (stride 11, sample size 42 and all assertions unchanged) to keep away
    coverage at 42 fights. The client handbook reads the sim recipe seam with
    no duplicate table; the mixed gallery rotation stays registry-derived and
    new archetypes are reachable via per-archetype URLs. Full verify 4302 pass,
    balance 18/18, determinism 54 pairs, fuzz 118 pass / 0 fail, desktop + 393px
    visual evidence clean; battle hash `0xff6f3d62` unchanged.*
-   *2026-11-19 - Roster wave 2 (track `20261118-roster-wave-2`): three
    breeding-discovery lines take the roster to 21 - Thornvolt (wind/sprite,
    `plant + electric`), Siltback (water/golem, `water + earth`), Emberwing
    (fire/wing, `fire + wind`) - each with two globally unique branch forms and
    three new voxel archetypes. Nine new seed-42 GLB/manifest pairs are authored
    with `determinism-gate.ts --write-missing`; all 63 pairs and 5 prop digests
    regenerate byte-identically. The original nine-kit sustained-band source is
    preserved; Thornvolt uses the six remaining wind moves with `gust` /
    `talon_slash` signatures. The owner approved a minimum evidence-demonstrated
    stat-bound adjustment to Voltfox (HP +8/ATK +1), Embercub (HP +8/ATK +1) and
    new Emberwing (ATK +1); no gate, threshold, fence, pacing pin, `SIM_VERSION`,
    save schema or dependency changed, and final hash is `0xff6f3d62`. The
    telemetry diagnostic uses a two-pass mirror-target exchange (stride 11, 42
    pairings, sample size 42, BOUNDS and assertions unchanged); choreography is
    split into `choreo_wave.ts` to honor the client module cap without an
    allowlist. Client recipe rows remain derived from the sim seam; new
    archetypes are reachable via `?archetype=sprite|golem|wing`. Full verify
    4367 pass, balance 21/21, determinism 63 pairs, fuzz 139 pass / 0 fail,
    desktop/portrait/landscape visual evidence clean.*
