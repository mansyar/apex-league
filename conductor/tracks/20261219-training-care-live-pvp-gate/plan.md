# Fix training dominance, strengthen care payoff, and gate the production Live PvP stub — Implementation Plan

> **Branch:** `fix/20261219-training-care-live-pvp-gate`
> **Base:** `main` @ `9e8edaa1`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Training catalog, Sharp form, and balance baselines

- **Goal:** Ring Craft pays DEF primary/HP trickle and Sharp applies +2 ATK only; all form-balance and save-compatibility gates stay green without weaker thresholds.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, FR-4, NFR-1, NFR-2, NFR-3, AC-1, AC-2, AC-3, AC-4, AC-5
- **Touches:** `packages/sim/src/training.ts`, `packages/sim/src/training.test.ts`, `packages/sim/src/care.test.ts`, `packages/sim/src/settlement.test.ts`, `packages/sim/src/reward-catchup.test.ts`, `packages/sim/src/form.ts`, `packages/sim/src/form.test.ts`, `packages/sim/src/battle/form.balance.test.ts`, `packages/sim/src/battle/form-seam.test.ts`, `packages/sim/src/cup/form-seam.test.ts`
- **Verification:** `bun test packages/sim/src/training.test.ts packages/sim/src/care.test.ts packages/sim/src/settlement.test.ts packages/sim/src/form.test.ts packages/sim/src/battle/form.balance.test.ts packages/sim/src/battle/form-seam.test.ts packages/sim/src/cup/form-seam.test.ts --timeout 120000 && bun run test:fast && bun run check && bun run lint`
- **Status:** verified

- [x] **P1.T1: Correct Ring Craft catalog contract and sim behavior** — covers: FR-1, FR-4, AC-1, AC-2, AC-5
  - [x] **P1.T1.1: Update training catalog tests** for Ring Craft `primary: "def"` / `trickle: "hp"`, four distinct primaries covering HP/ATK/DEF/SPD, one-sentence accurate blurbs, and pinned historical `programFor("def") === "power"` migration mapping.
  - [x] **P1.T1.2: Update care/settlement/reward-catchup tests** for DEF primary, HP trickle nights, DEF-cap rejection before AP, capped HP trickle not blocking, and no ATK primary from Ring Craft; implement the catalog entry and copy in `training.ts`.
- [x] **P1.T2: Raise Sharp form to +2 ATK only** — covers: FR-2, NFR-1, AC-3, AC-5
  - [x] **P1.T2.1: Update form and seam tests** to require Sharp `{hp:0, atk:2, def:0, spd:0}`, updated copy, preserved lower tiers, ATK floor, and derived behavior with no save field.
  - [x] **P1.T2.2: Update `FORM_DELTAS` and `FORM_COPY`** for Sharp +2 ATK while keeping HP/DEF/SPD zero and the module dependency-free/deterministic.
- [x] **P1.T3: Refresh pinned balance baselines without weakening gates** — covers: FR-3, NFR-3, AC-4
  - [x] **P1.T3.1: Run form-balance tests** and refresh deterministic expected win-rate matrices/tables affected by Sharp +2 ATK while keeping every threshold, fairness floor, monotonicity, and gatekeeper envelope assertion unchanged.
  - [x] **P1.T3.2: Confirm save version, migrations, and non-form balance gates unchanged**; report any unrelated drift as debt rather than absorbing it into this track.

## Phase 2: Client training/form presentation and explicit Live opt-in flag

- **Goal:** Client copy/deltas reflect DEF/HP Ring Craft and Sharp +2 ATK, and the Live chip appears only when both `VITE_API_ORIGIN` and explicit `VITE_ENABLE_LIVE_PVP` are configured.
- **Depends on:** Phase 1
- **Covers:** FR-1, FR-2, FR-5, FR-6, FR-7, NFR-4, NFR-5, AC-1, AC-2, AC-3, AC-6
- **Touches:** `apps/client/src/live/invite.ts`, `apps/client/src/live/flag.ts` (new), `apps/client/src/live/invite.test.ts`, `apps/client/src/live/flag.test.ts` (new), `apps/client/src/main.ts`, `apps/client/src/detail/training-tab.test.ts`, `apps/client/src/hud/copy.test.ts`, `apps/client/src/hud/programs.test.ts`, `apps/client/src/hud/dock.test.ts`, `apps/client/src/creature-detail.test.ts` (added by primary 2026-12-19: stale `ATK +1` assertion, Phase 1 evidence), `scripts/dev/config.test.ts`, `apps/client/src/module-size.test.ts`
- **Verification:** `bun test apps/client/src/live apps/client/src/detail/training-tab.test.ts apps/client/src/hud/copy.test.ts apps/client/src/hud/programs.test.ts apps/client/src/hud/dock.test.ts scripts/dev/config.test.ts apps/client/src/module-size.test.ts --timeout 120000 && bun run test:fast && bun run check && bun run lint && bun run build`
- **Status:** verified

