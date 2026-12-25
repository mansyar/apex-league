/**
 * Creature detail modal (Partner details): the Espresso sheet with a header
 * (crest, kicker, name, sub line), the shared tab strip, the four pages —
 * Stats (four stat cards + context + path), Growth (the gate section),
 * Training (program, progress, form, program table) and Moves (the six-move
 * pool) — and the footer close. Opened by tapping the ranch creature plate or
 * the folio head; renders fresh from state on every open and repaints the
 * Growth/Training/Path slots in place while it stays open.
 *
 * The shell is pinned: header, tab strip and close action stay put while the
 * active page scrolls. Tabs are the shared controller's, so the same keyboard
 * rules apply to both modals. Pure DOM from the shared Espresso kit — no
 * interaction wiring beyond the modal's own Escape/backdrop/close semantics
 * and the tab strip.
 */
import {
  effectiveTraits,
  FORM_COPY,
  formTier,
  type GameState,
  getSpecies,
  statBreakdown,
} from "@apex/sim"
import { kitRows } from "./detail/kit-rows"
import { buildPathSection } from "./detail/path"
import { sheetFoot } from "./detail/sheet"
import { contextRow, STAT_LABELS, statRow } from "./detail/stats-panel"
import { createTrainingHost } from "./detail/training-tab"
import { parentageLabel, traitCopy } from "./graduation/nursery-vm"
import { createGrowthHost } from "./growth-panel"
import { ELEMENT_LABELS } from "./handbook/common"
import { paintCrest } from "./hud/plates-creature"
import { ageLabel } from "./stable"
import { badge, crest } from "./ui/kit"
import { romanNumeral, stageLabel } from "./ui/labels"
import { closeModal, modalBackground, openModal } from "./ui/modal"
import { createTabs, type TabSpec } from "./ui/tabs"

/** A generation as a Roman numeral — "Gen I", "Gen II" (0 → "Gen 0"). */
function generationLabel(generation: number): string {
  return generation < 1 ? "Gen 0" : `Gen ${romanNumeral(generation)}`
}

export interface CreatureDetail {
  /** The modal root — append it to the HUD root once. Starts hidden. */
  root: HTMLElement
  /** Render from current state and show the modal, on the Stats page. */
  open: (state: GameState) => void
  /**
   * Record state and repaint the Growth section when the modal is open. The
   * record survives a closed modal, so entering Growth after a settlement
   * paints fresh rows instead of the ones from the last open. The HUD calls it
   * on every commit.
   */
  sync: (state: GameState) => void
}

/**
 * Build the creature detail modal. Callers append `root` to the HUD and
 * call `open(state)` when the creature plate is tapped.
 */
