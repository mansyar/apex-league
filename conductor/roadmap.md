# Conductor Roadmap

<!-- next-rm-id: 32 -->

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
| RM-25 | Harden server auth, Live PvP concurrency, SQLite pragmas, backups, and graceful shutdown | bug | high | — | — | user |
| RM-26 | Protect cloud save boot and import flows from corrupt-save overwrite and clobbering | bug | high | — | — | user |
| RM-27 | Fix training dominance, strengthen care payoff, and gate the production Live PvP stub | bug | high | — | — | user |
| RM-28 | Speed up local and CI feedback loops with a fast test lane and in-process Playwright UI tests | chore | high | — | 20261218-fast-feedback-loops | user |

## Next

| id | title | type | priority | depends_on | track | origin |
| --- | --- | --- | --- | --- | --- | --- |
| RM-29 | Move runtime voxelization and meshing to a Web Worker with geometry caching | refactor | high | — | — | user |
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

## Dropped

| id | title | reason |
| --- | --- | --- |
| RM-1 | Decide whether to tolerate cadence resonance or authorize a controller-family change | resolved: owner accepts O0 tolerate under AC-11; no controller change authorized |
