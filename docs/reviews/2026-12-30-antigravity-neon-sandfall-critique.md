# Apex League — Sandfall-Bar Product, Craft & Engineering Audit (`main @ 3512c320`)

---

## 1. Executive Verdict & Honest Scorecard

**Verdict: C+ overall (B+ engineering chassis, C−/D-tier experiential soul).**

Apex League is one of the best-engineered browser slices you will ever inspect: deterministic 50 Hz battle physics, 27-step save migrations, off-thread LRU voxel meshing, sim-verified cloud leaderboards/ghosts, strict 16 KB module caps, and clean accessibility plumbing. Since the 2026-12-18 audit, the team cleared nearly every backend, security, cloud-sync, and DX blocker with remarkable discipline.

Measured against **Sandfall Interactive’s** craft bar (*Clair Obscur: Expedition 33*), however, Apex League still feels like **an engineer’s lovingly tested prototype rather than a breakout indie game**. The first frame hides the 3D world behind an opaque brown wall of text cards; half of the bundled audio library is dead code while the audible half mixes medieval lute music, 8-bit chiptunes, and sci-fi lasers; hit-stop is completely absent from real melee combat while the default camera strips out shake and drama; all six ladder bosses recycle only the three starter species (with Gold bosses literally cloning Bronze/Silver stat blocks); the ranch HUD crams 7–9 px debug-style strings onto buttons; and the 60-day generational inheritance curve yields zero HP floor lift.

