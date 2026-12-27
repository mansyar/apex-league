# Live PvP production launch runbook

This runbook is the operator guide for turning the already-shipped Live PvP v2
surface on and off in production without a code change, proving a two-trainer
bout after merge, and diagnosing the common launch failures. It is the
companion to `conductor/workflow.md` (deploy and environment) and
`conductor/tech-stack.md` (how the client and server gate Live).

**Current production state (2026-12-27):** Live PvP v2 is live with the
owner-controlled `APEX_ENABLE_LIVE_PVP=1` and
`APEX_API_ORIGIN=https://apex-api.ansyar.dev`. Both the pre-merge branch soak
and the post-merge production check passed; the dated results are in
`docs/ops/production-checks.md`.

Live PvP is **opt-in and owner-controlled**:

- The production Pages build maps the optional, public GitHub repository
  variable `APEX_ENABLE_LIVE_PVP` to the build-time constant
  `VITE_ENABLE_LIVE_PVP` (`.github/workflows/deploy.yml`, `Build (production)`
  step, `main` only).
- The Live chip appears only when **both** the flag is truthy **and**
  `VITE_API_ORIGIN` is non-empty (`apps/client/src/live/flag.ts`,
  `livePvpEnabled`). Truthy means trimmed, case-insensitive `1`, `true`, or
  `yes`; anything else — unset, empty, whitespace, `0`, `false`, `no`, or
  arbitrary text — keeps Live hidden.
- `APEX_ENABLE_LIVE_PVP` is optional: unset or false-like is not an error and
  the build still succeeds. Preview builds (`github.ref_name != 'main'`) define
  neither `VITE_ENABLE_LIVE_PVP` nor `VITE_API_ORIGIN`, so previews stay
  offline-only.
- The flag is a public value, never a secret, and is injected only through
  `env:` — it is never interpolated into a `run:` body. Committed contract tests
  in `scripts/deploy/workflow.test.ts` guard this wiring.

## 1. Prerequisites

Before enabling production Live PvP, confirm all of the following:

- [ ] **Production Pages deployment exists and is current.** The `apex-league`
      Cloudflare Pages project (name and `apps/client/dist` upload directory
      come from `wrangler.jsonc`) serves `https://apex-league.pages.dev/`.
- [ ] **Deploy secrets are present.** `CLOUDFLARE_API_TOKEN` (Pages: Edit) and
      `CLOUDFLARE_ACCOUNT_ID` exist under the canonical repository
      `mansyar/apex-league` (Settings → Secrets and variables → Actions →
      Secrets). The workflow refuses to run on a fork and fails fast by name
      when either secret is missing.
- [ ] **`APEX_API_ORIGIN` is set.** The public repository variable holds the
      production API origin (`https://apex-api.ansyar.dev`). The
      `Check API origin variable` step fails fast on `main` when it is missing,
      and preview builds never carry an origin.
- [ ] **The API server is healthy.** `GET https://apex-api.ansyar.dev/health`
      answers `ok` and reports the applied `schemaVersion` (unauthenticated).
- [ ] **CORS / WebSocket origin matches.** The Coolify runtime has
      `ALLOWED_ORIGIN=https://apex-league.pages.dev` — one exact origin, never
      `*`. CORS and the `/live` WebSocket upgrade both require the exact match;
      a mismatch is refused before upgrade (HTTP 403) and shows up in the
      browser as a failed channel.
- [ ] **Two real trainers are ready for the check.** Each has its own browser
      profile/session, is signed in to the Cloud panel, has its save synced to
      the cloud save, and has an active partner in the ranch. (The cloud chip
      shows `data-sync="synced"`.)
