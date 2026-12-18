# Phase 3 Verification — Distinct error status, Retry action, and browser evidence

- **Track:** `20261218-cloud-save-recovery`
- **Phase:** 3 — Distinct error status, Retry action, and browser evidence
- **Branch:** `t3/cloud-save-recovery`
- **Base commit:** `86329226dae3231acb8bdea7558247cad62cce7f`
- **Covers:** FR-4, FR-5, FR-6, FR-7, NFR-1, NFR-4, NFR-5, AC-4, AC-7

## Files changed

- `apps/client/src/cloud/status.ts` — added the `error` `CloudStatus` kind; `statusForFailure` now maps `offline` to `offline`, `unauthorized` to `locked`, `not-found` to `ahead`, and `conflict`/`rejected` (including HTTP 409/413/500 responses) to `error`.
- `apps/client/src/cloud/sync-upload.ts` — `pushNow`/`pushOrdered` resolve whether the attempt settled, so retry knows whether to keep a failed local payload.
- `apps/client/src/cloud/push-queue.ts` — added `take()` to remove the waiting payload for a retry without sending; `flush()` now uses `take()`.
- `apps/client/src/cloud/sync.ts` — added `retry()` and `pendingUpload` tracking: failed local pushes are kept for retry; retry is single-flight (concurrent callers share one promise), prioritizes a pending authoritative import (boot pull/upload path), then a waiting or failed local payload, otherwise repeats the boot pull. Status moves through `syncing` to the settled status; failure returns to `error` (or preserves `offline`/`locked`). Extracted `bootPull()` shared by `start()` and `retry()`. Trimmed retry comments to stay under the 12 KB module cap.
- `apps/client/src/cloud/copy.ts` — added a calm two-sentence copy line for `error`: “The cloud didn't finish syncing — this ranch is safe on this device. You can try again.”
- `apps/client/src/cloud/panel.ts` — added the native-button `Retry` chip (`aria-label="Retry cloud sync"`), appended in the actions row, hidden outside the `error` state, guarded by an in-flight click guard and `sync.status().kind === "error"`, marks `aria-disabled` while pending, and repaints status when done. Existing sign-in/create/sign-out/Done controls unchanged.
- `apps/client/src/cloud/cloud.css` — `.cloud-actions` wrap, `.cloud-retry` 44×44 minimum touch target, inset focus ring for the chamfered chip, disabled appearance, and reduced-motion no-transition rule.
- `apps/client/src/cloud/status.test.ts` (new) — status classification tests for `offline`, `unauthorized`, `not-found`, `conflict`/`rejected`, and real `createCloudApi` HTTP 413/409/500 responses mapping to `error`.
- `apps/client/src/cloud/sync.test.ts` — updated the rejected-upload expectation to `error`; added FR-4/FR-5 tests for boot/push failures, retry resend, repeat failure returning to `error` with the local save intact, single-flight retry, local upload priority, boot-pull retry adopting a newer cloud copy, and pending-import authority priority. Added FR-6 compatibility regressions: an ordinary signed-in local write pushes directly with no pull, and a signed-out local-only ranch makes no request and keeps its local save.
- `apps/client/src/cloud/copy.test.ts` — added `error` to the status matrix and copy assertions (safe-on-device/calm copy, no `!`, at most two sentences).
- `apps/client/src/cloud/panel.test.ts` — added fake-DOM behavior tests for Retry visibility only in `error`, accessible name/text, touch target and reduced-motion CSS, shared polite announcer line, single-flight click guard, return-to-error behavior, and preservation of existing controls.
- `scripts/ui-regression/cloud-error.ts` (new) — browser evidence script: programmatic client build with a local fake cloud API origin, mature fixture + trainer credentials storage state, desktop and phone-portrait cells, console/request/a11y/contrast checks, keyboard Tab+Enter activation of Retry, repeat-failure and recovery paths, save-data integrity, and screenshots/report under `.conductor/evidence/20261218-cloud-save-recovery/`.

## Commands run and results

1. `bun run build` — **PASS**: Vite v8.3.4 built `apps/client/dist` (454 modules transformed; only the pre-existing >500 kB chunk warning).
2. `bun scripts/ui-regression/cloud-error.ts` — **PASS** (re-run after formatting):
   - `cloud-error: desktop: pass 28 assertions, a11y pairs 11, pulls 3`
   - `cloud-error: phone-portrait: pass 28 assertions, a11y pairs 11, pulls 3`
   - `cloud-error: RESULT pass`
