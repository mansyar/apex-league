# Phase 1 Verification — Espresso Foundation, Fonts and Shared Primitives

- **Track:** `20261220-espresso-trailkeeper-ui` — Implement the Espresso Trailkeeper UI overhaul across all screens
- **Phase:** 1 — Espresso Foundation, Fonts and Shared Primitives
- **Date:** 2026-12-20
- **Branch:** `t3/espresso-trailkeeper-ui`
- **Base commit:** `626f5ea9747c493a857cc12cc9bc71fc71f6779e`
- **Head commit(s):** `a99fa863` (foundation/fonts/primitives), `8a605c0c` (boot/failure plates)
- **Result:** verified

## Scope

- **Covers:** FR-1, FR-5, FR-8; NFR-2, NFR-3, NFR-6; AC-1, AC-12.
- **Touches used:** `apps/client/src/ui/**`, `apps/client/src/base.css`,
  `apps/client/src/failure-plate.ts`, `apps/client/index.html`,
  `apps/client/src/assets/fonts/**`.
- **New files:** `apps/client/src/ui/fonts.css`,
  `apps/client/src/ui/tokens.css`, `apps/client/src/ui/kit-tokens.test.ts`,
  `apps/client/src/assets/fonts/gloock.woff2`,
  `apps/client/src/assets/fonts/karla.woff2`.

## Commands

| Layer | Command | Exit | Summary |
|---|---|---|---|
| Setup | `bun install --frozen-lockfile` | 0 | Installed workspace deps (root + client links); lockfile unchanged. |
| Static (types) | `bun run check` | 0 | `No type errors in 1,898 files across 6 projects`. |
| Static (lint, touched scope) | `bunx biome check apps/client/src/ui/kit.css apps/client/src/ui/tokens.css apps/client/src/ui/fonts.css apps/client/src/ui/kit-tokens.test.ts apps/client/src/base.css apps/client/src/failure-plate.ts apps/client/index.html` | 0 | Checked 7 touched files, no diagnostics. Repo-wide `bun run lint` has pre-existing diagnostics in untouched files. |
| Unit (targeted) | `bun test apps/client/src/ui/kit-tokens.test.ts apps/client/src/spar/panel.test.ts apps/client/src/ui/announcer.test.ts apps/client/src/ui/kit.test.ts apps/client/src/hud/shell.test.ts apps/client/src/element.test.ts` | 0 | 109 pass, 0 fail. Contract tests for `.kit-chip-state`, `.ui-announcer`, shell/ranch bridge and element identity pass. |
| Unit (fast suite) | `bun run test:fast` | 0 | 5109 pass, 2 skip, 0 fail; 645,617 expect() calls; 345 files; 7.22 s. Includes `module-size.test.ts` (all non-test client `.ts`/`.tsx`/`.mts` ≤ 12 KB). |
| Build | `bun run build` | 0 | Vite 8.3.4 built `@apex/client`: 469 modules; emitted `dist/index.html`, `dist/assets/karla-C1qp5MLU.woff2` (24.32 kB), `dist/assets/gloock-3dTk9V3B.woff2` (26.35 kB), CSS/JS bundles. |
| **Phase verification** | `bun run test:fast && bun run build` | 0 | Runs both commands above in sequence; final run passed after all edits. |
| Visual (smoke harness) | `bun run test:ui:smoke` | 0 | Built client then ran 3 Playwright cells: `starter-ranch/desktop`, `spar-arena/phone-portrait`, `ranch-accordion/phone-portrait` — 3/3 pass, 138 contrast pairs, report at `.conductor/evidence/20261130-responsive-ui-regression/report.json`. |
| Visual (screenshots) | `bunx playwright screenshot --browser chromium` (desktop 1440×900 and phone 393×852; boot/failure fixtures and live `http://localhost:5173/mock.html` with `--full-page --wait-for-timeout=800`) | 0 | Captured boot, failure and primitive gallery at desktop and phone widths; reviewed outputs listed below. |

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
|---|---|---|---|
| AC-1 | Espresso tokens drive computed styles; Gloock/Karla bundled locally with `font-display: swap` and fallbacks; shared primitives use Espresso; mockup inset hairline frame and edge vignette absent. | `apps/client/src/ui/tokens.css` defines the spec palette (`#18110c`, `#0c0806`, `#2b1f15`, `#f5ecdf`, `#cdc0ae`, `#a59786`, `#ecc488`, `#ffdfa6`, `#a9b58e`, `#e88a64`); `ui/fonts.css` declares local woff2 `@font-face` with `swap`; `ui/kit.css` restyles every kit primitive; `ui/kit-tokens.test.ts` pins token values, font files/preloads/no remote URLs, and absence of frame/vignette; screenshots `boot-desktop.png`, `boot-phone.png`, `failure-desktop.png`, `failure-phone.png`, `primitives-desktop.png`, `primitives-phone.png`. | verified (Phase 1 surfaces and shared primitives) |
| AC-12 | Verification passes with no changes to sim rules, save schema, server/API, or Three.js scene/atmosphere. | Touched files are limited to client UI (`apps/client/src/ui/**`, `base.css`, `failure-plate.ts`, `index.html`, fonts); `bun run test:fast && bun run build` exit 0; `bun run check` exit 0; `test:ui:smoke` 3/3 pass. | verified for Phase 1 scope (full-track `bun run verify` gate re-run at acceptance) |
| FR-1 | Espresso token layer, typography and shared primitives are in place. | `ui/tokens.css`, `ui/fonts.css`, `ui/kit.css`, `ui/kit-tokens.test.ts`, visual primitive evidence. | verified |
| FR-5 | Settings/cloud/boards/recovery/import/reset/boot/failure plates restyled in Espresso. | Boot and WebGL failure plates / no-script plate restyled in `index.html`, `base.css`, `failure-plate.ts`; remaining screens are scheduled in later phases. | partial — Phase 1 scope (boot/failure) verified; other FR-5 surfaces remain in their own phases |
| FR-8 | Element hues/glyphs stay single-sourced in `ui/element.ts`; superseded broadcast CSS removed after migration. | `element.ts` unchanged; `ui/kit-tokens.test.ts` checks `ELEMENT_HUES`/`crestGlyph` contract and that kit primitives consume element identity rather than duplicating hues; legacy CSS removal is a Phase 6 item (map below). | partial — identity contract verified; legacy CSS cleanup tracked for Phase 6 |
| NFR-2 | No new runtime dependency; fonts local woff2 with no network fetch; fallback stacks render. | No dependency/package.json/lockfile change; woff2 bundled under `apps/client/src/assets/fonts/` and emitted by Vite build; `index.html` preloads local woff2; fallback stacks in `--font-display` / `--font-body`; `kit-tokens.test.ts` asserts no remote font URLs and `font-display: swap`. | verified |
| NFR-3 | Every typed non-test client module ≤ 12 KB. | `module-size.test.ts` passed in `bun run test:fast`; new test file is excluded as `*.test.ts`; no non-test TS module added/changed. | verified |
| NFR-6 | Tokens, fonts, spacing and element colors single source; no per-surface duplicate theme hexes; no mockup-only controls in production. | All Espresso palette and bridge aliases live in `ui/tokens.css`; `kit-tokens.test.ts` scans client CSS for duplicate theme hexes; no new controls added to production markup. | verified |

