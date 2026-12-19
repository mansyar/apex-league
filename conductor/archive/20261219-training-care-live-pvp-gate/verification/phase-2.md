# Phase 2 Verification — Client training/form presentation and explicit Live opt-in flag

Track: `20261219-training-care-live-pvp-gate`
Branch: `fix/20261219-training-care-live-pvp-gate`
Phase base: `6af0e722e6276f88b2c286d6020d8529d5580152` (phase-start marking)
Phase commit: `8d5c943dd52abdb7ddf807dfcb7d9b9c431dc0b4` (squashed from subagent commits 1f5ee42e, 47da3a83)
Covers: FR-1, FR-2, FR-5, FR-6, FR-7, NFR-4, NFR-5, AC-1, AC-2, AC-3, AC-6

## Changes

- `apps/client/src/live/flag.ts` (new) — `parseLivePvpFlag`: true only for trimmed, case-insensitive `1` / `true` / `yes`; `livePvpEnabled`: requires non-empty trimmed `VITE_API_ORIGIN` **and** the truthy flag.
- `apps/client/src/live/invite.ts` — `createLiveInvite` returns `null` before any panel/transport/socket work unless `livePvpEnabled(origin, livePvpFlag)`; new required `livePvpFlag` dep.
- `apps/client/src/main.ts` — passes `import.meta.env.VITE_ENABLE_LIVE_PVP ?? null` through.
- `apps/client/src/live/flag.test.ts` (new) + `invite.test.ts` — truthy/falsy/garbage/empty/undefined matrix, full gating matrix (missing origin, missing flag, both present), and inertness proof: disabled builds perform 0 `document.createElement`, 0 `WebSocket` constructions, 0 timers, 0 `app.append` calls.
- `scripts/dev/config.test.ts` — explicit `VITE_ENABLE_LIVE_PVP` passes through `clientEnv` unchanged; key absent when unset.
- Client copy/test alignment to Phase 1 sim catalog (Ring Craft DEF primary / HP trickle; Sharp `ATK +2`), with tradeoff/delta assertions derived from sim data: `detail/training-tab.test.ts`, `hud/copy.test.ts`, `hud/programs.test.ts`, `creature-detail.test.ts` (primary-added Touches file; stale `ATK +1` assertion).
- `hud/dock.test.ts` and `module-size.test.ts` needed no edits and pass as-is (12 KB cap holds: `main.ts` 12,013 bytes under the guard's limit).

## Primary verification

Run independently by the primary agent:

- `bun test apps/client/src/live apps/client/src/detail/training-tab.test.ts apps/client/src/hud/copy.test.ts apps/client/src/hud/programs.test.ts apps/client/src/hud/dock.test.ts scripts/dev/config.test.ts apps/client/src/module-size.test.ts apps/client/src/creature-detail.test.ts --timeout 120000` → **230 pass / 0 fail** (12 files, 773 expect() calls).
- `bun run test:fast` → **4937 pass / 2 skip / 0 fail** (328 files). The 11 Phase 2-owned failures recorded in Phase 1 evidence are now green.
- `bun run check` → pass, no type errors (1,855 files, 6 projects).
- `bun run lint` → pass (1,148 files, 15 pre-existing warnings in untouched files, no fixes).
- `bun run build` → exit 0.
- Diff scope vs phase base: exactly 10 Phase 2 Touches files (412 insertions, 25 deletions; `dock.test.ts`/`module-size.test.ts` untouched). No `conductor/**` (except this evidence), no `.env*`, no sim/server files; server `/live` handling untouched.

## Verdict

Phase 2 verified. Live PvP is hidden in production builds unless both `VITE_API_ORIGIN` and explicit `VITE_ENABLE_LIVE_PVP=1`-equivalent are configured; disabled builds are fully inert.