3. `bun test apps/client/src/cloud apps/client/src/save-transfer.test.ts apps/client/src/module-size.test.ts --timeout 120000` — **PASS**: 166 pass, 0 fail, 560 expect() calls across 17 files (includes the 12 KB module-size cap).
4. `bun run test:fast` — **PASS**: 4831 pass, 1 skip, 0 fail, 603561 expect() calls across 325 files.
5. `bun run check` — **PASS** (re-run after formatting): no type errors in 1,841 files across 6 projects.
6. `bun run lint` — **PASS** (exit 0; 15 pre-existing warnings in unrelated `apps/client/src/battleUI.test.ts` and `scripts/deploy/workflow.test.ts`, none in changed files).
7. `bun run test:ui:smoke` — **PASS**: 3/3 cells (`starter-ranch/desktop`, `spar-arena/phone-portrait`, `ranch-accordion/phone-portrait`), 138 a11y pairs, report at `.conductor/evidence/20261130-responsive-ui-regression/report.json`.

## Browser evidence

Evidence directory: `.conductor/evidence/20261218-cloud-save-recovery/` (uncommitted build/evidence artifacts).

- `cloud-error-report.json` — schema `cloud-error-evidence/v1`, overall status `pass`; both viewports have 0 violations; console errors 0 and app warnings 0; screenshots recorded.
- Screenshots: `cloud-error__desktop.png`, `cloud-synced__desktop.png`, `cloud-error__phone-portrait.png`, `cloud-synced__phone-portrait.png`.
- Desktop (1440×900) and phone portrait (393×852, touch/mobile) both exercised: initial boot pull failure → distinct `error` status and calm copy; Retry visible with accessible name and 44×44+ box; shared announcer region `aria-live="polite"`/`aria-atomic="true"` carrying the message; no passphrase or raw save text in the dialog; axe/a11y probe clean; Tab focus reaches Retry and Enter activates it; repeated failure stays `error` with local save bytes unchanged; successful retry transitions to `synced`, hides Retry, and leaves the local save unchanged.
- On phone the Cloud chip is reached through the HUD overflow toggle; the script opens it before clicking the chip.

## Task coverage

- **P3.T1.1** — `status.test.ts` (offline/locked/no-save/sign-in behavior preserved; 413/409/500/rejected/conflict → `error`).
- **P3.T1.2** — `status.ts`, `sync.ts`, `sync-upload.ts`, `push-queue.ts`; `sync.test.ts` FR-4/FR-5 suite.
- **P3.T2.1** — `copy.ts`, `panel.ts`, `cloud.css`.
- **P3.T2.2** — `panel.test.ts` and `copy.test.ts`.
- **P3.T3.1** — `sync.test.ts` compatibility regressions plus retained newer-cloud adoption and existing-status/control tests in `panel.test.ts` and `copy.test.ts`.
- **P3.T4.1 / P3.T4.2** — `scripts/ui-regression/cloud-error.ts`, screenshots/report above, and this verification file.

## Deviations

- No out-of-scope product edits. `apps/client/src/main.ts`, `apps/client/src/save-transfer.test.ts`, and all `conductor/**` files other than this verification file were untouched.
- The browser script builds the cloud-enabled client programmatically with Vite inside `scripts/ui-regression/cloud-error.ts` into the uncommitted evidence directory, because the default `bun run build` has no `VITE_API_ORIGIN` and `vite.config.ts` is outside allowed paths. The script does not use child-process APIs (satisfies the ui-regression transport guard).
- The primary-owned uncommitted status edit to `conductor/tracks/20261218-cloud-save-recovery/plan.md` was left unstaged and uncommitted.

## Primary verification

Independent re-run by the primary agent on `4f8f46c0` (phase guard: touches clean, no state/secret violations, squash-guard OK; sole guard blocker was the primary-owned dirty `plan.md`, resolved by this verification commit). Desktop screenshot inspected: calm error copy (“The cloud didn't finish syncing — this ranch is safe on this device. You can try again.”) with a visible RETRY control in the Trainer Cloud panel.

1. `bun run build` — **PASS** (exit 0; pre-existing chunk-size warning only).
2. `bun scripts/ui-regression/cloud-error.ts` — **PASS**: desktop 28 assertions / 11 a11y pairs / 3 pulls; phone-portrait 28 / 11 / 3; RESULT pass.
3. `bun test apps/client/src/cloud apps/client/src/save-transfer.test.ts apps/client/src/module-size.test.ts --timeout 120000` — **PASS**: 166 pass, 0 fail, 560 expect() calls, 17 files.
4. `bun run test:fast` — **PASS**: 4831 pass, 1 skip, 0 fail, 603561 expect() calls, 325 files.
5. `bun run check` — **PASS**: no type errors in 1,841 files across 6 projects.
6. `bun run lint` — **PASS** (exit 0; 15 pre-existing warnings, none in changed files).
7. `bun run test:ui:smoke` — **PASS**: 3/3 cells, 138 a11y pairs.

Phase 3 verified.
