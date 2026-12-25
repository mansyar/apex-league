# Phase 1 Verification — Empty States, Badge Consistency & Technical Metadata Polish

- **Track:** `20261225-ui-empty-badges-meta` (`RM-21`)
- **Phase:** 1 — Shared primitives, badge/empty-state migration, and metadata humanization
- **Date:** 2026-12-25
- **Branch:** `feat/20261225-ui-empty-badges-meta`
- **Base commit:** `576d255400734190df89a3dd5e9da01d8abb322a`
- **Head commit:** `734b73ca` (before evidence commit)
- **Result:** `verified`

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| setup (worktree) | `bun install --frozen-lockfile` | 0 | Installed 83 packages in fresh worktree (no lockfile diff) |
| targeted unit (P1.T1) | `bun test apps/client/src/ui/kit.test.ts apps/client/src/ui/kit-tokens.test.ts apps/client/src/module-size.test.ts apps/client/src/css-size.test.ts` | 0 | 35 pass, 0 fail (1,174 expect() calls) |
| targeted unit (P1.T2) | `bun test apps/client/src/ui/kit.test.ts apps/client/src/ui/kit-tokens.test.ts apps/client/src/board/ghost-section.test.ts apps/client/src/board/panel.test.ts apps/client/src/board/copy.test.ts apps/client/src/stable.test.ts apps/client/src/graduation/copy-contract.test.ts apps/client/src/graduation/nursery-vm.test.ts apps/client/src/hud/plates.test.ts apps/client/src/handbook.test.ts apps/client/src/module-size.test.ts apps/client/src/css-size.test.ts` | 0 | 181 pass, 0 fail (2,021 expect() calls) |
| targeted unit (P1.T3) | `bun test apps/client/src/ui/labels.test.ts apps/client/src/board/copy.test.ts` | 0 | 15 pass, 0 fail (55 expect() calls) after `.trim()` fix |
| static + unit + lint + determinism | `bun run verify && bun run build` | 0 | `bun check`: 0 errors in 2,129 files across 6 projects; `bun test --parallel`: 6,003 pass, 2 skip, 0 fail across 561 files (76.19s); `biome check`: 1,353 files checked, 0 errors, 25 pre-existing warnings; `gate:determinism`: all creature GLBs + 5 props byte-identical; `vite build`: built in 1.02s |

## Commits

- `4631e192` — `feat(ui): add shared kit-badge and kit-empty primitives` (P1.T1)
- `f974cf52` — `feat(ui): migrate static badges to kit-badge and empty states to kit-empty` (P1.T2)
- `f8a13f6f` — `feat(ui): humanize player-facing technical metadata and fallback labels` (P1.T3)
- `734b73ca` — `fix(ui): fix badge shadowing in hall and format copy tests` (P1.T2/P1.T3 verification fix)

## Audit Inventory

### 1. Every `kit-tab` / `tab()` occurrence audited (`apps/client/src/`, excluding tests)

