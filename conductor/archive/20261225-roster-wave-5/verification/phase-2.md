# Phase 2 Verification — Client discoverability and visual evidence

- **Track:** `20261225-roster-wave-5` — Roster Wave 5 (Plant/Electric/Earth Discovery)
- **Phase:** 2 — Client discoverability and visual evidence
- **Date:** 2026-12-25
- **Branch:** `feat/20261225-roster-wave-5`
- **Phase base commit:** `33779ea59e28d808818302736a9121bec09458f7`
- **Phase 1 checkpoint context:** `064f2e30` (`conductor/tracks/20261225-roster-wave-5/verification/phase-1.md`)
- **Head commit (verified):** `15d6dd3c` (`test(client): pin wave-5 handbook recipes and gallery reachability`)
- **Result:** **verified** — Handbook derives all 15 breeding recipes including Loam Badger, Surge Frog, and Flint Pangolin with no duplicated client recipe table; Gallery reaches `badger`, `frog`, and `pangolin` through the registry-backed query seam with no hardcoded species list; 12 screenshots captured across `1440×900`, `393×852`, and `852×393` with zero console errors, zero app warnings, zero failed requests, and `scrollWidth == clientWidth` at every viewport; the full verification chain (`verify && build && balance && gate:determinism && test:fuzz`) exits 0 at `15d6dd3c`.

## Commands and outcomes

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Focused unit + lint (P2.T1) | `bun test apps/client/src/handbook.test.ts apps/client/src/gallery.test.ts && bunx biome check apps/client/src/handbook.test.ts apps/client/src/gallery.test.ts` | 0 | 45 pass, 0 fail, 670 `expect()` calls; Biome checked 2 files, 0 issues |
| Visual layer (P2.T2) | Local Playwright (Chromium headless) against Vite dev server (`127.0.0.1:4179` / `127.0.0.1:4180`, stopped cleanly) | 0 | 12 PNGs saved under `.conductor/evidence/20261225-roster-wave-5/`; 0 errors, 0 app warnings, 0 failed requests, `doc.scrollWidth === doc.clientWidth` at every viewport |
| Full verification chain (P2.T3) | `bun run verify && bun run build && bun run balance && bun run gate:determinism && bun run test:fuzz` | 0 | All five commands green at `15d6dd3c` (breakdown below) |
| — Typecheck (`verify`) | `bun run check` | 0 | No type errors in 2,128 files across 6 projects (649.24 ms) |
| — Tests (`verify`) | `bun test --parallel --timeout 120000` | 0 | 5,995 pass, 2 skip, 0 fail, 845,417 `expect()` calls, 5,997 tests / 560 files (75.28 s) |
| — Lint/format (`verify`) | `biome check` | 0 | Checked 1,351 files in 857 ms, 0 errors (pre-existing warnings only) |
| — Build | `bun run build` | 0 | `@apex/client` built in 398 ms (510 modules transformed; chunk-size warning only) |
| — Balance gate | `bun run balance` | 0 | 24/24 species ok, 2,208 matrix fights (ko 1,727, time 476, draw 5), all global gates ok, all 6 bosses ok, 49/49 moves in damage band |
| — Determinism gate | `bun run gate:determinism` | 0 | 72 creature seed-42 pairs (63 existing + 9 new Wave 5) byte-identical + 5 prop digests matched |
| — Full fuzz sweep | `bun run test:fuzz` | 0 | 160 pass, 0 fail, 129,099 `expect()` calls, 160 tests / 156 files (18.74 s) |

### Balance snapshot (unchanged from Phase 1)

