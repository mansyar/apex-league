# Phase 2 Verification — Live flow audit and blocker fixes

- **Track:** `20261227-live-pvp-production-launch` (Live PvP Production Launch)
- **Phase:** 2 — Live flow audit and blocker fixes
- **Date:** 2026-12-27
- **Branch:** `feat/20261227-live-pvp-production-launch`
- **Phase base:** `12c36a2c`
- **Head (implementation commit verified):** `ce69fcb7c43fd7b8f798ba9757cd98e0b10a5a72`
- **Result:** verified

## Commands

| Command | Exit | Result |
| --- | --- | --- |
| `bun test apps/client/src/live/panel.test.ts apps/client/src/live/invite.test.ts` | 0 | 27 pass, 0 fail, 373 expect() calls |
| `bun run verify && bun run build && bun run test:ui:smoke` | 0 | `check` 2,147 files / 6 projects clean; `bun test` 6091 pass, 2 skip, 0 fail across 566 files; `biome check` clean (0 errors, 25 pre-existing warnings); `gate:determinism` OK; client build 512 modules; UI smoke 3/3 pass (starter-ranch/desktop, spar-arena/phone-portrait, ranch-accordion/phone-portrait; a11y 3 cells, 162 pairs) |
| Live audit `bun .conductor/evidence/20261227-live-pvp-production-launch/phase-2/audit.ts desktop` | 0 | 23 flow steps OK, findings 0, 1440x900 |
| Live audit `.../audit.ts phone-portrait` | 0 | 23 flow steps OK, findings 0, 393x852 |
| Live audit `.../audit.ts phone-landscape` | 0 | 23 flow steps OK, findings 0, 852x393 |
| Live audit `.../audit.ts extras` | 0 | reduced motion, in-app reduced motion, focus trap/return, contrast checks; findings 0 |

The required verification chain was run synchronously in the foreground after the final source/test edit. The Live-enabled audit used a separate production build with `VITE_ENABLE_LIVE_PVP=true` and `VITE_API_ORIGIN=http://127.0.0.1:4599` against an in-harness mock Live server (the same 2.0 protocol shapes: `open`, `ready`, `intent`, `start`, `snapshot`, `verdict`); the assertion of zero overflow, focus, announcements and viewport fit below is from that run.

## Acceptance criteria

| Criterion | Status | Evidence |
| --- | --- | --- |
| FR-3 — audit Live end-to-end at 1440x900, 393x852, 852x393 incl. keyboard/focus, announcer, reduced motion; fix every blocker with regression tests | Pass | 23-step audit at all three viewports (chip → invite → create/join → ready → start/casting → bout → verdict → forfeit/leave → return, plus rejections and unexpected close) with findings 0; 7 blocking findings fixed (table below); logic fixes covered by new `panel.test.ts` / `invite.test.ts` tests |
| AC-3 — written audit results recorded; every blocker fixed; regression tests per logic fix; UI smoke/harness clean, 0 console errors/warnings, no horizontal overflow | Pass | Findings table + screenshots under `.conductor/evidence/20261227-live-pvp-production-launch/phase-2/`; smoke 3/3 pass; app `pageErrors` 0, failed requests 0, console errors/warnings from app 0; horizontal overflow false at all three viewports. Only console output is a headless-Chromium WebGL driver performance warning present before Live opens (see notes) |
| NFR-1 — module/CSS/harness caps; no new deps; `SAVE_VERSION` 27, `LIVE_PROTOCOL_VERSION` 2; no wire changes | Pass | `panel.ts` 10,506 B, `invite.ts` 8,324 B, `live.css` 12,815 B (all < 16 KB; tests exempt); no dependency or protocol changes; constants untouched; `verify` + `check` clean |
| NFR-3 — keyboard reachable, focus returns to chip, single polite announcer, color not sole carrier, reduced motion honored, no horizontal scroll at 393px both orientations, zero console errors/warnings | Pass | Extras audit: tab order cycles inside dialog (`codeInput → Join → Create → Back to ranch → Close`), Escape returns focus to Live PvP chip, verdict/closed/reject focus lands on a meaningful control; Live adds no live region and uses the single `aria-live="polite"` `.ui-announcer`; status/result meaning is textual; OS reduce + in-app reduced motion give `transition: none` / `animation: none`; no horizontal scroll on 393x852 or 852x393; no app console errors/warnings (headless WebGL driver warning noted) |

## Audit findings

