# Conductor Roadmap

<!-- next-rm-id: 37 -->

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
## Next

| id | title | type | priority | depends_on | track | origin |
| --- | --- | --- | --- | --- | --- | --- |
| RM-32 | Elevate the ranch with a GLSL sky, moss ground detail, instanced grass wind, and pollen motes | feature | high | - | 20261220-glsl-living-ranch | user |
| RM-33 | Add a GLSL elemental FX layer with Fresnel cores, flowing trails, impact rings, and procedural floor decals | feature | high | — | — | user |
| RM-34 | Add a GLSL broadcast arena pass: living crowd, floor grain, venue haze, and subtle post grade | feature | high | — | — | user |
| RM-35 | Add GLSL evolution dissolve/reconstruct and rare-tier cosmetic shimmer overlays | feature | high | — | — | user |
| RM-30 | Harden ghost and leaderboard APIs: pagination, shared validation, rate limits, and sim-checked trust | bug | medium | RM-25 | — | user |
| RM-31 | Rework the 12 KB module-size cap and split oversized CSS and harness modules | chore | medium | RM-28 | — | user |
| RM-24 | Clean repo and documentation truth: untrack verification screenshots, condense tech-stack.md, and test README constants | chore | medium | — | — | user |

## Later

| id | title | type | priority | depends_on | track | origin |
| --- | --- | --- | --- | --- | --- | --- |
| RM-2 | Complete the hardware device-lab verification pass | chore | medium | — | — | user |
| RM-9 | Continue roster expansion toward the 20–40 species vision | feature | medium | — | — | user |
| RM-21 | Polish sparse empty states, badge consistency, and technical-metadata presentation | feature | low | — | — | user |
| RM-3 | Harden thin species band margins only if relative-matrix drift breaks a row | chore | low | — | — | user |
| RM-36 | Prototype screen-space outlines, SSAO, depth of field, and floor reflections behind art and frame-time gates | chore | low | — | — | user |

## Dropped

| id | title | reason |
| --- | --- | --- |
| RM-1 | Decide whether to tolerate cadence resonance or authorize a controller-family change | resolved: owner accepts O0 tolerate under AC-11; no controller change authorized |