- **Wave 5 species:** `loam_badger` **53.8%** (99/184), `surge_frog` **51.1%** (94/184), `flint_pangolin` **50.3%** (92/184).
- **Global gates (all unchanged, all ok):** `capShare` **21.6%** (476/2,208 ≤ 33.3%), `decisiveShare` **94.7%** (2,091/2,208 ≥ 66.7%), `capWinQuality` **76.5%** (364/476 ≥ 66.7%), `medianDuration` **32.79 s** (25.00 s..45.00 s), `durationP05` **16.36 s** (min 6.22 s, ≥ 8.00 s), `durationMax` **45.00 s** (≤ 45.00 s), `damageBand` **49/49** moves inside 4%..12% of the 189 pool.
- **Bosses (all ok):** `koda` 21/48 (43.8%), `hesse` 9/48 (18.8%), `marlow` 23/48 (47.9%), `delmar` 19/48 (39.6%), `fenn` 24/48 (50.0%), `thessa` 27/48 (56.3%).
- **Diagnostic design-band misses (inside statistical bounds):** `fire_drake` 56.8%, `plant_ox` 44.0%, `voltfox` 55.7%, `shalemole` 42.9%.

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-7 | Handbook and Gallery derive and render the three new recipes/archetypes without duplicated recipe tables or hardcoded species lists; `scripts/doc-truth.test.ts` passes with `README.md` documenting 24 species | `apps/client/src/handbook.test.ts` pins all 15 breeding discovery rows (`DISCOVERY_SPECIES.length === 15`, `expected.length === 15`, `breedingCopies.length === 15`), Wave 5 `recipeFor`/`recipeLine` (`loam_badger`: `["earth", "plant"]` / `"Breed Earth with Plant."`, `surge_frog`: `["electric", "water"]` / `"Breed Electric with Water."`, `flint_pangolin`: `["earth", "electric"]` / `"Breed Earth with Electric."`), rendered Raising terms, and source-level check that `apps/client/src/handbook/discovery.ts` derives from `@apex/sim` without hardcoded IDs or `RECIPES`. `apps/client/src/gallery.test.ts` pins `badger`, `frog`, and `pangolin` membership in `archetypes`, `parseGalleryParams("?archetype=...")`, `gallerySpecimens(42, id)`, and source-level check that `gallery.ts` uses `Object.keys(archetypes)` / `raw in archetypes` without hardcoding Wave 5 IDs. `scripts/doc-truth.test.ts` passed inside `bun run verify`. | verified |
| AC-8 | Desktop `1440×900`, portrait `393×852`, and landscape `852×393` screenshots exist; console shows zero errors/warnings; `scrollWidth == clientWidth` at `393px` and `852px` | 12 PNGs confirmed on disk under `.conductor/evidence/20261225-roster-wave-5/` (gitignored). All 3 Wave 5 recipes visually inspected and unclipped across all 3 Handbook viewports; all 3 archetypes rendered distinctly in Gallery across all 3 viewports with Plant/Electric/Earth element hues. Zero console errors, zero app warnings, zero failed requests, and `doc.scrollWidth === doc.clientWidth === innerWidth` at every viewport (details below). | verified |
| AC-9 | `bun run verify && bun run build`, `bun run balance`, `bun run gate:determinism`, and `bun run test:fuzz` all exit 0 at the final head | `task-97` exit 0 at `15d6dd3c` (log: `steps/97/output.txt`). | verified |
| AC-10 | Scope proof confirms only approved paths changed and `SIM_VERSION`, `SAVE_VERSION`, dependency manifests, balance gates, fences, and pacing debt pin are untouched | `git diff --name-only 33779ea5..HEAD` lists only `apps/client/src/gallery.test.ts` and `apps/client/src/handbook.test.ts` (plus this evidence report). Full-track check against `afed7ea9..HEAD` on `package.json`, `bun.lock`, `biome.json`, `packages/sim/src/save`, and `packages/sim/src/battle/version.ts` returned empty. | verified |

## Screenshots (all confirmed on disk under `.conductor/evidence/20261225-roster-wave-5/`)

Gitignored under `.conductor/`; **not** committed to git.

