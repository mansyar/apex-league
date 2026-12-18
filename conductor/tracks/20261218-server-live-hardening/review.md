# Review — 20261218-server-live-hardening

- **Verdict (round 1):** BLOCK
- **Reviewer:** antigravity:gemini-4-neon (read-only delegate, round 1); validated by primary against source on 2026-12-19.
- **Scope:** `88c83988959ad9a02a3017d9dfb72b0c7af2d764..871c0b9d` excluding `conductor/`, reviewed per-phase checkpoint ranges plus cross-phase pass. Checks reused from `verification/integrated.md` (no code changed since); reviewer ran targeted reproductions, no commands denied (`needs: []`).
- **Counts:** Critical 1, High 3, Medium 3, Low 2. Strict mode on — Critical/High/Medium block.
- **Fix rounds used:** 0 of 2 (fix loop follows).

## Coverage summary

FR-1/AC-1, NFR-1, NFR-4 covered. FR-2..FR-8 partial per findings below. Phase 1 clean; Phases 2–4 implemented within planned `Touches` with findings F1–F8.

## Findings (round 1) — all validated by primary

| ID | Sev | Finding | Disposition |
|---|---|---|---|
| F1 | Critical | `/live/` trailing slash bypasses `liveOriginGuard` (`pathname === "/live"`; Elysia `.ws` accepts `/live/`). FR-2, AC-2, NFR-2. | Fix round 1: normalize trailing slash in `isLiveUpgrade`; test `/live/` bad/missing Origin → 403. |
| F2 | High | Shutdown hangs with an open Live WebSocket: `app.stop()` (no arg) never resolves, active WS never closed. FR-6, AC-6, NFR-3. | Fix round 1: `app.stop(true)`; test with connected WS. |
| F3 | High | `createLiveServer` leaks rooms: disconnect during awaited auth binds a closed socket; repeat `create`/`join` on one socket overwrites binding, leaking prior room. FR-3, FR-4, AC-3, AC-4, NFR-3. | Fix round 1: `closed`/`pending` WeakSets; reject second create/join while bound/pending; on closed-after-await call `rooms.disconnect` and skip bind/subscribe; tests for both leaks. |
| F4 | High | Runbook's in-container `bun run backup:db` fails: `apps/server/Dockerfile.dockerignore` excludes `scripts`, Dockerfile never copies `scripts/backup/db.ts`. FR-7, FR-8, AC-8. | Fix round 1: un-ignore + COPY the file; add path to server-image workflow + `SERVER_IMAGE_PATHS`. |
| F5 | Medium | Unset-`ALLOWED_ORIGIN` branch accepts non-HTTP(S) schemes, paths, userinfo (`ftp://api.test`, `http://api.test/path`). FR-2, AC-2. | Fix round 1: require http/https and `url.origin === origin` (trimmed/lowercased) plus host match; tests. |
| F6 | Medium | `backupDatabase` silently succeeds on 0-byte source; no `busy_timeout` on readonly source handle. FR-7, AC-7, NFR-3. | Fix round 1: `statSync` rejects missing/non-file/empty with named errors; `PRAGMA busy_timeout = 5000` before `VACUUM INTO`; tests. |
| F7 | Medium | `db.test.ts` missing AC-5 cases: FK violation rejection, reopen populated file DB. FR-5, AC-5. | Fix round 1: add both tests. |
| F8 | Low | `existsSync`+`renameSync` TOCTOU overwrite race in backup publish. FR-7, NFR-3. | Fix round 1: `linkSync` publish (atomic EEXIST) + temp cleanup. |
| F9 | Low | `plan.md` phase Status headers still `pending`. | Fix round 1: mark all four `verified`. |

## Notes accepted without change

- F2 note on win32 boot-test skip: agreed reasonable on Windows; the missing coverage is the connected-WebSocket case, addressed by the F2 fix test.
- Lint/type/test state (`verification/integrated.md`): accepted as valid; no re-run needed for round 1.

## Rounds

- Round 1 (2026-12-19): BLOCK — findings F1–F9 above. Fixes land in the round-1 fix commit; delta re-review follows.
