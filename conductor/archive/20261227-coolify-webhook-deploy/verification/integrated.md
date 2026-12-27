# Integrated Verification — 20261227-coolify-webhook-deploy

- **Track:** Coolify Webhook Backend Deploy
- **Branch:** `chore/20261227-coolify-webhook-deploy`
- **Base:** `217569bd48f270724f46237f3711659ba9ad2e22`
- **Final code checkpoint:** `3b36c5d4` (Phase R2 — Review Fixes F-4)
- **Date:** 2026-12-27

## Freshness check

`bun run verify && bun run build` was run directly on the final tree at
`3b36c5d4` after all code, test, and documentation changes (Phases 1–3, Phase R1,
Phase R2, and the primary conductor doc sync). No non-`conductor` changes follow
this checkpoint.

## Verification layers

| Layer | Command | Exit | Source / Summary |
| --- | --- | --- | --- |
| static + type check | `bun run check` (via `bun run verify`) | 0 | No type errors in 2,147 files across 6 projects. |
| unit + integration tests | `bun test --parallel --timeout 120000` (via `bun run verify`) | 0 | 6,096 pass / 2 skip / 0 fail across 566 files, 846,199 `expect()` calls. |
| lint | `biome check` (via `bun run verify`) | 0 | 25 pre-existing warnings, none introduced by this track. |
| determinism gate | `bun run gate:determinism` (via `bun run verify`) | 0 | All species/generation digests byte-identical. |
| client build | `bun run build` | 0 | `@apex/client build` OK. |
| deploy contract | `bun test scripts/deploy/server-image.test.ts --timeout 120000` | 0 | 22 pass / 0 fail, 115 `expect()` calls; step order, main-only gating, env-only secrets, curl flags, non-2xx failure exits, force=false invariants. |
| docs truth | `bun test scripts/doc-truth.test.ts --timeout 120000` | 0 | Re-run on the final tree: 16 pass / 0 fail, 47 `expect()` calls. |

## Summary

All configured verification layers pass on the final branch tree. Evidence:
`verification/phase-1.md`, `phase-2.md`, `phase-3.md`, `phase-R1.md`,
`phase-R2.md`. AC-6's live `workflow_dispatch`
(`gh workflow run server-image.yml --ref main -R mansyar/apex-league`, then
`gh run view <id>`) is post-merge by design because the `Notify Coolify` step is
gated on `github.ref == 'refs/heads/main'`; the exact check is recorded in
`verification/phase-3.md` and `plan.md`.