Evidence root: `.conductor/evidence/20261227-live-pvp-production-launch/phase-2/`. Screenshots are PNG files in that directory; machine records are `audit-{desktop,phone-portrait,phone-landscape,extras}.json` from the final Live-enabled build (desktop `2026-12-26T15:05:29Z`, portrait `15:09:05Z`, landscape `15:11:16Z`, extras `15:11:47Z`).

| # | Finding | Viewport(s) | Severity | Disposition | Regression test / evidence |
| --- | --- | --- | --- | --- | --- |
| 1 | Invite dialog stayed open centered over the arena during the bout, occluding the fight (and no close/leave control if hidden blindly) | 1440x900, 393x852, 852x393 | blocker | fixed — during `fighting` the modal becomes a compact top-right `Fight live.` pill containing only Back to ranch; arena fully visible and local forfeit reachable | `panel.test.ts` “fighting keeps the leave control focused without leaving; verdict announces the result once”; `invite.test.ts` “fighting keeps a leave control, and verdict announces the result once”; `host-fight__desktop.png`, `host-fight__phone-portrait.png`, `host-fight__phone-landscape.png` |
| 2 | Verdict was announced twice: `verdict()` said the result, then `status("verdict")` announced “Bout complete.” and overwrote it in the single polite live region | all three | blocker | fixed — `status("verdict")` no longer announces; result copy is announced once | `panel.test.ts` / `invite.test.ts` “fighting keeps … verdict announces the result once” (expects exactly one `say` call with `Victory. Your creature takes the bout.`); `host-verdict__desktop.png` + `audit-*.json` announcer text |
| 3 | Focus dropped to `document.body` after creating/joining a room (focused input/button disabled), after verdict, and after room-entry rejection | all three | blocker | fixed — room locks focus Back to ranch, verdict focuses/restores focus to Back to ranch on reopen, reject focuses the code input, Escape returns focus to chip | `panel.test.ts` “fighting keeps the leave control focused…”, “reject after room unlocks invite controls…”; `invite.test.ts` “Escape while waiting… returns focus”; `room-created__desktop.png`, `audit-desktop.json` (`active` fields) |
| 4 | Escape inside a room only hid the modal through `closeModal`; it never called `leave`, so the socket/server room stayed alive in `waiting` status (`roomStillOnServer=true`, no leave/close event) | all three | blocker | fixed — modal `onClose` now runs the same `leave` path as the buttons; socket closes, room released, status idle, modal hidden, chip focused | `panel.test.ts` “Escape in a live room runs leave once instead of only hiding the modal”; `invite.test.ts` “Escape while waiting leaves the room, closes the socket and returns focus”; `audit-*.json` `host-escape-in-room` and `serverLog` |
| 5 | Unexpected socket close (waiting and mid-bout) left the invite open with `data-status="closed"`, room card still shown, and code/create/join disabled — a stuck form over a dead room | all three | blocker | fixed — `status("closed")` clears room/code, unlocks entry controls, hides result/room card, reopens if hidden and focuses code input so retry works immediately | `panel.test.ts` “unexpected close unlocks the form and clears the room card”; `invite.test.ts` “unexpected close while waiting unlocks the form and allows a retry”, “unexpected close mid-bout reopens the invite with closed copy instead of a stuck room”; `unexpected-close-waiting__*.png`, `unexpected-close-bout__*.png` |
| 6 | At 852x393 the room card was clipped under the footer and Ready / Back to ranch and verdict result/status sat below the body scroll fold (`hitSelf=false` for controls); landscape modal is 540x346 centered | 852x393 | blocker | fixed — short-height (`max-height: 480px`) compact layout (up to 680px wide, tighter spacing/type, two-column room card, smaller controls); final box 680x342 room-created, 680x380 verdict at y=7..386, all controls `inViewport=true`/`hitSelf=true` | Layout verified by Playwright re-audit; `room-created__phone-landscape.png`, `host-verdict__phone-landscape.png`, `panel-open__phone-landscape.png`, `audit-phone-landscape.json` |
| 7 | At verdict the Ready button became enabled again because `status("verdict")` overwrote `readyButton.disabled = false` after `verdict()` disabled it | all three | blocker | fixed — Ready stays disabled for `verdict` and `closed` as well as `fighting`/`connecting` | `panel.test.ts` and `invite.test.ts` verdict tests assert Ready disabled; `host-verdict__phone-landscape.png` / `audit-*.json` |
| 8 | `reset()` hid the result line but left stale result text in the hidden node after Back to ranch | all three | not-a-blocker (hygiene) | noted — cleared in `reset()` and asserted by `panel.test.ts` reset test | `panel.test.ts` “reject after room unlocks invite controls…” |
| 9 | Console shows headless Chromium WebGL driver performance warning `GL Driver Message (OpenGL, Performance, GL_CLOSE_PATH_NV, High): GPU stall due to ReadPixels` during boot/arena | all three | not-a-blocker | noted — emitted by headless GPU driver on the pre-existing 3D scene before any Live element opens; not app console output, no app warnings/errors, no page errors, no failed requests | `audit-*.json` `console` arrays (4 boot warnings per host page, repeated at console-host capture); UI smoke clean |
| 10 | Live chip sits inside the HUD “More” overflow panel (`.hud-overflow` behind `.overflow-toggle`) rather than a top-level HUD button | all three | not-a-blocker | noted — opened via More with mouse/keyboard; chip and label reachable and visible when overflow expanded; existing HUD structure unchanged | `ranch__desktop.png`, `panel-open__desktop.png` |
| 11 | Seven `[aria-live]` nodes exist on boot from the existing HUD (battle stamps, ticker, whisper, `.ui-announcer`); Live panel adds none | all three | not-a-blocker | noted — Live announcements use only the existing single polite `.ui-announcer`; other regions are pre-existing HUD content | `audit-*.json` `boot:*.liveRegionsOnBoot` / `liveRegionList`, `extras` |

