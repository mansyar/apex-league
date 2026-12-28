# Apex League — Arena Visibility, Camera & HUD Critique (Antigravity Neon)

- **Date:** 2026-12-29
- **Reviewer:** Antigravity `gemini-4-neon` (delegated visual + source audit from the Conductor control tower)
- **Scope:** Read-only visual and code review of the production arena on `main` / `d7e93d96` (Spar spectator, Cup, Live PvP; desktop 1280×800, phone 393×852 and 852×393, reduced motion).
- **Evidence:** 12 screenshots + `probe-report.json` at `C:\Users\Ansyar\AppData\Local\Temp\opencode\arena-critique\` (baseline); source thread `thread:delegated-task:command%3Amcp%3A287a114b-0f73-4a9b-afbf-0cd0fb5f93bb%3Adelegate-task%3A45af660d-2bb4-46e5-ab62-43db5929e5ab`, item `turn-item:provider:antigravity:native-item:provider-instance%3Aantigravity%3A9d9f59e8-450e-4c3f-9fab-226bd40c1dac%3Aturn%3A1%3Aassistant%3Amessage%3Astep-222`.
- **Resolution:** Tracked in `conductor/tracks/20261229-arena-visibility-camera-hud-fix/` (branch `fix/20261229-arena-visibility-camera-hud-fix`); after-cells in `.conductor/evidence/phase-1/after/` and `.conductor/evidence/phase-3/after/`, camera cells in `.conductor/evidence/20261222-arena-spectator-view/`, motion/HUD cells in `.conductor/evidence/phase-3/arena-evidence/`.

## Verdict

**C+ — Strong engineering scaffolding undermined by severe visual-layer regressions in production.** The deterministic `@apex/sim` core, 50 Hz `FightStream`, and 16 KB module-cap discipline remain sound. The arena presentation layer, however, had drifted into an unreadable dark scrim, oversized legacy FX, a gutted spectator camera, conflicting HUD/control geometry, and dead reduced-motion code. The fixed baselines below are already verified green in Phases 1–2; this document condenses the full critique and binds the remaining work to measurable acceptance criteria.

| # | Criterion | Grade | Summary |
| --- | --- | --- | --- |
| 1 | Visual & FX legibility | **D+** | 62% dark Espresso scrim over the court; bloom washout; unscaled legacy FX dwarf fighters (`MM_TO_WORLD = 0.0008`) |
| 2 | Camera | **D+** | 14–30 px fighters, upper bowl cropped, Cinematic director reduced to a static pose, 700 ms entry pop |
| 3 | HUD / UI | **C−** | DOM collisions between HUD, control lane and Apex feed; sub-11 px text; mid-sentence mobile ellipsis; <44 px touch targets |
| 4 | Animation & pacing | **C** | 120 ms movement filler clobbers impact callouts; monotonic rangefinder stuck on `IN CLOSE ▲▲▲`; hit-stop not shared with shader clocks |
| 5 | Accessibility & reduced motion | **C−** | `reduced-flash.ts` never invoked from staging; hidden-tab pause leaves fighter/action rAFs running; `dense-runner` `dt` unclamped |
| 6 | Technical craft | **B−** | Clean sim/client boundaries and module caps, but `Math.random()` in burst/shake paths and missing `CATALOG`↔`MOVE_FX` guard |
| 7 | Product alignment | **C+** | "Battles are the exam" reads clearly in the sim; Live PvP lacks the Spar battle HUD/FX/audio parity |

## Ranked Findings

### P0-1 — 62% dark scrim and bloom washout hide the court
- **Evidence:** `.cup-overlay.cup-battling` and `.app-in-arena .spar-overlay` used `rgba(0, 0, 0, 0.62)` with `backdrop-filter`; bloom threshold `0.72` / strength `0.32` clipped unlit court paint.
- **Impact:** Baseline `desktop-spectator-logopen.png`, `phone-portrait-spectator.png`, `phone-landscape-spectator.png` show a dim slate void instead of a painted arena.
- **Resolution (Phase 1, verified):** Scrim → transparent / no backdrop-filter; bloom `0.88` / `0.26`; paint luminance `0.78` with lowered translucent opacities. 12/12 after-cells, max white-out 1.36%.

### P0-2 — Legacy FX scale mismatched to 0.0008 world/mm arena
- **Evidence:** `SHOT_ORIGIN_Y = 0.8`, `PROJECTILE_RADIUS = 0.22`, `PROJECTILE_ARC = 0.55`, `flashShell` up to 3.17 world units, `TELL_MAX_OUTER = 4.0` versus 900 mm fighters (0.72 world units) and `±3.2 × ±2.4` court.
- **Impact:** Projectiles and white-out flashes erase both fighters; tell wedges spill past the apron.
- **Resolution (Phase 1, verified):** `SHOT_ORIGIN_Y = 0.36`, `SHOT_TARGET_Y = 0.288` (0.50 / 0.40 body height), `PROJECTILE_RADIUS = 0.08`, `PROJECTILE_ARC = 0.16`, `FLASH_SHELL_MAX_RADIUS = 0.42`, `tellCourtOuter` clips wedges to the court.

### P0-3 — HUD/control DOM collisions and sub-44 px mobile targets
- **Evidence:** Apex feed, battle log, Cup boss intro and 26–30 px control buttons overlapped the lower third on desktop landscape and phone portrait/landscape; HUD labels rendered at 7.5–10 px.
- **Resolution (Phase 1, verified):** 0 bounding-box collisions across 21 selector pairs and 0 controls below 44×44 in all 12 cells; all HUD text ≥11 px; `arena-hud-lanes.css` split out to keep `battle-hud.css` under 16 KB.

### P1-1 — Camera framing, Cinematic director and body interpenetration
- **Evidence:** ~30 px desktop / ~14 px phone fighters; upper fascia/canopy off-frame; `CONTACT_PUSH_MAX_MM = 60` allowed overlapping bodies; `swap.ts` entered arena camera only after a 700 ms dissolve.
- **Resolution (Phase 2, verified):** `SPECTATOR_FRAMING` with aspect-blended azimuth/radius; ~80 px desktop / ~70–85 px phone fighters with upper bowl visible; eased Cinematic/Broadcast deltas with containment guard; `separateStagePair` factor 1.05; `swap.enterArena()` sets `"arena"` on frame 1; merged head+torso crowd silhouette.

### P1-2 — Live PvP missing Battle HUD, FX and audio parity
- **Finding:** The Live path strips the Spar battle HUD, arena FX and audio that make the exam legible, leaving a bare stream view.
- **Impact:** Competitive parity breaks the core fantasy; no shared protocol change is needed to bring the presentation layer across.
- **Resolution:** Deferred to Phase 4 (separate track), preserving `LIVE_PROTOCOL_VERSION = 2`.

### P1-3 — Reduced-motion, pause and hit-stop clock gaps
- **Evidence:** `createDenseStage` never received `pref`, so `reduced-flash.ts` was dead code; `staging.setPaused` paused only `effects`, leaving `driveRaf`/`actionRaf` running on hidden tabs; `scene/frame.ts` ignored `HitStop`; `dense-runner.ts:124` used unclamped `dt = Math.max(0, now - lastNow)`.
- **Resolution (Phase 3, verified):** Pass `pref: () => motionPref` into `createDenseStage`; cancel/re-anchor both rAF loops in `setPaused`; expose `bindActiveHitStop` / `isHitStopActive` from `fx/loop.ts` and gate `scene/frame.ts` `dt` to 0 during hit-stop; clamp dense `dt` to `MAX_DENSE_DT_MS = 100`.

### P1-4 — Announcer chatter and stuck rangefinder
- **Evidence:** `battleHud.update` set every line unconditionally, so 120 ms `"closes the gap."` / `"holds."` movement filler wiped impact callouts; `.battle-hud-line` used `white-space: nowrap` + ellipsis on phones; `rangeAfterStep` was monotonic (`approach → close`, never returns to `"hold"`), pinning the VS chip on `IN CLOSE ▲▲▲`.
- **Resolution (Phase 3, verified):** `shouldAnnounceLine` blocks movement filler for `CALLOUT_HOLD_STEPS = 60` (1.2 s) after any non-filler callout; `.battle-hud-line` wraps without ellipsis; `streamGapMm` + `rangeFromGapMm` drive the VS chip bidirectionally (`gapMm <= 1200` → `close`, else `hold`) via `battle-session.ts`.

### P2-1 — Trail ribbon orientation, nondeterministic FX and missing move rows
- **Finding:** Edge-on trail ribbon vanishes at shallow angles; `Math.random()` in `bursts.ts`/`roster.ts`/`shake.ts` threatens replay determinism; several late Wave-6 mastery moves lack `MOVE_FX` rows.
- **Resolution:** Billboard trail ribbons, deterministic seeded bursts, complete the `CATALOG`↔`MOVE_FX` matrix; track as debt if outside the current release gate.

### P2-2 — GPU waste and settings polish
- **Finding:** Off-screen stadium fixtures still draw in the ranch; minor settings-chrome alignment drift.
- **Resolution:** Cull/visibility-gate stadium fixtures when not in arena; fold chrome polish into routine maintenance.

### P2-3 — UI harness blind spots
- **Finding:** No sibling-overlay bounding-box assertions, no Cup/Live visual cells, no `CATALOG`↔`MOVE_FX` completeness guard.
- **Resolution:** Extend `.conductor/evidence/*` probes and `scripts/ui-regression` assertions; keep `webgl: true`, 0 console errors, 0 failed requests across desktop, 393×852, 852×393 and reduced motion.

## Distinct Opportunities

- **O-1 Broadcast grammar:** The VS rangefinder and lower-third can carry live stream telemetry (gap in mm, HP swing, tell timing) without touching `@apex/sim` — turn the HUD into a real fight readout instead of a static badge.
- **O-2 Shared clock authority:** One hit-stop sink (`fx/loop.ts`) unifies effects, step animation, fighter glances and atmosphere/creature-FX shaders, so every presentation surface freezes on the same beat.
- **O-3 Visual contract tests:** Golden screenshots + numeric probes (pixel white-out, bounding boxes, font floors, touch targets) catch presentation regressions before they reach `main`, complementing the byte-identical determinism gate.

## Phased Resolution Plan

| Phase | Scope | Measurable acceptance criteria | Risks / mitigations |
| --- | --- | --- | --- |
| 1 — Visual rescue | P0-1, P0-2, P0-3 | AC-1 transparent overlays + bloom clamp; AC-2 FX scale + white-out <30%; AC-4 0 collisions, ≥44 px controls; AC-5 ≥11 px HUD text | Backdrop legibility on bright displays → keep subtle Espresso plate chrome behind text, not over the court |
| 2 — Camera | P1-1 | AC-3 ≥75 px desktop / ≥55 px phone fighters, upper stands visible, distinct eased Cinematic/Broadcast, post-offset XZ separation, frame-1 arena camera | Containment clamp can flatten dramatic angles → bounded deltas + `trackedFrameContainsPair` guard |
| 3 — Motion & HUD | P1-3, P1-4, P2-1, P2-3 | AC-5 filler hold 1.2 s, 2-line mobile wrap no ellipsis, bidirectional rangefinder; AC-6 `reduced-flash` fires, `setPaused` freezes both rAF loops, hit-stop holds shader clocks without jump, dense `dt ≤ 100 ms` | Hidden-tab re-anchor can snap poses → `driver.syncClock(now)` + `actionStart = now - elapsed`; 16 KB cap → split helpers into `battleHudParts.ts` |
| 4 — Live parity | P1-2, remaining P2 | Battle HUD/FX/audio on Live PvP with `LIVE_PROTOCOL_VERSION = 2` unchanged; full `CATALOG`↔`MOVE_FX` guard | Protocol drift → presentation-only wiring; follow-up track if scope exceeds this branch |

### Hard constraints across all phases

- `SAVE_VERSION = 27`, `LIVE_PROTOCOL_VERSION = 2` unchanged.
- Zero changes to `@apex/sim` battle math/RNG or `@apex/voxel` geometry output; `bun run gate:determinism` byte-identical.
- Every non-test TS and CSS module under `apps/client/src/`, `packages/sim/src/`, `scripts/ui-regression/` ≤ 16,384 raw bytes (`module-size.test.ts`, `css-size.test.ts`).
- Fresh visual evidence desktop, 393×852, 852×393 (+ reduced motion), `webgl: true`, 0 console errors, 0 failed requests.

## Recommended Track Scope & Acceptance Criteria

Track `20261229-arena-visibility-camera-hud-fix` owns Phases 1–3 (visual rescue, camera, motion/HUD + persisted critique) with AC-1 through AC-6 plus AC-7 (gates, caps, schema). Live PvP parity (P1-2) and remaining P2 debt are ordered follow-ups so the release gate stays focused and the determinism contract remains untouched.

## Ordered Follow-ups

1. **Live PvP presentation parity (P1-2)** — share Spar HUD/FX/audio pipeline with Live PvP; no protocol bump.
2. **Deterministic FX & catalog completeness (P2-1, P2-3)** — remove remaining `Math.random()` from FX/shake, billboard trail ribbons, add `CATALOG`↔`MOVE_FX` guard and Cup/Live harness cells.
3. **Stadium culling & chrome polish (P2-2)** — skip off-screen arena fixtures in ranch mode; settle settings alignment.
4. **Regression guards (Phase 4)** — sibling-overlay bounding-box and ≥44 px tap-target assertions in the committed UI harness, plus full `bun run verify && bun run build` at acceptance.
