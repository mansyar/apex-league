/**
 * The ranch spar (spec FR11): a free two-click exhibition with no stakes.
 * The panel pre-rolls the rival from the battle seed, a tactic click starts
 * the fight, and the bout resolves through the continuous engine — its
 * dense stream drives the arena and the announcer log rides its events —
 * with a fast-forward. Nothing here touches GameState, AP, conditions, or
 * the save — the result lives only in this panel.
 *
 * spar_modules split: the panel, its setup rows and the casting live in
 * ./spar/*; this file keeps the session wiring, the fight/start path, the
 * open/close handling and the app's surface (createSpar, Spar,
 * SparHandlers), which is re-exported unchanged.
 */

import {
  type Creature,
  type DoctrineId,
  makeExhibition,
  type RuleId,
  type SparSetup,
  tacticForDoctrine,
} from "@apex/sim"
import { createBattleSession, sparStampTitle } from "./battle-session"
import { createBattleHud } from "./battleHud"
import { createPausePresenter, renderSpeedButton } from "./battleUI"
import { castingFor, fightNowFor } from "./spar/casting"
import { ghostBoutIntro, SPAR_SETUP_INTRO } from "./spar/copy"
import {
  type GhostContender,
  ghostSparSetup,
  readGhostContender,
} from "./spar/ghost"
import { kitHintMessage } from "./spar/loadout-vm"
import { logToggleLabel } from "./spar/log"
import { createLogView } from "./spar/log-view"
import { buildSparPanel } from "./spar/panel"
import { resolveSpar } from "./spar/resolve"
import { markArmedTactic, refreshPrep, renderRival } from "./spar/setup"
import type { Spar, SparHandlers } from "./spar/types"
import { closeModal, isModalOpen, modalBackground, openModal } from "./ui/modal"

export type { Spar, SparHandlers } from "./spar/types"

