# Fix training dominance, strengthen care payoff, and gate the production Live PvP stub — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

This track repairs the three release-facing product defects that undermine Apex League's "battles are the exam; raising is the game" promise: Ring Craft strictly dominates Power Lifting while DEF has no primary training program, Sharp care form gives too little battle value, and the unfinished dummy-fighter Live PvP spike is exposed in production builds. It corrects the training catalog, strengthens the ATK-only Sharp form payoff, and gates the Live entry point behind an explicit build flag without changing the save schema or weakening balance gates.

## Problem / Motivation

The core raising loop offers choices that are either traps or missing: Power Lifting is strictly dominated by Ring Craft (same primary/trickle stats plus mood and bond bonuses), no training program develops DEF as its primary stat despite the defense branch contract, excellent care produces only +1 ATK, and production surfaces a Live PvP chip that ignores the player's raised creature and fights hardcoded dummies. Players who discover these issues lose trust in preparation and battle outcomes.

## Goals & Success Metrics

- **Goal:** Every training program occupies a distinct, legible role; DEF has a primary program; Sharp care produces a meaningful but fair battle edge; Live PvP is hidden unless explicitly enabled.
- **Metric:** Catalog tests show four unique primary stats with DEF primary for Ring Craft; form tests show Sharp `+2 ATK` only; all existing balance gates pass without lowering thresholds; production build/UI tests show no Live chip when `VITE_ENABLE_LIVE_PVP` is absent.

## Scope

### In Scope

- Change Ring Craft to `primary: "def"`, `trickle: "hp"` with updated coach-voice copy.
- Raise Sharp form from `+1 ATK` to `+2 ATK` only; keep HP/DEF/SPD untouched and other form tiers unchanged.
- Keep existing balance thresholds and update pinned deterministic baselines to the new Sharp results.
- Add strict explicit `VITE_ENABLE_LIVE_PVP` gating for the client Live chip alongside `VITE_API_ORIGIN`.
- Update in-game copy, tests, and relevant docs/deploy configuration truth.

### Out of Scope

- No save schema version bump or migration remapping.
- No real roster casting or server tick loop for Live PvP.
- No server-side `/live` feature flag or route removal (client entry stays gated; server route keeps RM-25 hardening).
- No new species, moves, evolutions, or UI redesign.

## Bug Details

### Defect A — Ring Craft dominance and missing DEF primary

- **Reproduction steps:**
  1. On a rested, fed creature, compare the four training programs in `packages/sim/src/training.ts`.
  2. Assign Ring Craft on a paying night and inspect gains and conditions.
- **Expected behavior:** Ring Craft's primary is DEF and trickle is HP; all four programs have distinct primary stats; Power Lifting remains the ATK-primary program; Ring Craft's mood/bond bonus no longer makes it a strictly better ATK trainer.
- **Actual behavior:** Ring Craft has `primary: "atk"`, `trickle: "def"` plus mood/bond bonuses, strictly dominating Power Lifting's identical stat focus; DEF has no primary program.
- **Root-cause hypothesis:** Ring Craft's catalog entry in `packages/sim/src/training.ts` shares Power Lifting's stat focus while `settlement.ts` grants additional mood/bond bonuses for `ring`; `training.test.ts` and `care.test.ts` encode the old shared-ATK behavior.
- **Regression test:** Catalog and settlement/preview tests must fail on the old catalog and pass with Ring Craft paying DEF primary and HP trickle; distinct-primary and DEF-cap tests must pass.

### Defect B — Weak Sharp care payoff

- **Reproduction steps:**
  1. Create a healthy creature with mood 100 / bond 100 (Sharp) and compare `battleStats`/`FORM_DELTAS` with a Steady creature.