- [x] **P2.T1: Implement explicit Live PvP flag parsing and gating** — covers: FR-5, FR-6, NFR-4, AC-6
  - [x] **P2.T1.1: Add unit tests** for trimmed case-insensitive truthy parsing (`1`/`true`/`yes`), falsy/garbage/empty/undefined values, the full gating matrix (missing API origin, missing flag, both present), and proof that disabled builds create no Live panel, transport, or socket.
  - [x] **P2.T1.2: Add the parser helper and wire `VITE_ENABLE_LIVE_PVP`** through `main.ts`/`createLiveInvite`; verify `scripts/dev` preserves explicit flag env while leaving it unset otherwise, and keep modules within the 12 KB cap.
- [x] **P2.T2: Align client training and form surfaces/tests** — covers: FR-1, FR-2, FR-7, NFR-5, AC-1, AC-2, AC-3
  - [x] **P2.T2.1: Update HUD/detail tests and display paths** for Ring Craft DEF/HP copy and Sharp `ATK +2`; ensure values come from sim data rather than stale hardcoded deltas.
  - [x] **P2.T2.2: Verify copy rules** — explicit stat names, warm coach voice, ≤2 sentences per tooltip, and no stale ATK-primary Ring Craft claims.

## Phase 3: Production opt-out contract, documentation truth, and visual evidence

- **Goal:** Production deploy stays opt-out, relevant docs reflect the new training/form and flag behavior, and desktop/phone visual evidence confirms the UI with a clean console.
- **Depends on:** Phase 2
- **Covers:** FR-6, FR-7, NFR-4, NFR-5, AC-7, AC-8
- **Touches:** `scripts/deploy/workflow.test.ts`, `.env.example`, `README.md`, `conductor/workflow.md` (primary-executed), `conductor/tech-stack.md` (primary-executed), `.conductor/evidence/20261219-training-care-live-pvp-gate/**` (ignored artifacts)
- **Verification:** `bun test scripts/deploy/workflow.test.ts scripts/dev/config.test.ts scripts/ui-regression/ranch.test.ts --timeout 120000 && bun run test:fast && bun run check && bun run lint && bun run build && bun run test:ui:smoke`
- **Status:** verified

- [x] **P3.T1: Pin production opt-out and document explicit opt-in** — covers: FR-6, FR-7, AC-7
  - [x] **P3.T1.1: Extend deployment workflow tests** to assert production build continues to inject `VITE_API_ORIGIN` and does not define `VITE_ENABLE_LIVE_PVP`; document the commented `VITE_ENABLE_LIVE_PVP=1` opt-in in `.env.example` and relevant `README.md` section.
  - [x] **P3.T1.2: Update touched docs truth** in `README.md` and `conductor/{workflow,tech-stack}.md` for Ring Craft DEF/HP primary, Sharp +2 ATK, and explicit Live opt-in (primary executes `conductor/**` edits; no unrelated RM-24 rewrite).
- [x] **P3.T2: Capture desktop and phone visual evidence** — covers: FR-7, NFR-4, NFR-5, AC-7, AC-8
  - [x] **P3.T2.1: With `bun run dev`, inspect the training picker/creature form** on desktop and phone viewports: verify Ring Craft DEF/HP copy, Sharp `+2 ATK`, default Live chip hidden, and clean console.
  - [x] **P3.T2.2: Save screenshots to `.conductor/evidence/20261219-training-care-live-pvp-gate/`** and record paths, console results, and acceptance-criteria evidence in the phase verification report.

## Phase R1: Review Fixes

- **Goal:** Resolve review findings F-1, F-2, F-3, F-4.
- **Depends on:** Phase 3
- **Covers:** F-1, F-2, F-3, F-4 (FR-1, FR-3, FR-7, AC-2, AC-4, AC-7)
- **Touches:** `packages/sim/src/care.test.ts`, `packages/sim/src/settlement.test.ts`, `packages/sim/src/battle/form.balance.test.ts`, `docs/save-schema.md`, `apps/client/src/mock/sections.ts`
- **Verification:** `bun test packages/sim/src/care.test.ts packages/sim/src/settlement.test.ts packages/sim/src/battle/form.balance.test.ts --timeout 120000 && bun run test:fast && bun run check && bun run lint`
- **Status:** in_progress

- [ ] **R1.T1: Resolve F-1** — covers: F-1 (FR-1, AC-2)
- [ ] **R1.T2: Resolve F-2** — covers: F-2 (FR-3, AC-4)
- [ ] **R1.T3: Resolve F-3** — covers: F-3 (FR-7, AC-7)
- [ ] **R1.T4: Resolve F-4** — covers: F-4 (FR-7)