## Evidence Paths

Screenshots and fixtures (gitignored artifacts):

- `.conductor/evidence/20261220-espresso-trailkeeper-ui/boot-desktop.png`
- `.conductor/evidence/20261220-espresso-trailkeeper-ui/boot-phone.png`
- `.conductor/evidence/20261220-espresso-trailkeeper-ui/failure-desktop.png`
- `.conductor/evidence/20261220-espresso-trailkeeper-ui/failure-phone.png`
- `.conductor/evidence/20261220-espresso-trailkeeper-ui/primitives-desktop.png`
- `.conductor/evidence/20261220-espresso-trailkeeper-ui/primitives-phone.png`
- `.conductor/evidence/20261220-espresso-trailkeeper-ui/boot-preview.html` (mirror of production boot/noscript markup + inline CSS for screenshot capture)
- `.conductor/evidence/20261220-espresso-trailkeeper-ui/failure-preview.html` (mirror of `showFailurePlate` DOM + `base.css` / `kit.css` for screenshot capture)
- `.conductor/evidence/20261220-espresso-trailkeeper-ui/browser-probe-desktop.png`
- `.conductor/evidence/20261220-espresso-trailkeeper-ui/browser-probe-edge.png`
- `.conductor/evidence/20261130-responsive-ui-regression/report.json` (smoke harness a11y/contrast report)

Code evidence:

