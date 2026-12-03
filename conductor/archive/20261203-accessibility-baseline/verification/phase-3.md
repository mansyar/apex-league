# Phase 3 Verification — Dialog contract

- Track: `20261203-accessibility-baseline` — Accessibility Baseline
- Phase: 3 — Dialog contract (FR-4, AC-5)
- Date: 2026-12-03
- Branch: `refactor/20261203-accessibility-baseline`
- Base: `a45f4c18`
- Head: `dd28f043`
- Result: **pass** — all three commands green; falsifications reproduced and restored.

## Commands

| # | Command | Result |
|---|---------|--------|
| 1 | `bun test apps/client/src/ui apps/client/src/hud apps/client/src/graduation apps/client/src/live apps/client/src/cup --timeout 120000` | exit 0 — 466 pass, 0 fail, 1485 expects, 27 files |
| 2 | `bun run verify` | exit 0 — typecheck 4/4 projects; 5035 pass, 1 skip, 0 fail (460 files); Biome clean (7 pre-existing warnings in `battleUI.test.ts` / `scripts/deploy/workflow.test.ts`); determinism gate OK |
| 3 | `bun run build` | exit 0 — 448 modules transformed, built in 516 ms |

`bun run test:ui` was intentionally not run; the primary owns the browser pass.

## AC-5 matrix

Every production dialog root now gets its name, `role="dialog"`, `aria-modal="true"`,
focus trap, Escape policy, return focus, and background isolation from
`ui/modal`. "Wiring" means the production `openModal` call passes
`background: modalBackground(<root>)`; the trap/Escape/return-focus behaviour is
owned and tested once in `ui/modal.ts` + `ui/modal.test.ts`.

| Root | Accessible name | Isolation | Trap / restore proof |
|------|-----------------|-----------|----------------------|
| `settings-modal.ts` (Settings) | `aria-label="Settings"` (pre-existing) | `background: modalBackground(root)` added | shared helper tests; `ui/modal.test.ts` nested-settings case |
| `hud/settings.ts` reset confirm | **new** `aria-labelledby="reset-confirm-title"` → "Start a fresh ranch?" | `background: modalBackground(resetModal)` added | `hud/settings.test.ts` asserts id and resolves the label text; `ui/modal.test.ts` nested case proves hidden reset is not isolated before it opens and visible Settings is isolated when it opens |
| `handbook.ts` | pre-existing root label | wiring added | shared helper tests |
| `stable.ts` | `aria-label="Stable"` (pre-existing) | wiring added | shared helper tests |
| `creature-detail.ts` | pre-existing root label | wiring added | shared helper tests |
| `gift.ts` | pre-existing root label | wiring added | shared helper tests |
| `recovery.ts` | pre-existing root label | wiring added | shared helper tests; `dismissOnEscape: false` preserved (blocking) |
| `save-transfer.ts` | pre-existing root label | wiring added | shared helper tests |
| `board/panel.ts` | pre-existing root label | wiring added | shared helper tests |
| `cloud/panel.ts` | pre-existing root label | wiring added | shared helper tests |
| `graduation/flow.ts` confirm | **new** `aria-labelledby="graduation-confirm-title"` via `modalShell(id)` | `background: modalBackground(confirm.root)` added | `graduation/modal.test.ts` asserts the label resolves to the shell title and that confirm/hall ids differ |
| `graduation/hall.ts` (Hall of Fame) | **new** `aria-labelledby="hall-of-fame-title"` | `background: modalBackground(hall.root)` added | `graduation/modal.test.ts` asserts label, title text "Hall of Fame", distinct id |
| `graduation/nursery.ts` | pre-existing root label | wiring added | shared helper tests; nested graduation flow restores its own opener through the helper |
| `cup/entry.ts` | pre-existing root label | wiring added | shared helper tests; `dismissOnEscape: false` preserved (blocking) |
| `cup/screens/giveup.ts` (give-up) | **moved** to root: `aria-labelledby="cup-giveup-title"` | `background: modalBackground(shared.giveup.root)` added in `cup.ts` | `cup/screens/giveup.test.ts` asserts root (not card) carries role/aria-modal/labelledby and resolves "Walk away?"; `dismissOnScrim: false` preserved |
| `spar.ts` overlay | pre-existing `aria-labelledby` heading | `sparModalBackground` deleted; `modalBackground(overlay)` used | `spar/panel.test.ts` asserts visible siblings only, overlay excluded, `is-hidden` excluded, late sibling picked up at call time |
| `live/panel.ts` invite | `aria-label="Live spar invite"` (pre-existing) | `background: modalBackground(root)` added; manual `is-hidden` toggles removed | `live/panel.test.ts`: visible sibling inert + `aria-hidden`, scrim click does not close, Escape closes, sibling restored, focus returns to the chip |

