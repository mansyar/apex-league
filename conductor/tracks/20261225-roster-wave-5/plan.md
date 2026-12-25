# Roster Wave 5 (Plant/Electric/Earth Discovery) — Implementation Plan

> **Branch:** `feat/20261225-roster-wave-5`
> **Base:** `main` @ `a14a5d4085ace49909a50f1d485e87f5688d4ac1`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Species data, voxel archetypes, artifacts, and balance gate

- **Goal:** three new discovery species (`loam_badger`, `surge_frog`, `flint_pangolin`), 15/15 recipes, 48/48 unique branch forms, three voxel archetypes (`badger`, `frog`, `pangolin`), nine new seed-42 artifact pairs (72 total, existing 63 byte-identical), and updated `README.md` roster count (`21 → 24`) ship with the unchanged balance gate passing 24/24 and full verify, determinism, and fuzz green.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, FR-4, FR-5, FR-6, FR-9, NFR-1, NFR-2, NFR-3, NFR-4, AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-9, AC-10
- **Touches:** `packages/sim/src/species/**`, `packages/sim/src/species.ts`, `packages/sim/src/breeding/discovery.ts`, `packages/sim/src/breeding/discovery.test.ts`, `packages/sim/src/branch-catalog/**`, `packages/sim/src/branches.test.ts`, `packages/sim/src/bosses.test.ts`, `packages/sim/src/battle/**`, `packages/sim/src/cup/**`, `packages/sim/src/roster-wave-*.test.ts`, `packages/sim/scripts/battle-telemetry.ts`, `packages/voxel/src/**`, `artifacts/{badger,frog,pangolin}-42*`, `apps/client/src/choreo.ts`, `apps/client/src/choreo.test.ts`, `README.md`, `conductor/tracks/20261225-roster-wave-5/verification/phase-1.md`
- **Verification:** `bun run verify && bun run build && bun run balance && bun run gate:determinism && bun run test:fuzz`
- **Status:** blocked
- **Result:** blocked — spec-level contradiction between FR-1/FR-3 (fixed elements, fixed kits, 48/48 globally unique signatures, own-kit exclusion) and NFR-3/NFR-4 (unchanged shipped sustained-score floor `29.0167`). All three forced kits score below floor (`loam_badger: 27.8267`, `surge_frog: 28.7667`, `flint_pangolin: 28.7667`). See [phase-1.md](./verification/phase-1.md) for proof and Options A/B/C.
- **Evidence:** conductor/tracks/20261225-roster-wave-5/verification/phase-1.md

- [ ] **P1.T1: Add sim species, recipes, and branch forms** — covers: FR-1, FR-2, FR-3
  - [ ] **P1.T1.1: Add `loam_badger` (`plant`), `surge_frog` (`electric`), and `flint_pangolin` (`earth`) to `DISCOVERY_SPECIES` with fixed kits, temperaments, and authored stat envelopes (`available: false`, no `rewardFromTier`)**
  - [ ] **P1.T1.2: Add `plant+earth`, `water+electric`, and `electric+earth` to frozen `RECIPES` and pin 15/15 cross-element coverage, order-independence, and no same-element/duplicate matches**
  - [ ] **P1.T1.3: Add six branch forms (11/22 budget) claiming the final six signatures (`thorn_volley`/`vine_lash`, `static_jolt`/`volt_dash`, `pebble_shot`/`dust_devil`), keeping `branch-catalog/` modules under 16 KB and pinning 48/48 uniqueness**
- [ ] **P1.T2: Author voxel archetypes and fuzz coverage** — covers: FR-4, NFR-2
  - [ ] **P1.T2.1: Add `badger`, `frog`, and `pangolin` templates, grids, builds, proportion budgets, `BODY_PROFILES` rows, and choreography entries (keeping voxel files <= 24 KB and client files <= 16 KB)**
  - [ ] **P1.T2.2: Add archetype unit tests and boundary/budget/determinism fuzz shards**
- [ ] **P1.T3: Generate artifacts, sync README count, and clear balance gate** — covers: FR-5, FR-6, FR-9, NFR-1, NFR-3, NFR-4
  - [ ] **P1.T3.1: Generate nine seed-42 artifact pairs (`{badger,frog,pangolin}-42*`) through the determinism writer and confirm all 63 existing pairs and prop digests are byte-identical**
  - [ ] **P1.T3.2: Update `README.md` roster count (`21 → 24`) for `scripts/doc-truth.test.ts`; tune the three new species (plus minimum evidence-demonstrated stat-bound-only existing-row tweak only if required) while keeping gates, thresholds, fences, assertions, `SIM_VERSION`, `SAVE_VERSION = 27`, and the baseline-15 pacing debt pin unchanged; run the full Phase 1 verification chain**

<!--
The primary appends after acceptance:
**Result:** verified
**Checkpoint:** <short-sha>
**Evidence:** conductor/tracks/20261225-roster-wave-5/verification/phase-1.md
-->

## Phase 2: Client discoverability and visual evidence

- **Goal:** prove the three new species and recipes appear through the existing Handbook and Gallery derived seams (no duplicated recipe tables or hardcoded species lists) at desktop, portrait, and landscape sizes with zero console errors/warnings and all invariants green.
- **Depends on:** Phase 1
- **Covers:** FR-7, FR-8, FR-9, NFR-5, NFR-6, AC-7, AC-8, AC-9, AC-10
- **Touches:** `apps/client/src/handbook/**`, `apps/client/src/handbook.test.ts`, `apps/client/src/gallery.ts`, `apps/client/src/gallery.test.ts`, `conductor/tracks/20261225-roster-wave-5/verification/phase-2.md`, `.conductor/evidence/20261225-roster-wave-5/**`
- **Verification:** `bun run verify && bun run build && bun run balance && bun run gate:determinism && bun run test:fuzz` plus the visual layer (`playwright-cli` against `bun run dev` or repo Playwright harness at `1440×900`, `393×852`, and `852×393`, console check, horizontal-scroll check)
- **Status:** pending

- [ ] **P2.T1: Verify client discoverability seams** — covers: FR-7
  - [ ] **P2.T1.1: Pin that Handbook derives all 15 breeding recipes including the three new rows without a duplicated client recipe table**
  - [ ] **P2.T1.2: Pin Gallery reachability for `badger`, `frog`, and `pangolin` without a hardcoded species list**
- [ ] **P2.T2: Capture visual evidence** — covers: FR-8, NFR-5, NFR-6
  - [ ] **P2.T2.1: Capture `1440×900`, `393×852`, and `852×393` screenshots of the Handbook recipes and Gallery/ranch renders for the three new species with zero console errors/warnings and `scrollWidth == clientWidth`**
  - [ ] **P2.T2.2: Record screenshot paths, console results, and layout observations in `verification/phase-2.md`**
- [ ] **P2.T3: Re-prove final invariants** — covers: FR-9, NFR-6, AC-9, AC-10
  - [ ] **P2.T3.1: Re-run the full verification chain at the final phase head and record scope proof**

<!--
The primary appends after acceptance:
**Result:** verified
**Checkpoint:** <short-sha>
**Evidence:** conductor/tracks/20261225-roster-wave-5/verification/phase-2.md
-->