| File | Element / Usage | Classification | Action |
| --- | --- | --- | --- |
| `apps/client/src/board/ghost-section.ts:79` | `board-ghost-badge` (`<span>` `"Ghost"`) | Static read-only badge | Migrated to `badge(GHOST_BADGE_LABEL, "outline", { className: "board-ghost-badge", ariaLabel: "Ghost rival" })` |
| `apps/client/src/graduation/egg.ts:67` | `tab("In the stable", "outline")` (`<span>` inside `<button>` card) | Static read-only badge | Migrated to `badge("In the stable", "outline")` |
| `apps/client/src/graduation/egg.ts:78` | `tab("Legacy", "accent")` (`<span>` header eyebrow) | Static read-only badge | Migrated to `badge("Legacy", "accent")` |
| `apps/client/src/graduation/egg.ts:104` | `tab("From your stable", "outline")` (`<span>` section label) | Static read-only label | Migrated to `badge("From your stable", "outline")`; CSS updated to `.kit-badge.is-outline` |
| `apps/client/src/graduation/egg.ts:108` | `tab("A new hatch", "outline")` (`<span>` section label) | Static read-only label | Migrated to `badge("A new hatch", "outline")`; CSS updated to `.kit-badge.is-outline` |
| `apps/client/src/graduation/egg.ts:179` | `graduation-perk` (`<span>` lineage perk) | Static read-only badge | Migrated to `badge(label, "outline", { className: "graduation-perk" })` |
| `apps/client/src/graduation/nursery.ts:84` | `tab("Nursery", "accent")` (`<span>` header eyebrow) | Static read-only badge | Migrated to `badge("Nursery", "accent")` |
| `apps/client/src/graduation/nursery-parts.ts:60` | `tab("Retiring", "stage")` (`<span>` parent tag) | Static read-only badge | Migrated to `badge("Retiring", "gold")` |
| `apps/client/src/graduation/nursery-parts.ts:64` | `nursery-trait` (`<span>` parent trait) | Static read-only badge | Migrated to `badge(label, "outline", { className: "nursery-trait" })` |
| `apps/client/src/graduation/nursery-parts.ts:163` | `nursery-trait` (`<span>` preview trait) | Static read-only badge | Migrated to `badge(trait.label, "outline", { className: "nursery-trait", title: trait.description })` |
| `apps/client/src/graduation/nursery-parts.ts:171` | `nursery-trait` (`<span>` affinity pill) | Static read-only badge | Migrated to `badge("${label} affinity", "outline", { className: "nursery-trait", title: ... })` (retains element-hue color reinforcement + text/title) |
| `apps/client/src/detail/stable-modal.ts:69` | `tab("Waiting pets", "accent")` (`<span>` header eyebrow) | Static read-only badge | Migrated to `badge("Waiting pets", "accent")` |
| `apps/client/src/creature-detail.ts:88` | `tab("Baby", "stage")` (`<span>` modal head stage badge) | Static read-only badge | Migrated to `badge("Baby", "neutral")` |
| `apps/client/src/hud/plates-creature.ts:112` | `tab("Baby", "stage")` (`<span>` folio stage badge) | Static read-only badge | Migrated to `badge("Baby", "neutral")` |
| `apps/client/src/hud/plates-creature.ts:113` | `tab(FORM_COPY.steady.label, "stage")` + `.is-outline` (`<span>` folio form badge) | Static read-only badge | Migrated to `badge(FORM_COPY.steady.label, "outline", { className: "creature-form" })` |
| `apps/client/src/hud/plates-score.ts:42,140-141` | `phase-tab kit-tab score-phase` (`<span>` `"Day phase"` / `"Cup day"`) | Static read-only indicator (no click handler, no `role="tab"`) | Migrated to `badge("Day phase", "outline", { className: "phase-tab score-phase" })`; toggles `kit-badge is-gold` (Cup day) vs `kit-badge is-outline` (Day phase) |
| `apps/client/src/hud/update.ts:188` | `stageTab.className = "kit-tab is-stage"` (`<span>` live stage text) | Static read-only badge | Migrated to `stageTab.className = "kit-badge"` |
| `apps/client/src/creature-detail.ts:160` | `button.classList.add("kit-tab", "detail-tab")` | Interactive tab (`role="tab"`, `createTabs`) | **Kept on `kit-tab`** |
| `apps/client/src/handbook.ts:68` | `button.classList.add("kit-tab", "handbook-tab")` | Interactive tab (`role="tab"`, `createTabs`) | **Kept on `kit-tab`** |
| `apps/client/src/graduation/nursery-parts.ts:89` | `button.className = "kit-tab is-outline nursery-species-option"` | Interactive toggle button (`<button>`, `aria-pressed`, click handler) | **Kept on `kit-tab`** |
| `apps/client/src/mock/**` | Dev-only reference page | Excluded by spec | Untouched |
| `apps/client/src/ui/kit.ts` | `export function tab()` definition | Shared primitive | Kept for interactive tabs |

