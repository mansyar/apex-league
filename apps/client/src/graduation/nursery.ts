/**
 * The Nursery (dynasty_breeding_20261018): pair two archived champions, pick
 * one parent's species, inspect the exact seeded hatch, and send the egg on.
 * Presentation only — `graduateWithPair` in the sim performs the succession.
 *
 * The preview seed is chosen here and handed to the sim unchanged, so the
 * stats the player sees are the stats that hatch. Re-pairing rolls a new seed.
 * Espresso layout: a centered header, a two-column grid (parents + species on
 * the left, status + hatch preview + actions on the right) that stacks on
 * phones. The cards and preview builders live in `nursery-parts.ts`.
 */

import { breedingPool, type GameState } from "@apex/sim"
import { badge, chip, cta } from "../ui/kit"
import { closeModal, modalBackground, openModal } from "../ui/modal"
import { HALL_OF_FAME } from "./copy"
import {
  buildParentCard,
  buildPreviewContent,
  buildSpeciesButtons,
  span,
  speciesHint,
} from "./nursery-parts"
import {
  chooseSpecies,
  createNurseryState,
  hatchEnabled,
  hatchPreview,
  type NurseryState,
  toggleParent,
} from "./nursery-vm"

export interface NurseryHandlers {
  /** Hatch the egg; the seed is the one the preview was rendered with. */
  onHatch: (generations: number[], speciesId: string, seed: number) => void
}

export interface NurserySurface {
  /** The overlay root — append it once; it starts hidden. */
  root: HTMLElement
  /** Rebuild the pair pool from state and show the surface. */
  show: (state: GameState) => void
  /** Hide the surface. Focus is restored only on a dismissal; a committed
   * hatch moves focus itself (the opener may be gone). */
  close: () => void
  /** Explain why a hatch did not commit; the pair stays on screen. */
  say: (message: string) => void
}

/** The hatch seed, rolled once per pair/species change (as today). */
const nextSeed = (): number => Date.now() % 2 ** 31

/** A titled section head: the Gloock title plus its right-aligned read. */
function sectionHead(
  title: string,
  read: string,
): { head: HTMLElement; read: HTMLSpanElement } {
  const head = document.createElement("div")
  head.className = "nursery-section-head"
  const heading = document.createElement("h3")
  heading.textContent = title
  const readOut = span("nursery-section-count", read)
  head.append(heading, readOut)
  return { head, read: readOut }
}

/**
 * Build the Nursery overlay. The caller appends `root`, calls `show(state)`
 * after the send-off settles, and `close()` when the hatch (or a dismissal)
 * ends the flow.
 */