- [ ] **Branch protection / deploy flow is understood.** `.github/workflows/deploy.yml`
      runs on pushes to `main` (path allow-list: `apps/client/**`,
      `packages/sim/**`, `packages/voxel/**`, `scripts/smoke/**`,
      `scripts/browser/**`, `package.json`, `bun.lock`, `tsconfig.base.json`,
      `tsconfig.json`, `biome.json`, `wrangler.jsonc`, and the workflow itself)
      and on manual `workflow_dispatch`. The workflow runs `bun run verify`,
      builds, creates the Pages project if missing, uploads, and smoke-checks
      the deployed URL.
- [ ] **Server image auto-deploy is understood.** `.github/workflows/server-image.yml`
      runs `bun run verify`, builds the API image, pushes the `<sha>` tag (and
      `latest` on `main`), and on `main` only POSTs once to the Coolify
      `force=false` deploy webhook in `Notify Coolify` (single
      `curl --fail-with-body --silent --show-error --max-time 30 -X POST`).
      It uses the already configured repository secrets
      `COOLIFY_DEPLOY_WEBHOOK` and `COOLIFY_TOKEN` — no new secrets are needed,
      and neither value is printed in the logs. A failed webhook turns the CI job red with the Coolify
      response body; HTTP 2xx means the deployment is queued in Coolify, not
      yet serving. A non-`main` `workflow_dispatch` never calls the webhook.
- [ ] **The owner-controlled launch switch is set.** As of 2026-12-27,
      `APEX_ENABLE_LIVE_PVP=1` in the production repository variables, so the
      Live chip is enabled on `main` builds. It stays under owner control:
      unset it or set a false-like value and trigger a production deploy to
      turn Live off (see section 3), with no code change required.

## 2. Enabling Live PvP in production

1. In GitHub, open **Settings → Secrets and variables → Actions → Variables**
   and create (or edit) the repository variable `APEX_ENABLE_LIVE_PVP` with one
   of the truthy values:

   | Value | Result |
   | --- | --- |
   | `1`, `true`, `yes` (any case, surrounding whitespace ignored) | Live enabled, provided `APEX_API_ORIGIN` is non-empty |
   | unset, empty, whitespace, `0`, `false`, `no`, any other text | Live hidden (no error) |

2. Trigger a **production** deploy. Changing the variable alone does not start
   a run; the new value is read at build time by the next production build:
   - push a commit to `main` that touches one of the workflow's path
     allow-list entries, or
   - open **Actions → Deploy → Run workflow**, choose the `main` branch, and
     run it. (`workflow_dispatch` on any other branch produces a preview
     deployment off the production URL and stays offline-only.)
   - if the API image also changed, push to `main` (or run **Actions → Server
     image → Run workflow** on `main`) to publish the SHA tag and queue the
     Coolify redeploy automatically. Non-`main` dispatches never deploy.

3. Wait for the `Deploy` run (and, for API changes, the `Server image` run) to
   go green. The workflow logs show only variable and secret *names*, never
   values; do not paste values into the workflow.

4. **What success looks like:**
   - The deploy run completes `Verify`, `Build (production)`, `Deploy to
     Cloudflare Pages`, and `Smoke check the deployed build` successfully.
   - `GET https://apex-api.ansyar.dev/health` still reports healthy.
   - In a fresh browser tab at `https://apex-league.pages.dev/`, after
     signing in to the Cloud panel, the **Live** chip is visible on the ranch.
   - If the Live chip is absent, see the troubleshooting table below — do not
     assume the deploy failed; an unset/false-like variable or a missing origin
     hides it by design.

5. **Previews remain offline-only.** Manual runs on non-`main` branches never
   receive `VITE_API_ORIGIN` or `VITE_ENABLE_LIVE_PVP`, so they cannot expose
   Live or touch production data.

## 3. Disabling and rollback

No code rollback is needed to turn Live off:

1. In GitHub, open **Settings → Secrets and variables → Actions → Variables**
   and either **delete** `APEX_ENABLE_LIVE_PVP` or set it to a false-like value
   such as `false` (or `0`).
