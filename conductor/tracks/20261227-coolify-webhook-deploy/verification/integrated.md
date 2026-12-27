# Integrated Verification — 20261227-coolify-webhook-deploy

- **Track:** Coolify Webhook Backend Deploy
- **Branch:** `chore/20261227-coolify-webhook-deploy`
- **Base:** `217569bd48f270724f46237f3711659ba9ad2e22`
- **Final phase checkpoint:** `18fe7072` (Phase 3 — Docs sync and live proof)
- **Date:** 2026-12-27

## Freshness check

`git diff --name-only 18fe7072..HEAD -- . ':!conductor'` is empty: only
`conductor/` state and documentation changed after the final phase checkpoint.
Per §5.1, all verification layers proven in Phase 3's `## Primary verification`
are reused on the identical code tree, plus the doc-truth layer re-run after the
primary's `conductor/tech-stack.md` and `conductor/workflow.md` sync.

## Verification layers

| Layer | Command | Exit | Source / Summary |
| --- | --- | --- | --- |
| static + type check | `bun run check` (via `bun run verify`) | 0 | Reused from `verification/phase-3.md` @ `18fe7072`: no type errors in 2,147 files across 6 projects. |
| unit + integration tests | `bun test --parallel --timeout 120000` (via `bun run verify`) | 0 | Reused from `verification/phase-3.md` @ `18fe7072`: 6,095 pass / 2 skip / 0 fail across 566 files, 846,174 `expect()` calls. |
| lint | `biome check` (via `bun run verify`) | 0 | Reused from `verification/phase-3.md` @ `18fe7072`: 25 pre-existing warnings, none introduced by this track. |
| determinism gate | `bun run gate:determinism` (via `bun run verify`) | 0 | Reused from `verification/phase-3.md` @ `18fe7072`: all species/generation digests byte-identical. |
| client build | `bun run build` | 0 | Reused from `verification/phase-3.md` @ `18fe7072`: `@apex/client build` OK. |
| deploy contract | `bun test scripts/deploy/server-image.test.ts --timeout 120000` | 0 | `verification/phase-2.md` @ `43b52bac`: 21 pass / 0 fail; step order, main-only gating, env-only secrets, curl flags. |
| docs truth | `bun test scripts/doc-truth.test.ts --timeout 120000` | 0 | Re-run on the final tree after the primary's conductor doc sync: 16 pass / 0 fail, 47 `expect()` calls. |

## Summary

All configured verification layers pass on the final branch tree. Phase 1–3
evidence: `verification/phase-1.md`, `verification/phase-2.md`,
`verification/phase-3.md`. AC-6's live `workflow_dispatch`
(`gh workflow run server-image.yml --ref main -R mansyar/apex-league`, then
`gh run view <id>`) is post-merge by design because the `Notify Coolify` step is
gated on `github.ref == 'refs/heads/main'`; the exact check is recorded in
`verification/phase-3.md` and `plan.md`.
