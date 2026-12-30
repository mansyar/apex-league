# Conductor Roadmap

<!-- next-rm-id: 54 -->

> Planned and future work. The roadmap stores **intent** — ordering, priority,
> and dependencies — not live state. `conductor-status` joins every entry whose
> `track` column is filled to that track's real metadata and registry state, so
> this file never has to be kept in sync by hand. Reorder rows within a bucket
> to set sequence. The roadmap is forward-looking: when a track completes, the
> completion commit removes its row — there is no Done bucket. Abandoned tracks
> move to `Dropped` with an `abandoned after <track-id>` reason. Use
> `conductor-roadmap` to add, refine, promote, or drop items; do not hand-edit
> the `id` or `track` columns.

## Now

| id | title | type | priority | depends_on | track | origin |
| --- | --- | --- | --- | --- | --- | --- |
| RM-39 | Wire dead audio cues (evolution, graduation, cup bed, UI/combat cues) and pause music beds on hidden tabs | bug | high | — | 20261230-wire-dead-audio-cues | review:2026-12-30-neon-sandfall |
| RM-40 | Redesign Draft Day starter screen as an in-world 3D clearing ceremony with live creature preview and arrival animation | feature | high | — | — | review:2026-12-30-neon-sandfall |
| RM-41 | Unify dense-battle hit-stop, elemental melee bursts, felt camera kicks, and spectator/cinematic framing defaults | feature | high | — | — | review:2026-12-30-neon-sandfall |
| RM-42 | Enforce 11px+ typography, 44px mobile touch targets, and declutter ranch Compass Ribbon and button-state copy | refactor | high | — | — | review:2026-12-30-neon-sandfall |
| RM-43 | Cap WebGL pixel ratio on high-DPI displays and fix PR #139 nits (DONE pill alignment, .failure-eyebrow 9px, hidden pulseState) | bug | high | — | — | review:2026-12-30-neon-sandfall |

## Next

| id | title | type | priority | depends_on | track | origin |
| --- | --- | --- | --- | --- | --- | --- |
| RM-44 | Replace mismatched SFX and music with a Web Audio API mixer, cohesive elemental sound families, ambient beds, and milestone stingers | feature | high | RM-39 | — | review:2026-12-30-neon-sandfall |
| RM-45 | Add battle readability telemetry: projected floating damage/effectiveness numbers, move cut-in banners, and poise/stamina bars | feature | high | RM-41 | — | review:2026-12-30-neon-sandfall |
| RM-46 | Fix dead HP inheritance floor, tighten graduation pacing to Day 35–42, and add mid-career raising decisions | feature | high | — | — | review:2026-12-30-neon-sandfall |
| RM-47 | Re-cast all six authored ladder bosses across all six elements and champion branches with distinct stat progression and copy polish | feature | high | — | — | review:2026-12-30-neon-sandfall |
| RM-2 | Complete the hardware device-lab verification pass | chore | high | RM-42, RM-43 | — | user |
| RM-48 | Expand bespoke move projectile geometries and impact choreography across Water, Plant, Electric, Earth, and Wind | feature | medium | — | — | review:2026-12-30-neon-sandfall |
| RM-49 | Upgrade Live PvP UX with copy/deep-link invites, rematches, matchup countdown, and live doctrine coaching buttons | feature | medium | — | — | review:2026-12-30-neon-sandfall |
| RM-50 | Expand UI regression to Live PvP, Nursery/Graduation, Cup Coach, reduced motion, and ranch font/touch floors; deduplicate CI verify runs | chore | medium | RM-42 | — | review:2026-12-30-neon-sandfall |

## Later

| id | title | type | priority | depends_on | track | origin |
| --- | --- | --- | --- | --- | --- | --- |
| RM-51 | Add living time-of-day sky progression, Advance Day twilight/dawn sweep, and milestone-reactive ranch props | feature | medium | — | — | review:2026-12-30-neon-sandfall |
| RM-52 | Generate cached 3D voxel creature portraits for Stable, Nursery, Hall of Fame, and Boss cards | feature | medium | — | — | review:2026-12-30-neon-sandfall |
| RM-53 | Add desktop keyboard shortcuts (1–4, T, N) for rapid daily raising cadence | feature | low | RM-42 | — | review:2026-12-30-neon-sandfall |
| RM-3 | Harden thin species band margins only if relative-matrix drift breaks a row | chore | low | — | — | user |
| RM-36 | Prototype subtle Fresnel creature rim-lighting, voxel-consistent arena crowd silhouettes, and lightweight outlines/AO behind mobile frame-time gates | chore | low | RM-2 | — | user |

## Dropped

| id | title | reason |
| --- | --- | --- |
| RM-1 | Decide whether to tolerate cadence resonance or authorize a controller-family change | resolved: owner accepts O0 tolerate under AC-11; no controller change authorized |
| RM-31 | Rework the 12 KB module-size cap and split oversized CSS and harness modules | resolved: caps reconciled to 16 KB client/sim/UI-harness/CSS, 12 KB server, 24 KB voxel and oversized CSS/harness modules split in track 20261221-ui-harness-structure |
