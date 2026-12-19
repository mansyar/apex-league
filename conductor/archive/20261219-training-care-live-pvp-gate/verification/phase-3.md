# Phase 3 verification — Production opt-out, truth docs, and visual evidence

- **Branch:** `fix/20261219-training-care-live-pvp-gate`
- **Phase base:** `0182aa8d6826fac579e62c108ba942c9e7c0a17b`
- **Phase commit:** `9cdf36016f3729a16dd9f81f0688911976a8c0f7` (`test(deploy): guard VITE_ENABLE_LIVE_PVP in deploy workflow and document opt-in`; single commit, no squash needed)

## What shipped

- `scripts/deploy/workflow.test.ts`: asserts the production workflow continues to inject `VITE_API_ORIGIN` and defines no `VITE_ENABLE_LIVE_PVP` (also no `VITE_` prefix wildcard) — the production opt-out is now test-guarded (AC-7).
- `.env.example`: documents the commented `# VITE_ENABLE_LIVE_PVP=1` opt-in.
- `README.md`: documents how to opt in (`VITE_API_ORIGIN` + `VITE_ENABLE_LIVE_PVP=1`) and corrects Ring Craft (DEF primary / HP trickle) and Sharp (+2 ATK) truth.
- P3.T1.2 (primary-executed): `conductor/workflow.md` / `conductor/tech-stack.md` truth updated in the Phase 3 verify commit (see that commit's diff).
- Visual evidence in `.conductor/evidence/20261219-training-care-live-pvp-gate/` (ignored, not committed): `desktop-training.png`, `desktop-picker.png`, `desktop-ranch-form.png`, `phone-form.png`, `phone-training.png`, `phone-picker.png`, `phone-ranch-form.png`, plus `capture.ts` / `capture-report.json`.
- Capture conditions: dev server `http://localhost:5173`, default env (`VITE_API_ORIGIN=null`, `VITE_ENABLE_LIVE_PVP=null`), seeded juvenile fire_drake ("Ember") in Ring Craft, mood/bond 100.

## Primary verification

- `bun test scripts/deploy/workflow.test.ts scripts/dev/config.test.ts scripts/ui-regression/ranch.test.ts --timeout 120000` → **104 pass / 0 fail** (435 expects, 3 files). Primary re-ran independently.
- Subagent full chain (reported, exit 0): targeted 104/0 → `bun run test:fast` 4938 pass / 2 skip / 0 fail → `bun run check` pass (1,855 files) → `bun run lint` pass (0 errors, 15 pre-existing warnings) → `bun run build` ok → `bun run test:ui:smoke` 3/3 cells, a11y 138 pairs. Primary re-ran the targeted suite; Phases 1–2 already verified `test:fast`/`check`/`lint`/`build` green on this branch and Phase 3 touched only tests/docs/env-example.
- Visual evidence inspected directly by primary: `desktop-training.png` and `phone-form.png` show Ring Craft DEF/HP copy and program table (`Ring Craft | DEF | HP on breakthrough nights | TONIGHT`), Sharp `ATK +2` chip and `Bonded and in fine fettle: +2 ATK.` readout, and no Live PvP chip (AC-8). Capture report: 0 Live chips/modals before and after modal open on both viewports; console 0 errors / 0 app warnings (desktop WebGL ReadPixels warnings are environment noise).

## Notes

- No production behavior change in this phase (workflow unchanged; test-guarded opt-out only). Server `/live` handling untouched (already covered by `scripts/server` tests in Phase 2's green `test:fast`).
