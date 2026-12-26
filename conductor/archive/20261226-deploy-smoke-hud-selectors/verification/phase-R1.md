# Phase R1 Verification — Review Fixes

- **Track:** `20261226-deploy-smoke-hud-selectors` — Fix stale `.hud-stack` selector breaking the production Deploy smoke check
- **Phase:** R1 — Review Fixes (Trivial-Fix Fast Path)
- **Date:** 2026-12-26
- **Branch:** `fix/20261226-deploy-smoke-hud-selectors`
- **Resolved findings:** `F1` (`L-1`), `F2` (`L-2`), `F3` (`L-3`), `F4` (`L-4`) — all `Low`, localized to `scripts/smoke/smoke.test.ts`
- **Result:** `verified`

## Fixes Applied

| ID | File | Change |
| --- | --- | --- |
| F1 (`L-1`) | `scripts/smoke/smoke.test.ts` | Replaced raw `text.includes(cls)` with hyphen-aware boundary regex `new RegExp("(?<![a-z0-9-])" + cls + "(?![a-z0-9-])")` so renamed classes like `hud-rail-old` cannot falsely pass. |
| F2 (`L-2`) | `scripts/smoke/smoke.test.ts` | Added justification comment above the `runInNewContext` type assertion in `evaluateProbe` per `conductor/code_styleguides/typescript.md`. |
| F3 (`L-3`) | `scripts/smoke/smoke.test.ts` | Upgraded the happy-path Espresso shell test to assert all 6 `Probe` fields via `expect(probe).toEqual(...)`. |
| F4 (`L-4`) | `scripts/smoke/smoke.test.ts` | Removed dead `cls !== "graduation-overlay"` filter branch from the `querySelector(All)` selector extractor. |

## Verification Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| unit | `bun test scripts/smoke/smoke.test.ts` | 0 | 41 pass, 0 fail (73 expects, 67.00ms). |
| static (`check`) | `bun run check` | 0 | 0 type errors in 2,147 files across 6 projects (666.67ms). |
| static (`lint`) | `bun run lint` | 0 | `Checked 1368 files in 944ms. No fixes applied.` (25 pre-existing repo warnings, 0 errors). |
| static (`build`) | `bun run build` | 0 | `@apex/client build` succeeded in 414ms. |

## Notes

- No runtime code (`scripts/smoke/probe.js`, `scripts/smoke/smoke.ts`) changed since checkpoint `bcb6078e`; determinism and live local `playwright-cli.exe` smoke layers remain valid from `verification/phase-1.md`.
- All 4 resolved findings were `Low` mechanical test/style refinements, so no additional reviewer round is required under `conductor-review` §7.2.
