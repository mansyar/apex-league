## Summary

Adds a third arena camera mode, **Spectator**: a fixed wide shot of the full playable court that holds both fighters in frame with no panning, zooming, cuts, tracking, or hit-shake, and makes it the default for fresh saves. Persists the three camera modes (`spectator | cinematic | broadcast`) through a non-destructive save v26 → v27 migration, exposes an always-available **Arena camera** control in Settings (including during Spar and Cup bouts on ranch and arena) and in Move Lab, and adds deterministic desktop/phone visual evidence and documentation.

## Track

- **ID:** `20261222-arena-spectator-view`
- **Type:** `feature`
- **Spec:** [`conductor/archive/20261222-arena-spectator-view/spec.md`](conductor/archive/20261222-arena-spectator-view/spec.md)
- **Plan:** [`conductor/archive/20261222-arena-spectator-view/plan.md`](conductor/archive/20261222-arena-spectator-view/plan.md)
- **Review:** [`conductor/archive/20261222-arena-spectator-view/review.md`](conductor/archive/20261222-arena-spectator-view/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Spectator camera behavior | Pure fixed wide framing contract, rig lifecycle, and Move Lab selector option | verified | `2656c05a` | Adjacent test updates and `SceneHandle.setArenaCameraStyle` widened to `ArenaStyle` for exhaustiveness. |
| 2: Persistence and Settings control | Save v27 three-mode setting with fresh default `spectator`, live three-mode cycle, always-visible accessible Settings control | verified | `368d926f` | Non-destructive v26 migration preserves existing choices; UI-regression fixtures/version pins moved to v27. |
| 3: Integration, visual evidence, and docs | Desktop/phone visual evidence, three-mode UI regression, save-schema/tech-stack/product-guidelines sync | verified | `8a22b321` | Rework 1/2 made Settings reachable mid-bout in Spar and Cup via shared arena-rail docking and captured both flows. |
| R1: Review Fixes | Resolve round 1 findings F1–F6 | verified | `668c924a` | Fixed Cup bracket modal isolation on rail restore, deduped Spar rail helper, corrected Cup probe mid-bout detection, fixed stale comment, synced Move Lab initial camera, refreshed docs. |

## Requirements

- [x] `FR-1` - Add `spectator` arena style with fixed wide framing of the full court and both fighters (tests: `apps/client/src/scene-logic/framing.test.ts`, `apps/client/src/camera/rig.ts`)
- [x] `FR-2` - Apply Spectator on arena entry, mid-battle switch, rematch, resize, reduced motion; restore ranch camera on exit (test: `framing.test.ts`)
- [x] `FR-3` - Persisted three-value `arenaCamera` setting with fresh `spectator` default, non-destructive v26→v27 migration, and invalid-value rejection (tests: `packages/sim/src/save/migrations/v26.test.ts`, `save.test.ts`)
- [x] `FR-4` - Settings Arena camera control visible/operable from ranch and arena, cycling all three modes immediately and persisting (tests: `apps/client/src/hud/settings.test.ts`, `apps/client/src/settings-modal.test.ts`, `spectator-evidence.ts`)
- [x] `FR-5` - Preserve Cinematic/Broadcast behavior and add Spectator to Move Lab without mode desync (tests: `apps/client/src/movelab/panel.test.ts`, `framing.test.ts`)
- [x] `FR-6` - Update docs and capture desktop/phone visual evidence (evidence: `conductor/archive/20261222-arena-spectator-view/verification/phase-3.md`, `phase-R1.md`)
- [x] `NFR-1` - Framing readable at desktop 1280×800 and phone 393×852 without clipping/overflow (evidence: probe screenshots and `spectator-evidence.json`)
- [x] `NFR-2` - No new runtime dependencies/assets/textures/backend changes; lightweight camera updates (diff audit)
- [x] `NFR-3` - Keyboard/touch accessible Settings control with label-in-name current/next state, no color-only cue, reduced-motion respected (tests: `settings-modal.test.ts`, `framing.test.ts`)
- [x] `NFR-4` - Deterministic pure framing/mode decisions and seeded visual probe (tests: `framing.test.ts`, `spectator-evidence.test.ts`)
- [x] `NFR-5` - No stale camera/rail/modal state across switches, resize, exit, or Cup/Spar transitions (tests: `framing.test.ts`, `apps/client/src/ui/arena-rail.test.ts`)
- [x] `NFR-6` - Non-test modules/CSS stay under 16 KB cap; migrations preserve unrelated save data (tests: `scripts/ui-regression/module-size.test.ts`, `v26.test.ts`)
- [x] `AC-1` - Spectator pose stable through full fight including impact/KO, both fighters and court framed on desktop and phone (evidence: `framing.test.ts`, `.conductor/evidence/20261222-arena-spectator-view/`)
- [x] `AC-2` - Mid-battle switch, resize, reduced motion keep Spectator fixed; leaving arena restores ranch orbit (test: `framing.test.ts`)
- [x] `AC-3` - Fresh save round-trips `spectator`; migrated v26 `cinematic`/`broadcast` retained; all three round-trip; unknown rejected (tests: `save.test.ts`, `v26.test.ts`)
- [x] `AC-4` - Settings control works from ranch and arena (including Spar/Cup mid-bout), cycles all modes without 393px overflow, applies live and persists across reload (evidence: `spectator-evidence.ts`, `settings-modal.test.ts`)
- [x] `AC-5` - Cinematic/Broadcast tests pass in intent; Move Lab exposes and applies Spectator (test: full verify suite, `test:ui:pr`)
- [x] `AC-6` - `docs/save-schema.md`, `conductor/tech-stack.md`, `conductor/product-guidelines.md` updated; desktop/phone evidence captured and summarized (evidence: `verification/phase-3.md`, `phase-R1.md`)

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| static / typecheck / lint | `bun run verify` (`check`, Biome, determinism) | pass | `conductor/archive/20261222-arena-spectator-view/verification/integrated.md` |
| unit | `bun test --parallel --timeout 120000` | pass — 5,912 pass, 2 skip, 0 fail | `verification/integrated.md`, `verification/phase-R1.md` |
| determinism | `bun run gate:determinism` | pass | `verification/phase-R1.md` |
| build | `bun run build` | pass | `verification/phase-R1.md` |
| visual probe | `bun scripts/ui-regression/spectator-evidence.ts` | pass — desktop + phone, Spar + Cup mid-bout Settings, 0 console errors/failed requests | `verification/phase-R1.md` |
| UI regression | `bun run test:ui:pr` | pass — 12/12 cells (smoke 3/3, mature 3/3) | `verification/phase-R1.md`, `phase-3.md` |

## Media

Captured from the unchanged final code tree at `668c924a` (desktop 1280×800 and phone 393×852):

- Desktop Spectator fixed wide battle framing: `![Desktop Spectator framing](.conductor/media/20261222-arena-spectator-view/spectator-desktop-idle.png)`
- Desktop mid-battle Settings Arena camera control: `![Desktop mid-battle Settings](.conductor/media/20261222-arena-spectator-view/spectator-desktop-arena-settings.png)`
- Phone Spectator fixed wide battle framing: `![Phone Spectator framing](.conductor/media/20261222-arena-spectator-view/spectator-phone-idle.png)`
- Phone mid-battle Settings Arena camera control: `![Phone mid-battle Settings](.conductor/media/20261222-arena-spectator-view/spectator-phone-arena-settings.png)`

## Review

- **Verdict:** `PASS`
- **Rounds:** 2 (round 1 BLOCK with F1–F6; delta round 2 PASS)
- **Fixed:** 6 findings
- **Accepted/deferred:** 0

## Deviations and risks

- Phase 1 widened `SceneHandle.setArenaCameraStyle` to `ArenaStyle` and updated adjacent barrel/panel tests.
- Phase 2 replaced arena-only chip visibility in `spar.css` and moved UI-regression version pins/fixture to save v27.
- Phase 3 rework added shared `apps/client/src/ui/arena-rail.ts` and docked/restored the HUD rail for Spar and Cup overlays so Settings is reachable mid-bout without breaking modal isolation; F1 regression tests pin `keepIsolated` behavior.
- Save migration v27 is non-destructive: existing `arenaCamera` choices and unknown fields are preserved; only fresh saves default to `spectator`.

## Follow-ups

- none

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>

# Squash commit
git revert --no-edit <squash-commit>
```

Save v27 remains backward-readable for pre-existing choices; reverting to earlier code ignores the new `spectator` value per old validator behavior, so rollback should only be done deliberately if Spectator saves may be downgraded.

![spectator-desktop-idle](https://github.com/user-attachments/assets/440b91e1-ad47-406a-8ce0-c4c0fa14a4ab)

![spectator-desktop-arena-settings](https://github.com/user-attachments/assets/81ce5ab0-6af6-4820-ba88-faf3e6308b18)

![spectator-phone-idle](https://github.com/user-attachments/assets/b7982d73-0c3c-42a5-b976-d0638ff69418)

![spectator-phone-arena-settings](https://github.com/user-attachments/assets/9c5b68f9-e9a6-4d1a-8bae-2ef6a9542b42)
