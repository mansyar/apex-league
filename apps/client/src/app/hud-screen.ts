import {
  advanceDay,
  assignTraining,
  bringToRanch,
  buildSaveExport,
  type CareAction,
  careAction,
  clearSave,
  type GameState,
  getSpecies,
  getTrainingProgram,
  hatchGiftEgg,
  inspectSaveImport,
  markHintSeen,
  renameCreature,
  renameStablePet,
  type SaveData,
  setMusicVolume,
  setMuted,
  setReducedMotion,
  setSfxVolume,
  type TrainingProgram,
} from "@apex/sim"
import { careCueForEvent } from "../audio/careCues"
import type { GraduationFlow } from "../graduation"
import { growthView } from "../growth"
import { createHud, type Hud } from "../hud"
import { TRAINING_UNASSIGNED } from "../hud/copy-care"
import { morningAfterDebriefGate } from "../hud/copy-morning-after"
import type { MorningAfterDerivation } from "../morning-after/derive"
import { importBlocked, transferNotice } from "../save-transfer"
import { visualSeedOf } from "../staging-seed"
import { announcer } from "../ui/announcer"
import type { ScreenDeps } from "./screen-deps"

/**
 * postcup_morning_after FR-6: the banked derivation leads the ticker once per
 * ritual day. pickDebriefCopy is the only copy source; the client-held latch
 * resets on reload.
 */
export const withMorningAfterDebrief = (
  hud: Hud,
  pendingMorningAfter: () => MorningAfterDerivation | null,
): Hud => {
  let debriefSaidDay: number | null = null
  const routineUpdate = hud.update
  return {
    ...hud,
    update: (state: GameState) => {
      routineUpdate(state)
      const creature = state.creature
      if (!creature) return
      const say = morningAfterDebriefGate(
        debriefSaidDay,
        state.day,
        pendingMorningAfter(),
        creature.name,
      )
      debriefSaidDay = say.nextDay
      if (say.line !== null) hud.announceMorningAfter(say.line)
    },
  }
}

/** One compact segment inside the `.advance-summary` status plate. */
export interface AdvanceSummarySegment {
  label: string
  tone?: "ok" | "warn"
}

/**
 * FR-6/AC-6: concise eve-of-advance status segments from state only —
 * training, AP reset, ration, and growth tally — without verbose prose.
 */
export function advanceSummarySegments(
  state: GameState,
): AdvanceSummarySegment[] {
  const program = state.creature?.trainingProgram
  const segments: AdvanceSummarySegment[] = [
    {
      label: program ? getTrainingProgram(program).label : TRAINING_UNASSIGNED,
      tone: program ? "ok" : "warn",
    },
    {
      label: `${state.actionPoints} AP resets`,
      tone: state.actionPoints > 0 ? "warn" : "ok",
    },
    {
      label: state.creature?.fedToday ? "Fed" : "Unfed",
      tone: state.creature?.fedToday ? "ok" : "warn",
    },
  ]
  const growth = growthView(state)
  if (growth && growth.rows.length > 0) {
    const met = growth.rows.filter((row) => row.met).length
    segments.push({
      label: `Growth ${met}/${growth.rows.length}`,
      tone: met === growth.rows.length ? "ok" : undefined,
    })
  }
  return segments
}

/**
 * FR-3/AC-3/FR-6: joined text form of the concise eve-of-advance status plate.
 */
export function advanceSummaryLine(state: GameState): string {
  return advanceSummarySegments(state)
    .map((segment) => segment.label)
    .join(" · ")
}

/**
 * Paints the summary plate after the routine update. hud/shell appends the
 * element; this wrapper is the per-update seam, DOM-guarded for fake-Hud tests.
 */
export const withAdvanceSummary = (hud: Hud): Hud => {
  const routineUpdate = hud.update
  return {
    ...hud,
    update: (state: GameState) => {
      routineUpdate(state)
      if (typeof document === "undefined") return
      const line = document.querySelector<HTMLElement>(".advance-summary")
      if (!line) return
      const segments = advanceSummarySegments(state)
      const next = segments.map((segment) => segment.label).join(" · ")
      const previous = line.dataset?.summary ?? line.textContent
      if (previous === next) return
      if (line.dataset) line.dataset.summary = next
      if (
        typeof line.replaceChildren === "function" &&
        typeof document.createElement === "function"
      ) {
        const chips = segments.map((segment) => {
          const chip = document.createElement("span")
          chip.className = "advance-summary-chip"
          if (segment.tone) chip.dataset.tone = segment.tone
          chip.textContent = segment.label
          return chip
        })
        line.setAttribute("aria-label", next)
        line.replaceChildren(...chips)
      } else {
        line.textContent = next
      }
    },
  }
}