2. Trigger a production deploy the same way as above (push to `main` touching
   the allow-list, or **Actions → Deploy → Run workflow** on `main`). The new
   production build compiles with `VITE_ENABLE_LIVE_PVP` empty, so
   `createLiveInvite` creates no Live chip, panel, or socket.
3. **Clients already served may need a reload.** The flag is a build-time
   constant baked into the previously deployed JavaScript bundle; a tab that
   loaded the old bundle keeps the Live chip until the page is reloaded (or
   the new deployment replaces it on the next load). Ask open clients to
   refresh.
4. **Emergency code rollback is still possible.** If the production deploy
   itself is bad, revert the offending commit on `main` (normal track flow) and
   let the gate and upload run again; Pages keeps the previous deployment live
   until a green upload succeeds. Disabling the variable is the faster path
   when only Live needs to come down.

## 4. Two-trainer soak procedure

Run this after enabling (pre-merge branch soak or post-merge production check)
with two real, independent browser sessions.

**Prerequisites**

- Two trainers in separate browser profiles/contexts (separate local storage),
  each signed in to the Cloud panel.
- Both trainers have cloud-synced saves (the cloud chip reads synced) and an
  active partner chosen in the ranch.
- The API is reachable and the build being tested has a truthy
  `VITE_ENABLE_LIVE_PVP` and a non-empty `VITE_API_ORIGIN`.

**Steps**

1. **Sign in** to both sessions and confirm both cloud saves are synced.
2. **Open Live** on the host session: the **Live** chip opens the invite panel.
3. **Create a room** on the host. The panel shows the six-character room code
   (alphabet excludes ambiguous characters) and status "Room open. Waiting for
   a second trainer."
