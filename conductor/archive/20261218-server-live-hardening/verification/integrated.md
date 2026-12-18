# Integrated verification — 20261218-server-live-hardening

Ran after Phase 4 (`c51dc117`), before review, on branch
`t3/implement-server-live-hardening` (Windows host).

- `bun run verify` (check + full `bun test --parallel` + `biome check` +
  `gate:determinism`): **pass** — no type errors (1,833 files); 5,185 pass,
  2 skip, 0 fail across 473 files; lint reports only the 15 pre-existing
  warnings in untouched files (`battleUI.test.ts`,
  `scripts/deploy/workflow.test.ts`); determinism gate regenerated every
  seeded species/prop byte-identical.
- `bun run build`: **pass** — `@apex/client` production build (449 modules),
  exit 0.

Per-phase evidence: `phase-1.md` … `phase-4.md` in this directory. The two
skips are the win32-gated real-boot SIGTERM test (Phase 3) and one
pre-existing skip; the signal path is unit-tested everywhere and the boot
test will run on non-win32 CI.

Post-review-fix re-verification (after `e47f10e3`, review round 1 fixes):
targeted suites 134 pass / 1 skip / 0 fail; `bun run test:fast` 4,840 pass /
2 skip / 0 fail; `bun run check` clean; `bun run lint` exit 0. Delta
re-review round 2: PASS (see `review.md`).