| Surface | Viewport | File | Bytes | Console errors | Console warnings (app / env noise) | Failed reqs | `innerWidth` / `doc.scrollWidth` / `doc.clientWidth` | `#app.scrollWidth` / `#app.clientWidth` |
| --- | --- | --- | ---: | ---: | --- | ---: | --- | --- |
| Handbook Raising | `1440×900` | `handbook-raising-desktop-1440x900.png` | 332,960 | 0 | 0 / 4* | 0 | `1440 / 1440 / 1440` | `1440 / 1440` |
| Handbook Raising | `393×852` | `handbook-raising-portrait-393x852.png` | 144,693 | 0 | 0 / 0 | 0 | `393 / 393 / 393` | `393 / 393` |
| Handbook Raising | `852×393` | `handbook-raising-landscape-852x393.png` | 123,082 | 0 | 0 / 0 | 0 | `852 / 852 / 852` | `852 / 852` |
| Gallery (`badger`) | `1440×900` | `gallery-badger-desktop-1440x900.png` | 40,195 | 0 | 0 / 0 | 0 | `1440 / 1440 / 1440` | `1440 / 1440` |
| Gallery (`badger`) | `393×852` | `gallery-badger-portrait-393x852.png` | 16,481 | 0 | 0 / 0 | 0 | `393 / 393 / 393` | `682 / 393`† |
| Gallery (`badger`) | `852×393` | `gallery-badger-landscape-852x393.png` | 16,452 | 0 | 0 / 0 | 0 | `852 / 852 / 852` | `852 / 852` |
| Gallery (`frog`) | `1440×900` | `gallery-frog-desktop-1440x900.png` | 36,718 | 0 | 0 / 0 | 0 | `1440 / 1440 / 1440` | `1440 / 1440` |
| Gallery (`frog`) | `393×852` | `gallery-frog-portrait-393x852.png` | 14,984 | 0 | 0 / 0 | 0 | `393 / 393 / 393` | `684 / 393`† |
| Gallery (`frog`) | `852×393` | `gallery-frog-landscape-852x393.png` | 15,731 | 0 | 0 / 0 | 0 | `852 / 852 / 852` | `852 / 852` |
| Gallery (`pangolin`) | `1440×900` | `gallery-pangolin-desktop-1440x900.png` | 37,155 | 0 | 0 / 0 | 0 | `1440 / 1440 / 1440` | `1440 / 1440` |
| Gallery (`pangolin`) | `393×852` | `gallery-pangolin-portrait-393x852.png` | 15,493 | 0 | 0 / 0 | 0 | `393 / 393 / 393` | `679 / 393`† |
| Gallery (`pangolin`) | `852×393` | `gallery-pangolin-landscape-852x393.png` | 15,842 | 0 | 0 / 0 | 0 | `852 / 852 / 852` | `852 / 852` |

- `*` The 4 warnings on desktop Handbook Raising are Chromium headless software-GL driver messages (`[.WebGL-...]GL Driver Message (OpenGL, Performance, GL_CLOSE_PATH_NV, High): GPU stall due to ReadPixels`), explicitly classified as environment noise by `isEnvironmentNoise()` in `scripts/smoke/smoke.ts`. Zero app errors and zero app warnings across all 12 captures.
- `†` Pre-existing, out-of-scope Gallery behavior (unchanged from Wave 1 and Wave 2): at `393px`, the dev Gallery lays 8 specimens in one horizontal row inside `#app` (`overflow-x: hidden`), so outer specimens clip while `document.documentElement.scrollWidth === document.documentElement.clientWidth === 393` (no horizontal scrollbar).

### Visual layout observations

- **Handbook Raising (`1440×900`, `393×852`, `852×393`):** Re-captured scrolled to `Flint Pangolin` (`block: "end"`) so all three Wave 5 rows — **Loam Badger** (`Breed Earth with Plant.`), **Surge Frog** (`Breed Electric with Water.`), and **Flint Pangolin** (`Breed Earth with Electric.`) — are completely readable above the footer in every viewport. Tab strip wraps cleanly at `393px` with no clipping or horizontal overflow.
- **Gallery (`badger`, `frog`, `pangolin`):** All 8 seeds (`42..49`) mounted and rendered via the async worker-backed builder in every viewport. Colors match element hues (Plant green for `badger`, Electric yellow for `frog`, Earth brown for `pangolin`). No console errors or warnings, including no `favicon.ico` 404.

## Scope proof

- **Phase 2 code/test diff (`33779ea5..HEAD`):**
  - `apps/client/src/handbook.test.ts` (added Wave 5 recipe pins, 15-row count pins, and source-level non-duplication check against `handbook/discovery.ts`)
  - `apps/client/src/gallery.test.ts` (added Wave 5 archetype reachability pins and source-level check that `gallery.ts` does not hardcode Wave 5 IDs)
