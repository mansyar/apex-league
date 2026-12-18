# Protect cloud save boot and import flows from corrupt-save overwrite and clobbering

## Overview

Ensure corrupt local saves are never overwritten by cloud sync during recovery, make signed-in save imports authoritative over the cloud, and represent non-connectivity cloud failures with a calm error status and an explicit Retry action.

## Problem / Motivation

- Corrupt boot opens the recovery dialog but `cloud.sync.start()` still pulls and adopts a cloud save, overwriting the broken local bytes before the player can download them.
- Importing a save while signed in writes it with the file’s old `savedAt`; the next boot sees a newer cloud record and silently reverts the import.
- Server/payload/rejection failures are mapped to “ahead,” misreporting sync trouble and giving no way to retry without reloading.

## Goals & Success Metrics

- **Goal:** corrupt-save recovery bytes remain intact until user action; signed-in imports remain authoritative across reload/cloud reconciliation; sync failures are honestly visible and recoverable.
- **Metrics:** zero cloud requests/writes during corrupt recovery; imported state survives reload against older or newer cloud records; error status + Retry action available for all non-offline/non-unauthorized failures.

## Scope

**In scope:** corrupt-boot cloud isolation; import timestamp/write-through/authoritative pending import; `CloudStatus` error variant and failure classification; cloud panel Retry action and copy; tests/visual/a11y evidence.

**Out of scope:** backend API changes or server-side conflict resolution; save schema bump; multi-device merge UI; changes to normal “newer cloud copy wins” behavior; new sync backend/offline storage design.

## Bug Details

- **Reproduction steps:**
  1. Put corrupt JSON in `apex.save`, keep signed-in credentials and a valid cloud save; open app; observe recovery dialog and inspect `apex.save` + network.
  2. While signed in with a newer cloud record, import a valid save file with an older embedded `savedAt`; reload.
  3. Mock push/pull returning 413, 409/conflict, or 500; observe cloud status.
- **Expected:** no cloud pull/adopt/push while corrupt recovery is open; downloaded raw bytes remain intact; import stays local and queue-uploads as authoritative; non-offline/non-unauthorized failures show a calm error status with Retry.
- **Actual:** cloud sync adopts/overwrites corrupt save; import is reverted by cloud reconcile; all non-offline/non-unauthorized failures show `ahead`.
- **Root-cause hypothesis:** unconditional `cloud?.sync.start()` in `main.ts`; import writes `saveGame(storage, data.state, data.savedAt, null)` directly; `failureStatus` maps every other reason to `{kind:"ahead"}`; no authoritative-import state or retry entrypoint.
- **Regression tests:** tests must fail on current behavior and pass after fixes.

## Functional Requirements

| ID | Requirement | Priority |
|---|---|---|
| FR-1 | When boot detects a corrupt local save, cloud sync must not start or issue pull/push/adopt requests, and must not write `apex.save` or overwrite raw bytes while recovery is pending. Recovery download still returns the exact raw payload; after explicit Reset/reload, normal boot/cloud sync resumes. | must |
| FR-2 | Importing a save stamps it with the current injected clock (`Date.now()` equivalent), never the imported historical `savedAt`; when cloud is enabled, writes go through `cloud.adapter`, otherwise local storage. A failed write leaves the previous save unchanged and reports the existing settings error. | must |
| FR-3 | A signed-in import is authoritative local data: persist pending-import authority outside the save schema until the cloud accepts the imported lineage or the user signs out. While pending, boot/reload/sign-in/sync must not adopt any cloud record over local, even if cloud `savedAt` is newer; reload preserves imported state. Upload must resolve ordering through the existing pull/push API (raising timestamp above stored cloud `savedAt` when needed) so the server accepts it; offline/rejected keeps local authoritative with pending/offline or error status; acceptance clears authority. | must |
| FR-4 | Extend `CloudStatus` with a distinct `error` state for non-offline, non-unauthorized sync failures (including payload too large/rejected, server failures, conflict). `offline` remains offline, `unauthorized` remains locked, 404 pull-with-no-save remains non-error. Error status never alters local save data. | must |
| FR-5 | Cloud panel shows calm, non-alarming copy for `error` and a visible **Retry** action only/appropriately in error state. Retry triggers one in-flight attempt without reloading, prioritizes uploading pending local/authoritative import, otherwise retries boot pull; prevents overlapping attempts; updates status to synced/pending/syncing on progress and returns to error on repeated failure. | must |
| FR-6 | Preserve existing behavior for normal signed-in saves (newer cloud adoption on clean boot, signed-out/local-only no-cloud behavior, existing offline/locked/unreadable statuses and cloud panel controls). | must |
| FR-7 | Error copy and Retry control meet existing product voice and accessibility standards: calm 1–2 sentence status, keyboard reachable with accessible name, touch target compliant, status announced through the shared announcer, no color-only or motion-only signal. | must |

