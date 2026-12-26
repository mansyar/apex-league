# Verify Leaderboard Scores Against Server-Held Cloud Saves — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Move the pure leaderboard score derivation into `@apex/sim` as the single source of truth, enforce server-side verification of `POST /trainers/:id/scores` against the authenticated trainer's stored cloud save via the existing `readSave` + `migrate()` + `isValidSaveState()` seam, and update client cloud sync so score submissions fire only after an accepted cloud-save upload.

## Problem / Motivation

`POST /trainers/:id/scores` in `apps/server/src/leaderboard/routes.ts` accepts arbitrary self-reported integers guarded only by static plausibility caps in `apps/server/src/leaderboard/categories.ts` (`cups ≤ 10,000`, `ladder ≤ 30,000`, `ap ≤ 1,000,000`, `collection ≤ 10,000`). Any unlocked trainer can claim #1 on all four boards without raising a creature or syncing a save.

This is the last open finding from the 2026-12-18 project critique (`docs/reviews/2026-12-18-antigravity-neon-critique.md`). Because all four categories (`cups`, `ladder`, `ap`, `collection`) are pure derivations from `GameState` (`apps/client/src/cloud/scores.ts`), the server already holds everything needed to verify claims once a trainer's save is synced — reusing the exact `readSave` + `migrate()` + `isValidSaveState()` pattern introduced in `apps/server/src/live/roster.ts`.

Separately, `apps/client/src/cloud/sync.ts` currently invokes `scores.submitIfChanged(payload)` concurrently *before* `PUT /trainers/:id/save` resolves. Once the server verifies scores against the stored cloud save, that race would cause legitimate updates to fail or lag until the next push.

## Goals & Success Metrics

- **Goal:** Block direct forged leaderboard score submissions that exceed (or lack) the trainer's server-held cloud save, without breaking legitimate client sync or rename flows.
- **Metric:** Regression tests prove `409 no_save`, `409 invalid_save` (corrupt JSON, invalid shape, and future save version), and `400 score_mismatch` (`value > derived[category]`), while exact and lesser-value rename submissions succeed and client sync orders score submits strictly after accepted save pushes (`ok: true, stored: true`).

## Scope

### In Scope

- Add a pure `deriveLeaderboardScores(state)` helper in `@apex/sim` (`packages/sim/src/scores.ts`, exported from `packages/sim/src/index.ts`) computing `cups`, `ladder`, `ap`, and `collection` identically to the existing client logic.
- Add server-side verification (`apps/server/src/leaderboard/verify.ts`) and wire it into `POST /trainers/:id/scores` in `apps/server/src/leaderboard/routes.ts` after pre-auth validation and `refusePassphrase`.
- Update `apps/client/src/cloud/scores.ts` to delegate derivation to `@apex/sim`.
- Update `apps/client/src/cloud/sync-upload.ts` and `apps/client/src/cloud/sync.ts` so `scores.submitIfChanged(outbound)` fires only after `PUT /trainers/:id/save` resolves with `ok: true, stored: true`.
- Update `conductor/tech-stack.md` to reflect that leaderboard scores are verified against server-held cloud saves.

### Out of Scope

- Full anti-cheat against a modified client crafting and uploading a forged save JSON to `PUT /trainers/:id/save` (requires server-authoritative progression).
- Database schema migrations or backfilling/pruning historical rows already stored in `leaderboard_scores`.
- Live PvP `duplicate_code` handling or enabling `VITE_ENABLE_LIVE_PVP` in production.

## Bug Details

- **Reproduction steps:**
  1. Create and unlock a trainer via `POST /trainers` and `PUT /trainers/:id` (with no cloud save, or with a fresh day-1 save having `cupsWon: 0`).
  2. Call `POST /trainers/:id/scores` with `{ passphrase, category: "cups", value: 9999, name }`.
  3. Read `GET /leaderboard/cups`.