export function buildCreatureDetail(): CreatureDetail {
  const root = document.createElement("div")
  root.className = "kit-modal"
  root.classList.add("is-hidden")
  root.setAttribute("role", "dialog")
  root.setAttribute("aria-modal", "true")
  root.setAttribute("aria-label", "Partner details")

  const box = document.createElement("div")
  box.className = "kit-plate kit-modal-box creature-detail-box"

  // Head: crest + kicker + name + sub line + stage chip (repainted on open).
  const head = document.createElement("div")
  head.className = "sheet-head creature-detail-head"
  const crestEl = crest("fire")
  paintCrest(crestEl, "fire", null)
  const copy = document.createElement("div")
  copy.className = "detail-head-copy"
  const kicker = document.createElement("p")
  kicker.className = "detail-kicker sheet-kicker"
  kicker.textContent = "Partner details"
  const name = document.createElement("span")
  name.className = "creature-detail-name"
  const sub = document.createElement("p")
  sub.className = "detail-sub"
  copy.append(kicker, name, sub)
  const stageTab = badge("Baby", "neutral")
  head.append(crestEl, copy, stageTab)

  // Stats page: the four stat cards, rebuilt on every open.
  const statList = document.createElement("div")
  statList.className = "detail-stat-list"

  // Stats page, continued: stage, generation, cups won, bond, mood.
  const context = document.createElement("div")
  context.className = "detail-context"

  // Stats page, the Path reading (FR-10): the earned form, its favored stats
  // and signature, or the day-5 lean preview. Its own slot so a repaint swaps
  // only this section.
  const pathSlot = document.createElement("div")
  pathSlot.className = "detail-path-host"

  // The Stats body's second row: the context panel beside the Path reading.
  const statsCols = document.createElement("div")
  statsCols.className = "detail-cols"
  statsCols.append(context, pathSlot)

  // Moves page: six rows, the equipped four marked and every locked row
  // spelling out its gate (move_pool_20261018 FR5).
  const kit = document.createElement("div")
  kit.className = "detail-kit"

  // Growth page's slot: swapped in place on every commit so a gate unlocked
  // while the panel is open repaints without a reopen (FR-7). It keeps its
  // own node so scroll and focus elsewhere in the modal never reset.
  const growth = document.createElement("div")
  growth.className = "detail-growth-host"
  growth.hidden = true
  const growthHost = createGrowthHost(growth)

  // Training page's slot: repainted from every commit, so a settlement or a
  // new assignment that lands while the modal is open reads current.
  const training = document.createElement("div")
  training.className = "detail-training-host"
  const trainingHost = createTrainingHost(training)

  /** The last state painted, so Growth can repaint whenever it is entered. */
  let last: GameState | null = null

  /** Repaint the Path slot from state; empty when there is nothing to say. */
  const paintPath = (state: GameState): void => {
    const creature = state.creature
    const section = creature === null ? null : buildPathSection(creature)
    pathSlot.replaceChildren(...(section === null ? [] : [section]))
  }

  const TABS: TabSpec[] = [
    {
      label: "Stats",
      build: (panel) => panel.append(statList, statsCols),
    },
    { label: "Growth", build: (panel) => panel.append(growth) },
    { label: "Training", build: (panel) => panel.append(training) },
    { label: "Moves", build: (panel) => panel.append(kit) },
  ]
  const { tablist, panels, select } = createTabs({
    ariaLabel: "Partner details sections",
    idPrefix: "detail",
    tabs: TABS,
    // Entering Growth paints it from the remembered state, so a page left
    // behind before a settlement can never come back stale (AC-5).
    onSelect: (index) => {
      if (index === 1 && last !== null) growthHost.paint(last)
    },
  })
  tablist.classList.add("detail-tabs")
  for (const button of tablist.children) {
    button.classList.add("kit-tab", "detail-tab")
  }
  for (const panel of panels) panel.classList.add("detail-panel")

  const foot = sheetFoot({ micro: "Partner details · 4 tabs" })
  const close = document.createElement("button")
  close.className = "kit-button"
  close.type = "button"
  close.textContent = "Back to the ranch"
  foot.actions.append(close)

  box.append(head, tablist, ...panels, foot.foot)
  root.append(box)

  // Open/close, focus trap, scrim-click, Escape, and return-focus are the
  // shared modal helper's (ui/modal): the modal only names its cleanup.
  const closeNow = (): void => {
    closeModal(root)
  }
  close.addEventListener("click", closeNow)

  return {
    root,
    open: (state) => {
      const creature = state.creature
      if (!creature) return
      const species = getSpecies(creature.speciesId)
      const speciesName = species?.displayName ?? creature.speciesId
      paintCrest(crestEl, creature.element, creature.affinity)
      kicker.textContent = `Partner details · ${speciesName}`
      name.textContent = creature.name
      sub.textContent = `${speciesName} · ${stageLabel(creature.stage)} · ${FORM_COPY[formTier(creature)].label} form`
      stageTab.textContent = stageLabel(creature.stage)

      const breakdown = statBreakdown(creature, state.lineage)
      statList.replaceChildren(
        ...STAT_LABELS.map(({ key, label }) => statRow(key, label, breakdown)),
      )

      const traits = effectiveTraits(creature)
      context.replaceChildren(
        contextRow("Stage", stageLabel(creature.stage)),
        // The pet's own age (save v23), beside the stage: the days it has
        // lived, not the days the ranch has.
        contextRow("Age", ageLabel(creature.ageDays)),
        contextRow(
          "Lineage",
          `${generationLabel(state.lineage.generation)} · ${parentageLabel(creature.parents)}`,
        ),
        // save v20: the secondary affinity reads as its own row when the
        // line drifted; a pure partner keeps the context list unchanged.
        ...(creature.affinity
          ? [
              contextRow(
                "Affinity",
                `${ELEMENT_LABELS[creature.affinity] ?? creature.affinity} · secondary`,
              ),
            ]
          : []),
        contextRow(
          "Traits",
          traits.length > 0
            ? traits.map((id) => traitCopy(id).label).join(" · ")
            : "—",
        ),
        contextRow("Cups won", String(state.cupsWon)),
        contextRow("Bond", `${creature.conditions.bond}/100`),
        contextRow("Mood", `${creature.conditions.mood}/100`),
      )

      kit.replaceChildren(...kitRows(creature))
      paintPath(state)
      // Paint before showing: the host renders once on the way in, from the
      // state it was just handed, instead of once on show and again on paint.
      last = state
      growthHost.paint(state)
      trainingHost.paint(state)
      growthHost.setVisible(true)
      select(0)
      openModal(root, {
        box,
        initialFocus: close,
        onClose: () => growthHost.setVisible(false),
        background: modalBackground(root),
      })
    },
    sync: (state) => {
      // The repaint inside `paint` is a no-op while the modal is closed, but
      // the record is always updated, so entering Growth after a settlement
      // paints fresh rows (FR-7). The HUD can call this on every commit.
      last = state
      growthHost.paint(state)
      trainingHost.paint(state)
      paintPath(state)
    },
  }
}