export function createNursery(handlers: NurseryHandlers): NurserySurface {
  const root = document.createElement("div")
  root.className = "starter-overlay graduation-overlay nursery-overlay"
  root.classList.add("is-hidden")
  root.setAttribute("role", "dialog")
  root.setAttribute("aria-modal", "true")
  root.setAttribute("aria-label", "Nursery")

  const head = document.createElement("div")
  head.className = "starter-head nursery-head"
  const heading = span("starter-heading", "Pair the line")
  const summary = span("lineage-meta", "")
  head.append(badge("Nursery", "accent"), heading, summary)

  const grid = document.createElement("div")
  grid.className = "nursery-grid"
  const left = document.createElement("div")
  left.className = "nursery-col"
  const right = document.createElement("div")
  right.className = "nursery-col"

  const parentsSection = document.createElement("div")
  parentsSection.className = "nursery-pick"
  const parentsHead = sectionHead(`${HALL_OF_FAME} parents`, "0 chosen")
  const parentGrid = document.createElement("div")
  parentGrid.className = "nursery-parents"
  parentsSection.append(parentsHead.head, parentGrid)

  const speciesSection = document.createElement("div")
  speciesSection.className = "nursery-pick"
  const speciesHead = sectionHead("Species", "Choose the egg's species")
  const speciesRow = document.createElement("div")
  speciesRow.className = "nursery-species"
  speciesSection.append(speciesHead.head, speciesRow)

  const status = document.createElement("p")
  status.className = "nursery-status"
  status.setAttribute("role", "status")

  const previewPanel = document.createElement("div")
  previewPanel.className = "nursery-preview"

  const actions = document.createElement("div")
  actions.className = "nursery-actions"
  const keep = chip({
    label: "Keep the champion",
    variant: "dim",
    onClick: () => dismiss(),
  })
  const hatchButton = cta("Hatch the egg")
  actions.append(keep, hatchButton)

  left.append(parentsSection, speciesSection)
  right.append(status, previewPanel, actions)
  grid.append(left, right)
  root.append(head, grid)

  let current: GameState | null = null
  let vm: NurseryState = createNurseryState([])
  let seed = nextSeed()
  // Open/close, focus trap, scrim-click, Escape, and return-focus are the
  // shared modal helper's (ui/modal).
  /** Hide without restoring focus; the flow calls this after a commit. */
  const close = (): void => {
    closeModal(root, { returnFocus: false })
  }

  const dismiss = (): void => {
    closeModal(root)
  }

  const say = (message: string): void => {
    status.classList.add("is-warn")
    status.textContent = message
  }

  const focusCard = (
    kind: "parent" | "species" | "hatch",
    value = "",
  ): void => {
    if (kind === "hatch") {
      hatchButton.focus()
      return
    }
    const selector =
      kind === "parent"
        ? `.nursery-parent[data-generation="${value}"]`
        : `.nursery-species-option[data-species="${value}"]`
    root.querySelector<HTMLButtonElement>(selector)?.focus()
  }

  function render(focus?: {
    kind: "parent" | "species" | "hatch"
    value?: string
  }): void {
    if (!current) return
    const prestige = current.lineage.generation + 1 + current.cupsWon
    summary.textContent = `Generation ${current.lineage.generation} · ${current.cupsWon} cup${current.cupsWon === 1 ? "" : "s"}`

    // -- Parents -------------------------------------------------------------
    parentGrid.replaceChildren(
      ...vm.parents.map((parent, index) =>
        buildParentCard(parent, index === vm.parents.length - 1, () => {
          vm = toggleParent(vm, parent.record.generation)
          seed = nextSeed()
          render({ kind: "parent", value: String(parent.record.generation) })
        }),
      ),
    )
    parentsHead.read.textContent = `${vm.selected.length} chosen`

    // -- Pair status ---------------------------------------------------------
    status.classList.remove("is-warn")
    if (vm.rejectedThird) {
      status.classList.add("is-warn")
      status.textContent = "A pair takes two — deselect one first."
    } else if (vm.selected.length === 0) {
      status.textContent = `Pick two parents from the ${HALL_OF_FAME}.`
    } else if (vm.selected.length === 1) {
      status.textContent = "One parent chosen — pick the second."
    } else if (!vm.speciesId) {
      status.textContent = "Choose the egg's species."
    } else {
      status.textContent = "Pair ready — the preview is the exact hatch."
    }

    // -- Species -------------------------------------------------------------
    speciesRow.replaceChildren(
      ...(vm.speciesOptions.length === 0
        ? [speciesHint()]
        : buildSpeciesButtons(vm.speciesOptions, vm.speciesId, (speciesId) => {
            vm = chooseSpecies(vm, speciesId)
            seed = nextSeed()
            render({ kind: "species", value: speciesId })
          })),
    )

    // -- Preview -------------------------------------------------------------
    const preview =
      vm.selected.length === 2 && vm.speciesId
        ? hatchPreview(vm.selected, vm.speciesId, seed, prestige)
        : null
    previewPanel.replaceChildren(...buildPreviewContent(preview))

    // -- Hatch ---------------------------------------------------------------
    const ready = hatchEnabled(vm)
    hatchButton.disabled = !ready
    hatchButton.classList.toggle("is-disabled", !ready)
    hatchButton.onclick = () => {
      if (!hatchEnabled(vm) || !vm.speciesId) return
      handlers.onHatch(
        vm.selected.map((parent) => parent.generation),
        vm.speciesId,
        seed,
      )
    }

    if (focus) focusCard(focus.kind, focus.value)
  }

  return {
    root,
    show(state) {
      current = state
      vm = createNurseryState(breedingPool(state))
      seed = nextSeed()
      render()
      root.scrollTop = 0
      const first = parentGrid.querySelector<HTMLButtonElement>("button")
      openModal(root, {
        box: root,
        initialFocus: first ?? keep,
        background: modalBackground(root),
      })
    },
    close,
    say,
  }
}