- `apps/client/src/ui/tokens.css` — single-source Espresso palette, semantic aliases, typography/radius/spacing/shadow tokens, legacy bridge aliases.
- `apps/client/src/ui/fonts.css` — local `@font-face` for Gloock (400) and Karla (500–800), `font-display: swap`.
- `apps/client/src/ui/kit.css` — restyled shared primitive selectors, focus-visible and scrollbar rules, responsive/phone tiers.
- `apps/client/src/ui/kit-tokens.test.ts` — contract tests for palette, fonts, bridge aliases, primitives, no frame/vignette, element hue identity.
- `apps/client/src/base.css`, `apps/client/src/failure-plate.ts`, `apps/client/index.html` — boot/no-script/failure plates, theme-color, favicon, font preload, Espresso document root.

## Legacy-to-Espresso Selector/Class Map (P1.T4.2, for Phase 6 cleanup)

### A. Legacy CSS custom properties → Espresso bridge aliases

All legacy names are now declared once in `apps/client/src/ui/tokens.css` and
map onto Espresso tokens. Phase 6 removes each alias after its consumers are
migrated (grep should show zero usage outside `tokens.css`).

| Legacy token | Espresso mapping | Primary unmigrated consumers |
|---|---|---|
| `--ink` | `--espresso-ivory` (`#f5ecdf`) | `ranch.css`, `spar.css`, `cup.css`, `board/*`, `cloud/*`, `nursery.css`, `graduation.css`, `starter.css`, `mock.css` |
| `--ink-dim` | `--espresso-mist` (`#cdc0ae`) | same surface set |
| `--accent` | `--espresso-gold` (`#ecc488`) | `hud/shell` (`ranch.css` `.command-dock .kit-cta`), `spar.css`, `nursery.css`, `mock.css`, `base.css` focus |
| `--accent-ink` | `--espresso-on-accent` → `--espresso-deep` (`#0c0806`) | `ranch.css`, `spar.css`, `nursery.css`, `mock.css` |
| `--gold` | `--espresso-gold` | `ranch.css` score ladder, `nursery.css` |
| `--silver` | `--espresso-mist` | `ranch.css` score ladder |
| `--legend` | `--espresso-gold-bright` | `ranch.css` `.score-ladder--legend` |
| `--danger` / `--kit-danger` | `--espresso-ember` (`#e88a64`) | danger/error copy across unmigrated surfaces |
| `--kit-panel-bg` | `--espresso-panel` (surface 72% mix) | `ranch.css`, `cup.css`, `spar.css`, `mock.css`, `cloud/*`, `board/*`, `live/*` |
| `--kit-panel-bg-solid` | `--espresso-deep` (`#0c0806`) | surface panels needing opaque backing |
| `--kit-keyline` | `--espresso-line-soft` (gold 17%) | `ranch.css`, `spar.css`, `mock.css`, `starter.css`, `graduation.css` |
| `--kit-keyline-warm` | `--espresso-gold` | `spar.css`, `nursery.css`, `starter.css` |
| `--kit-blur` | `blur(14px) saturate(1.1)` | overlay/glass panel rules |
| `--kit-settle` | `--espresso-ease` (`cubic-bezier(0.2, 0.8, 0.2, 1)`) | `ranch.css`, `spar.css`, `starter.css`, `mock.css` transitions/animations |
| `--bar-hunger` | `--espresso-gold` | condition/status bars |
| `--bar-energy` | `--espresso-moss` (`#a9b58e`) | condition/status bars |
| `--bar-health` | `color-mix(moss 55%, ivory)` | condition/status bars |
| `--bar-mood` | `--espresso-ember` | condition/status bars |
| `--bar-bond` | `color-mix(ember 45%, mist)` | condition/status bars |
| `--el-fire` / `--el-water` / `--el-plant` / `--el-electric` / `--el-earth` / `--el-wind` | legacy full-color element border palette (`#ff6b4a`, `#4aa8ff`, `#66cc66`, `#ffd166`, `#b07a4a`, `#7adcc4`) — identity hues/glyphs remain single-sourced in `ui/element.ts` | `.el-border-*`, `spar.css` `--el-border-color` fallbacks |

Kept in `tokens.css` as current (non-legacy) shared tokens: `--kit-step-*`,
`--kit-safe-*`, `--z-*`, `--espresso-*`, `--font-*`, `--radius-*`, `--space-*`,
`--shadow-*`, `--surface*`, `--line*`, `--panel*`, `--scrim`, `--text-muted`.

### B. Shared component selectors/classes restyled in place (Phase 1)

These stay valid for every surface; Phase 6 removes surface-local overrides that
duplicate or bypass them.