4. **Join by code** on the guest session: type the code and click **Join room**.
   Both clients show the waiting room state. (Input is trimmed and uppercased,
   with non-alphanumeric characters stripped; an input that becomes empty is
   rejected locally as "That room code is not valid." A non-empty short code
   goes to the server, where the shared parser requires 4–12 uppercase
   alphanumerics and answers `malformed`: "The channel could not complete that
   request.")
5. **Both click Ready.** The server's `start` frame casts **each trainer's own
   active cloud-save partner** (not a dummy fighter) and sends identical
   `startFighters` to both clients; both enter the arena and the panel
   collapses to a compact leave bar so the bout stays visible.
6. **Fight to verdict.** The real server sim runs to a verdict (for example
   `reason: "time"`); both clients display their own perspective result
   ("Victory — Your creature takes the bout." / "Defeat — Your opponent takes
   the bout.") and Ready is disabled. The result is announced once.
7. **Forfeit / mid-bout leave.** Have the guest click **Back to ranch** during
   a bout. The guest returns to the ranch and its socket closes; the host
   receives a `forfeit` verdict ("Opponent forfeited — <name> left the ring.
   You keep the win."). The room is released; joining the old code answers
   "No room has that code."
8. **Rematch / fresh room.** Return both trainers to the ranch and repeat
   create/join with a fresh code; both ready, `start` casts the active partners
   again, and the bout starts.
9. **Rejection recovery.** Exercise at least one rejection and confirm the
   form unlocks, the typed code is retained/focused, and a retry works:
   - empty/invalid code → local `bad_code`: "That room code is not valid."
   - malformed short/non-alphanumeric code over the wire → `malformed`:
     "The channel could not complete that request."
   - released/unknown code → `room_not_found`: "No room has that code."
   - wrong or missing stored passphrase → `bad_passphrase`: "Trainer passphrase
     was refused. Sign in again."
   - signed-in trainer with no cloud save → `no_save`: "Sync your partner to
     the cloud save first before starting a live spar."
   - unreadable/corrupt cloud save → `invalid_save`: "Your cloud save could not
     be read. Re-sync from the ranch and try again."
   - third trainer joining a two-seat room → `room_full`: "That room is full."
10. **Hygiene.** Both sessions finish with zero console errors/warnings, zero
    page errors, and zero failed network requests (other than an expected 404
    when deliberately signing in to a save-less trainer).

**Expected outcomes**

- Live chip visible; create/join works by code; both ready; `start` casts each
  trainer's own active partner on both clients; a real server verdict is
  reached; forfeit/mid-bout leave returns both clients to the ranch and releases
  the room; a fresh room starts a second bout; every rejection recovers the
  panel without locking it.
- **Where branch-soak evidence lives:** the pre-merge two-trainer soak is
  archived in
  `conductor/archive/20261227-live-pvp-production-launch/verification/phase-3.md`
  (all 19 soak steps passed on the branch build against a real branch server;
  sanitized machine record under
  `.conductor/evidence/20261227-live-pvp-production-launch/phase-3/phase-3-soak.json`).
- **The production soak is complete.** The post-merge owner check ran on
  2026-12-27 against the live production surfaces with `APEX_ENABLE_LIVE_PVP=1`;
  its dated results and recovery notes are in `docs/ops/production-checks.md`
  and summarized in section 6.

## 5. Troubleshooting

| Symptom | Likely cause | What to do |
| --- | --- | --- |
| **Live chip absent** | `APEX_ENABLE_LIVE_PVP` unset, empty, or false-like (production is currently `1`) | Confirm with the owner whether Live was intentionally turned off; to enable, set `1`, `true`, or `yes`, then trigger a production deploy. |
| Live chip absent | `APEX_API_ORIGIN` missing/empty (so `VITE_API_ORIGIN` is empty) or the deploy failed the `Check API origin variable` step | Set the variable and re-run the deploy. Check the `Deploy` run summary. |
| Live chip absent | The page was opened from a preview deployment (non-`main` branch), not production | Preview builds define neither variable and stay offline-only; test on `https://apex-league.pages.dev/`. |
| Live chip absent | Browser cache / old bundle after a deploy | Hard-reload or open a fresh tab; confirm the latest `Deploy` run succeeded. |
| Cloud status **offline**; Live says "The channel could not open. Check the server." | API down, wrong/missing origin, CORS origin mismatch, or TLS/network failure | Check `GET https://apex-api.ansyar.dev/health`; confirm `APEX_API_ORIGIN` equals the API origin; confirm Coolify `ALLOWED_ORIGIN=https://apex-league.pages.dev` exactly (never `*`). Check Coolify logs for refusal/upgrade status (403 before upgrade means origin mismatch). |
| Live result "That room code is not valid." (`bad_code`) | Input becomes empty after trimming/uppercasing/stripping non-alphanumeric characters — rejected locally before any socket | Type the 6-character code shown by the host and click **Join room**. |
| Live result "The channel could not complete that request." (`malformed`) | Wire frame rejected by the shared parser (e.g. a non-empty code shorter than 4 characters) | Check the typed code; close/reopen the panel and retry. The form stays unlocked. |
| Live result "No room has that code." (`room_not_found`) | Wrong code, or the room was released after the host/guest left or forfeited | Create a fresh room and join its new code. |
| Live result "Trainer passphrase was refused. Sign in again." (`bad_passphrase`) | Missing stored credentials locally, or the server rejected the sign-in passphrase | Sign in again via the Cloud panel, then retry. Keep the panel open; no socket remains. |
| Live result "Sync your partner to the cloud save first before starting a live spar." (`no_save`) | Signed-in trainer has no cloud save row | Sync the partner to the cloud save from the ranch (or sign in to a trainer that has one), then retry. |
| Live result "Your cloud save could not be read. Re-sync from the ranch and try again." (`invalid_save`) | Server could not read/migrate the trainer's saved payload | Re-sync from the ranch / Cloud panel and retry; if it persists, inspect the saved payload and server logs. |
| Live result "That room is full." (`room_full`) | Room already has two seated trainers, or the server hit `LIVE_MAX_ROOMS` (default 100 simultaneously open rooms) | Join with a different room or create your own. On the server, check `LIVE_MAX_ROOMS` if many rooms are open. |
| Socket drops / panel shows "Channel closed. Back to the ranch." | Unexpected WebSocket close while waiting or mid-bout | The panel reopens, unlocks the form, clears the room card, and focuses the code input. Re-enter a fresh room code to retry. During a bout, the opponent receives a `forfeit` verdict if the other side leaves, or both return to the ranch cleanly. There is no automatic reconnect loop — the player retries. |
| Rate limiting (`HTTP 429`, `rate_limited`) | More than `RATE_LIMIT_MAX` (default 60) requests per client per `RATE_LIMIT_WINDOW_MS` (default 60000 ms) on covered routes; response carries `Retry-After` in seconds | Wait for `Retry-After` seconds and retry; repeated 429s during a soak with many trainers indicate the default window is too small for the test — check server logs / tune `RATE_LIMIT_MAX` only for a scratch soak server, never casually in production. |
| API still serves an old version after a server merge, or `Server image` is red | The `Notify Coolify` step failed (non-2xx response, missing/invalid `COOLIFY_TOKEN` → 401, or 30 s timeout), or the run was a non-`main` `workflow_dispatch` | Check the GitHub Actions `Server image` run on `main`: a failed webhook fails the job and prints the Coolify response body in the `Notify Coolify` step. Confirm `COOLIFY_DEPLOY_WEBHOOK` and `COOLIFY_TOKEN` are present in repository secrets, then re-run `Server image` on `main`. Non-`main` dispatches publish an image but never call the webhook. |
| Need to investigate a deploy | — | Check the GitHub Actions `Deploy` run logs (variable *names* only, never values), the `Server image` run logs for the `Notify Coolify` step (secret *names* only, never values), and the Coolify server logs for the API container; verify Pages project `apex-league` and its deployment history. |

## 6. Post-merge owner production check

This check is **an owner action after merge and deploy**; the repository cannot
prove production behaviour on its own.

**Recorded result — 2026-12-27: PASS.** With `APEX_ENABLE_LIVE_PVP=1` and
`APEX_API_ORIGIN=https://apex-api.ansyar.dev` (deploy runs `52024918839` for
the client and `52054778159` for the automatic backend deploy via PR #133),
the owner completed the production bout, forfeit, and rejection checks with
zero console, page, or request errors. An initial v1 server mismatch was
resolved by a Coolify redeploy to v2 before the passing check. The full dated
record — variables, deploy runs, API health (`0004_ghost_preview.sql`),
outcomes, recovery, and hygiene — is in
[`docs/ops/production-checks.md`](../ops/production-checks.md).

**Current owner-controlled state:** `APEX_ENABLE_LIVE_PVP=1` (Live enabled as
of 2026-12-27). The variable remains the launch switch: no code change is
needed to turn Live off — unset it or set a false-like value and trigger a
production deploy as in section 3.

**Re-run checklist (when flags, deploy, or Live code change):**

- [ ] Confirm in GitHub **Settings → Secrets and variables → Actions →
      Variables** that `APEX_ENABLE_LIVE_PVP` is set as intended (currently
      `1`) and `APEX_API_ORIGIN` points at `https://apex-api.ansyar.dev`.
- [ ] Open `https://apex-league.pages.dev/` in a fresh browser, sign in, and
      confirm the **Live** chip matches the flag state.
- [ ] With two real trainers on separate sessions, complete a bout on
      production as in section 4: create/join by code, both ready, `start`
      casts both active cloud-save partners, a verdict is shown on both,
      leave/forfeit and rejection recovery paths behave as expected.
- [ ] Check `GET https://apex-api.ansyar.dev/health` for `ok` and the applied
      `schemaVersion`, and confirm zero console, page, or request errors.
- [ ] Append the **date and result** to
      [`docs/ops/production-checks.md`](../ops/production-checks.md), including
      variable state, deploy run IDs, and any failure with its symptom and
      recovery.
