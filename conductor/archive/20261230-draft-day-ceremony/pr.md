## Summary

Redesigns the first-run Draft Day starter screen (`.starter-overlay:not(.graduation-overlay)`) from a 92%-opaque card wall into an unobstructed golden-hour 3D clearing ceremony. Players see the live sunlit ranch and focused starter voxel creature on frame 1, preview candidates deliberately without accidental instant commits (hover previews only; `click`/`focus`/arrow keys select; explicit `Begin with <Species>` CTA commits), and enter Day 1 with the existing `dawn` care chime and full-motion arrival ceremony.

## Track

- **ID:** `20261230-draft-day-ceremony` (`RM-40`)
- **Type:** `feature`
- **Spec:** [`conductor/archive/20261230-draft-day-ceremony/spec.md`](conductor/archive/20261230-draft-day-ceremony/spec.md)
- **Plan:** [`conductor/archive/20261230-draft-day-ceremony/plan.md`](conductor/archive/20261230-draft-day-ceremony/plan.md)
- **Review:** [`conductor/archive/20261230-draft-day-ceremony/review.md`](conductor/archive/20261230-draft-day-ceremony/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Open Clearing Layout, Select-vs-Commit UX & Typography | Rebuild `starter.ts`/`starter.css` into transparent top-title + bottom dock with `onPreview`, no duplicate names, `≥11px` type, `≥44px` tap targets, and explicit CTA commit | verified | `40c095f2` | Initial focus lands on `.starter-cta` to preserve `smoke.ts` and `starter-ranch` Enter-to-draft compatibility. |
| 2: Live 3D Starter Preview, Arrival Ceremony & Visual Verification | Wire live baby preview via `sceneSync` (`STARTER_PREVIEW_SEED = 42`), dawn chime + arrival ceremony on confirm, and verify 3 viewports | verified | `89f2240a` | Scoped `#app:has(> .starter-overlay:not(.graduation-overlay))` hides ranch HUD bleed; `settings.reducedMotion` used. |
| R1: Review Fixes | Resolve Round 1 findings `F1`–`F3`, `L1`–`L3` | verified | `d75880d0` | Decoupled hover preview from selection, guarded ranch creature visibility (`isInArena`) and `onMounted` arrival ceremony, added `.is-hidden` specificity guard and `aria-live` readout, removed duplicate reduced-motion block. |

## Requirements

- [x] `FR-1` / `AC-1` — Transparent clearing layout with top title + bottom dock across `1280×720`, `393×852`, and `852×393`; `.graduation-overlay` untouched (`47.4%` / `53.6%` / `55.7%` clearing gap)
- [x] `FR-2` / `AC-2` — `onPreview(speciesId)` swaps the single focused baby starter live via `sceneSync.previewStarter` with deterministic seed `42` and latest-wins token (test: `apps/client/src/app/scene-sync.test.ts`)
- [x] `FR-3` / `AC-3` — No duplicate stacked names, `≥11px` typography, `≥44px` tap targets, hover previews without hijacking selection, `click`/`focus`/arrows select (`aria-pressed`), explicit CTA commits (test: `apps/client/src/starter.test.ts`)
- [x] `FR-4` / `AC-4` — On confirm, clears preview, fires existing `dawn` chime when unmuted, and triggers `scene.startPlayCeremony()` on winning mount under full motion outside the arena (test: `apps/client/src/app/scene-sync.test.ts`)
- [x] `NFR-1` — All touched modules ≤ 16 KB (`starter.ts` 8,658 B, `starter.css` 13,772 B, `scene-sync.ts` 7,095 B, `main.ts` 13,384 B)
- [x] `NFR-2` — Zero edits to `camera/rig.ts`, `dense-*.ts`, `staging.ts`, `audio/**`, or `app/runtime.ts`
- [x] `NFR-3` — Keyboard navigation (CTA initial focus, Tab, arrow keys skipping locked cards), `aria-live` mobile readout, reduced motion honored
- [x] `NFR-4` — `starter-ranch/desktop` UI regression passes (`RESULT pass 1/1`, 30 a11y pairs)

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| typecheck | `bun run check` (via `bun run verify`) | pass | `conductor/archive/20261230-draft-day-ceremony/verification/integrated.md` |
| unit | `bun test --parallel --timeout 120000` (via `bun run verify`) | pass | 6,265 pass, 2 skip, 0 fail across 613 files (`d75880d0`) |
| lint & format | `biome check` (via `bun run verify`) | pass | 1,436 files checked, 0 errors |
| determinism | `bun run gate:determinism` (via `bun run verify`) | pass | All seed-42 GLBs and 5 props byte-identical |
| build | `bun run build` | pass | Vite production build succeeded in 861ms |
| visual | `UI_SCENARIO=starter-ranch UI_VIEWPORT=desktop bun scripts/ui-regression/run.ts` | pass | `RESULT pass 1/1` (30 a11y pairs, `89f2240a`) |
| visual | 3-viewport Draft Day Playwright capture | pass | 4 screenshots clean, 0 console errors, 0 app warnings (`89f2240a`) |

## Media

Captured at commit `89f2240a` (Phase R1 `d75880d0` only adds an `.is-hidden` selector guard and removes a duplicate reduced-motion block with no visual change to the resting screen):

- Desktop `1280×720` — default Ember Drake preview:
  ![Draft Day desktop Ember Drake](https://github.com/user-attachments/assets/0457c719-c6c8-4ec0-ba11-c6a1057636d1)
- Desktop `1280×720` — after clicking Bramble Ox (live 3D swap, non-commit select):
  ![Draft Day desktop Bramble Ox](https://github.com/user-attachments/assets/552aee23-61af-4e5f-9bd1-edcfe4560738)
- Phone portrait `393×852`:
  ![Draft Day phone portrait](https://github.com/user-attachments/assets/2dfb749b-aaea-4a4d-a0ed-7f4c467ccc67)
- Phone landscape `852×393`:
  ![Draft Day phone landscape](https://github.com/user-attachments/assets/6474adb0-079e-47a9-abc9-150d2a5fc01b)

## Review

- **Verdict:** `PASS`
- **Rounds:** 2 (Round 1 `PASS WITH FINDINGS`: 0C/0H/3M/3L → Phase R1 `d75880d0` → Round 2 delta re-review `PASS`: 0 new findings)
- **Fixed:** 6 findings (`F1`, `F2`, `F3`, `L1`, `L2`, `L3`)
- **Accepted/deferred:** 0

## Deviations and risks

- Scoped `#app:has(> .starter-overlay:not(.graduation-overlay))` rule in `apps/client/src/starter.css` hides underlying ranch HUD siblings while Draft Day is open (discovered visually during Phase 2 screenshot capture). Zero risk to `.graduation-overlay`, `.nursery-overlay`, or active ranch HUD.
- Used `store.get().settings.reducedMotion` (actual `GameSettings` field name).
- Note: in `bun run test:ui:smoke`, `starter-ranch/desktop` and `ranch-accordion/phone-portrait` passed; `spar-arena/phone-portrait` hit a 30s `page.goto` timeout under concurrent SwiftShader WebGL load (unrelated to Draft Day).

## Follow-ups

- None.

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>
```

No save-schema changes, migrations, new dependencies, or feature flags.