| Legacy/shared selector/class | Phase 1 Espresso treatment | Phase 6 action |
|---|---|---|
| `.kit-plate`, `.kit-plate.is-chamfer-left/right`, `.kit-surface`, `.kit-line`, `.kit-hex`, `.kit-notice` | Restyled with Espresso surfaces/lines/shadows; no hairline inset frame/vignette | Keep shared primitive; drop duplicate surface rules |
| `.kit-panel`, `.kit-panel-title`, `.kit-field`, `.kit-field-label`, `.kit-input`, `.kit-slider`, `.kit-icon-button` | New Espresso shared primitives added in `kit.css` | Migrate surfaces to these; remove bespoke controls |
| `.kit-tab`, `.kit-tab.is-outline`, `.kit-tab.is-stage` | Espresso pill/gold active treatment with solid `background-color` fallback under gradient | Keep `.kit-tab`; remove surface overrides like `ranch.css .creature-chips .kit-tab` where superseded |
| `.kit-chip`, `.kit-chip.is-accent`, `.kit-chip.is-dim`, `.kit-chip-state` | Espresso chip sizing/colors; `.kit-chip-state` contract (`9px`, `overflow-wrap: anywhere`) preserved | Keep; remove dedicated state-color overrides |
| `.kit-button`, `.kit-button-tag`, `.kit-button-name`, `.kit-button-cost`, `.kit-button-danger`, `.is-focus`, `.is-disabled`, `[data-reason]` tooltip | Espresso button geometry/focus/tooltip treatment; solid gold fallback for accent variants | Keep; remove surface button hacks |
| `.kit-cta` | Espresso gold action pill with solid fallback; `ranch.css .command-dock .kit-cta` contract still satisfied through `--accent` | Keep; Phase 6 remove legacy dock overrides after shell migration |
| `.kit-crest`, `.kit-crest.is-dual`, `.kit-crest-secondary` | Espresso plate ring/crest treatment; element identity from `ui/element.ts` | Keep; remove duplicated crest colors |
| `.kit-modal.is-hidden`, `.kit-modal-box`, `.kit-modal-title`, `.kit-modal-text`, `.kit-modal-actions` | Espresso modal shell/scrim/radius/shadow; existing overlay hooks preserved | Keep; migrate surface-specific modals to shell |
| `.kit-ticker`, `.kit-ticker-item`, `.kit-stamp`, `.kit-sr-only` | Espresso ticker/stamp styling | Keep |
| `.detail-growth*`, `.detail-path*`, `.kit-move-name`, `.kit-move-stat` | Espresso detail readable tokens | Keep; move surface-specific overrides in Phase 6 |
| `.el-border-*`, `.ap-pip*`, `.condition-row/label/track/fill/value` | Espresso line/bar tokens; status fills mapped via `--bar-*` | Keep shared classes; migrate component CSS to tokens |
| Scrollbar rules + global `:focus-visible` | Espresso gold focus outline/offset and thin gold scrollbar | Keep globally; remove per-surface focus overrides |
| `.failure-plate`, `.failure-plate-card`, `.failure-eyebrow`, `.failure-cause`, `.boot-title`, `.boot-sub` | Espresso boot/failure plates (`base.css`, `index.html`, `failure-plate.ts`) | Keep; contract `.ui-announcer` untouched |

### C. Legacy surface files consuming bridge aliases (Phase 6 migration queue)

| File | Selector families / legacy usage to migrate | Phase 6 cleanup |
|---|---|---|
| `apps/client/src/ranch.css` | `.ranch-*`, `.score-ladder*`, `.creature-chips`, `.command-dock`, `.dock-row`, `.detail-*`, `--ink`, `--accent`, `--gold`, `--silver`, `--legend`, `--kit-panel-bg`, `--kit-keyline*` | Replace legacy tokens with Espresso semantic tokens/primitives; drop `.kit-cta`/`.kit-button` local background overrides once dock is migrated |
| `apps/client/src/hud/*` (`shell.ts`, `dock.ts`, `ranch.css`) | `.command-dock`, `.dock-row`, `.hud-lineage`, `.creature-head`; assertions pin current legacy `background` values in `ranch.css` | Update tests and move to Espresso dock primitive; remove pinned legacy hex/rgba overrides |
| `apps/client/src/board/*` (`board.css`, `panel.ts`) | board panels/modals/chips; uses `kit-chip`, `kit-tab` | Adopt `.kit-panel` / `.kit-tab` without local overrides |
| `apps/client/src/cloud/*` (`cloud.css`, `panel.ts`) | cloud settings panels; `--kit-panel-bg`, legacy ink/accent | Migrate to Espresso panel/field/button primitives |
| `apps/client/src/cup.css`, `apps/client/src/spar.css`, `apps/client/src/battle-hud.css`, `apps/client/src/nursery.css`, `apps/client/src/graduation.css`, `apps/client/src/starter.css`, `apps/client/src/live/*`, `apps/client/src/mock.css` | legacy `#14100c`/`#1a1f2e` hardcoded backgrounds (e.g. `battle-hud.css`, `cup.css`, `mock.css`), `--ink*`, `--accent*`, `--kit-*`, `.spar-*`, `.cup-*`, `.nursery-*`, `.graduation-*`, `.starter-*` | Replace hardcoded hexes with `var(--espresso-*)`/semantic tokens; drop bridge alias usage; delete superseded broadcast-kit styles once all screens are Espresso |

