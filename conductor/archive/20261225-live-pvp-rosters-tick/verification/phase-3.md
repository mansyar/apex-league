# Phase 3 Verification — Real Live PvP: Client v2 Decoding, Real-Creature Casting, Coach Copy, and Visual/Doc Sync

- **Track:** `20261225-live-pvp-rosters-tick`
- **Phase:** `3` — Client v2 decoding, real-creature casting, coach copy, and visual/doc sync
- **Date:** `2026-12-26`
- **Branch:** `feat/20261225-live-pvp-rosters-tick`
- **Base commit:** `83920885ff0aac8acf46983b030515759b23af46`
- **Head commit (checkpoint):** `4e8c83d8` (squashed from `c5aa2bb2`, `49381c53`, `6ecfe693`)
- **Result:** `verified` (with known unrelated RM-38 parallel timeout flake recorded accurately below)

## Task Commits

| Task | Description | Commit |
| --- | --- | --- |
| P3.T1 | Decode v2 `start` frames and map `no_save` / `invalid_save` to coach copy | `c5aa2bb2` |
| P3.T2 | Cast arena fighters from `start.fighters` and buffer pre-start snapshots | `49381c53` |
| P3.T3 | Update `conductor/tech-stack.md` for Live PvP v2, cloud-save rosters, and 20 Hz ticker | `6ecfe693` |

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Unit (P3.T1 red) | `bun test apps/client/src/live/protocol.test.ts apps/client/src/live/state.test.ts` | `1` | Expected TDD red: 17 pass, 2 fail (`start` decode returned `null`; `no_save` fell through to default copy) |
| Unit + Lint (P3.T1 green) | `bun test apps/client/src/live/protocol.test.ts apps/client/src/live/state.test.ts && bunx biome check --write apps/client/src/live/protocol.test.ts` | `0` | 19 pass, 0 fail (60 expects); Biome formatted 1 file |
| Unit (P3.T2 red) | `bun test apps/client/src/live/invite.test.ts apps/client/src/battleUI.test.ts` | `1` | Expected TDD red: `castFighter` lacked `branch` forwarding; `createLiveFrameController` missing |
| Unit + Size + Lint (P3.T2 green) | `bunx biome check --write ... && bun test apps/client/src/live/invite.test.ts apps/client/src/battleUI.test.ts apps/client/src/module-size.test.ts` | `0` | 45 pass, 0 fail (198 expects); 0 Biome errors (1 pre-existing unused-variable warning in `battleUI.test.ts:231`) |
| Full verify + build | `bun run verify && bun run build` | `1` | `bun run check`: 0 errors in 2,140 files across 6 projects (3.21s). Parallel suite: 6,037 pass, 2 skip, 1 fail — exclusively RM-38 (`apps/client/src/roster.test.ts:119` 20s timeout under 20x CPU contention) |
| Unit (RM-38 standalone) | `bun test apps/client/src/roster.test.ts` | `0` | 12 pass, 0 fail (143 expects, 12.56s); `bodyRadius` completed in 6.54s |
| Static (deploy contract) | `bun test scripts/deploy/workflow.test.ts` | `0` | 65 pass, 0 fail (187ms); confirms production build never defines `VITE_ENABLE_LIVE_PVP` |
| Static (lint + format) | `bunx biome check` | `0` | Checked 1,361 files in 4s; 0 errors, 25 pre-existing warnings |
| Determinism | `bun run gate:determinism` | `0` | All creature GLBs and 5 prop seed-42 digests matched byte-identically |
| Static (build) | `bun run build` | `0` | Vite production build completed in 1.28s (`dist/assets/index-CtAPUAyk.js` 1,237.33 kB) |
| Visual (attempt 1, contention) | `bun run test:ui:smoke` | `1` | 2/3 passed; `ranch-accordion/phone-portrait` timed out clicking `.overflow-toggle` while a concurrent log scan ran |
| Visual (retry, clean) | `bun run test:ui:smoke` | `0` | 3/3 passed (`starter-ranch/desktop`, `spar-arena/phone-portrait`, `ranch-accordion/phone-portrait`), a11y 3 cells / 162 pairs, 0 console errors, 0 failed requests |

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 (client half) | Valid `start` frames round-trip through client `decodeServerEvent`; malformed `start` and v1 frames return `null` | `apps/client/src/live/protocol.ts` reuses `validateMessage` from `@apex/sim`; covered by `apps/client/src/live/protocol.test.ts` (19/19 pass) | Pass |
| AC-6 | `castingFor` uses `start.fighters` (archetype, stage, branch, seed, name — zero hardcoded `fire_drake`/`water_axolotl`); snapshots before `start` do not crash or cast dummies; `state.ts` maps `no_save`/`invalid_save` to coach copy; visual/UI verification passes cleanly on desktop & phone | `apps/client/src/live/invite.ts` (0 matches for `fire_drake\|water_axolotl\|seedOf\|Fire trainer\|Water trainer`), `apps/client/src/live/invite.test.ts`, `apps/client/src/battleUI.ts` + `battleUI.test.ts`, `apps/client/src/live/state.ts` + `state.test.ts`, `bun run test:ui:smoke` (3/3 pass, 0 console errors) | Pass |
| AC-7 | Typecheck, tests, Biome, determinism gate, module-size caps, unchanged `scripts/deploy/workflow.test.ts`, and production build green (`SAVE_VERSION = 27`) | `bun run check` exit 0, 6,037/6,038 parallel + `roster.test.ts` 12/12 standalone exit 0 (RM-38 only), `biome check` exit 0, `gate:determinism` exit 0, `workflow.test.ts` 65/65 exit 0, `bun run build` exit 0, `module-size.test.ts` 5/5 pass, `SAVE_VERSION = 27` | Pass (RM-38 documented) |