### 2. Ad-hoc tag classes migrated to `kit-badge`

| File | Old class / markup | New markup |
| --- | --- | --- |
| `apps/client/src/cup/board.ts:67` | `<span class="cup-you-tag">You</span>` | `badge("You", "outline", { className: "cup-you-tag" })` |
| `apps/client/src/graduation/hall.ts:135` | `<span class="hall-entry-side">Scalped</span>` | `badge("Scalped", "gold", { className: "hall-entry-side" })` |

### 3. Empty states migrated to `kit-empty`

| Surface & File | Old copy & markup | New `kit-empty` copy (eyebrow / message / hint) |
| --- | --- | --- |
| Leaderboards category (`apps/client/src/board/panel.ts`, `board/copy.ts`) | `<p class="board-empty">Nobody is on this board yet — your next result puts you on it.</p>` | Eyebrow: `Open board` · Message: `Nobody is on this board yet.` · Hint: `Your next cup result or rank climb puts you right on it.` |
| Ghost rivals (`apps/client/src/board/ghost-section.ts`, `board/copy.ts`) | `<p class="board-empty">No ghost rivals yet — cup champions appear here after they sync.</p>` | Eyebrow: `Quiet bracket` · Message: `No ghost rivals on the board yet.` · Hint: `Cup champions appear here after they sync their run.` |
| Hall of Fame — Champions (`apps/client/src/graduation/hall.ts`) | `<li class="hall-entry is-empty">No retired champions yet — retire one to begin the line.</li>` | Eyebrow: `${HALL_OF_FAME}` · Message: `No ${RETIRE_PAST} champions yet.` · Hint: `${RETIRE_VERB} a champion to begin your line.` |
| Hall of Fame — Scalps (`apps/client/src/graduation/hall.ts`) | `<li class="hall-entry is-empty">No gate bosses scalped yet — the gates await.</li>` | Eyebrow: `Gate ledger` · Message: `No gate bosses scalped yet.` · Hint: `Win a gate bout on the ladder to claim your first scalp.` |
| Nursery preview placeholder (`apps/client/src/graduation/nursery-parts.ts`) | `<span class="nursery-preview-empty">The egg's guaranteed floor and seeded hatch appear here.</span>` | Eyebrow: `Hatch preview` · Message: `Ready for a pairing.` · Hint: `Pick two parents and a species to see the guaranteed floor and exact hatch.` |
| Stable (`apps/client/src/detail/stable-modal.ts`, `detail/stable-copy.ts`) | `<p class="stable-empty">No pets in the stable yet — every pet you own but the one in the ranch waits here.</p>` | Eyebrow: `Stable open` · Message: `No pets in the stable yet.` · Hint: `Every extra partner waits here until you bring it forward.` |

**Audited and kept inline (not full list empty states):**
- `apps/client/src/detail/training-tab.ts` — already renders a two-line section (`TRAINING_EMPTY` + `TRAINING_EMPTY_POINTER`) inside the Program section, pinned by `detail/training-tab.test.ts`.
- `apps/client/src/graduation/nursery-parts.ts` — compact micro-hints (`speciesHint()` and `"No lineage trait carried."`).
- Sheet footer `:empty` collapsing rules left untouched across `graduation-sheet.css`, `board/board.css`, `nursery.css`, `spar-setup.css`, and `ranch-overlays.css`.

### 4. Technical-metadata strings audited and humanized