Cleanup exit criterion for Phase 6: grep for the legacy token block and each
file above has no `var(--ink|--ink-dim|--accent|--accent-ink|--kit-panel-bg|
--kit-keyline*|--silver|--legend|--gear|--bar-*)` consumers outside
`ui/tokens.css`; then delete the bridge alias block from `tokens.css`.

## Deviations

None. No files outside the phase `Touches` were edited. The two new shared
stylesheets and the new contract test live under `apps/client/src/ui/**`, and
the copied fonts live under `apps/client/src/assets/fonts/**`.

## Notes

- `playwright-cli` is not installed in the repo; visual capture used the
  installed `playwright` package via `bunx playwright screenshot --browser
  chromium` and the repo's own Playwright smoke harness
  (`bun run test:ui:smoke`). Desktop capture at 1440×900 and phone capture at
  393×852 (Chromium). WebKit download was unavailable in the environment, so
  phone screenshots were taken in Chromium at phone viewport instead of
  `--device="iPhone 15"` (which defaults to WebKit).
- Boot and failure plate screenshots were captured from static fixtures that
  mirror the production markup and load the real `tokens.css`, `fonts.css` and
  `base.css` / `kit.css`. Triggering a real WebGL boot failure would require
  changes outside Phase 1 Touches; `test:ui:smoke` exercised the live booted
  app at desktop and phone widths and passed all contrast checks.
- Primitive gallery screenshots were taken from the dev-only
  `http://localhost:5173/mock.html` "Kit primitives" showcase while `bun run
  dev` was running; the dev server was stopped after capture. The surrounding
  mock-page chrome remains legacy broadcast styling by design (`mock.css` is
  not in Phase 1 Touches / mock gallery is dev-only).
- In the process, `failure-plate-card` width was adjusted to
  `width: 100%; max-width: 420px; box-sizing: border-box` so the phone failure
  card no longer clips at 393 px; boot/failure backgrounds use flat
  `var(--espresso-deep)` so no vignette ships.
- Repo-wide `bun run lint` still reports pre-existing diagnostics in untouched
  files (legacy mockup docs and an unrelated `battleUI.test.ts` unused symbol);
  all Phase 1 touched files pass `bunx biome check`.
- The 37 CRLF phantom-dirt archived conductor files were not touched.
- Evidence file left uncommitted for the primary state commit.

## Primary verification

- **Date:** 2026-12-20
- **Commit verified:** `8a605c0cb3f6ac8e030da34b9624b50ca9c16d88` (range `a99fa863..8a605c0c`)
- **Command:** `bun run test:fast && bun run build`
- **Exit code:** 0
- **Result:** pass — `bun run test:fast`: 5109 pass, 2 skip, 0 fail (345 files, 7.40 s); `bun run build`: Vite 8.3.4 built `@apex/client`, 469 modules, emitted bundled `karla-C1qp5MLU.woff2` (24.32 kB) and `gloock-3dTk9V3B.woff2` (26.35 kB), exit 0.
- **Guard:** files changed all within Phase 1 `Touches`; no `conductor/**` state violations, no secret violations, no state/secret violations; working tree clean apart from this evidence file.
- **Visual check:** reviewed `boot-desktop.png` (Gloock title, Espresso deep plate, no frame/vignette), `failure-phone.png` (Espresso failure card, Reload chip fully inside 393 px viewport), and `primitives-desktop.png`; evidence accepted for Phase 1 surfaces.
- **Squash:** `a99fa863` + `8a605c0c` squashed at acceptance (no foreign commits in range).
