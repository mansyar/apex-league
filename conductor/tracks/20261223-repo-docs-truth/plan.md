# Implementation Plan: Clean repo and documentation truth: untrack verification screenshots, condense tech-stack.md, and test README constants

> **Branch:** `chore/20261223-repo-docs-truth`
> **Base:** `main @ 72ee49794d70c9cf84296c8216e2f5e8f4ede643`

## Phase 1: Tracked-media cleanup and Conductor truth

- **Goal:** Remove archived/generated media from version control, harden ignore rules so it stays out, and resolve the archived drift track so doctor is error-free.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, NFR-3, NFR-5, AC-1, AC-2, AC-3
- **Touches:** `conductor/archive/**`, `.conductor/**`, `artifacts/**`, `.gitignore`, `conductor/archive/20261020-detail-modal-tabs/metadata.json`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** f354aac9
- **Evidence:** conductor/tracks/20261223-repo-docs-truth/verification/phase-1.md

- [x] **P1.T1: Audit references and remove stale tracked media** — covers: FR-1
  - [x] Search living docs, indexes, styles, scripts, and tests for references to archived verification media, `.conductor/` showcase files, and `artifacts/*.png`; relink or keep anything genuinely required.
  - [x] Remove the 379 archived-track media files, 7 tracked `.conductor/` showcase files, and stray `artifacts/*.png` files with `git rm`; drop the empty `artifacts/` directory; keep curated `docs/mockups/` intact.

- [x] **P1.T2: Tighten ignore and runtime hygiene rules** — covers: FR-2
  - [x] Review `.gitignore` and cover generated verification/evidence/artifact outputs that could be re-tracked while retaining `.conductor/` and curated docs/mockups behavior.
  - [x] Confirm removed `.conductor/` paths resolve as ignored and intentional UI-regression fixture files are not accidentally ignored.

- [x] **P1.T3: Reconcile archived drift-track metadata** — covers: FR-3
  - [x] Update `conductor/archive/20261020-detail-modal-tabs/metadata.json` completed/merged/archive fields to agree with `conductor/tracks.md`, archive contents, and PR #41 state without changing historical spec/plan/review prose.
  - [x] Run the Conductor doctor check and confirm no tracked-`.conductor` or drift errors remain for the repaired archived track.

## Phase 2: Documentation truth and module-cap reconciliation

- **Goal:** Replace the append-only tech-stack document and bring README, workflow caps, and roadmap status into line with the codebase.
- **Depends on:** Phase 1
- **Covers:** FR-4, FR-5, FR-6, NFR-1, NFR-4, NFR-5, AC-4, AC-5, AC-6
- **Touches:** `conductor/tech-stack.md`, `README.md`, `conductor/workflow.md`, `conductor/roadmap.md`, `docs/save-schema.md`, `apps/server/src/module-size.test.ts`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 43c8ede4
- **Evidence:** conductor/tracks/20261223-repo-docs-truth/verification/phase-2.md

- [x] **P2.T1: Rewrite `tech-stack.md` as a current-state reference** — covers: FR-4
  - [x] Replace the 1,285-line narrative with roughly 200–250 lines covering runtime/tooling, monorepo layout and commands, sim/save contracts, client/rendering/audio/camera/FX architecture, shared cloud/server API, voxel pipeline, and quality gates/deployment.
  - [x] Remove duplicated dated history without creating an archive copy; retain non-obvious current constraints (procedural assets, canonical hues, module caps, reduced motion, save validation, determinism).

- [x] **P2.T2: Correct README current facts** — covers: FR-5
  - [x] Update Bun version pin to match CI (`1.4.4`), roster count to match `ALL_SPECIES.length` (`21`), and client deployment wording/URL to the live `https://apex-league.pages.dev/` state.
  - [x] Update save schema/version references to current `SAVE_VERSION` (`27`) or link to `docs/save-schema.md`, and fix remaining in-scope stale counts/cap/status claims without unrelated prose rewrites.

- [x] **P2.T3: Reconcile module caps and retire RM-31** — covers: FR-6
  - [x] Update `conductor/workflow.md` rules/checklist/citations and relevant comments so the actual caps are explicit everywhere: 16 KB client/sim/UI-harness/CSS, 12 KB server, 24 KB voxel; keep cap constants unchanged.
  - [x] Retire the stale RM-31 roadmap row using the roadmap format, and verify `docs/save-schema.md` and other edited living docs do not contradict current save/cap truth.

## Phase 3: Doc-truth guard and safe cleanup guidance

- **Goal:** Lock the corrected facts with fast tests and document safe post-merge cleanup of local runtime state.
- **Depends on:** Phase 2
- **Covers:** FR-7, FR-8, NFR-1, NFR-2, NFR-4, NFR-6, AC-5, AC-7, AC-8, AC-9
- **Touches:** `scripts/doc-truth.test.ts`, `docs/local-cleanup.md`, `conductor/workflow.md`, `README.md`, `conductor/tech-stack.md`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 3295606e
- **Evidence:** conductor/tracks/20261223-repo-docs-truth/verification/phase-3.md

- [x] **P3.T1: Add deterministic doc-truth tests** — covers: FR-7
  - [x] Create `scripts/doc-truth.test.ts` that reads constants/files with no network: README Bun pin vs workflow pins, README species count vs `ALL_SPECIES.length`, README save version vs `SAVE_VERSION`/`docs/save-schema.md`, documented module caps vs module-size test constants, and workflow verification-command/cap claims.
  - [x] Add negative/fixture tests proving each parser/assertion fails on deliberate drift and reports the responsible files clearly.

- [x] **P3.T2: Document safe local cleanup procedure** — covers: FR-8
  - [x] Add `docs/local-cleanup.md` covering stale `.conductor/runs` files, merged-branch pruning with ancestor checks, clean inactive worktree removal, and `status.py --doctor` verification; prohibit force-deleting active/unmerged branches or worktrees.
  - [x] Link the procedure from the workflow docs and state that the tower runs it after merge while parked/detached/unmerged work is preserved.

- [x] **P3.T3: Final living-document cross-reference audit** — covers: FR-4, FR-5, FR-6, FR-8
  - [x] Audit edited README/workflow/tech-stack/local-cleanup/save-schema cross-links and stale fixed counts or citations against the current tree; fix remaining contradictions or broken relative links.
  - [x] Verify archived/historical docs stayed untouched except the drift metadata repair, and confirm removed-media scope and cleanup guidance are reflected accurately in the phase evidence summary.

## Phase R1: Review Fixes

- **Goal:** Resolve review findings F1, F2, F3.
- **Depends on:** Phase 3
- **Covers:** F1, F2, F3
- **Touches:** `conductor/archive/20261020-detail-modal-tabs/metadata.json`, `docs/local-cleanup.md`, `scripts/doc-truth.test.ts`
- **Verification:** `bun run verify && bun run build`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** ca6a951b
- **Evidence:** conductor/tracks/20261223-repo-docs-truth/verification/phase-R1.md

- [x] **R1.T1: Resolve F1 - restore archived track progress counts** - covers: F1
- [x] **R1.T2: Resolve F2 - make cleanup doctor command portable** - covers: F2
- [x] **R1.T3: Resolve F3 - harden workflow Bun-pin parsing and drift tests** - covers: F3