| File | Before | After |
| --- | --- | --- |
| `apps/client/src/ui/labels.ts` | (none — each surface duplicated `?.displayName ?? id`) | Added shared `humanizeId()`, `moveDisplayName()`, `speciesDisplayName()` (resolves via `@apex/sim`; title-cases unknown future snake_case/hyphenated IDs without throwing; preserves uppercase acronyms like `ATK`; trims after replacing separators) |
| `apps/client/src/board/copy.ts` (`ghostPreviewLine`) | `Ember · day 12 · round 3 · kit: basic, spark, flare_dart` | `Ember · Day 12 · Round 3 · Moves: Strike, Spark, Flare Dart` (via `moveDisplayName()`; blank/punctuation-only entries omitted with no dangling separators) |
| `apps/client/src/board/ghost-section.ts` | Called `getMove(id)?.displayName ?? id` directly | Delegates raw `contender.kit` to `ghostPreviewLine` (single source of truth) |
| `apps/client/src/board/copy.ts` (`GHOST_VERSION_COPY`) | `Recorded on a different build — kept for the board, not for bouts.` | `Recorded on another version — kept for the board, not for bouts.` |
| `apps/client/src/board/panel.ts` | `4 boards · ghost rivals` | `4 boards · Ghost rivals` |
| `apps/client/src/graduation/copy.ts` (`hallEntryLabel`) | `Ember Drake · Champion · gen 0 · day 60` | `Ember Drake · Champion · Gen 0 · Day 60` |
| `apps/client/src/graduation/nursery-parts.ts` | `floor X` / `hatch Y` / `best Name Z` | `Floor X` / `Hatch Y` / `Best: Name Z` |
| `apps/client/src/graduation/nursery-vm.ts` | `species?.displayName ?? record.speciesId` | `speciesDisplayName(record.speciesId)` |
| `apps/client/src/detail/stable-copy.ts` | `getSpecies(pet.speciesId)?.displayName ?? pet.speciesId` | `speciesDisplayName(pet.speciesId)` |
| `apps/client/src/handbook/paths.ts` | `getMove(branch.signatureMove)?.displayName ?? branch.signatureMove` | `moveDisplayName(branch.signatureMove)` |
| `apps/client/src/hud/copy-branch.ts` | `getMove(id)?.displayName ?? id` | `moveDisplayName(id)` |
| `apps/client/src/hud/copy-growth.ts` | `getMove(id)?.displayName ?? id` | `moveDisplayName(id)` |
| `apps/client/src/spar/loadout-vm.ts` | `getMove(nextId)?.displayName ?? nextId` | `moveDisplayName(nextId)` |
| `apps/client/src/cloud/panel.ts` & `apps/client/src/cloud/copy.ts` | `Trainer id` / `trainer id` / `that id` | `Trainer ID` / `trainer ID` / `that ID` |

**Audited outside `Touches` (flagged as optional follow-ups, left untouched):**
- `apps/client/src/save-transfer.ts:70` (`getSpecies(creature.speciesId)?.displayName ?? creature.speciesId`)
- `apps/client/src/starter.ts:21` (`getMove(id)?.displayName ?? id`)

### 5. Modified file sizes (16 KB = 16,384 byte cap)

| File | Bytes |
| --- | --- |
| `apps/client/src/ui/kit.ts` | 11,501 |
| `apps/client/src/ui/kit.css` | 3,836 |
| `apps/client/src/ui/labels.ts` | 2,113 |
| `apps/client/src/board/board.css` | 8,538 |
| `apps/client/src/graduation-ceremony.css` | 10,777 |
| `apps/client/src/graduation-sheet.css` | 7,877 |
| `apps/client/src/nursery.css` | 8,615 |
| `apps/client/src/cup-bracket.css` | 7,646 |

