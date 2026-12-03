# Phase 3 evidence — Log rendering, integration proof and the full gate

- Track: `20261203-battle-log-playback`
- Branch: `feat/20261203-battle-log-playback`
- Phase base: `db149980`
- Covers: FR-5, FR-6, FR-7, NFR-1..NFR-3, AC-5, AC-6, AC-7

## What shipped

The spar log is now model-driven end to end:

- `apps/client/src/spar/log-view.ts` (new, well under the 12 KB cap) is the DOM seam. It holds the
  raw announcer stream, calls `buildLogModel(lines, model.expanded)` after every
  line, paints `model.rows`, and flips expansion through `toggleRow`. It exposes
  `atLogBottom(scrollTop, clientHeight, scrollHeight)` and
  `logRowView(row, expanded, onToggle)` so the rendering contract is unit-tested
  without a browser.
- `apps/client/src/spar.ts` keeps no log truth: `createLogView(log)` is fed by
  `onLine`, reset by `onReplayStart` and `presentSetup`, and primed with the
  bout intro. The per-beat `document.createElement("div")` + `log.append` path
  is gone.
- Count rows are real `<button class="spar-line spar-log-count">` elements with
  `aria-expanded` and text `${line} x${count}`. While expanded, the original
  lines render beneath in `.spar-log-members` as `.spar-line.spar-log-member`,
  so they stay selectable and reachable. Collapsing removes them.
- The cap row is a plain `.spar-line.spar-log-earlier` div (`N earlier lines`),
  never a control.
- Expansion lives in `model.expanded`; DOM classes and `dataset` are not the
  source of truth. A repeat arriving after expansion rebuilds the model with the
  carried `expanded` map, so the row stays open and `xN` becomes true.
- Autoscroll is gated: `atLogBottom` returns true only within 2 px of the
  bottom, and `paint` restores `scrollTop` only when the reader was already
  there. Expanding a row mid-log does not yank the view.
- When the row ids are unchanged (a repeat extending the tail), only the last
  node is replaced; a full `replaceChildren` happens only when the id list
  changes (new run, trim, expansion toggle/initial paint).
- `apps/client/src/spar.css` adds `.spar-log-entry`, `.spar-log-count`
  (button reset, hover, inside-the-line `:focus-visible` ring),
  `.spar-log-members` (indented member column) and the dimmed
  `.spar-log-member` / `.spar-log-earlier`. No inline JS styles.

## RED (real output)

First run, before `spar/log-view.ts` was split out (types + module cap):

```text
$ bun test --check --timeout 120000 apps/client/src/spar/panel.test.ts apps/client/src/spar/log-model.test.ts apps/client/src/module-size.test.ts
<error panel.test.ts> TS2339: Property 'type' does not exist on type 'Element'.
<error panel.test.ts> TS2339: Property 'map' does not exist on type 'HTMLCollection'.
<error panel.test.ts> TS2740: Type 'Element' is missing ... from type 'FakeElement'.
Received: "1 client module(s) exceed the 12288 B cap. ... spar.ts — 15156 B (2868 B over ...)"
 59 pass
 1 fail
Exit code: 1
```

The cap failure is the reason `spar/log-view.ts` exists: `spar.ts` was already
at the 12 KB ceiling, so the renderer could not stay in it.

## GREEN (final scoped run)

```text
$ bun test --check --timeout 120000 apps/client/src/spar/panel.test.ts apps/client/src/spar/log-model.test.ts apps/client/src/module-size.test.ts
 60 pass
 0 fail
 236 expect() calls
Ran 60 tests across 3 files.
Exit code: 0
```

## Requirement → proof