## Client Module Byte Sizes (≤ 16,384 bytes cap)

| File | Bytes | Status |
| --- | --- | --- |
| `apps/client/src/live/flag.ts` | `874` | OK |
| `apps/client/src/live/invite.ts` | `7,722` | OK |
| `apps/client/src/live/panel.ts` | `8,288` | OK |
| `apps/client/src/live/protocol.ts` | `6,736` | OK |
| `apps/client/src/live/state.ts` | `3,404` | OK |
| `apps/client/src/live/transport.ts` | `3,251` | OK |
| `apps/client/src/battleUI.ts` | `10,596` | OK |

## Visual Verification Details

- Command: `bun run test:ui:smoke` (default flag-off production build via in-process Playwright loopback server `http://127.0.0.1:65290`).
- Report: `.conductor/evidence/20261130-responsive-ui-regression/report.json` (`status: "pass"`, `3/3`).
- Cells:
  - `starter-ranch` / `desktop` (1440×900): **pass** (67.2s) — `errors: 0`, `appWarnings: 0`, `noiseWarnings: 3`, `requests: 9` (`failed: 0`, `aborted: 0`), `overflow: false`. Screenshot: `.conductor/evidence/20261130-responsive-ui-regression/starter-ranch__desktop.png`.
  - `ranch-accordion` / `phone-portrait` (393×852, touch): **pass** (154.6s) — `errors: 0`, `appWarnings: 0`, `noiseWarnings: 1`, `requests: 7` (`failed: 0`, `aborted: 0`), `overflow: false`. Screenshot: `.conductor/evidence/20261130-responsive-ui-regression/ranch-accordion__phone-portrait.png`.
  - `spar-arena` / `phone-portrait` (393×852, touch): **pass** (55.6s) — `errors: 0`, `appWarnings: 0`, `noiseWarnings: 0`, `requests: 18` (`failed: 0`, `aborted: 0`), `overflow: false`. Screenshot: `.conductor/evidence/20261130-responsive-ui-regression/spar-arena__phone-portrait.png`.
- Accessibility contrast check: `3 cells, 162 pairs`, 0 violations.
- Note: The Live PvP chip remains hidden in the default production build (`VITE_ENABLE_LIVE_PVP` unset), verified by `scripts/deploy/workflow.test.ts` (65/65 pass).

## Deviations

- None outside `Touches`. `conductor/workflow.md` was inspected and required no edits because it contains no Live protocol v1 or dummy-fighter details (only `VITE_ENABLE_LIVE_PVP` and `LIVE_MAX_ROOMS` operational documentation).
- `apps/client/src/live/panel.ts` required no edits because it already delegates all typed error rendering to `errorCopy(code)` in `state.ts` and contains no hardcoded species or trainer names.

## Notes

- **RM-38 (unrelated parallel timeout):** `apps/client/src/roster.test.ts:119` (`bodyRadius is half the rendered Box3's widest ground span`) timed out at `20010.84ms` during the 20x parallel `bun run verify` run. Per brief, `roster.test.ts` was left untouched; standalone execution passed 12/12 in 12.56s (`bodyRadius` in 6.54s).
- **UI smoke retry:** First `bun run test:ui:smoke` run coincided with a background log scan and hit a single 30s click timeout on `.overflow-toggle` (`ranch-accordion/phone-portrait`). Running cleanly with no concurrent heavy process passed 3/3.
- **No prohibited edits:** `plan.md`, `spec.md`, `metadata.json`, `tracks.md`, `review.md`, `pr.md`, `deploy.yml`, `scripts/deploy/workflow.test.ts`, and `SAVE_VERSION` (`27`) remain untouched.

## Primary verification

- Inspected the full diff (`83920885..HEAD`) across `protocol.ts`, `state.ts`, `battleUI.ts`, `invite.ts`, and `conductor/tech-stack.md`, verified `.conductor/evidence/20261130-responsive-ui-regression/report.json` (`status: "pass"`, 3/3 cells, 0 console errors, 0 failed requests, 0 overflow), and ran `phase_guard.py` (clean tree, zero secret violations, `conductor/tech-stack.md` explicitly listed in Phase 3 `Touches`, minimal co-located `apps/client/src/battleUI.test.ts` test accepted; squashed cleanly as `4e8c83d8`).
- Ran `bun run check && bun test apps/client/src/live/ apps/client/src/battleUI.test.ts apps/client/src/module-size.test.ts scripts/deploy/workflow.test.ts && bunx biome check && bun run build` synchronously: exit 0 (`bun run check`: 0 errors across 2,140 files; all targeted/deploy/module-size tests pass; Biome 0 errors / 25 pre-existing warnings; Vite build 853ms).
- Accepted `phase-3.md` results for `bun run verify` (6,037/6,038 pass, 2 skip, RM-38 only), standalone `roster.test.ts` (12/12 pass), `gate:determinism` (exit 0), and `test:ui:smoke` (3/3 pass).
