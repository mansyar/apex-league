# Pull request

- **PR:** https://github.com/mansyar/apex-league/pull/108
- **Title:** feat(battle): pause, replay and a summarised battle log
- **Base:** `main` @ `67eec3c2`
- **Head:** `feat/20261203-battle-log-playback`

## What shipped

- One pause presenter driving `Pause`/`Resume` on the spar and cup chromes, bound
  to each shell's `BattleSession`, holding the scene and staging as well as the
  playback; verdict disables it, an instant dump hides it, teardown resumes.
- `Replay` on every finished bout on both shells, including a reduced-motion
  instant dump and an eliminated cup final.
- The spar log rendered from `buildLogModel`: consecutive identical beats become
  an `xN` `<button aria-expanded>` that expands to its originals, both no-op hold
  spellings are dropped, and the list caps at 120 with an `N earlier lines`
  stand-in. Autoscroll follows only a reader already at the bottom.

## Review

Three rounds under the strict policy: BLOCK → PASS WITH FINDINGS → PASS WITH
FINDINGS (four Lows, all closed). The High the reviewers caught — a
reduced-motion cup bout could not be replayed because the chrome was armed after
the synchronous finish — is fixed and re-proven in the browser. One Low override
is recorded as debt: `.spar-log-count` stays under the phone 44 px floor because
a transcript row at that height would show four lines of a 180 px scroller.

## Verification at the head

`bun run verify` → 4968 pass / 1 skip / 0 fail, 686,604 expect(), 4,969 tests
across 455 files; Biome 1,092 clean; determinism OK. `bun run build` → exit 0.