- **Expected behavior:** The server refuses the submission (`409 no_save` with no save, or `400 score_mismatch` when `value` exceeds the trainer's stored cloud save total) and leaves the leaderboard unchanged.
- **Actual behavior:** The server returns `200` and writes `value: 9999` directly onto the public board.
- **Root-cause hypothesis:** `apps/server/src/leaderboard/routes.ts` only checks `isPlausibleScore(category, value)` against static caps and never reads or inspects the trainer's cloud save row. Additionally, `apps/client/src/cloud/sync.ts` submits scores concurrently with `PUT /trainers/:id/save` rather than after an accepted push.
- **Regression test:** New cases in `apps/server/src/leaderboard/routes.test.ts` that fail before the fix and pass after (`no_save`, `invalid_save` for corrupt JSON / invalid shape / future version, `score_mismatch` for `value > derived[category]`), plus ordering tests in `apps/client/src/cloud/sync.test.ts`.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | `@apex/sim` exports a pure `deriveLeaderboardScores(state)` helper (and `LeaderboardScores` type) computing `{ cups, ladder, ap, collection }` identically to the existing formulas in `apps/client/src/cloud/scores.ts`: `cups` = non-negative integer `cupsWon`; `ladder` = non-negative integer `ladder.points`; `ap` = sum of non-negative integer `trainingDays` across `creature` and `stable`; `collection` = count of distinct `speciesId|stage|branch` keys across `creature`, `stable`, and `lineage.hallOfFame` (with stage `"champion"` for retired records). `apps/client/src/cloud/scores.ts` delegates to this helper while preserving its exported API. | must |
| FR-2 | `POST /trainers/:id/scores` retains all existing pre-auth checks (`invalid_passphrase`, `invalid_category`, `invalid_value` via `isPlausibleScore`, `invalid_name`) before `refusePassphrase` (`404`/`409`/`401`), then loads the trainer's cloud save via `readSave(db, params.id)`. Missing save row returns `409` `{ error: "no_save", field: "save" }`. Corrupt JSON, failed `migrate()`, future/unmigratable save version, or failed `isValidSaveState()` returns `409` `{ error: "invalid_save", field: "save" }`. Neither case writes to the board. | must |
| FR-3 | When the stored cloud save migrates and validates, the server computes `derived = deriveLeaderboardScores(data.state)` and rejects any claim where `value > derived[category]` with `400` `{ error: "score_mismatch", field: "value" }`, leaving the trainer's existing board entry untouched. Claims where `0 <= value <= derived[category]` proceed to `submitScore` as before, preserving best-score retention and rename-on-lower-submit semantics. | must |
| FR-4 | Client cloud sync (`apps/client/src/cloud/sync-upload.ts` and `apps/client/src/cloud/sync.ts`) invokes `scores.submitIfChanged(outbound)` only after `PUT /trainers/:id/save` resolves with `ok: true` and `value.stored === true`, passing the accepted outbound payload (including any `savedAt` ordering adjustment on pending imports). Failed, offline, or non-stored (`stored: false`) pushes emit no score submits. Score submission errors remain silent and never alter sync status. | must |
| FR-5 | Update `conductor/tech-stack.md` to document that leaderboard score submissions are verified against the trainer's server-held cloud save (replacing "Leaderboard scores are self-reported and unverified."). | should |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Fail closed without throwing: unreadable JSON, migration errors, future save versions, or shape failures never return a 500 and never log trainer names, passphrases, or save payloads. |
| NFR-2 | Preserve all module-size caps (raw bytes): `apps/server/src/**/*.ts` ≤ 12 KB; `packages/sim/src/**/*.ts` and `apps/client/src/**/*.ts` ≤ 16 KB. |
| NFR-3 | No database schema migration and no new runtime dependencies. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | Unit tests for `deriveLeaderboardScores` in `packages/sim/src/scores.test.ts` (and existing `apps/client/src/cloud/scores.test.ts`) verify all four categories across active pet, stable, Hall of Fame, null/empty creatures, and invalid/negative field sanitization. | FR-1 |
| AC-2 | `apps/server/src/leaderboard/routes.test.ts` proves `POST /trainers/:id/scores` returns `409 { error: "no_save", field: "save" }` when no save exists and `409 { error: "invalid_save", field: "save" }` on corrupt JSON, invalid state shape, and future `version > SAVE_VERSION`, without writing to the board or throwing, while preserving pre-auth `400` validation before Argon2. | FR-2 |
| AC-3 | `apps/server/src/leaderboard/routes.test.ts` proves `value > derived[category]` returns `400 { error: "score_mismatch", field: "value" }` leaving the last valid entry intact; `value === derived[category]` lands on the board; `value < derived[category]` keeps the stored best and updates the trainer's name. | FR-3 |
| AC-4 | `apps/client/src/cloud/sync.test.ts` proves score submits occur strictly *after* `PUT /trainers/:id/save` resolves with `ok: true, stored: true` (using the accepted outbound payload); offline, rejected, and `stored: false` pushes emit no score submits; failing or rejected score submits leave sync status untouched. | FR-4 |
| AC-5 | `conductor/tech-stack.md` accurately describes server-side cloud-save verification of leaderboard scores. | FR-5 |
| AC-6 | New regression tests pass, `bun run verify && bun run build` succeeds, all module-size tests pass, no DB migration or new dependency is added, and console output stays silent on trainer data. | NFR-1, NFR-2, NFR-3 |

## Edge Cases

- **Trainer with no save yet** (`readSave` returns `undefined`): `409 no_save`, board untouched.
- **Corrupt / non-JSON / truncated save row**: caught cleanly, `409 invalid_save`, no 500.
- **Future save version (`version > SAVE_VERSION`)**: `migrate()` throws, caught cleanly, fails closed with `409 invalid_save` so spoofing `"version": 999` cannot bypass verification.
- **Old valid save version (`version < SAVE_VERSION`)**: migrated in memory via `migrate()` without mutating the stored DB row, then verified against the migrated `GameState`.
- **Save with `creature: null` (pre-starter or mid-lifecycle)**: still valid for leaderboard verification (e.g., `cups`, `ladder`, `ap`, `collection` from stable/Hall of Fame still derive safely as non-negative integers).
- **Lesser claim with a new name (`value <= derived[category]` and `value < stored.value`)**: passes verification, keeps `stored.value` and `updatedAt`, refreshes `name`.
- **Pending import with bumped `savedAt`**: client passes `outbound` (the accepted save payload) into `scores.submitIfChanged`.
- **Existing `PUT /trainers/:id/save` returning `stored: false` (cloud copy newer)**: client skips score submission so stale local state does not emit unnecessary or mismatched requests.
- **Existing `routes.test.ts` tests**: update helper setup so tests expecting accepted submits push a matching cloud save first.

## Dependencies

- **Tracks:** none (`20261225-live-pvp-rosters-tick` already merged the `readSave` + `migrate()` seam in `apps/server/src/live/roster.ts`)
- **External:** none

## Open Questions & Assumptions

- **Assumption:** Fail closed on future save versions (`version > SAVE_VERSION`) rather than skipping verification, preventing a forged future version from bypassing leaderboard checks.
- **Assumption:** Verify `value <= derived[category]` (reject inflation, allow equal or lower values) so older-tab retries and rename-on-lower-submit semantics remain intact.

## References

- `docs/reviews/2026-12-18-antigravity-neon-critique.md` (leaderboard score verification finding)
- `apps/server/src/live/roster.ts` (`readSave` + `migrate()` + `isValidSaveState()` precedent)
- `apps/server/src/ghost/routes.ts` & `apps/server/src/ghost/verify.ts` (pre-auth validation ordering & sim-checked trust precedent)