## Non-Functional Requirements

| ID | Requirement |
|---|---|
| NFR-1 | No save schema version bump and no backend/API contract changes; existing v26 saves and normal cloud semantics remain compatible. |
| NFR-2 | Local-first and non-blocking: corrupt-recovery path makes no network/write; errors never throw through boot; existing timeout/deadline behavior preserved. |
| NFR-3 | Deterministic tests with injected API/clock/schedulers, no real network/timers; new code respects the 12 KB client module cap and runs in the fast lane. |
| NFR-4 | Accessibility: new status/action follow WCAG AA contrast, focus, keyboard, and polite announcement requirements; event handling remains reduced-motion safe. |
| NFR-5 | Security/privacy: no passphrase or raw save contents leak into status copy/logs; no new dependencies or untrusted DOM injection. |

## Acceptance Criteria

| ID | Criterion | Verifies |
|---|---|---|
| AC-1 | Corrupt-boot scenario issues zero cloud requests and zero save writes; recovery download returns exact original bytes; Reset/reload then starts normal cloud sync. | FR-1 |
| AC-2 | Import stamps current time, routes through cloud adapter when enabled/local storage when disabled; failed write preserves old save and shows error. | FR-2 |
| AC-3 | Signed-in import survives reload against older, equal, and newer/future cloud records; pending authority blocks adoption; upload eventually succeeds with server accepting imported lineage; offline/rejected keeps local with pending/error status; sign-out clears authority. | FR-3 |
| AC-4 | 413/409/500/non-offline/non-unauthorized failures produce `error` status with no local mutation; offline/unavailable→offline, 401→locked, empty pull→existing behavior. | FR-4 |
| AC-5 | Retry is visible/accessible in error state, triggers exactly one attempt without reload, prioritizes pending upload, passes in-flight guard, clears on success, returns to error on repeated failure. | FR-5 |
| AC-6 | Existing normal synchronous flows, newer-cloud adoption, signed-out/local-only behavior, and existing status copy/controls pass unchanged. | FR-6 |
| AC-7 | Browser/visual evidence confirms error copy + Retry layout, keyboard/touch target, contrast/a11y and clean console. | FR-7 |

## Edge Cases

- Corrupt save with no credentials, with credentials but offline, with malformed/empty raw bytes; download then reset order.
- Import while offline, while sync/push in flight, server stored timestamp equal/newer than import, upload rejected (413/409/500), page close/reload before upload completes.
- Sign-out while pending import authority exists; sign-in on another device with newer cloud record; local-only build with no cloud.
- Error status transition from syncing/pending/offline; Retry clicked repeatedly/fast; Retry after error while local changes occur; status announcement not duplicated; button hidden/disabled when not applicable.

## Dependencies

- **Tracks:** none.
- **External:** none (uses existing cloud API; server changes are out of scope).

## Open Questions & Assumptions

- **Assumption:** Authoritative import ordering uses the existing pull/push API and does not require a server change; a sidecar local marker outside the save schema tracks pending authority.
- **Assumption:** Error status is a new `CloudStatus` union member with a calm sentence such as “The cloud didn’t finish syncing — this ranch is safe on this device. You can try again.”
- **Assumption:** Retry does not change normal newer-cloud-wins adoption for ordinary saves; it only retries failed work/pending authoritative import.
- **Question:** none unresolved.

## References

- `docs/reviews/2026-12-18-antigravity-neon-critique.md` finding #2.
- `conductor/roadmap.md` RM-26 disposition.
- `conductor/product-guidelines.md` voice/tone, mobile, accessibility rules.