- **Expected behavior:** Sharp adds `+2 ATK` and no HP/DEF/SPD; Flat and Sluggish remain `-1` and `-2 ATK`.
- **Actual behavior:** Sharp adds only `+1 ATK`, making peak daily care barely felt in battles.
- **Root-cause hypothesis:** `packages/sim/src/form.ts` pins `FORM_DELTAS.sharp.atk = 1` and copy says `+1 ATK`; balance baselines reflect the old delta.
- **Regression test:** `form.test.ts` must require Sharp `+2 ATK` only; `battle/form.balance.test.ts` updated baselines must pass without lowering thresholds.

### Defect C — Production Live PvP stub exposed

- **Reproduction steps:**
  1. Build/run the production client with `VITE_API_ORIGIN` set and no Live-specific flag.
  2. Open the ranch HUD.
- **Expected behavior:** No Live chip exists unless both `VITE_API_ORIGIN` and an explicit truthy `VITE_ENABLE_LIVE_PVP` are present; disabled builds mount no Live panel and open no socket.
- **Actual behavior:** `main.ts` passes `VITE_API_ORIGIN` directly and `createLiveInvite` checks only that value, exposing the chip in production where matches use hardcoded dummy fighters.
- **Root-cause hypothesis:** `apps/client/src/live/invite.ts` gates only on `deps.apiOrigin`; no explicit feature-flag parser or deploy-config guard exists.
- **Regression test:** Live invite/flag tests must prove chip is absent with missing API or missing/falsy flag, present only when both are set with a truthy flag, and deployment config tests assert production deploy does not set the flag.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Ring Craft uses `primary: "def"` and `trickle: "hp"`; the four training programs have distinct primary stats covering HP/ATK/DEF/SPD; its copy describes DEF primary, HP breakthrough, and mood/bond on paying nights within the copy limit. | must |
| FR-2 | Sharp form applies `+2 ATK` only (HP/DEF/SPD remain 0); Steady/Flat/Sluggish deltas stay `0`, `-1 ATK`, `-2 ATK`; form copy and battle readouts state the new ATK value. | must |
| FR-3 | Balance gates retain their existing thresholds and monotonic/fairness assertions; deterministic pinned form-balance baselines are refreshed to the new Sharp results where needed. | must |
| FR-4 | No save schema bump: existing trained stats remain unchanged, existing Sharp creatures receive the derived `+2 ATK` immediately, future Ring Craft nights pay DEF primary/HP trickle, and the historical v17 `programFor("def") -> "power"` mapping stays unchanged. | must |
| FR-5 | The client shows the Live chip only when both `VITE_API_ORIGIN` is non-empty and `VITE_ENABLE_LIVE_PVP` is explicitly truthy (trimmed case-insensitive `1`, `true`, or `yes`); otherwise `createLiveInvite` returns null and no Live panel/socket is created. | must |
| FR-6 | Enabled builds retain the existing Live invite workflow; production deploy configuration does not set `VITE_ENABLE_LIVE_PVP`, and docs explain explicit local opt-in. | must |
| FR-7 | In-game copy for training and form names stats explicitly, stays warm/coach-voiced and ≤2 sentences per tooltip, and documentation no longer claims Ring Craft builds ATK as primary or Live is available by default. | should |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | All sim changes remain pure and deterministic with no I/O, no RNG draws, and no new runtime dependencies. |
| NFR-2 | Save compatibility is preserved: no save version bump, no new persisted fields, and migration/historical mapping tests stay green. |
| NFR-3 | Balance gates are never weakened: thresholds, fairness floors, monotonicity, and gatekeeper envelopes remain at least as strict as before. |
| NFR-4 | Disabled Live PvP adds no network activity, socket creation, console errors, or visible/accessibility clutter. |
| NFR-5 | Changes respect existing module-size caps, accessibility conventions (stat names visible, color never sole signal), and fast test/verification workflow commands. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | Catalog tests confirm Ring Craft is `def` primary / `hp` trickle; the set of primary stats is exactly `{hp, atk, def, spd}`; every trickle differs from its primary; blurbs are accurate and one sentence. | FR-1 |
| AC-2 | Settlement/preview and care tests confirm a paying Ring Craft night gains DEF (and HP on trickle nights), no longer grants ATK primary, rejects at DEF cap before spending AP, and a capped HP trickle does not block Ring Craft. | FR-1, FR-4 |
| AC-3 | Form tests confirm Sharp `FORM_DELTAS` is `{hp:0, atk:2, def:0, spd:0}` and `battleStats` reflects `+2 ATK`; other tier deltas and copy are updated consistently. | FR-2 |
| AC-4 | Form-balance gates pass with unchanged thresholds and updated pinned baselines; Sharp remains monotonic over lower tiers where asserted and gatekeeper fairness envelopes stay green. | FR-3, NFR-3 |
| AC-5 | Save/compat tests confirm no schema version bump, existing trained stats and v17 `programFor("def") = "power"` mapping are preserved, and existing Sharp creatures derive `+2 ATK`. | FR-4, NFR-2 |
| AC-6 | Chart/unit tests prove `VITE_ENABLE_LIVE_PVP` parsing: absent/empty/`0`/`false`/garbage -> disabled; `true`/`1`/`yes` (trimmed, case-insensitive) -> enabled; missing `VITE_API_ORIGIN` always hides; enabled + API origin creates the Live chip; disabled creates no panel or socket. | FR-5, NFR-4 |
| AC-7 | Deploy/workflow tests confirm production deploy config does not set `VITE_ENABLE_LIVE_PVP`; docs describe explicit local opt-in and updated training/form behavior. | FR-6, FR-7 |
| AC-8 | `bun run test:fast`, `bun run check`, `bun run lint`, `bun run build`, and `bun run verify` (including determinism) pass with no new warnings introduced by this track. | FR-1..FR-7, NFR-1, NFR-5 |