| ID | Proved by |
| --- | --- |
| FR-5 | `panel.test.ts` › "a repeat is one button row labelled xN with aria-expanded"; "expanding paints the original member lines and collapsing removes them"; "a repeat arriving after expansion keeps the row open and its count true" |
| FR-5 (wiring) | `panel.test.ts` › "the stream is fed through buildLogModel and painted from rows" (source seam: `buildLogModel(lines, model.expanded)`, `...rows.map(`, `toggleRow(model, id)`, no `log.append(`) |
| FR-6 | Model tests already pin the hold-line drop and surrounding survival (`log-model.test.ts`); the view test proves `buildLogModel` output is what gets painted |
| FR-7 | `panel.test.ts` › "the earlier row is a plain row, not a control" (`LOG_CAP + 2` → `2 earlier lines`, no click listener) |
| NFR-1 / NFR-2 | `panel.test.ts` › "the stylesheet styles the rows instead of inline JS styles" (button cursor + focus ring); count rows are native buttons, Tab-reachable. Real layout/hit-testing is AC-9 (primary) |
| NFR-4 | module-size suite green with the new `spar/log-view.ts`; no imports added to `log-model.ts` |
| AC-5 | Same as FR-5 tests (`x3` row, three originals on expand) |
| AC-6 | `log-model.test.ts` noise suite + model-driven paint seam |
| AC-7 | Earlier-row test above; cap stays exactly `LOG_CAP` newest rows |

`log-model.test.ts` was not modified (no model gap found).

## Browser matrix — not run by this phase

No browser was driven from this shell; the matrix below is left to the primary
and no item is claimed. Run against **one** dev server (`bun run dev`) at
`http://localhost:5173`, at each viewport:

1. `1440×900`, `393×852`, `852×393`.
2. Start a live spar, press `Pause`, watch the log line count stop for ~1 s,
   then `Resume` and confirm it continues.
3. Pause/resume a live cup bout (seeded day-7 cup: the primary's
   `.conductor/evidence/20261127-arena-readability-pass/r1-seed.js`).
4. Finish a spar and a cup bout, press `Replay` on both shells, confirm the log
   starts empty and the bout runs to a second verdict.
5. In the spar log, wait for a repeated beat, expand its `xN` button, confirm
   the originals appear beneath and collapse removes them; repeat once while
   new lines are still arriving.
6. Confirm `document.documentElement.scrollWidth === window.innerWidth` and a
   console with no application errors at each size.

## Gate (final)

```text
$ bun run verify && bun run build
...
 4953 pass
 1 skip
 0 fail
 686550 expect() calls
Ran 4954 tests across 455 files. [185.87s]
Checked 1092 files in 1348ms. No fixes applied.
Found 7 warnings.            # pre-existing: battleUI.test.ts unused var, workflow.test.ts template strings
determinism gate OK: ... (all species/stages + 5 props byte-identical)
@apex/client build: ✓ 448 modules transformed.
@apex/client build: dist/assets/index-C10ADoW2.js 1,122.31 kB │ gzip: 312.06 kB
@apex/client build: ✓ built in 1.34s
verify-exit=0, build-exit=0
```

## No out-of-scope change

- `packages/**`: untouched.
- Save format / schema / migrations: untouched.
- Dependencies and lockfile: untouched.
- `plan.md`, `spec.md`, `metadata.json`, `tracks.md`, `review.md`: untouched.

Deviations: one new module, `apps/client/src/spar/log-view.ts`, outside the
brief's file list. It was required because `apps/client/src/spar.ts` is pinned
at the 12 KB client cap (`module-size.test.ts`); the renderer is the smallest
seam that keeps both modules under it. `apps/client/src/spar/panel.test.ts`
imports that module for the DOM-level row proofs.

## Tech-stack entry text

```text
- 2026-12-03 — Battle log playback (track `20261203-battle-log-playback`):
  one shared pause presenter (`battlePause.ts`, re-exported by `battleUI.ts`)
  drives both battle chromes off the single `BattleSession`; its label and
  `aria-pressed` flip together, the verdict disables it, and a reduced-motion
  instant dump hides it. Every finished bout, spar or cup, offers `Replay`,
  which restarts the run (and its log) in a running, pausable state. The spar
  log renders `spar/log-model.ts`'s pure rows through `spar/log-view.ts`:
  consecutive identical lines collapse into an `xN` `<button aria-expanded>`
  whose expanded members stay in the DOM, hold-only lines (`hesitates.`) are
  dropped, and the list is capped at 120 rows with one `N earlier lines`
  stand-in; autoscroll follows only a reader already at the bottom. Client-only
  presentation; no sim, save-schema, determinism, dependency or generated-file
  change.
```

## Left for the primary

- Add the tech-stack entry above (the `edit` tool was denied on
  `conductor/tech-stack.md` this phase; see the report blockers).
- Run the browser matrix and record the stills.
