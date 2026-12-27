# Production Checks — Live PvP

Durable, dated record of owner production checks for Live PvP. The repeatable
procedure and troubleshooting live in
[`docs/runbooks/live-pvp-launch.md`](../runbooks/live-pvp-launch.md); the
pre-merge two-trainer branch soak is archived in
`conductor/archive/20261227-live-pvp-production-launch/verification/phase-3.md`.

Canonical production API origin: `https://apex-api.ansyar.dev`.

## 2026-12-27 — Owner production check: PASS

Live PvP v2 was verified in production after the owner enabled the launch flag.

### Variables and deploy runs

| Item | Recorded state |
| --- | --- |
| `APEX_ENABLE_LIVE_PVP` | `1` (owner-controlled launch switch; Live enabled on `main` builds) |
| `APEX_API_ORIGIN` | `https://apex-api.ansyar.dev` |
| `ALLOWED_ORIGIN` (Coolify) | `https://apex-league.pages.dev` (exact; never `*`) |
| Client deploy (`Deploy` workflow) | Run `52024918839` |
| Backend automatic deploy (`Server image` / `Notify Coolify` via PR #133) | Run `52054778159` |
| API health probe | `GET https://apex-api.ansyar.dev/health` reported `0004_ghost_preview.sql` |
| Protocol / save versions | `LIVE_PROTOCOL_VERSION` 2, `SAVE_VERSION` 27 (unchanged) |

Repository secrets (`COOLIFY_DEPLOY_WEBHOOK`, `COOLIFY_TOKEN`, sign-in
passphrases) are referenced by **name only**; no secret values are recorded here.

### Results

- **Bout:** create/join by code, both trainers ready, `start` cast active
  cloud-save partners, and a verdict was delivered on both sessions.
- **Forfeit / leave:** forfeiting or leaving a live bout produced the expected
  verdict and clean return to the ranch.
- **Rejection recovery:** rejection paths were checked and recovered as
  documented in the runbook's troubleshooting table (bad code, malformed frame,
  unknown room, bad passphrase, and missing/invalid cloud save).
- **Console / page / requests:** zero console errors, zero page errors, zero
  failed requests.

### v1 → v2 server recovery

The first production check hit a Live PvP v1 server serving against the v2
client protocol. The owner resolved this with a Coolify redeploy to the v2
server image (automatic backend deploy run `52054778159`, triggered via PR
#133's `Notify Coolify` step), then re-ran the check above to a clean pass. If
an old server version recurs, follow the runbook's `Server image` /
`Notify Coolify` troubleshooting row before repeating this check.

### Hygiene

- No token, passphrase, webhook URL, or other secret value appears in this
  record or in the runbook; deploys are identified by public run IDs only.
- No live service or GitHub API was queried to produce this record; it records
  the owner's dated 2026-12-27 verification.
- The pre-merge branch-soak baseline is archived at
  `conductor/archive/20261227-live-pvp-production-launch/verification/phase-3.md`.