## Primary verification

- **Verified by:** primary agent, after the phase subagent returned `verified`.
- **Command:** `bun run verify && bun run build && bun run test:ui:smoke`
- **Exit:** `0`
- **Summary:** typecheck passed (2,147 files / 6 projects); full suite passed (6,091 pass, 2 skip, 0 fail across 566 files); Biome 0 errors (25 pre-existing warnings); voxel determinism OK; client build succeeded (512 modules); UI smoke 3/3 pass (`starter-ranch/desktop`, `spar-arena/phone-portrait`, `ranch-accordion/phone-portrait`; a11y 3 cells / 162 pairs). `phase_guard.py` reported `ok: true`, no outside-`Touches` files, no state or secret violations, and `can_squash: true`.

## Deviations

- No production file outside `Touches` was modified. `apps/client/src/main.ts` needed no change.
- The Live flow was audited with a purpose-built untracked Playwright + mock Live server harness under `.conductor/evidence/20261227-live-pvp-production-launch/phase-2/` rather than the project UI-regression smoke harness, because the smoke harness does not enable the `VITE_ENABLE_LIVE_PVP` flag or run a Live WebSocket server. The required `bun run test:ui:smoke` was still run unchanged.
- The Live-enabled audit build used per-command env vars `VITE_ENABLE_LIVE_PVP=true` and `VITE_API_ORIGIN=http://127.0.0.1:4599`; the required `bun run build` remains the plain build.
- The implementation and tests were committed as `ce69fcb7`; this evidence file is committed in the following docs commit, so the recorded head is the verified implementation commit.

## Notes

- Audit flow covered per viewport: boot → open Live (via HUD More) → initial focus → create room → guest join → ready → host/guest start casting → fighting snapshots → verdict → Back to ranch for both players → reopen/close → guest local forfeit/leave → opponent forfeit verdict → Escape in room → unexpected close while waiting and mid-bout → opponent disconnect mid-bout → local `bad_code`, server `room_not_found`, `room_full`, `no_credentials` rejections. All 23 steps passed in all three viewports.
- No horizontal page overflow at any viewport (`docScrollWidth === innerWidth`: 1440, 393, 852); dialog box stayed inside viewport; no failed network requests; no page errors.
- At 393x852 portrait, all modal boxes fit (panel 377x498, room 377x633, verdict 377x684) and land in viewport; the compact fight pill sits top-right (x=155..381, y=12..62).
- Reduced motion: OS `prefers-reduced-motion: reduce` gives `transitionDuration: 0s`, `transitionProperty: none`, `animationName: none` and `body.is-reduced`; the in-app reduced-motion toggle also gives `transition: 0s` on `.live-modal`. Global rules in `kit-meters.css` cover Live controls; no Live-specific motion remains.
- Color-independent meaning: status and result use text copy plus `data-status`/dot styling; no meaning relies on color alone. Contrast checks were captured in `audit-extras.json` (all live text selectors at their normal opacity).
- Concurrent unrelated warnings in `biome check` (25 warnings) are pre-existing in other files; our changed files have no diagnostics after formatting/import ordering fixes.
