# Protect cloud save boot and import flows from corrupt-save overwrite and clobbering — Implementation Plan

> **Branch:** `fix/20261218-cloud-save-recovery`
> **Base:** `main @ 88c83988`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Corrupt-boot cloud isolation

- **Goal:** A corrupt local save cannot trigger cloud network activity or save writes before explicit reset/reload.
- **Depends on:** none
- **Covers:** FR-1, NFR-2, NFR-3, AC-1
- **Touches:** `apps/client/src/main.ts`, `apps/client/src/cloud/**`, `apps/client/src/recovery.test.ts`
- **Verification:** `bun test apps/client/src/cloud apps/client/src/recovery.test.ts apps/client/src/module-size.test.ts --timeout 120000 && bun run test:fast && bun run check && bun run lint`
- **Status:** verified

- [x] **P1.T1: Add testable cloud boot gate** — covers: FR-1, NFR-2, AC-1
  - [x] **P1.T1.1: Introduce deterministic tests** with injected boot/cloud/storage seams proving corrupt boot performs no `start`, pull, adopt, or write.
  - [x] **P1.T1.2: Prove recovery download still receives exact raw bytes** and reset/reload resumes normal cloud boot.
- [x] **P1.T2: Wire corrupt-boot isolation in composition root** — covers: FR-1, NFR-3, AC-1
  - [x] **P1.T2.1: Gate cloud construction/adapter/start on non-corrupt boot** while preserving recovery modal flow.
  - [x] **P1.T2.2: Keep `main.ts` and cloud modules under the 12 KB cap** by moving wired logic into focused helpers if needed.

## Phase 2: Import timestamp, write-through, and authoritative pending import

- **Goal:** Imports stamp current time, write through the cloud adapter, and stay authoritative across reload/reconciliation until accepted or signed out.
- **Depends on:** Phase 1
- **Covers:** FR-2, FR-3, FR-6, NFR-1, NFR-2, NFR-3, NFR-5, AC-2, AC-3, AC-6
- **Touches:** `apps/client/src/main.ts`, `apps/client/src/cloud/**`, `apps/client/src/save-transfer.test.ts`
- **Verification:** `bun test apps/client/src/cloud apps/client/src/save-transfer.test.ts apps/client/src/module-size.test.ts --timeout 120000 && bun run test:fast && bun run check && bun run lint`
- **Status:** verified

- [x] **P2.T1: Add pending-import authority sidecar storage** — covers: FR-3, NFR-1, NFR-5, AC-3
  - [x] **P2.T1.1: Add storage-backed read/write/clear/tolerant-malformed tests** with injected storage; ensure no save-schema or credential changes.
  - [x] **P2.T1.2: Implement authority state outside the save schema** with sign-out clearing semantics.
- [x] **P2.T2: Make CloudSync authoritative-import aware** — covers: FR-3, FR-6, NFR-1, NFR-3, AC-3, AC-6
  - [x] **P2.T2.1: Add deterministic sync tests** for pending authority blocking adoption, newer/equal/future cloud records, upload ordering above stored `savedAt`, offline/rejected retention, sign-out clearing, and unchanged normal newer-cloud adoption without authority.
  - [x] **P2.T2.2: Update `CloudSync` start/reconcile/push/sign-out behavior** and split oversized modules under the 12 KB cap.
- [x] **P2.T3: Route import through adapter with current timestamp** — covers: FR-2, FR-3, NFR-2, NFR-3, AC-2, AC-3
  - [x] **P2.T3.1: Stamp imports with injected clock**, write via cloud adapter or local storage fallback, establish authority after successful write, and preserve prior save/error notice on write failure.
  - [x] **P2.T3.2: Add composition-level tests or helpers** proving imported state reloads against newer cloud records and stays local without cloud.

## Phase 3: Distinct error status, Retry action, and browser evidence

- **Goal:** Non-offline/non-unauthorized failures show calm error copy with an accessible Retry action; existing flows remain intact with visual/a11y evidence.
- **Depends on:** Phase 2
- **Covers:** FR-4, FR-5, FR-6, FR-7, NFR-2, NFR-3, NFR-4, NFR-5, AC-4, AC-5, AC-6, AC-7
- **Touches:** `apps/client/src/cloud/**`, `scripts/ui-regression/cloud-error.ts`, `scripts/ui-regression/README.md` (if fixture docs needed)
- **Verification:** `bun run build && bun scripts/ui-regression/cloud-error.ts && bun test apps/client/src/cloud apps/client/src/save-transfer.test.ts apps/client/src/module-size.test.ts --timeout 120000 && bun run test:fast && bun run check && bun run lint && bun run test:ui:smoke`
- **Status:** verified

- [x] **P3.T1: Add error status and single-flight retry state machine** — covers: FR-4, FR-5, NFR-2, AC-4, AC-5
  - [x] **P3.T1.1: Add tests classifying 413/409/500/rejected as `error`** while preserving offline, locked, no-save, and existing sign-in semantics.
  - [x] **P3.T1.2: Implement `error` status and `retry()`**: one in-flight attempt, upload pending authority/local first, otherwise retry pull, update status on success/failure.
- [x] **P3.T2: Add calm error copy and accessible Retry control** — covers: FR-4, FR-5, FR-7, NFR-4, NFR-5, AC-4, AC-5, AC-7
  - [x] **P3.T2.1: Add calm 1–2 sentence error copy and panel Retry button** with accessible name, keyboard focus, touch target, polite announcement, and reduced-motion-safe styling.
  - [x] **P3.T2.2: Update panel/copy tests** for visibility only in error state, in-flight guard, and return-to-error behavior.
- [x] **P3.T3: Verify compatibility and normal flows unchanged** — covers: FR-6, NFR-1, AC-6
  - [x] **P3.T3.1: Add regressions** for normal newer-cloud adoption, signed-out/local-only build, existing statuses/controls, and ordinary saves without pending authority.
- [x] **P3.T4: Add focused browser/a11y evidence script** — covers: FR-7, NFR-4, AC-7
  - [x] **P3.T4.1: Create `scripts/ui-regression/cloud-error.ts`** using existing Playwright/static helpers with intercept/fake API fixture to render error state and Retry on desktop/phone, checking console, keyboard activation, contrast, and save data integrity.
  - [x] **P3.T4.2: Write screenshots/report** under `.conductor/evidence/20261218-cloud-save-recovery/` and record evidence in phase verification file.
