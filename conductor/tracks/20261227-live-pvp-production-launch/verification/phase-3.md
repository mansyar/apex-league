# Phase 3 Verification - Two-client branch soak

- **Track:** `20261227-live-pvp-production-launch` (Live PvP Production Launch)
- **Phase:** 3 - Two-client branch soak
- **Date:** 2026-12-27
- **Branch:** `feat/20261227-live-pvp-production-launch`
- **Phase base:** `6627fdf4`
- **Head (verified):** `6627fdf4a0cfe4e346164cebb26ee161580491ac` plus this evidence commit (no source change was needed)
- **Result:** verified

## Summary

A real two-trainer soak ran against the **actual branch server** (`bun apps/server/src/main.ts`, scratch SQLite DB) and a **flag-enabled branch client build** (`VITE_ENABLE_LIVE_PVP=true`, `VITE_API_ORIGIN=http://127.0.0.1:4610`) served from `apps/client/dist`. Three independent Playwright persistent browser contexts (`trainer-a` 1440x900, `trainer-b` 393x852, `trainer-c` 1280x800) each created a real trainer through the Cloud panel UI and chose a real starter; all three saves were confirmed on the server via `GET /trainers/:id/save` (200) before Live opened. No mock socket, no local-only fixture saves, no injected save rows except the deliberate `invalid_save` corruption cell.

All 19 recorded soak steps passed: room create/join by code, both ready, `start` casting each trainer's own active cloud-save partner on both clients, a real bout to a server verdict, fresh room after verdict, mid-bout leave/forfeit with room release, and rejection recovery for `bad_code`, `no_save`, `invalid_save`, `room_full`, `bad_passphrase` (plus `room_not_found` on a released code and wire `malformed` for an invalid shot code). Hygiene: 0 app console errors, 0 warnings, 0 page errors, 0 failed requests across all three sessions; the only console error is the browser's own 404 resource line from the deliberate `no_save` sign-in pull miss.

**No blocker was found in `apps/client/src/live/**`; no source or test file changed in this phase.** The harness itself needed several tuning fixes (documented under Deviations), all under the gitignored evidence directory.

## Commands

| Command | Exit | Result |
| --- | --- | --- |
| `VITE_ENABLE_LIVE_PVP=true VITE_API_ORIGIN=http://127.0.0.1:4610 bun run --cwd apps/client build` | 0 | 512 modules transformed, built in 449ms; `dist/` used for the soak |
| `PORT=4610 DATABASE_PATH=<evidence>/scratch/soak.sqlite ALLOWED_ORIGIN=http://127.0.0.1:4611 RATE_LIMIT_MAX=1000 bun apps/server/src/main.ts` | running | logged `apex server listening on :4610, database ...soak.sqlite, allowed origin http://127.0.0.1:4611`; stopped after the soak |
| `CLIENT_PORT=4611 bun .conductor/evidence/20261227-live-pvp-production-launch/phase-3/serve-client.ts` | running | static server for `apps/client/dist` on `http://127.0.0.1:4611`; stopped after the soak |
| `bun .conductor/evidence/20261227-live-pvp-production-launch/phase-3/soak.ts` | 0 | `SOAK PASS steps=19` (8m44s wall clock, 16:34:17-16:43:01 local); `soak-result.json` written |
| `bun .conductor/evidence/.../phase-3/sanitize.ts` | 0 | wrote sanitized `.conductor/evidence/20261227-live-pvp-production-launch/phase-3/phase-3-soak.json` (untracked: `verification/` holds only `phase-N.md` evidence) with passphrase values redacted (`still-secret false`) |
| `bun run verify` | 0 | `check` clean (2,147 files / 6 projects, no type errors); `bun test` 6091 pass, 2 skip, 0 fail across 566 files (89.04s); `biome check` 1370 files, 0 errors, 25 pre-existing warnings; `gate:determinism` OK |
| `bun run build` | 0 | client vite build exit 0 |
| `bun run test:ui:smoke` | 0 | UI smoke 3/3 pass: `starter-ranch/desktop`, `spar-arena/phone-portrait`, `ranch-accordion/phone-portrait`; a11y 3 cells, 162 pairs |