### `modalBackground` contract

`apps/client/src/ui/modal.ts` gained one helper:

- reads `overlay.parentElement` at open time; `[]` without a parent;
- excludes the overlay itself and any sibling carrying `is-hidden`;
- returns only `HTMLElement` children.

The visible-only filter is what makes nested dialogs work: Settings does not
inert the hidden reset before it opens, and the reset (opened from Settings)
inerts the visible Settings while keeping the ranch isolated. That pair is
asserted explicitly in `ui/modal.test.ts`:
`modalBackground(settings) === [ranch]`, `modalBackground(reset) === [settings, ranch]`.

## Falsifications

Both were applied, the named test failed, and the change was reverted.

| Falsification | Command | Observed failure | Restore |
|---------------|---------|------------------|---------|
| Removed `root.setAttribute("aria-labelledby", id)` from `graduation/modal.ts` | `bun test apps/client/src/graduation/modal.test.ts --timeout 120000` | 2 fail: expected `"graduation-confirm-title"` / `"hall-of-fame-title"`, received `null` | line restored; command green again |
| Removed `background: modalBackground(root),` from `gift.ts` | `bun test apps/client/src/ui/modal.test.ts --timeout 120000` | 1 fail (source-seam guard): `apps/client/src/gift.ts: (root, {` listed as missing the argument | argument restored; command green again |

The source-seam guard scans every non-test `.ts` under `apps/client/src` for
`openModal(` outside `ui/modal.ts` and requires `background: modalBackground(`
inside the call. It also asserts no production source references the deleted
`sparModalBackground`.

## Deviations

None. Every edited file is inside the Phase 3 Touches list.

## Notes

- `stable.ts` crossed the 12 KB module cap by 58 B when the import and argument
  were added (12,346 B). Rather than split a module whose seams are already
  factored into `stable-rename.ts`, two redundant comments were shortened; no
  code or copy changed, and `module-size.test.ts` is green.
- `live/panel.test.ts` reuses a `FakeElement`; the chip is reached through
  `fakeOf(panel.chip)` so the harness can record focus on the real button type.
- `hud/settings.test.ts` keeps its existing `prefChipView` / `volumePercent`
  tests untouched and adds a DOM harness only for the reset dialog.
- Verification took several passes because the new tests initially failed
  client typecheck (fake-element casts), then the module cap, then Biome
  formatting. Each was corrected; no assertion was loosened and no dependency
  was added.

## Primary verification

| Check | Result |
| --- | --- |
| Files in range vs Touches | 27 source/test files + evidence; all inside the Phase 3 scope |
| Targeted suites | `bun test apps/client/src/ui apps/client/src/hud apps/client/src/graduation apps/client/src/live apps/client/src/cup --timeout 120000` → exit 0, 466 pass / 0 fail |
| `bun run verify` | exit 0 — 5,035 pass / 1 skip / 0 fail; Biome clean; determinism pass |
| `bun run build` | exit 0 |
| Live — Settings | visible siblings (canvas, spar chip, starter overlay, score bug, ranch) all `inert` + `aria-hidden`; 13 hidden siblings untouched |
| Live — reset | `aria-labelledby` resolves to "Start a fresh ranch?"; focus lands on "Keep playing"; the ranch is isolated; Escape hides it and restores the ranch |
| Live — return focus | Escape hands focus to the visible Settings chip, not the hidden opener |
| Source guard | `every production openModal carries background: modalBackground(...)` present and falsified in the subagent log |