## Edge Cases

- Ring Craft at DEF training cap is rejected before AP is spent; a capped HP trickle does not block DEF primary gain.
- A creature already at ATK cap can still train Ring Craft (its primary is now DEF), unlike the old shared-ATK behavior.
- Existing Sharp creatures get `+2 ATK` through derived `battleStats`; ATK penalty floor remains at 1 for negative tiers.
- `VITE_ENABLE_LIVE_PVP` may be undefined, empty, `"0"`, `"false"`, whitespace, or mixed-case; only explicit truthy tokens enable.
- `VITE_API_ORIGIN` absent hides Live even when the flag is truthy.
- Production deploy and preview builds omit the Live flag; opt-in dev builds can exercise the existing Live flow.
- Balance baseline updates must not mask threshold failures or silently relax fairness assertions.

## Dependencies

- **Tracks:** none.
- **External:** none (existing critique/roadmap supply evidence and intent).

## Open Questions & Assumptions

- **Assumption:** Owner approved preserving the historical v17 focus migration mapping (`programFor("def") -> "power"`) rather than remapping old saves; only new Ring Craft assignments use DEF primary.
- **Assumption:** Updating pinned deterministic form-balance baseline numbers is permitted when thresholds and monotonicity remain intact; any threshold failure must be resolved by tuning, not relaxing gates.
- **Assumption:** Production deploy config does not set `VITE_ENABLE_LIVE_PVP`; server `/live` remains available with RM-25 hardening but is unreachable from the default client UI.
- **Assumption:** No save bump is needed because form is derived and trained stats/program ids are unchanged.
- **Open questions:** none.

## References

- [Antigravity Neon Critique — finding #5](../../../docs/reviews/2026-12-18-antigravity-neon-critique.md)
- [Conductor Roadmap — RM-27](../../roadmap.md)
- [Training catalog](../../../packages/sim/src/training.ts)
- [Form derivation](../../../packages/sim/src/form.ts)
- [Settlement ring bonuses](../../../packages/sim/src/settlement.ts)
- [Branch lean contract](../../../packages/sim/src/branches.ts)
- [Live invite surface](../../../apps/client/src/live/invite.ts)
- [Client entry wiring](../../../apps/client/src/main.ts)
- [Product guidelines](../../product-guidelines.md)