- **No production client changes needed:** `handbook/discovery.ts` and `gallery.ts` already derive dynamically from `@apex/sim` and `@apex/voxel`.
- **Untouched contracts (verified via `git diff --name-only afed7ea9..HEAD -- package.json bun.lock biome.json packages/sim/src/save packages/sim/src/battle/version.ts` → empty):**
  - `SIM_VERSION` and `SAVE_VERSION` (27) untouched
  - Dependency manifests (`package.json`, `bun.lock`) and `biome.json` untouched
  - Balance gate thresholds, cap/decisive/cap-quality fences, and D-1 baseline-15 pacing debt pin untouched
  - All 63 pre-existing seed-42 artifact pairs + 5 prop digests byte-identical (verified in `bun run gate:determinism`)
- **Module-size caps:** enforced and passing inside `bun run verify`.

## Commits

- `15d6dd3c` — `test(client): pin wave-5 handbook recipes and gallery reachability` (P2.T1)
- Verification report: `conductor/tracks/20261225-roster-wave-5/verification/phase-2.md`

## Deviations

None.

## Notes

- Re-captured Handbook Raising screenshots once during P2.T2 with `Flint Pangolin` scrolled into view (`block: "end"`) so all three Wave 5 rows are visible in portrait and landscape screenshots as well as desktop.
- Verification run executed Vite (`apps/client/node_modules/vite/bin/vite.js`) and headless Chromium via the repo's local `playwright` library from a scratch script outside the repo; both browser and Vite processes exited cleanly before finishing.
- No Conductor state files (`plan.md`, `spec.md`, `metadata.json`, `tracks.md`, `conductor/index.md`, `review.md`, `pr.md`) were modified.

## Primary verification

- **Squashed checkpoint:** `f76ab683` (`33779ea5..HEAD`, 2 files changed: `apps/client/src/gallery.test.ts`, `apps/client/src/handbook.test.ts`; zero state/secret violations; zero files outside `Touches`).
- **Visual inspection:** Spot-checked `handbook-raising-desktop-1440x900.png`, `handbook-raising-portrait-393x852.png`, `handbook-raising-landscape-852x393.png`, `gallery-badger-desktop-1440x900.png`, `gallery-frog-desktop-1440x900.png`, and `gallery-pangolin-desktop-1440x900.png`. All three Wave 5 breeding rows (`Loam Badger`, `Surge Frog`, `Flint Pangolin`) are legible and unclipped at all three viewports; Gallery renders all 8 seeds per archetype using the established `wave_body.ts` contract with canonical Plant (`110°`), Electric (`50°`), and Earth (`28°`) hues. (Follow-up observation, out of scope for this track: `badger`, `frog`, and `pangolin` share the `wave_body.ts` silhouette plan with Wave 2's `sprite`, `golem`, and `wing`, so bespoke silhouettes can be tracked separately if desired.)
- **Independent full verification command:** `bun run verify && bun run build && bun run balance && bun run gate:determinism && bun run test:fuzz`
  - **Exit code:** `0`
  - **Typecheck:** `0` errors in `2,128` files across `6` projects (`576.92 ms`)
  - **Tests:** `5,995 pass`, `2 skip`, `0 fail` (`5,997 tests` across `560 files`, `75.88 s`)
  - **Lint/format:** Biome checked `1,351 files` (`918 ms`), `0` errors
  - **Build:** `@apex/client` built cleanly (`510 modules transformed`)
  - **Balance:** `24/24` ok (`loam_badger 53.8%`, `surge_frog 51.1%`, `flint_pangolin 50.3%`, `capShare 21.6%`, `decisiveShare 94.7%`, `capWinQuality 76.5%`, `medianDuration 32.79s`, `durationP05 16.36s`, `damageBand 49/49`)
  - **Determinism:** `72` creature seed-42 pairs + `5` prop digests matched
  - **Fuzz:** `160 pass`, `0 fail`, `129,099 expect()` calls (`156 files`, `19.44 s`)
- **Result:** accepted as **verified**.