The verification chain `bun run verify && bun run build && bun run test:ui:smoke` was run synchronously in the foreground after the soak and after the sanitized soak JSON was formatted. Logs: `.conductor/evidence/20261227-live-pvp-production-launch/phase-3/logs/{client-build,verify,build,ui-smoke}.log`.

## Environment

- **Server:** real branch app, `apps/server/src/main.ts`, port `4610`, `ALLOWED_ORIGIN=http://127.0.0.1:4611`, scratch SQLite `.conductor/evidence/20261227-live-pvp-production-launch/phase-3/scratch/soak.sqlite` (deleted and recreated before the recorded run), `RATE_LIMIT_MAX=1000` (see Deviations).
- **Client:** production build of the branch client with `VITE_ENABLE_LIVE_PVP=true` and `VITE_API_ORIGIN=http://127.0.0.1:4610`, served at `http://127.0.0.1:4611` by the untracked `serve-client.ts` (Bun static file server with MIME map, 404 fallback).
- **Browsers:** Playwright Chromium headless persistent contexts with profiles under `.conductor/evidence/20261227-live-pvp-production-launch/phase-3/profiles/{trainer-a,trainer-b,trainer-c}` (fresh profiles per run; separate localStorage, separate sockets).
- **Protocol/save constants untouched:** `LIVE_PROTOCOL_VERSION` 2 (`{v:2, kind:...}` frames observed on the wire), `SAVE_VERSION` 27.

## Two-trainer setup

| Session | Profile | Viewport | Trainer (UI Cloud panel) | Starter (UI picker) | Cloud save on server |
| --- | --- | --- | --- | --- | --- |
| A host | `profiles/trainer-a` | 1440x900 desktop | Soak Host | Ember Drake (`fire_drake`, baby) | `GET /trainers/<A>/save` 200, creature Ember Drake |
| B guest | `profiles/trainer-b` | 393x852 mobile portrait (852x393 landscape for one verdict shot) | Soak Guest | Tide Axolotl (`water_axolotl`, baby) | 200, creature Tide Axolotl |
| C third | `profiles/trainer-c` | 1280x800 | Soak Third | Bramble Ox (`plant_ox`, baby) | 200, creature Bramble Ox |

Each trainer was created with the real Cloud panel flow (`Create trainer` -> `POST /trainers` 201, `PUT /trainers/:id` 200, upload of the device save `PUT /trainers/:id/save` 200, score submissions 200) and reached `.cloud-chip[data-sync="synced"]`. The suite also API-created two extra throwaway trainers (`Soak NoSave` with no save row, and one used by the raw-WS `bad_code` probe) and a wrong-passphrase attempt; trainer IDs are in the JSON record and are throwaway scratch-DB identities.

## Soak matrix (recorded run)