export function createSpar(
  root: HTMLElement,
  handlers: SparHandlers = {},
): Spar {
  // The setup selection lives here so the one launch entry can read it.
  // Press is pre-armed on every fresh setup (FR-2); a tactic tap only re-arms.
  let armedDoctrine: DoctrineId = "press"
  let playerRule: RuleId | null = null
  const refs = buildSparPanel(root, {
    arm: (doctrine) => {
      armedDoctrine = doctrine
    },
    pickRule: (rule) => {
      playerRule = rule
    },
    launch: () => runBattle(armedDoctrine, playerRule),
    armed: () => armedDoctrine,
    rule: () => playerRule,
  })
  const {
    sparButton,
    overlay,
    panel,
    intro,
    kitHint,
    resetPill,
    doctrineButtons,
    fastButton,
    replayButton,
    pauseButton,
    logToggle,
    log,
    close,
    panelClose,
    chips,
    syncStartFooter,
  } = refs

  // Broadcast HUD riding the overlay's margins (Phase D): created after
  // the overlay exists; createBattleHud prepends itself so the panel
  // paints above it.
  const battleHud = createBattleHud(overlay)

  let battleSeed = 0
  let owned: Creature | null = null
  // The ghost champion a board Fight button opened, if the panel is showing
  // a ghost bout. Cleared on every normal open and close, so a ghost kit can
  // never leak into a later spar — and a ghost bout always re-resolves from
  // the bundle, never from a stale setup.
  let pendingGhost: GhostContender | null = null

  // The shared battle-session shell: driver wiring, HUD updates, the
  // speed pill, and the verdict stamp live there; spar owns its chrome.
  const session = createBattleSession({
    hud: battleHud,
    speedButton: fastButton,
    onStep: (step, instant) => {
      handlers.onStep?.(step, instant)
    },
    onFrame: (stream, step) => handlers.onFrame?.(stream, step),
    onLine: (text) => logView.show(text),
    onReplayStart: (run) => {
      logView.clear()
      log.hidden = true
      logToggle.textContent = logToggleLabel(true)
      logToggle.setAttribute("aria-expanded", "false")
      battleHud.hideStamp()
      replayButton.disabled = true
      // A replay is a live, paced run again: the pill becomes actionable.
      pause.start()
      battleHud.show(run.fight)
    },
    onFightStart: (casting) => handlers.onFightStart?.(casting),
    onPace: (msPerStep) => handlers.onPace?.(msPerStep),
    motionPref: handlers.motionPref,
    stampTitle: sparStampTitle,
    onFinish: () => {
      close.style.display = ""
      // The verdict cannot be paused (FR-3); every finished bout can be
      // replayed, not only the reduced-motion slow pass (FR-4).
      pause.finish()
      replayButton.disabled = false
      replayButton.style.display = ""
      for (const { button } of doctrineButtons) button.style.display = "none"
    },
  })

  // One pause flag for this chrome, driving the shared session (FR-1). The
  // scene/staging hold rides the same sink, so the manual pill and the
  // hidden-tab path reach all three.
  const pause = createPausePresenter({
    button: pauseButton,
    session: {
      setPaused: (paused) => {
        session.setPaused(paused)
        handlers.onPause?.(paused)
      },
    },
  })

  /** Stop the playback with the hold cleared, so nothing is left paused. */
  const stopBattle = (): void => {
    pause.resume()
    session.stop()
  }

  // The log owns its own stream → model → DOM pipeline; this file only feeds
  // it the announcer sentences.
  const logView = createLogView(log)

  // The arena's docked Settings opener lives in the HUD rail. While the
  // overlay is the open dialog, move that rail inside it so it stays part of
  // the dialog surface (and clickable) instead of being inert background.
  const dockArenaRail = (): void => {
    const rail = document.querySelector<HTMLElement>(".hud-rail")
    if (!rail || rail.parentElement === overlay) return
    overlay.appendChild(rail)
    rail.inert = false
    rail.removeAttribute("aria-hidden")
  }
  const restoreArenaRail = (): void => {
    const rail = overlay.querySelector<HTMLElement>(":scope > .hud-rail")
    if (!rail) return
    overlay.after(rail)
    rail.inert = false
    rail.removeAttribute("aria-hidden")
  }

  // One teardown for every exit path (close buttons, Escape, scrim, and the
  // creature going away). The modal helper runs it before the focus handoff,
  // so the spar chip is visible again by the time focus lands back on it.
  const teardown = (): void => {
    // Resume before stopping: the panel must never leave the shared session
    // held for the next surface (FR-4).
    stopBattle()
    pendingGhost = null
    battleHud.hide()
    restoreArenaRail()
    sparButton.style.display = ""
    handlers.onClose?.()
  }

  const runBattle = (
    playerDoctrine: DoctrineId,
    playerRule: RuleId | null,
  ): void => {
    if (!owned) return
    stopBattle()
    // A ghost bout re-resolves from the bundle with the same seed, so the
    // rival the player previewed is the rival they fight; only the player's
    // doctrine and note change. The verdict still lives only in this panel.
    const ghost = pendingGhost
    const seed = ghost ? ghost.seed : battleSeed
    const setup = ghost
      ? ghostSparSetup(owned, ghost, playerDoctrine, playerRule ?? undefined)
      : makeExhibition(
          owned,
          tacticForDoctrine(playerDoctrine),
          battleSeed,
          playerDoctrine,
          playerRule ?? undefined,
        )
    const verdict = resolveSpar(setup, seed)

    intro.textContent = `${setup.rival.name} accepts the spar!`
    for (const { button } of doctrineButtons) button.style.display = "none"
    const fightNow = fightNowFor(setup)
    // Broadcast rework: the panel exits, the arena plays full-bleed, and
    // the chips row is the only control surface left.
    panel.style.display = "none"
    chips.style.display = ""
    // The focused setup button disappears with the panel; move focus to the
    // first visible fight control so the dialog's trap keeps its anchor.
    logToggle.focus()
    logView.show(intro.textContent ?? "")
    // The shell shows the HUD fighters, casts the combatants, starts the
    // playback (honoring the reduced-motion preference), and arms the
    // fast-forward pill on the paced path only.
    const path = session.begin(fightNow, verdict, castingFor(owned, setup))
    dockArenaRail()
    // An instant dump has nothing to pause; a paced run is pausable at once.
    pause.start(path === "instant")
  }

  const presentSetup = (
    creature: Creature,
    setup: SparSetup,
    introLine: string,
  ): void => {
    renderRival(refs, setup, battleSeed)
    refreshPrep(refs, creature, handlers.onSetLoadout)
    // Both entry points (Spar chip and Fight Ghost) share this setup path, so
    // a tactic armed in an earlier bout never leaks: Press is lit again.
    armedDoctrine = "press"
    markArmedTactic(refs, "press")
    // The chip and ghost routes share this path: re-name the footer so it
    // cannot show a previous bout's tactic over a freshly armed Press.
    syncStartFooter()

    intro.textContent = introLine
    logView.clear()
    log.hidden = true
    logToggle.textContent = logToggleLabel(true)
    logToggle.setAttribute("aria-expanded", "false")
    battleHud.setContext(
      pendingGhost ? "Spar · Board ghost" : "Spar · Free match",
    )
    battleHud.hide()
    panel.style.display = ""
    chips.style.display = "none"
    close.style.display = "none"
    fastButton.style.display = "none"
    replayButton.style.display = "none"
    // A close mid-replay leaves the pill disabled; re-arm it here or a
    // reduced-motion spar after that stays permanently dead.
    replayButton.disabled = false
    for (const { button } of doctrineButtons) button.style.display = ""
    // The Spar chip would collide with the placard's right plate.
    sparButton.style.display = "none"
    // The dialog owns the whole spar lifetime. Trap box stays the overlay
    // (not the panel), because the fight chrome replaces the hidden panel.
    if (!isModalOpen(overlay)) {
      openModal(overlay, {
        background: modalBackground(overlay),
        onClose: teardown,
        // A ghost spar opens from the board's Fight button, which is hidden
        // by the time this closes. Name the visible SPAR chip explicitly.
        returnFocusTo: sparButton,
      })
    }
  }

  const open = (creature: Creature | null): void => {
    if (!creature) return
    stopBattle()
    pendingGhost = null
    // A fresh seed per spar, shown in the panel so the rival is honest.
    battleSeed = Date.now() % 2 ** 31
    presentSetup(
      creature,
      makeExhibition(creature, "balanced", battleSeed, "press"),
      SPAR_SETUP_INTRO,
    )
  }

  const fightGhost = (bundle: unknown): boolean => {
    const creature = owned
    if (!creature) return false
    const contender = readGhostContender(bundle)
    if (!contender) return false
    stopBattle()
    pendingGhost = contender
    // The bundle's seed keeps the ghost bout deterministic: the same ghost
    // and creature always preview — and fight — the same rival.
    battleSeed = contender.seed
    presentSetup(
      creature,
      ghostSparSetup(creature, contender, "press"),
      ghostBoutIntro(contender.name),
    )
    return true
  }

  // Both exits, plus Escape/scrim, converge on the modal's teardown and
  // focus return; no handler owns its own copy of the cleanup.
  close.addEventListener("click", () => closeModal(overlay))
  panelClose.addEventListener("click", () => closeModal(overlay))
  sparButton.addEventListener("click", () => open(owned))
  resetPill.addEventListener("click", () => {
    kitHint.textContent = ""
    try {
      // null = back to the default slicing (clearLoadout in the sim).
      handlers.onSetLoadout?.(null)
    } catch (error) {
      kitHint.textContent = kitHintMessage(error)
    }
  })
  logToggle.addEventListener("click", () => {
    log.hidden = !log.hidden
    logToggle.setAttribute("aria-expanded", String(!log.hidden))
    logToggle.textContent = logToggleLabel(log.hidden)
    if (!log.hidden) log.scrollTop = log.scrollHeight
  })

  replayButton.addEventListener("click", () => {
    renderSpeedButton(fastButton, "paced")
    // A replay starts running: never inherit a held pill (FR-4).
    pause.start()
    session.replay()
  })

  return {
    update: (creature) => {
      // The live creature reference stays current, so the fight always
      // reads the partner as they are right now.
      owned = creature
      sparButton.disabled = creature === null
      if (creature && isModalOpen(overlay)) {
        refreshPrep(refs, creature, handlers.onSetLoadout)
      }
      if (!creature && isModalOpen(overlay)) {
        // Same teardown as a manual close (session, ghost, HUD, chip,
        // onClose) plus focus return — main.ts must drop app-in-arena and
        // re-show the ranch creature, or the app strands itself in arena mode.
        closeModal(overlay)
      }
    },
    setPaused: (paused) => {
      // One flag: a hidden-tab pause and the pill show the same state.
      pause.set(paused)
    },
    fightGhost,
  }
}