/**
 * The care HUD (composition-root split): handlers that used to sit inline in
 * main.ts, kept separate from the battle screens and the store fanout.
 */
export interface HudScreenDeps extends ScreenDeps {
  graduation: GraduationFlow
  storage: Storage
  /** Show the replace-save confirm for a validated payload. */
  askImport(data: SaveData): void
  /** Chips the composition root owns (the cloud chip, when configured). */
  extraChips?: HTMLElement[]
}

/**
 * The care HUD handlers, exported for pure handler-level tests alongside
 * `createHudScreen`. Late-binds `hud` via `getHud` so construction order stays
 * identical to the inline `createHud(app, { ... })` call.
 */
export function createHudHandlers(
  deps: HudScreenDeps,
  getHud: () => Hud,
): Parameters<typeof createHud>[1] {
  const { store, audio, arena, scene, sceneSync, graduation, storage } = deps
  const { askImport } = deps

  // FR-5: a rejected save import is a load failure. The settings notice is
  // visual only, so pair it with a polite announcement on the one region.
  const announceLoadFailure = () =>
    announcer().announce(
      { kind: "save", ok: false, action: "load" },
      { reducedMotion: store.get().settings.reducedMotion },
    )

  return {
    onAdvanceDay: () => {
      // The ceremony is non-cancelable (FR2, 2026-10-10): HUD input applies
      // to the sim immediately but never interrupts the creature's motion.
      const stageBefore = store.get().creature?.stage
      store.commit(advanceDay(store.get()))
      // Dawn chime (ranch_rituals_20261018 FR5): the day-break punctuation,
      // gated by the same pure table (muted stays silent).
      const dawn = careCueForEvent({ kind: "dawn" }, store.get().settings)
      if (dawn) audio.player.play(dawn)
      const creature = store.get().creature
      const evolved =
        (stageBefore === "baby" && creature?.stage === "juvenile") ||
        (stageBefore === "juvenile" && creature?.stage === "champion")
      if (evolved && creature) {
        // Evolution moment (spec R5): the scene walks the creature to the
        // ranch center, swells, and swaps the rig for the next stage's build
        // at the pulse's peak — so the plain rebuild is skipped. The HUD
        // announces the stat gains while the ceremony plays. The visual seed
        // is unchanged (stage-aware), so the props stay put.
        const archetypeId =
          getSpecies(creature.speciesId)?.archetypeId ?? "draconic"
        sceneSync.sceneVisuals()
        scene.startEvolutionCeremony(
          archetypeId,
          visualSeedOf(creature.stats, creature.stage, creature.branch),
          creature.stage,
          undefined,
          creature.branch,
          "growth",
        )
        audio.playPresentationCue({ kind: "evolution" })
        getHud().announceEvolution(creature)
      } else {
        // No evolution: the plain rebuild (training does not move the seed;
        // a v5-migrated creature settles the same way).
        sceneSync.syncScene()
      }
    },
    onCare: (action: CareAction) => {
      const result = careAction(store.get(), action)
      if (!result.ok) return // buttons are already disabled; belt and braces
      store.commit(result.state)
      // Care SFX (ranch_rituals_20261018 FR5): the pure table decides — muted
      // stays silent — and the player's gate + silent degradation do the rest.
      const cue = careCueForEvent(
        { kind: "care", action },
        store.get().settings,
      )
      if (cue) audio.player.play(cue)
      // Feed toggles the food pile; conditions drive the mood idle.
      sceneSync.sceneVisuals()
      // Ceremony is visual feedback for an already-committed action, so it
      // starts only after the sim confirms the feed succeeded. The pile is
      // visible immediately; successive feeds re-trigger cleanly.
      if (action === "feed") scene.startFeedCeremony()
      if (action === "rest") scene.startRestCeremony()
      if (action === "treat") scene.startTreatCeremony()
      if (action === "play") scene.startPlayCeremony()
    },
    onTrain: (program: TrainingProgram | null) => {
      const result = assignTraining(store.get(), program)
      if (!result.ok) return // entries are already disabled; belt and braces
      store.commit(result.state)
      audio.playPresentationCue({ kind: "confirm" })
      // Training may shift the visual seed → resync the scene after the
      // store's standard hud/spar/cup fanout.
      sceneSync.syncScene()
    },
    onToggleReducedMotion: () => {
      const current = store.get()
      store.commit(setReducedMotion(current, !current.settings.reducedMotion))
      arena.applyMotionPref()
    },
    onToggleArenaCamera: () => {
      sceneSync.toggleArenaCamera()
    },
    onToggleMuted: () => {
      const current = store.get()
      store.commit(setMuted(current, !current.settings.muted))
    },
    onVolume: (bus, value, commit) => {
      const current = store.get()
      // Audition live while the slider moves; only a release persists.
      audio.player.setVolumes({
        music: bus === "music" ? value : current.settings.musicVolume,
        sfx: bus === "sfx" ? value : current.settings.sfxVolume,
      })
      if (bus === "music") audio.beds.setVolume(value)
      if (!commit) return
      store.commit(
        bus === "music"
          ? setMusicVolume(current, value)
          : setSfxVolume(current, value),
      )
    },
    onDownloadSave: () => {
      const { filename, json } = buildSaveExport(store.get())
      const url = URL.createObjectURL(
        new Blob([json], { type: "application/json" }),
      )
      const anchor = document.createElement("a")
      anchor.href = url
      anchor.download = filename
      anchor.click()
      URL.revokeObjectURL(url)
      getHud().noticeSettings(`Downloaded ${filename}`)
      // FR-5: the settings notice is purely visual, so speak the save result
      // through the one shared polite region as well.
      announcer().announce(
        { kind: "save", ok: true, action: "save" },
        { reducedMotion: store.get().settings.reducedMotion },
      )
    },
    onImportFile: async (file) => {
      let raw: string
      try {
        raw = await file.text()
      } catch {
        getHud().noticeSettings(transferNotice("malformed"), true)
        announceLoadFailure()
        return
      }
      const result = inspectSaveImport(raw)
      if (!result.ok) {
        getHud().noticeSettings(transferNotice(result.reason), true)
        announceLoadFailure()
        return
      }
      askImport(result.data)
    },
    isImportBlocked: () => importBlocked(store.getSession()),
    onRename: (name) => {
      const next = renameCreature(store.get(), name)
      if (!next.ok) return false
      store.commit(next.state)
      audio.playPresentationCue({ kind: "confirm" })
      return true
    },
    onReset: () => {
      try {
        clearSave(storage)
      } finally {
        // Reload even if the wipe threw — a stranded player on a hidden
        // modal is worse than a save that survived one more boot.
        window.location.reload()
      }
    },
    onHintSeen: (hintId) => {
      store.commit(markHintSeen(store.get(), hintId))
    },
    onGraduate: () => {
      audio.playPresentationCue({ kind: "navigate" })
      graduation.openConfirm(store.get())
    },
    onOpenHallOfFame: () => {
      audio.playPresentationCue({ kind: "navigate" })
      graduation.openHallOfFame(store.get())
    },
    onHatchGift: () => {
      // The league gift (species roster FR-7): the sim's hatch seam installs
      // the new partner in the stable and leaves the ranch pet in place; the
      // app commits it, rebuilds the ranch, and says the hatch line naming
      // the species that just arrived and the stats it came with.
      const result = hatchGiftEgg(store.get())
      if (!result.ok) return
      store.commit(result.state)
      audio.playPresentationCue({ kind: "confirm" })
      sceneSync.syncScene()
      const hatched = result.state.stable.at(-1)
      if (hatched) getHud().announceHatch(hatched)
      // The ranch pet is still the partner: put the keyboard on its plate.
      document.querySelector<HTMLButtonElement>(".creature-head")?.focus()
    },
    onBringToRanch: (creatureId) => {
      // The swap (stable & partner reserve FR-9): the sim hands the ranch to
      // the chosen pet and files the outgoing one; the app commits it and
      // rebuilds the ranch. A refusal (the day-phase lock) comes back to the
      // HUD so it can coach instead of going quiet.
      const result = bringToRanch(store.get(), creatureId)
      if (!result.ok) return result.reason
      store.commit(result.state)
      audio.playPresentationCue({ kind: "confirm" })
      sceneSync.syncScene()
      return null
    },
    onRenameStable: (creatureId, name) => {
      // The rename (stable & partner reserve, the spec's edge case): the sim
      // names the pet where it waits — no swap, no change to the ranch — and
      // the app commits it.
      const result = renameStablePet(store.get(), creatureId, name)
      if (!result.ok) return result
      store.commit(result.state)
      return result
    },
    extraChips: deps.extraChips,
  }
}

/**
 * The care HUD and its command handlers: day advance, care, training, the
 * preference chips, the audio mix, save transfer, rename, reset, hints and
 * the graduation entry points. Same object, same order, same bodies.
 */
export function createHudScreen(deps: HudScreenDeps): Hud {
  const { app, store } = deps
  const hud = createHud(
    app,
    createHudHandlers(deps, () => hud),
  )

  // The debrief wrapper above owns the ritual-day say chain (review F4).
  return withAdvanceSummary(
    withMorningAfterDebrief(hud, () => store.pendingMorningAfter()),
  )
}