| Dimension | Grade | Sandfall-Bar Gap Summary |
| --- | --- | --- |
| **1. First-Frame Hook, Onboarding & FTUE** | **D+** | Opaque card wall hides the 3D ranch and shows zero voxel creatures (`starter.css:5-24`); duplicate stacked species names; instant one-tap commit with no preview or arrival ceremony; text-callout onboarding instead of diegetic hooks. |
| **2. Art Direction, Lighting, Voxel Identity & Visual Cohesion** | **C+** | Strong golden-hour sky/grass/pollen base and Espresso UI tokens, but frozen dusk (no day/night or weather cycle), sparse ranch set (2 trees + 3 rocks), `NoToneMapping` flat Lambert creatures, smooth capsule arena crowd clashing with voxel fighters, and zero 3D previews in Starter/Stable/Nursery/Hall. |
| **3. Game Feel, Combat Juice & Spectacle** | **C−** | Hit-stop is dead on melee hits and desynced on ranged impacts in all dense-stream battles; default `spectator` camera strips shake/orbits/cuts; `0.012` max shake is imperceptible; only 5/60 specials (all Fire) have custom projectile geometry; no damage popups, effectiveness callouts, move cut-ins, or stamina/poise HUD telemetry. |
| **4. Audio, Soundscape & Musical Identity** | **D−** | 16 of 32 bundled audio files are dead code (`cueForPresentationEvent` has zero production callers; `cup.ogg` never plays); evolution/graduation/hatch/UI are silent; audible assets clash wildly (medieval lute + sci-fi laser for Water/Earth/Wind + UI switch clips); zero ambient beds, silent whiffs, HTMLAudio `.cloneNode()` + 100 ms fade staircases, music keeps playing in hidden tabs. |
| **5. World, Narrative, Characters & Copy Craft** | **C** | Warm coach voice and nice morning-after debriefs, but all 6 authored bosses reuse only the 3 starters (`Fenn` clones `Koda`'s exact stats, `Thessa` clones `Hesse`, Wind-themed `Delmar` is a Water Axolotl); only Water has an idle flavor line; hardcoded `"her"` pronoun on genderless pets; thin league/rivalry world-building. |
| **6. UI/UX Craft, Accessibility & Mobile Polish** | **C+** | Solid modal focus-trap, ARIA announcer, and PR #136 arena lane fixes, undermined by pervasive 7–9 px ranch/starter typography, raw 120-char concatenated status strings (`advance-summary`, `Unavailable · 1 AP · ...` in 64 px columns), `<44 px` mobile ranch touch targets (`36×36`), `100dvh - 540px` phone popover squeeze, and hidden touch rejection copy in landscape. |
| **7. Core Loop Depth, Balance, Economy & Replay Pull** | **C+** | Ring Craft & Sharp form fixes landed and 30 species / 60 branches exist, but HP inheritance floor (`0.5×`) is mathematically dead for all 30 species, 60-day graduation gates breeding behind ~120 days of repetitive 4-button clicking, and Live PvP lacks copy/invite links, rematches, scouting, or mid-fight coaching inputs. |
| **8. Technical Craft, Performance, Reliability & Testing** | **B+** | Strongest pillar: clean boundaries, workerized voxel cache, hardened Elysia/SQLite backend, and fast unit suite. Residual gaps: uncapped `devicePixelRatio` on 3× mobile GPUs with bloom+grade+shadows+3,200 grass tufts, hidden-tab audio leak, zero UI-regression coverage for Live PvP / Nursery / Graduation / Evolution / reduced motion, 44 stray root PNGs, and triple `verify` runs on `main`. |

---

## 2. Delta vs. 2026-12-18 Neon Critique

Between `9e9e4822` (2026-12-18) and `3512c320` (PRs #111–#139), the engineering findings from the prior review were executed thoroughly, with a few residual edges still open:

| 2026-12-18 Finding | Current Status (`3512c320`) | Verified Code Evidence |
| --- | --- | --- |
| **#1 [P0] Unauth trainer rename, `/live` Origin/races, SQLite pragmas** | **Resolved** | [apps/server/src/identity/routes.ts:71-88](file:///D:/Projects/battle-pets/apps/server/src/identity/routes.ts#L71-L88) requires `currentPassphrase` for name/passphrase changes; [apps/server/src/live/route.ts:365](file:///D:/Projects/battle-pets/apps/server/src/live/route.ts#L365) uses `liveOriginGuard`; [apps/server/src/live/room.ts:165-171,198-206](file:///D:/Projects/battle-pets/apps/server/src/live/room.ts#L165-L206) re-validates after `await identity(claim)` + enforces `maxRooms`; [apps/server/src/db.ts:44-63](file:///D:/Projects/battle-pets/apps/server/src/db.ts#L44-L63) sets and asserts `foreign_keys = ON`, `busy_timeout = 5000`, and `journal_mode = WAL`. |
| **#2 [P0] Cloud sync clobbers corrupt recovery & manual imports** | **Resolved** | [apps/client/src/cloud/boot.ts:22-35](file:///D:/Projects/battle-pets/apps/client/src/cloud/boot.ts#L22-L35) returns `null` cloud on corrupt boot; [apps/client/src/cloud/save-import.ts:35-48](file:///D:/Projects/battle-pets/apps/client/src/cloud/save-import.ts#L35-L48) stamps `Date.now()`, writes through `cloud.adapter`, and sets pending-import authority; [apps/client/src/cloud/status.ts:22,38-42](file:///D:/Projects/battle-pets/apps/client/src/cloud/status.ts#L22-L42) adds `{ kind: "error" }`. |
| **#3 [P1] Slow `@playwright/cli` shell-out UI harness** | **Partially Resolved** | Migrated to in-process `playwright` with bounded context concurrency ([scripts/ui-regression/run.ts:6-13,188-255](file:///D:/Projects/battle-pets/scripts/ui-regression/run.ts#L6-L13)) and Playwright browser caching in [ci.yml:223-233](file:///D:/Projects/battle-pets/.github/workflows/ci.yml#L223-L233). **Still open:** `mature-ranch` seeds `mature-ranch-v27.json` yet [scripts/ui-regression/run-cell-mature.ts:103-116](file:///D:/Projects/battle-pets/scripts/ui-regression/run-cell-mature.ts#L103-L116) still loops up to `MAX_CUP_CYCLES = 16` playing cups; Live PvP, Nursery, Graduation, and reduced motion remain untested by the matrix; `deploy.yml:198-200` still installs `@playwright/cli@0.1.22` globally. |
| **#4 [P1] Slow 55 s inner test loop, missing scripts, double typecheck, triple CI `verify`** | **Partially Resolved** | Added `test:fast`, `dev:server`, `dev:full`, `lint`, `format` in [package.json:9-31](file:///D:/Projects/battle-pets/package.json#L9-L31), removed double `--check`, added `scripts/tsconfig.json`, stripped `"bun"` from [apps/client/tsconfig.json:5](file:///D:/Projects/battle-pets/apps/client/tsconfig.json#L5), and added path filters to `deploy.yml` / `server-image.yml`. **Still open:** pushes to `main` touching `packages/sim/**` still run `bun run verify` 3× independently across [ci.yml:128](file:///D:/Projects/battle-pets/.github/workflows/ci.yml#L128), [deploy.yml:136](file:///D:/Projects/battle-pets/.github/workflows/deploy.yml#L136), and [server-image.yml:73](file:///D:/Projects/battle-pets/.github/workflows/server-image.yml#L73). |
| **#5 [P1] Dominated Ring Craft, thin care payoff, exposed dummy Live PvP** | **Resolved (with UX debt)** | Ring Craft is now `primary: "def", trickle: "hp"` ([packages/sim/src/training.ts:54-60](file:///D:/Projects/battle-pets/packages/sim/src/training.ts#L54-L60)); Sharp form grants `+2 ATK` ([packages/sim/src/form.ts:47-53](file:///D:/Projects/battle-pets/packages/sim/src/form.ts#L47-L53)); Live PvP uses real cloud-save rosters + 20 Hz server ticker behind `VITE_ENABLE_LIVE_PVP` ([apps/client/src/live/invite.ts:261-262](file:///D:/Projects/battle-pets/apps/client/src/live/invite.ts#L261-L262)). |
| **#6 [P1] Synchronous main-thread voxelization** | **Resolved** | Off-thread Vite module worker with 64-entry LRU cache, coalescing, cancellation, and one-warning sync fallback in [apps/client/src/voxel/broker.ts:104-365](file:///D:/Projects/battle-pets/apps/client/src/voxel/broker.ts#L104-L365). |
| **#7 [P2] Unpaginated `/ghosts`, unvalidated ghosts/scores, no rate limits** | **Resolved** | Pagination + compact previews in [apps/server/src/ghost/routes.ts:91-109](file:///D:/Projects/battle-pets/apps/server/src/ghost/routes.ts#L91-L109); sim replay verification in [apps/server/src/ghost/routes.ts:73-77](file:///D:/Projects/battle-pets/apps/server/src/ghost/routes.ts#L73-L77); save-derived score verification in [apps/server/src/leaderboard/routes.ts:53-57](file:///D:/Projects/battle-pets/apps/server/src/leaderboard/routes.ts#L53-L57); shared `http/body.ts`, `http/pagination.ts`, `http/rate-limit.ts`. |
| **#8 [P2] Rigid 12 KB module cap & oversized CSS/harness** | **Resolved** | Caps raised to 16 KB (client/sim/CSS/harness), 12 KB (server), 24 KB (voxel), and CSS/harness modules split (see `RM-31` in `conductor/roadmap.md`). |
| **#9 [P2] Docs drift, 1,116-line `tech-stack.md`, 398 tracked PNGs** | **Partially Resolved** | `tech-stack.md` condensed to 292 lines; `README.md` synced; `scripts/doc-truth.test.ts` added; tracked PNGs reduced from 398 → **128** (all under `docs/`). **Still open:** 44 stray untracked `*.png` files still litter the repo root (`chips-1280.png`, `cup-*.png`, `spar-*.png`, `phase5-*.png`), and 128 mockup/doc PNGs remain in git. |
| **#10 [P2] No SQLite backups / abrupt SIGTERM** | **Resolved** | `scripts/backup/db.ts` + `docs/runbooks/sqlite-backup.md` + `SIGINT`/`SIGTERM` clean shutdown in [apps/server/src/main.ts:43-64](file:///D:/Projects/battle-pets/apps/server/src/main.ts#L43-L64). |

---

## 3. Signature Craft Gaps & Dissections (Ranked P0 / P1 / P2 / P3)

### P0 — Experiential Dealbreakers (Directly Break First-Impression & Core Fantasy)

#### P0-1. Half the Audio Library Is Dead Code, Emotional Milestones Are Silent, and Audible Assets Clash Tonally
- **Dimension:** 4 — Audio, Soundscape & Musical Identity
- **Evidence:**
  - [apps/client/src/audio/cues.ts:131-152](file:///D:/Projects/battle-pets/apps/client/src/audio/cues.ts#L131-L152): `cueForPresentationEvent` (`ui-navigate`, `ui-confirm`, `cup-transition`, `evolution`, `graduation`, plus `-calm` variants) has **zero production callers** anywhere in `apps/client/src/`.
  - [apps/client/src/app/hud-screen.ts:148-174](file:///D:/Projects/battle-pets/apps/client/src/app/hud-screen.ts#L148-L174) & [apps/client/src/app/screens.ts:158-247](file:///D:/Projects/battle-pets/apps/client/src/app/screens.ts#L158-L247): Evolution plays only `dawn-chime`; graduation, egg hatching, and starter drafting play complete silence.
  - [apps/client/src/app/arena.ts:58,67](file:///D:/Projects/battle-pets/apps/client/src/app/arena.ts#L58-L67) & [apps/client/src/app/audio.ts:42](file:///D:/Projects/battle-pets/apps/client/src/app/audio.ts#L42): `beds.setScene("cup")` is **never called**; the bundled 586 KB `public/audio/music/cup.ogg` is dead weight.
  - [apps/client/src/audio/cueUrls.ts:46-74](file:///D:/Projects/battle-pets/apps/client/src/audio/cueUrls.ts#L46-L74) & [apps/client/src/audio/cues.ts:68,75-78](file:///D:/Projects/battle-pets/apps/client/src/audio/cues.ts#L68-L78): Bundled `melee-hit-1.ogg`, `melee-hit-2.ogg`, `fire-1.ogg` are unreferenced even in `cueUrls.ts`; `ko-bell` and `verdict-1` are never returned by `cueForStep`; whiffs return `null`.
  - [apps/client/public/audio/CREDITS.md:8-40](file:///D:/Projects/battle-pets/apps/client/public/audio/CREDITS.md#L8-L40): Every elemental projectile (Water, Plant, Earth, Wind, Electric, Fire) fires Kenney Sci-Fi `laserLarge_000.ogg`; `evolution.ogg` is Kenney UI `switch30.ogg`; `graduation.ogg` is `switch38.ogg`; music mixes a medieval lute ("Peasant Theme"), an 8-bit chiptune ("8-Bit Victory Loop"), and a synth battle track.
  - [apps/client/src/audio/playCue.ts:31-35](file:///D:/Projects/battle-pets/apps/client/src/audio/playCue.ts#L31-L35), [apps/client/src/audio/musicBeds.ts:29-39,242-255](file:///D:/Projects/battle-pets/apps/client/src/audio/musicBeds.ts#L29-L39), [apps/client/src/app/runtime.ts:55-61](file:///D:/Projects/battle-pets/apps/client/src/app/runtime.ts#L55-L61): `cloneNode(true)` on `HTMLAudioElement` per hit (fragile on iOS Safari), a permanent 100 ms `setInterval` staircase fade, and hidden-tab pause never suspends `audio.beds` (music keeps playing in background tabs).
- **Player Impact:** Key emotional climaxes (drafting, evolving, graduating, hatching) land silently; every water splash and boulder toss sounds like a sci-fi laser; switching tabs leaves battle music blaring.
- **Why It Fails the Sandfall Bar:** *Clair Obscur* proves audio is 50% of emotional identity — cohesive instrumentation, motif callbacks, ambient beds, and musical escalation. Unwired CC0 switches + sci-fi lasers on a cozy voxel ranch destroy immersion in 10 seconds.
- **Actionable Fix:** Migrate playback to a lightweight Web Audio API `AudioContext` mixer (sample-accurate gain ramps, pitch/gain micro-variation across round-robin pools, zero `setInterval` polling, tab-visibility suspend); wire all milestone/UI/cup cues (`evolution`, `graduation`, `hatch`, `promotion`, `cup` bed); replace mismatched SFX with cohesive elemental sound families (6 elements + whiff whoosh + crowd gasp/cheer ambient beds + bespoke evolution/promotion/KO stingers); unify music around one acoustic-folk-meets-sports-anthem palette.
- **Effort:** `L` (wiring + tab pause + round-robin: `S`; Web Audio mixer + cohesive elemental/ambient/musical overhaul: `L`).

#### P0-2. First-Frame Starter Screen Hides the 3D World and Shows Zero Creatures
- **Dimension:** 1 — First-Frame Hook, Onboarding & FTUE
- **Evidence:**
  - [apps/client/src/starter.css:5-24](file:///D:/Projects/battle-pets/apps/client/src/starter.css#L5-L24): `.starter-overlay:not(.graduation-overlay)` covers `inset: 0` with an opaque/92% brown gradient (`var(--espresso-surface) 92%` → `var(--espresso-deep)`), completely obscuring the golden-hour 3D ranch already running behind it.
  - [apps/client/src/starter.ts:24-77](file:///D:/Projects/battle-pets/apps/client/src/starter.ts#L24-L77): Cards display only a flat SVG element crest (`crest(species.element)`), zero 3D creature preview or rendered icon, and literally duplicate the name twice stacked (`element.textContent = "${species.element} · ${species.displayName}"` above `name.textContent = species.displayName`, lines 44–49).
  - [apps/client/src/starter.ts:71-73,115-125](file:///D:/Projects/battle-pets/apps/client/src/starter.ts#L71-L73): `click` immediately commits `handlers.onChoose(species.id)` while `pointerenter`/`focus` only highlights a border — on touchscreens, tapping a card to inspect it drafts it immediately with zero preview or confirmation.
  - [apps/client/src/main.ts:302-313](file:///D:/Projects/battle-pets/apps/client/src/main.ts#L302-L313): Choosing a starter removes the overlay and calls `sceneSync.syncScene()` with no hatch/arrival ceremony, no camera swoop, and no sound cue.
  - [apps/client/src/starter.ts:104-106](file:///D:/Projects/battle-pets/apps/client/src/starter.ts#L104-L106): Copy reads *"Three young partners are waiting in the warm grass"* while the opaque overlay hides both the grass and the creatures.
- **Player Impact:** A first-time visitor lands on a dark SaaS-like 3-column form instead of a living golden-hour voxel world, picks a creature blind without ever seeing what it looks like, and experiences an abrupt pop-in.
- **Why It Fails the Sandfall Bar:** Breakout games win the player in the first 5 seconds with unmistakable visual atmosphere and emotional framing. Hiding your strongest visual asset (live 3D voxel creatures in golden-hour grass) behind a 92%-opaque modal wastes your entire hook.
- **Actionable Fix:** Turn Draft Day into an in-world 3D ceremony: place all 3 starters live in the sunlit ranch clearing (or spotlight the focused starter on the live grass with a transparent bottom-docked selection ribbon); make tap/click select + focus-orbit the creature with an idle chirp/animation, and reserve the explicit CTA (`Begin with Ember Drake`) for commitment; fix the duplicate stacked name; play a joyful arrival/greeting animation + audio stinger on confirm.
- **Effort:** `M`

#### P0-3. Hit-Stop Is Dead on All Melee Hits, Desynced on Ranged Hits, and the Default Camera Strips Battle Drama
- **Dimension:** 3 — Game Feel, Combat Juice & Spectacle
- **Evidence:**
  - [apps/client/src/dense-playback.ts:122,171-176](file:///D:/Projects/battle-pets/apps/client/src/dense-playback.ts#L122-L176): Comment explicitly notes `Camera punch only — dense playback never freezes the stream`. Every HP drop in dense playback (which powers 100% of Spar, Cup, and Live PvP fights) calls `io.effects.spawnBurst(c.group.position, undefined)` (neutral untinted dust, zero element color!) and `io.shake(...)`, **never calling `hitStop.trigger`**.
  - [apps/client/src/staging.ts:361-376](file:///D:/Projects/battle-pets/apps/client/src/staging.ts#L361-L376): In `denseMode`, `applyStep` drops `melee`, `stagger`, `knockback`, and `down` choreography — only forwarding `projectile` and `impact`.
  - [apps/client/src/dense-runner.ts:119-125](file:///D:/Projects/battle-pets/apps/client/src/dense-runner.ts#L119-L125): Even when a ranged `impact` does trigger the 90 ms `HitStop`, `dense-runner` never checks `isHitStopActive()`, so `elapsedMs` keeps advancing the 50 Hz stream through the freeze while shaders/effects pause — desyncing bodies from FX.
  - [packages/sim/src/state.ts:207](file:///D:/Projects/battle-pets/packages/sim/src/state.ts#L207) & [apps/client/src/camera/rig.ts:365-372,438](file:///D:/Projects/battle-pets/apps/client/src/camera/rig.ts#L365-L372): Fresh saves default to `arenaCamera: "spectator"`, which explicitly disables the establishing shot, tracking, KO orbit, AND all camera shake (`arenaStyle !== "spectator"`).
  - [apps/client/src/camera/rig.ts:44](file:///D:/Projects/battle-pets/apps/client/src/camera/rig.ts#L44): Even if a player digs into Settings to enable `cinematic` or `broadcast`, `MAX_ARENA_SHAKE = 0.012` world units at `8–12` units distance produces ~1 pixel of tremor — physically imperceptible.
- **Player Impact:** Battles look floaty and polite rather than kinetic. Heavy blows and KOs lack freeze-frame punctuation, melee impacts shed generic grey dust, and every new player's default camera is a rigid, shake-free security-cam feed.
- **Why It Fails the Sandfall Bar:** *Clair Obscur* turns turn-based/structured combat into theater through decisive hit-stop, directional camera kicks, expressive KO framing, and readable impact feedback. Apex League's sim actually has rear counters, poise breaks, and heavy knockbacks, yet the presentation flattens them.
- **Actionable Fix:** Gate `dense-runner.ts` `dt` to `0` when `isHitStopActive()` (so stream + effects + shaders freeze on one beat); trigger tiered hit-stop (`45 ms` heavy / `120 ms` KO) and attacker-element bursts/sparks from `dense-playback.ts`; raise `MAX_ARENA_SHAKE` to a felt `0.06–0.10` with snappy rotational roll punch; allow subtle shake + KO slow-zoom even in `spectator`, or promote an improved containment-safe `cinematic` (or dynamic `broadcast`) as the default for full-motion players.
- **Effort:** `M`

---

### P1 — Major Craft & Retention Gaps

#### P1-1. Pervasive 7–9 px Ranch Typography, Raw Debug-Style Button Copy, and Cramped Mobile Controls
- **Dimension:** 6 — UI/UX Craft, Accessibility & Mobile Polish
- **Evidence:**
  - [apps/client/src/ranch.css:130,235,248,315,337,421,433](file:///D:/Projects/battle-pets/apps/client/src/ranch.css#L130-L433): Desktop ranch HUD uses `7.5px` (`.train-kicker`), `8px` (`.pet-kicker`, `.care-btn .kit-button-state`, `.ribbon-train .kit-button-state`), `8.5px` (`.care-btn .kit-button-name`), `9px` (`.dock-graduate`), and `10px` (`.advance-summary`). `.care-btn .kit-button-state` forces `"Unavailable · 1 AP · Not unwell — save the medicine."` into `max-width: 64px` with `overflow-wrap: anywhere`!
  - [apps/client/src/ranch-responsive.css:65,89,141,191,228-235,256,266,311-365](file:///D:/Projects/battle-pets/apps/client/src/ranch-responsive.css#L65-L365): Mobile portrait (`393×852`) shrinks labels down to **`7px`** (`.hud-rail > .kit-chip .kit-chip-label`, `.pet-kicker`, `.stat-label`) and `7.5–8.5px` across the day meter, care buttons, and partner folio.
  - [apps/client/src/ranch-responsive.css:323-325](file:///D:/Projects/battle-pets/apps/client/src/ranch-responsive.css#L323-L325) & [apps/client/src/ranch.css:555,567](file:///D:/Projects/battle-pets/apps/client/src/ranch.css#L555-L567): `.rename-button` and `.folio-close` are `36×36px` (`<44px` touch floor); `.pet-folio` and `.picker` cap at `max-height: calc(100dvh - 540px)` (collapsing to `127px` on 667px phones); [apps/client/src/ranch-responsive.css:452-455](file:///D:/Projects/battle-pets/apps/client/src/ranch-responsive.css#L452-L455) sets `display: none` on `.kit-button-state` in short landscape (`852×393`), hiding touch rejection reasons.
  - [apps/client/src/app/hud-screen.ts:62-80](file:///D:/Projects/battle-pets/apps/client/src/app/hud-screen.ts#L62-L80): `.advance-summary` appends a 120-character concatenated string (`"No program assigned · 3 AP unspent — resets at dawn · Ration not served tonight · Growth 1 of 3 conditions met"`) raw below the ribbon with no surface plate.
  - [apps/client/src/starter.css:52,167,188,205](file:///D:/Projects/battle-pets/apps/client/src/starter.css#L52-L205): Starter screen uses `8.5px`–`10px` move chips and kickers.
- **Player Impact:** The ranch looks squinty and cluttered with machine-generated status prose; mobile players hit sub-44 px buttons and tiny 7 px rail labels.
- **Why It Fails the Sandfall Bar:** Crisp, purposeful UI has zero visual noise and enforces a strict typographic floor (`≥11–12px`). Putting `"Ready · 1 AP"` and `"Unavailable · 1 AP · Not unwell..."` inline on every icon button is spec-checklist accretion, not craft.
- **Actionable Fix:** Enforce an `11px` minimum font floor across **all** surfaces (not just `.app-in-arena`) via a UI-harness assertion; replace per-button verbose `.kit-button-state` paragraphs with clean icon + 1-word label + compact `1 AP` pill, and surface disabled reasons in the shared whisper toast on tap (keeping `aria-describedby`/tooltip for a11y); fold `.advance-summary` into an Advance Day popover/preview or concise icon badges; raise all mobile ranch buttons to `≥44×44px` and compute popover `max-height` from actual safe space (`calc(100dvh - 280px)`).
- **Effort:** `M`

#### P1-2. Battles Lack Readable Combat Telemetry (Damage Numbers, Effectiveness Callouts, Move Banners, Poise/Stamina)
- **Dimension:** 3 — Game Feel, Combat Juice & Spectacle
- **Evidence:**
  - [apps/client/src/battleHud.ts:68-237](file:///D:/Projects/battle-pets/apps/client/src/battleHud.ts#L68-L237): `BattleHud` renders only Fighter Name + HP bar, a center `VS` range chip (hidden entirely on phones via [apps/client/src/arena-hud-lanes.css:178-180](file:///D:/Projects/battle-pets/apps/client/src/arena-hud-lanes.css#L178-L180)), and a single lower-third text ticker.
  - [packages/sim/src/battle/continuous/](file:///D:/Projects/battle-pets/packages/sim/src/battle/continuous/) computes rich tactical mechanics — type advantage/resistance, rear-angle counters (`1.875×`), poise breaks, stamina drain, move cooldowns, and fence pins — yet NONE of these surface visually on the battlefield as 3D-projected floating damage numbers, `"SUPER EFFECTIVE!"` / `"COUNTER!"` / `"GUARD BREAK!"` popups, move-name callout badges, or stamina/poise micro-bars.
- **Player Impact:** Because the player is a *spectator* ("battles are the exam"), understanding *why* their build won or lost requires opening the scrolling text log after the fight instead of reading the drama live on screen.
- **Why It Fails the Sandfall Bar:** Spectator auto-battlers live or die by instant readability. Without floating damage numbers, effectiveness cues, and move callouts, every blow looks mathematically opaque.
- **Actionable Fix:** Add a lightweight DOM/canvas overlay projected from 3D fighter world positions for floating damage numbers (sized/colored by normal, crit/rear-counter, super-effective, resisted), brief move-name banners above the caster on special windup, and a sleek poise/stamina sub-bar beneath each fighter's HP bar (plus keep a compact range indicator visible on mobile).
- **Effort:** `M`

#### P1-3. All Six Authored Bosses Recycle Only the 3 Starters & Duplicate Stat Blocks Across Tiers
- **Dimension:** 5 — World, Narrative, Characters & Copy Craft (& 7 — Core Loop Depth)
- **Evidence:**
  - [packages/sim/src/bosses.ts:75-183](file:///D:/Projects/battle-pets/packages/sim/src/bosses.ts#L75-L183): Despite shipping 30 species across 6 elements and 60 earned champion branches, all 6 bosses are `"legacy"`-branch starters:
    - Bronze gate **Sear Marshal Koda** (lines 78–89) and Gold III **Cinder Abbot Fenn** (lines 145–156) are both `fire_drake` with **literally identical stats** (`{ hp: 178, atk: 13, def: 10, spd: 12 }`).
    - Silver III **Verdant Dame Hesse** (lines 95–106) and Gold I / Legend gate **Grove Sovereign Thessa** (lines 162–173) are both `plant_ox` with **literally identical stats** (`{ hp: 193, atk: 11, def: 13, spd: 8 }`).
    - Silver→Gold gate **Squall Herald Delmar** (lines 128–139), whose intro reads *"rolls in on a gust — Gold lies past the squall"*, fights as a **`water_axolotl`** instead of a Wind species (`zephyr_falcon` / `galeheron`)!
  - [apps/client/src/hud/copy-care.ts:251-254](file:///D:/Projects/battle-pets/apps/client/src/hud/copy-care.ts#L251-L254): `flavorCallout` only exists for `water` (`"hums a contented bubble song"`); the other 5 elements return `""`.
  - [apps/client/src/morning-after/copy.ts:34](file:///D:/Projects/battle-pets/apps/client/src/morning-after/copy.ts#L34): Hardcodes `"let her enjoy it today"` for genderless creatures.
- **Player Impact:** Climbing from Bronze to Legend feels like fighting the same 3 tutorial creatures in a trench coat with flat power scaling, wasting the 27 unlockable/discovery species that players should be excited to aspire toward.
- **Why It Fails the Sandfall Bar:** Bosses are the emotional anchors of a ladder. Meeting a Wind-element Zephyr Falcon or an Electric Storm Hound or a mastery-line Cinder Phoenix at a promotion gate makes the player immediately want to earn/breed it.
- **Actionable Fix:** Re-cast the 6 bosses across all 6 elements and showcase earned champion branches (e.g., Delmar → `zephyr_falcon` Wind, Hesse → `whistlefern`/`bloom_stag` Plant, Fenn → `moor_cinder`/`cinder_phoenix` Fire, plus Electric `storm_hound` and Earth `basalt_tortoise` bosses) with progressive Gold/Legend stat & loadout identities verified against `bun run balance`; add species/element idle flavor lines for all 6 elements; fix the `"her"` pronoun in `morning-after/copy.ts:34`.
- **Effort:** `M`

#### P1-4. HP Inheritance Floor Is Mathematically Dead, and the 60-Day Career Wall Starves Hours 1–3 Replay Pull
- **Dimension:** 7 — Core Loop Depth, Balance, Economy & Replay Pull
- **Evidence:**
  - [packages/sim/src/legacy/inheritance.ts:21,52-60](file:///D:/Projects/battle-pets/packages/sim/src/legacy/inheritance.ts#L21-L60): `INHERITANCE_FRACTION = 0.5` is clamped into `[lo, hi]`. Because creature HP bounds are `138–193` (e.g., Ember Drake `[145, 178]`, [packages/sim/src/species/starters.ts:27](file:///D:/Projects/battle-pets/packages/sim/src/species/starters.ts#L27)), even a maxed Day-60 champion with `~190` effective HP produces `0.5 × 190 = 95`, which clamps right back to `lo = 145` — **zero HP inheritance floor** across the entire roster (comment on lines 52–54 even cites the pre-doubling `~100 HP` scale!).
  - [packages/sim/src/legacy/graduation.ts:20](file:///D:/Projects/battle-pets/packages/sim/src/legacy/graduation.ts#L20) & [packages/sim/src/evolution.ts:138,150](file:///D:/Projects/battle-pets/packages/sim/src/evolution.ts#L138-L150): `EVOLUTION_DAY = 10`, `CHAMPION_EVOLUTION_DAY = 25`, `GRADUATION_DAY = 60`. Between Day 25 and Day 60 (35 consecutive days!), a champion has no further evolution, caps training early (`+6` cap), and repeats the exact same 4 care clicks + 4 training choices just to reach Day 60 to unlock retirement — and breeding its 21 discovery species requires retiring **two** 60-day champions (~120 in-game days!).
- **Player Impact:** The middle-game (Days 26–60) turns into repetitive clicking with zero new raising levers, breeding's coolest system (21 discovery species + affinity drift) is locked hours behind an artificial age wall, and retiring a beloved champion fails to move the HP floor at all.
- **Why It Fails the Sandfall Bar:** Tight indie pacing respects player time and delivers meaningful escalation every 15–20 minutes. Making the player grind 35 uneventful post-champion days for a broken HP floor kills hours 1–5 retention.
- **Actionable Fix:** Re-anchor inheritance math to normalized bound position (e.g., `lo + (hi - lo) * fraction` or `0.85×` HP fraction within bounds) so high-HP champions genuinely pass an elevated HP floor; lower `GRADUATION_DAY` (e.g., `35–42` days, or unlock optional early retirement once a champion wins a tier title/promotion) so players experience their first breeding discovery within their first 45–60 minutes; introduce mid-career raising texture (specialty rations/meals, rival sparring invitations, weather/event days, or training breakthroughs that alter move traits).
- **Effort:** `M`

#### P1-5. Move FX Distinctiveness Stops After 5 Fire Moves — Other 5 Elements Share Generic Projectile Shapes
- **Dimension:** 3 — Game Feel, Combat Juice & Spectacle (& 2 — Art Direction)
- **Evidence:**
  - [apps/client/src/move-fx/looks.ts:116-143](file:///D:/Projects/battle-pets/apps/client/src/move-fx/looks.ts#L116-L143): `MOVE_SHOT_LOOK` contains **only 5 overrides**, all 5 in Fire (`spark`, `flare_dart`, `cinder_shot`, `blaze_bolt`, `pyre_lance`).
  - [apps/client/src/move-fx/looks.ts:59-103](file:///D:/Projects/battle-pets/apps/client/src/move-fx/looks.ts#L59-L103): All 10 Electric moves (from `static_jolt` to `gigavolt` and `thunder_clap`) use `SHOT_LOOKS.electric = { geometry: "orb", arc: 1, trail: "orbs" }` — a plain ball with zero wobble, spin, glow, or lightning fork! All 10 Water moves use the same `teardrop`, all 10 Plant moves the same `seedCluster`, all 10 Earth moves the same `boulder`, all 10 Wind moves the same `streak`.
  - [apps/client/src/move-fx/moves/electric.ts](file:///D:/Projects/battle-pets/apps/client/src/move-fx/moves/electric.ts) & [water.ts](file:///D:/Projects/battle-pets/apps/client/src/move-fx/moves/water.ts): Differentiation across non-Fire moves relies almost entirely on puff count, burst radius, and timing tweaks over identical silhouettes.
- **Player Impact:** Fire feels bespoke and authored; Electric's signature `gigavolt` beam looks like an enlarged smooth yellow ball, and Water/Plant/Earth/Wind finishers feel visually interchangeable.
- **Why It Fails the Sandfall Bar:** *Clair Obscur* gives every signature skill unmistakable silhouette choreography. Having Fire receive 5 custom geometries while the other 50 specials share 5 generic primitives feels unfinished.
- **Actionable Fix:** Give Electric its own crackling `fork`/bolt-arc geometry (not `orb`), and author at least 2–3 signature geometry families per remaining element (e.g., Water wave-crest & vortex ring; Plant razor-thorn & root-spike; Earth seismic fissure & meteor shard; Wind crescent-blade & cyclone funnel) so tier-3 finishers and Wave-6 mastery moves read unmistakably on screen.
- **Effort:** `M`

---

### P2 — Polish, Cohesion & Technical Hardening Gaps

#### P2-1. Uncapped `devicePixelRatio` Threatens Mobile Frame Rates Under Arena Bloom + Grade + Shadows
- **Dimension:** 8 — Technical Craft, Performance, Reliability & Testing
- **Evidence:**
  - [apps/client/src/scene-setup.ts:76](file:///D:/Projects/battle-pets/apps/client/src/scene-setup.ts#L76) & [apps/client/src/scene/frame.ts:192](file:///D:/Projects/battle-pets/apps/client/src/scene/frame.ts#L192): `renderer.setPixelRatio(window.devicePixelRatio)` with no cap.
  - Combined with `EffectComposer` + `UnrealBloomPass` + `ArenaGrade` `ShaderPass` ([apps/client/src/scene-setup.ts:111-130](file:///D:/Projects/battle-pets/apps/client/src/scene-setup.ts#L111-L130)), `1024×1024` shadow maps (`scene-setup.ts:169`, `arena.ts:111`), and `3,200` double-sided instanced grass tufts ([apps/client/src/atmosphere/grass.ts:25,230](file:///D:/Projects/battle-pets/apps/client/src/atmosphere/grass.ts#L25)), a 3× DPR phone (iPhone 15 Pro / modern Android) renders **9× the pixel count** on every post-processing pass.
- **Player Impact:** Thermal throttling, battery drain, and sub-30 fps arena stutters on real mobile hardware (still unverified per parked `RM-2`).
- **Why It Fails the Sandfall Bar:** Rock-solid 60 fps responsiveness on mobile is table stakes for a browser game.
- **Actionable Fix:** Cap `renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))` (and optionally `1.5` when `EffectComposer` is active on touch/mobile), and profile frame time during the `RM-2` real-device pass.
- **Effort:** `S`

#### P2-2. Ranch Atmosphere Is Static Forever — No Day/Night Progression, Weather, or World Life
- **Dimension:** 2 — Art Direction, Lighting, Voxel Identity & Visual Cohesion
- **Evidence:**
  - [apps/client/src/atmosphere/palette.ts:14-31](file:///D:/Projects/battle-pets/apps/client/src/atmosphere/palette.ts#L14-L31) & [apps/client/src/scene-setup.ts:24-36,166](file:///D:/Projects/battle-pets/apps/client/src/scene-setup.ts#L24-L36): Sky stops, sun direction, fog, and lights are frozen constants (`THREE.NoToneMapping`, static golden-hour dusk); `Advance Day` changes a numeral in the top bar without visually transitioning through twilight/sleep/dawn!
  - [apps/client/src/scene/dressing.ts:154-160](file:///D:/Projects/battle-pets/apps/client/src/scene/dressing.ts#L154-L160): Fixed ranch landmarks are just 2 broadleaf trees, 3 rocks, and a conditional food pile — no wooden fence/archway, no training post/dummy reflecting the assigned program, no cup-day festival banners, no trophy/pedestal reflecting ladder tier!
  - [apps/client/src/arena/crowd.ts:207-225](file:///D:/Projects/battle-pets/apps/client/src/arena/crowd.ts#L207-L225): Smooth `CapsuleGeometry` + `SphereGeometry` spectators clash visually against the crisp faceted voxel aesthetic of the fighters.
  - [apps/client/src/creature-fx/looks.ts:36-41](file:///D:/Projects/battle-pets/apps/client/src/creature-fx/looks.ts#L36-L41): Only rare `gilded` creatures receive custom shader rim/sheen; 99% of creatures render with flat `MeshLambertMaterial` and no Fresnel rim or subtle specular response.
- **Player Impact:** Day 1, Day 7 (Cup Day), Day 25 (Champion), and Day 60 (Legend) all look visually identical on the ranch; pressing "Advance Day" feels like incrementing a spreadsheet counter rather than living through a sunset and sunrise.
- **Why It Fails the Sandfall Bar:** Sandfall worlds *breathe* with time, mood, and player milestones. The environment should tell the story of your progress without a single sentence of UI copy.
- **Actionable Fix:** Add a crisp 0.9 s dusk→starlight→dawn sky/light sweep on `Advance Day` (with a subtle morning/noon/dusk sun shift as AP spends 3→2→1→0!); spawn a diegetic voxel training prop matching tonight's program + cup-eve festival pennants + a ladder-tier banner/trophy on the ranch; add subtle warm Fresnel rim-light to all creature materials; switch arena spectators to faceted low-poly/voxel silhouettes so the arena matches the creature art direction.
- **Effort:** `L`

#### P2-3. Live PvP Lacks Basic Social Friction-Eliminators & Any Mid-Fight Coaching Interaction
- **Dimension:** 7 — Core Loop Depth & 6 — UI/UX Craft
- **Evidence:**
  - [apps/client/src/live/panel.ts:116-135](file:///D:/Projects/battle-pets/apps/client/src/live/panel.ts#L116-L135): Displays room code as plain `<strong>` text with **no Copy button** and **no shareable `?room=CODE` deep-link**; after a bout ends, there is **no Rematch button** (players must close, create a fresh code, resend, and re-ready).
  - [apps/client/src/live/invite.ts:392-395](file:///D:/Projects/battle-pets/apps/client/src/live/invite.ts#L392-L395) & [apps/client/src/live/protocol.ts:127-129](file:///D:/Projects/battle-pets/apps/client/src/live/protocol.ts#L127-L129): Client sends `basicIntent()` (`{ doctrine: null, triggers: ["basic"] }`) on a 50 ms interval — the protocol already supports live `doctrine` switches and `triggers`, yet the UI exposes **zero live coaching buttons** (e.g., switch Aggro/Guard/Kite doctrine or call a timeout/push) and zero pre-fight opponent preview or `3-2-1` countdown.
- **Player Impact:** Hosting a Live Spar with a friend is clunky (manual code transcription, full room teardown per match) and feels identical to watching a pre-baked Spar replay with network latency.
- **Why It Fails the Sandfall Bar:** If a multiplayer mode ships in production (`APEX_ENABLE_LIVE_PVP=1`), it should feel effortless to invite a friend and give both coaches a thrilling reason to watch live together.
- **Actionable Fix:** Add 1-click Copy Code + `?room=` URL auto-join, a Rematch button on the verdict screen, a 3-second pre-fight matchup face-off card, and optional live coach-call buttons (switching `doctrine` in real time using the existing `LiveIntent` wire field — zero protocol bump!).
- **Effort:** `M`

#### P2-4. UI Regression Blind Spots & Residual CI/Repo Drag
- **Dimension:** 8 — Technical Craft, Performance, Reliability & Testing
- **Evidence:**
  - [scripts/ui-regression/run.ts:6-13](file:///D:/Projects/battle-pets/scripts/ui-regression/run.ts#L6-L13): Matrix covers `starter-ranch`, `ranch-accordion`, `modal-focus`, `spar-arena`, and `mature-ranch` — **zero automated browser cells** cover Live PvP, Nursery/Breeding, Graduation send-off, Evolution ceremony, Cup Coaching Room, or `reducedMotion: true` rendering.
  - [scripts/ui-regression/run-cell-mature.ts:103-116](file:///D:/Projects/battle-pets/scripts/ui-regression/run-cell-mature.ts#L103-L116): Even with the seeded `mature-ranch-v27.json` fixture, `mature-ranch` still runs a non-deterministic loop up to `MAX_CUP_CYCLES = 16`.
  - [apps/client/src/ranch-responsive.css](file:///D:/Projects/battle-pets/apps/client/src/ranch-responsive.css): The UI harness does not enforce the `≥11px` font floor or `≥44px` touch floor outside `.app-in-arena`, allowing P1-1's 7 px labels and 36 px buttons to pass green.
  - `.github/workflows/ci.yml:128`, `deploy.yml:136`, `server-image.yml:73`: Pushes to `main` touching `packages/sim/**` execute `bun run verify` three separate times in parallel workflows; `deploy.yml:198-200` still installs `@playwright/cli` globally instead of reusing the repo's pinned `playwright`.
  - Repo hygiene: **44 stray untracked `*.png` screenshots** sit in the repo root (and 128 PNGs remain tracked under `docs/`).
- **Player Impact:** Regressions in late-game flows (Nursery, Graduation, Live PvP) and ranch typography/tap-target floors slip straight into production undetected.
- **Actionable Fix:** Add seeded regression cells for Nursery/Graduation, Cup Coach Room, Live PvP (mocked/local WS), and reduced-motion; extend font-floor (`≥11px`) and touch-target (`≥44px`) probes to all ranch & starter views; seed `mature-ranch` directly to the Silver-promotion cup step; clean up the 44 stray root PNGs (and add `/*.png` to `.gitignore`).
- **Effort:** `M`

---

### P3 — Elevating Details

#### P3-1. No 3D Creature Portraits/Thumbnails in Collection, Stable, Nursery, or Hall of Fame
- **Dimension:** 2 — Art Direction & 6 — UI/UX Craft
- **Evidence:** [apps/client/src/starter.ts:36-40](file:///D:/Projects/battle-pets/apps/client/src/starter.ts#L36-L40), [apps/client/src/graduation/nursery.ts:171-225](file:///D:/Projects/battle-pets/apps/client/src/graduation/nursery.ts#L171-L225), and [apps/client/src/stable.ts](file:///D:/Projects/battle-pets/apps/client/src/stable.ts) represent creatures solely via element icons and text rows, even though `conductor/product.md:67` explicitly envisioned *"rendered 2D icons from the same models"*.
- **Impact:** The 30 distinct voxel species and 60 branch tints disappear into text lists everywhere except the live 3D stage.
- **Fix:** Render cached offscreen WebGL snapshot thumbnails (from the existing workerized voxel pipeline, keyed by `species/stage/branch/seed`) for Starter cards, Stable rows, Nursery parents/egg previews, and Hall of Fame plaques.
- **Effort:** `M`

#### P3-2. Missing Keyboard Shortcuts for Power-User Raising Cadence
- **Dimension:** 6 — UI/UX Craft
- **Evidence:** Daily loop actions (`Feed`, `Rest`, `Treat`, `Play`, `Advance Day`) require tabbing or clicking across the bottom ribbon 60+ times per career; no `1–4` / `Space` / `Enter` day-phase hotkeys exist (guarded against inputs/modals).
- **Fix:** Add opt-in/documented keyboard shortcuts (`1–4` Care, `T` Training, `N` Advance Day) with subtle keycap hints on desktop hover.
- **Effort:** `S`

---

## 4. Top 7 High-Leverage "Stop Scrolling" Upgrades

These are the creative and polish bets that would elevate Apex League from *"impressive portfolio slice"* to *"people actually share screenshots and play for a weekend"*:

1. **Make Draft Day a Living Golden-Hour Clearing Ceremony (P0-2)**
   Drop the opaque brown card wall. Open straight onto the sunlit moss clearing with all three voxel starters playfully idling in the grass, wind sweeping 3,200 blades around them. Hovering/tapping a starter swings the camera smoothly to frame it up close with a signature elemental chirp and animation; confirming triggers a celebratory hop and warm dawn chime. *Instant "stop scrolling" first 5 seconds.*
2. **Cohesive Web Audio Overhaul + Living Soundscapes (P0-1)**
   Kill the medieval/8-bit/sci-fi asset clash and wire the 16 dead cues. Layer a soft ranch meadow wind/chime ambient bed and an arena crowd murmur that swells on big hits and erupts on KOs; give all 6 elements unmistakable audio textures (crackle, splash, rumble, gust, snap, roar); compose/curate one unified warm acoustic-sports musical identity plus spine-tingling Evolution, Promotion, and Hall-of-Fame Retirement fanfares.
3. **True Spectator Combat Theater: Hit-Stop, Damage Popups, Move Cut-Ins & Felt Camera Kicks (P0-3 + P1-2)**
   Sync `dense-runner` to `HitStop` so heavy blows and KOs genuinely freeze the frame (`45–120 ms`) with directional camera kicks, elemental impact sparks, projected floating damage/effectiveness numbers (`SUPER EFFECTIVE!`, `REAR COUNTER!`), and brief stylized move-name banners. Suddenly watching your auto-battler feels like watching a televised anime/sports finals match.
4. **Living Time-of-Day & Milestone-Reactive Ranch (P2-2)**
   Let AP spend subtly move the sun from crisp morning light (3 AP) → high afternoon (2 AP) → deep golden hour (1 AP) → twilight lantern glow (0 AP), and sweep smoothly through starlight into sunrise when you click `Advance Day`. Reflect your choices physically on the ranch: a voxel training dummy/hurdle/ring for tonight's program, festival pennants on Cup Eve, and a bronze/silver/gold/legend championship banner that evolves as you climb.
5. **Re-Cast the 6 Bosses as Iconic All-Element Gatekeepers with Portraits & Banter (P1-3 + P3-1)**
   Turn the 6 bosses from starter clones into unforgettable league rivals riding Storm Hounds, Zephyr Falcons, Basalt Tortoises, and Mastery Champions, introduced with rendered 3D voxel portrait cards, unique arena intro stingers, and tailored pre/post-match quips.
6. **Tighten the Generational Arc + Fix Inheritance Math (P1-4)**
   Fix the dead `0.5×` HP inheritance floor and bring Graduation/Breeding into reach around Day 35–42 (or upon winning a tier title) so players reach the thrilling *"retire + breed a brand-new discovery species with affinity drift"* payoff in their first hour instead of after 120 days of clicking. Add cached 3D voxel portraits across Nursery, Stable, and Hall of Fame.
7. **De-Clutter the Espresso Trailkeeper Ranch HUD to 11px+ Print-Quality Elegance (P1-1)**
   Eliminate every 7–9 px micro-label, purge the 120-character `.advance-summary` dump and 64 px wrapped `"Unavailable · 1 AP..."` button clutter, and enforce `≥44px` touch targets across desktop and mobile. The Espresso Trailkeeper palette is genuinely handsome — letting it breathe like an editorial sports journal will double perceived polish overnight.

---

## 5. Proposed Roadmap Additions (for `conductor/roadmap.md`)

### Disposition of Existing Parked Items (`RM-2`, `RM-3`, `RM-36`)
- **`RM-2` (Hardware device-lab verification pass):** **Promote `Later → Next` (priority `high`)**, depending on the mobile DPR cap + ranch responsive/touch-target polish below, because uncapped 3× DPR bloom/shadows and `36×36px` / `7px` phone ranch chrome must be fixed before spending real-device lab time.
- **`RM-3` (Harden thin species band margins only if relative-matrix drift breaks a row):** **Keep in `Later` (priority `low`)**, unchanged — defensive conditional chore, zero player-facing ROI unless a balance gate trips (re-check naturally when re-casting bosses).
- **`RM-36` (Prototype screen-space outlines, SSAO, depth of field, and floor reflections):** **Refine & Keep in `Later` (priority `low`)** — narrow scope to *"Prototype subtle Fresnel creature rim-lighting and lightweight stylized outlines/AO behind mobile frame-time gates"* (heavy DOF/SSR/SSAO would blow mobile WebGL budgets before DPR capping and art-direction fundamentals land).

### Ordered Roadmap Table (`conductor/roadmap.md` format)

| Bucket | Title | Type | Priority | Depends on | Rationale |
| --- | --- | --- | --- | --- | --- |
| **Now** | Wire dead audio cues, fix hidden-tab music pause, and build Web Audio mixer with cohesive elemental SFX and ambient beds | feature | high | — | P0-1: 16/32 bundled audio files are dead code, evolution/graduation/cup-bed are silent, and sci-fi lasers + 8-bit/medieval loops break immersion. |
| **Now** | Redesign Draft Day starter screen as an in-world 3D clearing ceremony with live creature preview and arrival animation | feature | high | — | P0-2: Current opaque 92% text-card wall hides the 3D ranch and creatures on frame 1, duplicates names, and instant-commits taps. |
| **Now** | Unify dense-battle hit-stop, elemental melee bursts, felt camera kicks, and spectator/cinematic framing defaults | feature | high | — | P0-3: Hit-stop is dead on dense melee hits and desynced in `dense-runner`; default `spectator` strips shake/cuts; `0.012` shake is invisible. |
| **Now** | Enforce 11px+ typography, 44px mobile touch targets, and declutter ranch Compass Ribbon copy | refactor | high | — | P1-1: Ranch HUD/starter ship 7–9 px text, 36×36 mobile buttons, 64 px wrapped rejection strings, and raw 120-char `.advance-summary` clutter. |
| **Now** | Cap WebGL pixel ratio on high-DPI displays and clean stray root verification PNGs | bug | high | — | P2-1 & repo hygiene: Uncapped 3× DPR renders 9× pixels through bloom/grade/shadows on phones; 44 stray root PNGs remain in working tree. |
| **Next** | Add battle readability telemetry: projected floating damage/effectiveness numbers, move cut-in banners, and poise/stamina bars | feature | high | dense-battle hit-stop | P1-2: Spectator battles hide the sim's type advantages, rear counters, poise breaks, and stamina behind an optional text log. |
| **Next** | Fix dead HP inheritance floor, tighten graduation pacing to Day 35–42, and add mid-career raising decisions | feature | high | — | P1-4: `0.5×` HP floor clamps to species min across all 30 species; 60-day age wall gates breeding discovery behind ~120 repetitive days. |
| **Next** | Re-cast all six authored ladder bosses across all six elements and champion branches with distinct stat progression and copy polish | feature | high | — | P1-3: Current bosses clone starters (`Fenn`=`Koda`, `Thessa`=`Hesse`, Wind-themed `Delmar` is a Water Axolotl); fix non-water idle callouts & pronoun bug. |
| **Next** | Expand bespoke move projectile geometries and impact choreography across Water, Plant, Electric, Earth, and Wind | feature | medium | — | P1-5: Only 5 Fire moves have `MOVE_SHOT_LOOK` overrides; Electric `gigavolt` fires a plain `orb` while other elements share single primitives. |
| **Next** | Upgrade Live PvP UX with copy/deep-link invites, rematches, matchup countdown, and live doctrine coaching buttons | feature | medium | — | P2-3: Live PvP lacks frictionless invite/rematch UX and sends constant dummy `basicIntent()` frames despite protocol support for live doctrine switches. |
| **Next** | Expand UI regression coverage to Live PvP, Nursery/Graduation, Cup Coach, reduced motion, and ranch font/touch floors | chore | medium | ranch declutter | P2-4: Mature/social flows and ranch typography/tap-target floors have no automated browser guards; deduplicate triple `verify` runs on `main`. |
| **Next** | **RM-2 (Promoted):** Complete the hardware device-lab verification pass on iOS Safari and Android Chrome | chore | high | DPR cap, ranch declutter | Verify real-device 60 fps frame times, Web Audio unlock, touch targets, safe areas, and save export/import after mobile fixes land. |
| **Later** | Add living time-of-day sky progression, Advance Day twilight/dawn sweep, and milestone-reactive ranch props | feature | medium | — | P2-2: Ranch is frozen at static dusk across all 60 days; AP-driven sun arc and training/cup/trophy props make the world visibly respond to raising. |
| **Later** | Generate cached 3D voxel creature portraits for Stable, Nursery, Hall of Fame, and Boss cards | feature | medium | — | P3-1: Fulfils `product.md` 2D-icons-from-models vision so the 30 species and 60 branch tints shine across collection and breeding UIs. |
| **Later** | Add desktop keyboard shortcuts (`1–4`, `T`, `N`) for rapid daily raising cadence | feature | low | ranch declutter | P3-2: Reduces click fatigue across multi-generation careers with clean keycap hints. |
| **Later** | **RM-36 (Refined):** Prototype subtle Fresnel creature rim-lighting, voxel-consistent arena crowd silhouettes, and optional lightweight outlines/AO behind mobile frame-time gates | chore | low | RM-2 | Raises creature material richness and unifies arena spectator geometry with voxel art direction without blowing mobile GPU budgets. |
| **Later** | **RM-3 (Retained):** Harden thin species band margins only if relative-matrix drift breaks a row | chore | low | — | Defensive conditional maintenance; keep parked unless balance gates report drift. |