| # | Cell | Result | Observed |
| --- | --- | --- | --- |
| 0 | Setup: starters chosen via UI | PASS | A Ember Drake / B Tide Axolotl / C Bramble Ox |
| 0 | Setup: cloud-synced saves on real server | PASS | `GET` 200 for A, B, C with matching creature/species |
| 1 | Create room / join by code | PASS | A created room code `239UKT` (modal open, status `waiting`, code input locked, Ready enabled); B joined `239UKT` by typing the code; both showed "Room open. Waiting for a second trainer." |
| 2+3 | Both ready -> `start` casts each trainer's own active partner | PASS | Both clicked Ready; server `start` frame `fighters`: `Ember Drake` (`fire_drake`, draconic, fire, baby, trainer A) and `Tide Axolotl` (`water_axolotl`, axolotl, water, baby, trainer B); A's active partner = Ember Drake, B's active partner = Tide Axolotl; identical `startFighters` seen by both clients (`sameOnBothClients: true`); both entered arena and showed fighting state |
| 4 | Real bout reaches verdict | PASS | Real server sim at 50Hz/20Hz; 901 snapshots observed on each client; verdict `reason: "time"`, `winnerSeat: 0`, winner `Ember Drake`, finalHp host 92 / guest 77; A result "Victory - Your creature takes the bout.", B "Defeat - Your opponent takes the bout."; Ready disabled on both at verdict |
| 6 | Fresh room after verdict | PASS | Both left/returned to ranch; A created fresh room `7BSFTV` (new code); B joined; both ready; second `start` again cast `Ember Drake` + `Tide Axolotl`; bout started |
| 5 | Forfeit / mid-bout leave | PASS | Mid-bout B clicked "Back to ranch" (guest modal hidden, socket closed); A received verdict `reason: "forfeit"`, `winnerSeat: 0`, A result "Opponent forfeited - Tide Axolotl left the ring. You keep the win." |
| 5b | Room released after forfeit | PASS | B joined the old code `7BSFTV`; server error `room_not_found`; UI result "No room has that code.", status `error`, form unlocked (input/create/join enabled), typed code retained, code input focused; B then closed the modal |
| 7a | `bad_code` copy + invalid-code rejection, UI recovers | PASS | Client: clicking Join room with empty input -> local `bad_code` copy "That room code is not valid.", form remains unlocked, input focused. Server: raw WS `/live` `create` with code `ABC` -> `{kind:"error", code:"malformed", detail:"message rejected"}` (see Deviations on `bad_code`). UI: joining `ABC` -> wire error `malformed`, result "The channel could not complete that request.", form unlocked with `ABC` retained and focused |
| 7a | Recovery after rejection | PASS | A clicked Create room -> room `5K5AN2` opened (`waiting`) |
| 7b | `bad_passphrase` (local + server), UI recovers | PASS | Local: with `apex.trainer` cleared, Create room -> client `bad_passphrase` copy "Trainer passphrase was refused. Sign in again.", form unlocked. Server: restored stored credentials with a tampered passphrase -> WS `create` -> server error `bad_passphrase`, same copy, form unlocked, code retained; credentials restored from the harness copy |
| 7b | Recovery | PASS | A created room `923JJB` -> `waiting` |
| 7c | `no_save` (signed-in trainer without cloud save), UI recovers | PASS | C signed out, `apex.save` removed locally, signed in via the Cloud panel to API-created trainer `Soak NoSave` (pull 404 -> synced, nothing uploaded), opened Live, clicked Create room -> server error `no_save`; result "Sync your partner to the cloud save first before starting a live spar.", status `error`, form unlocked (`inputDisabled:false`, create/join/ready enabled) |
| 7c | Recovery | PASS | C signed out, signed back in via the Cloud panel to `Soak Third` (pull 200, cloud save adopted), Create room -> `QKVMFD` opened |
| 7d | `invalid_save` (corrupt cloud save row), UI recovers | PASS | Harness overwrote A's cloud save row with payload `"{not-json"` via `PUT /trainers/<A>/save` (200; server stores the payload opaque), A clicked Create room -> server error `invalid_save`; result "Your cloud save could not be read. Re-sync from the ranch and try again.", form unlocked; harness restored A's valid save payload (`PUT` 200) |
| 7d | Recovery | PASS | A created room `BZJ8TW` -> `waiting` |
| 7e | `room_full` (third trainer joins full room), UI recovers | PASS | B joined `BZJ8TW` (seat 2); C joined `BZJ8TW` -> server error `room_full`; result "That room is full.", form unlocked, code `BZJ8TW` retained on C |
| 7e | Recovery | PASS | C clicked Create room -> own room `FR794Z` opened (`waiting`); all rooms then left/closed |
| — | Hygiene | PASS | A/B/C: console errors 0/0/0 (excluding 1 expected 404 resource line on C from the deliberate `no_save` pull miss), warnings 0, pageErrors 0, failedRequests 0 |

All step details, raw WS frames (metadata frames; snapshots truncated), per-session HTTP responses and client state are in `.conductor/evidence/20261227-live-pvp-production-launch/phase-3/phase-3-soak.json` (sanitized: passphrases replaced with `<redacted>`, no tokens) and the full untracked record in `.conductor/evidence/20261227-live-pvp-production-launch/phase-3/soak-result.json`.