All non-test `.ts` and `.css` files in `apps/client/src/` pass `module-size.test.ts` and `css-size.test.ts`.

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | `ui/kit.ts` exports `badge` and `emptyState`; `ui/kit.css` defines `.kit-badge` variants and `.kit-empty` using `tokens.css` variables only; unit tests pin structure, roles/labels, and zero interactive affordances on `.kit-badge`. | `apps/client/src/ui/kit.ts`, `apps/client/src/ui/kit.css`, `apps/client/src/ui/kit.test.ts` (passes zero raw hexes, no `:hover`/`:focus`/`cursor`/`transition`, no `role`/`tabindex`). | pass |
| AC-2 | Boards, Ghosts, Hall (Champions + Scalps), Nursery placeholder, and Stable render `.kit-empty` when empty (and hide/replace cleanly when populated); unit tests verify empty and populated transitions. | Migrated all 6 empty states listed in §3; verified by `board/panel.test.ts`, `board/ghost-section.test.ts`, `stable.test.ts`, and full test suite. | pass |
| AC-3 | Zero static read-only badges use `kit-tab` across `apps/client/src/` (excluding dev-only `mock/`); interactive tabs remain on `kit-tab`. | Full audit table in §1; automated guard test `no static read-only badge uses kit-tab or tab() outside mock/` in `apps/client/src/ui/kit.test.ts` passes. | pass |
| AC-4 | `ghostPreviewLine` renders humanized move display names via `getMove()` with clean capitalization/separators; unknown future move IDs fall back gracefully without throwing; unit tests pin formatting. | `apps/client/src/ui/labels.ts` + `apps/client/src/board/copy.ts` + `apps/client/src/ui/labels.test.ts` + `apps/client/src/board/copy.test.ts` pass (including unknown ID fallback, blank/underscore-only filtering, and zero raw underscores). | pass |
| AC-5 | Copy and accessibility check confirms concise voice, non-color-only badges, intact `aria-label`s, and intact focus handling. | Every new/edited line ≤2 sentences in warm coach/broadcast voice; `graduation/copy-contract.test.ts` passes; `aria-label="Ghost rival"`, affinity hue+text+title, and `hud/plates.test.ts` pass; static `.kit-badge` elements carry zero focus/hover affordances. | pass |

## Deviations

- `apps/client/src/creature-detail.ts` sits directly under `apps/client/src/` rather than `apps/client/src/detail/`. It required a minimal 2-line change (`tab("Baby", "stage")` → `badge("Baby", "neutral")`) so the AC-3 zero-static-`kit-tab` invariant holds across all of `apps/client/src/` (excluding `mock/`). The interactive `detail-tab` buttons in the same file remain on `kit-tab`.

## Notes for Phase 2

- During Phase 1's selector audit, `scripts/ui-regression/` had one selector tied to the migrated stage badge class: `.kit-tab.is-stage` (line 257 of a regression helper — update to `.kit-badge` / exact stage selector in Phase 2 when aligning UI regression checks).
- Fresh worktree had no `node_modules`; ran `bun install --frozen-lockfile` to run `bun run verify && bun run build` (no manifest or lockfile changes).
- Visual verification (`1440×900`, `393×852`, `852×393`) and UI regression suites are assigned to Phase 2.

## Primary verification

- **Squashed checkpoint:** `7ba09197` (`7ba09197697d0054e30a8e8aa314ead7c5f11776`)
- **Command:** `bun run verify && bun run build`
- **Exit code:** `0` (duration `1m36s`)
- **Results:**
  - `bun check --no-script`: `0` type errors in `2,129` files across `6` projects (`560.20ms`)
  - `bun test --parallel --timeout 120000`: `6003 pass`, `2 skip`, `0 fail` (`Ran 6005 tests across 561 files. [83.17s]`)
  - `biome check`: `Checked 1353 files in 919ms. No fixes applied.`
  - `bun run gate:determinism`: `5 props seed 42 regeneration digests match` (all creature GLBs byte-identical)
  - `vite build`: `built in 402ms`
- **Checks:** working tree clean; zero state/secret violations; zero raw hex additions outside `apps/client/src/ui/tokens.css`; accepted 2-line deviation in `apps/client/src/creature-detail.ts` (static header stage badge moved from `tab()` to `badge()` to satisfy AC-3 across `apps/client/src/` excluding `mock/`).