## Acceptance criteria

| Criterion | Status | Evidence |
| --- | --- | --- |
| FR-4 - two-client soak on the branch build: two independent browser sessions as distinct trainers with cloud-synced saves against a real branch server, flag-enabled client with non-empty API origin; create/join by code, both ready, `start` casts each trainer's own active partner, bout to verdict, forfeit/mid-bout leave, rematch/fresh room, and rejection paths (`bad_code`, `no_save`, `invalid_save`, `room_full`, `bad_passphrase`) without the panel locking; record commands, results, evidence paths in `verification/` | Pass | 19/19 soak steps pass in the table above; real server on `:4610` with scratch SQLite, branch client built with `VITE_ENABLE_LIVE_PVP=true` + `VITE_API_ORIGIN=http://127.0.0.1:4610` served on `:4611`; three persistent Chromium profiles; commands and logs listed above; all rejections leave the form unlocked and recover on retry |
| AC-4 - phase verification file records the two-client branch soak: both trainers' cloud-save active partners cast on `start`, verdict reached, forfeit/leave/rematch and rejection recovery pass, evidence paths listed | Pass | This file plus `.conductor/evidence/20261227-live-pvp-production-launch/phase-3/phase-3-soak.json`; `start` cast Ember Drake (A's active) and Tide Axolotl (B's active), identical on both clients; real verdict (reason `time`, winner Ember Drake, finalHp 92 vs 77) and forfeit verdict (`forfeit`, winnerSeat 0); fresh room `7BSFTV` started a second bout; all five rejection codes plus `room_not_found`/`malformed` induced and recovered |

## Evidence paths

All untracked evidence is under `.conductor/evidence/20261227-live-pvp-production-launch/phase-3/` (gitignored):

- `soak.ts` - the Playwright harness (three persistent contexts, UI + API + raw-WS probes, no mocks in the app path).
- `serve-client.ts` - static file server for `apps/client/dist` on `:4611`.
- `sanitize.ts` - writes `.conductor/evidence/20261227-live-pvp-production-launch/phase-3/phase-3-soak.json` with passphrases redacted.
- `debug-*.ts` - tuning scripts used while stabilising the harness (not part of the recorded run).
- `soak-result.json` - full unsanitized machine record (contains throwaway passphrases; do not commit).
- `logs/server.out.log`, `logs/server.err.log`, `logs/server.pid`, `logs/client.out.log`, `logs/client.err.log`, `logs/client.pid`, `logs/client-build.log`, `logs/verify.log`, `logs/build.log`, `logs/ui-smoke.log`.
- `scratch/soak.sqlite` - scratch DB from the recorded run.
- `profiles/trainer-a`, `profiles/trainer-b`, `profiles/trainer-c` - persistent browser profiles from the recorded run.
- `screenshots/` - 15 PNGs from the recorded run:
  `01-ranch-host-desktop.png`, `02-ranch-guest-mobile.png`, `03-room-created-host-desktop.png`, `04-room-joined-guest-mobile.png`, `05-fighting-host-desktop.png`, `06-fighting-guest-mobile.png`, `07-verdict-host-desktop.png`, `08-verdict-guest-mobile.png`, `09-verdict-guest-mobile-landscape.png`, `10-forfeit-verdict-host-desktop.png`, `11-reject-bad-code-host-desktop.png`, `12-reject-bad-passphrase-host-desktop.png`, `13-reject-no-save-third-desktop.png`, `14-reject-invalid-save-host-desktop.png`, `15-reject-room-full-third-desktop.png`.

Tracked evidence:

- `conductor/tracks/20261227-live-pvp-production-launch/verification/phase-3.md` (this file)
- `.conductor/evidence/20261227-live-pvp-production-launch/phase-3/phase-3-soak.json` (untracked sanitized machine record: steps, client states, HTTP responses with trainer IDs replaced where logged, WS frame metadata, sanitized accounts/rooms)

## Blockers and notes

- **Blockers in `apps/client/src/live/**`:** none. No source or test change was required; the soak passed on the branch build as-is.
- **Deviation - `bad_code` over the wire:** the shared protocol parser (`packages/sim/src/live/parse.ts`) validates room codes (`isValidRoomCode`, 4-12 alphanumerics) before the room model runs, so a malformed/too-short code over the socket is rejected as `malformed`; the room model's `bad_code` is not reachable through normal wire input. Observed behaviour, all handled cleanly by the client: (a) empty input -> client-side `bad_code` copy "That room code is not valid."; (b) raw WS `create` with `ABC` -> server `malformed`; (c) UI join with `ABC` -> wire `malformed`, copy "The channel could not complete that request.", form unlocked, typed code kept; (d) join of a released room `7BSFTV` -> `room_not_found`, copy "No room has that code.". No protocol change made (out of Touches).
- **Deviation - `RATE_LIMIT_MAX=1000` on the soak server:** the server default is 60 requests/minute per IP, and the CORS preflights plus three trainers' create/save/score calls and the corruption/restore API calls in one soak approach that budget (repeated tuning runs on one server process exhausted it, producing 429s and `offline` cloud status in early harness runs). The recorded run used a fresh scratch DB and `RATE_LIMIT_MAX=1000` so the soak itself would not trip the default limit; no rate-limit code changed.
- **Deviation - inducing `invalid_save`:** server `PUT /trainers/:id/save` stores the save payload opaque (validated only for presence and size), so the harness wrote `"{not-json"` into A's cloud save row by API, observed `invalid_save` in the UI, then restored the original payload. `no_save` was induced with an API-created trainer that has a passphrase but no save row, signed in on a context with `apex.save` removed so nothing was auto-imported. `bad_passphrase` was induced both locally (no stored credentials) and server-side (tampered passphrase in the stored credentials, restored afterwards). `room_full` used the third real trainer joining a two-seat room.
- **Note - expected 404 console line:** signing in to the save-less trainer logs the browser's own `Failed to load resource: the server responded with a status of 404 (Not Found)` for the pull miss. It is counted separately (`expected404ForNoSavePull: 1`) and is not an app error; all other console errors/warnings are zero.
- **Note - harness tuning:** several early harness runs under headless Chromium with software WebGL hit transient slowness (cloud save push fetch exceeding the client's 5s cloud timeout on the mobile-viewport context, a slow first transition to the ranch, an overflow chip click landing before render). The harness was hardened (in-app `Retry` chip when the sync status is `error`, real UI sign-out/sign-in re-sync through the Cloud panel, overlay/visibility retries) to observe the app as a user would; the recorded passing run needed **zero** sync retries (`syncRetries` unset, no `NOTE` lines) and had clean browser hygiene. These are environment/timing observations on software-rendered headless Chromium, not live-flow failures.
- **Process cleanup:** the soak server (`:4610`), static client server (`:4611`) and all Playwright Chromium processes were stopped after the recorded run; no listening ports or harness processes remain.

## Primary verification

- **Date:** 2026-12-27
- **Head:** `db3183a575232b87266c7f52d42e3e073872492a` (evidence commit; code unchanged from `6627fdf4`)
- **Commands:** `bun run verify && bun run build && bun run test:ui:smoke` — exit `0`
  - `bun run check`: 2,147 files / 6 projects clean
  - `bun test --parallel --timeout 120000`: 6,091 pass, 2 skip, 0 fail (566 files)
  - `biome check`: 0 errors, 25 pre-existing warnings
  - `bun run gate:determinism`: OK
  - `bun run build`: Vite production build 512 modules succeeded
  - `bun run test:ui:smoke`: pass 3/3, a11y 3 cells / 162 pairs
- **Guard:** `phase_guard.py --phase 3 --phase-base 6627fdf4` — `ok: true`, clean tree, no state/secret violations, no outside-Touches files (the sanitized soak JSON was moved out of tracked `verification/` to `.conductor/evidence/.../phase-3/phase-3-soak.json` so guard state checks stay green).
- **Verdict:** verified.
