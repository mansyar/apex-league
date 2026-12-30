import { getMove, type SpeciesDef, STARTER_SPECIES } from "@apex/sim"
import { crest, cta } from "./ui/kit"

export interface StarterHandlers {
  onChoose: (speciesId: string) => void
  onPreview?: (speciesId: string) => void
}

export interface StarterChoice {
  remove(): void
}

/** Truthful temperament note shown under the flavor line. */
const TEMPERAMENT_NOTE: Record<SpeciesDef["temperament"], string> = {
  rush: "Rush temperament",
  slow: "Slow temperament",
  obedient: "Obedient temperament",
}

const MAX_MOVE_CHIPS = 4

/** The first four catalog moves, named from the sim catalog. */
function speciesMoves(species: SpeciesDef): string[] {
  return species.kit
    .slice(0, MAX_MOVE_CHIPS)
    .map((id) => getMove(id)?.displayName ?? id)
}

/** Return the next available species index wrapping in `delta` direction. */
export function nextAvailableIndex(
  list: readonly SpeciesDef[],
  from: number,
  delta: 1 | -1,
): number {
  const len = list.length
  if (len === 0) return -1
  for (let step = 1; step <= len; step++) {
    const idx = (((from + delta * step) % len) + len) % len
    if (list[idx]?.available) return idx
  }
  return -1
}

function starterCard(
  species: SpeciesDef,
  onSelect: (species: SpeciesDef) => void,
  onPreviewOnly: (species: SpeciesDef) => void,
  onArrow: (species: SpeciesDef, delta: 1 | -1) => void,
): HTMLButtonElement {
  const card = document.createElement("button")
  card.type = "button"
  card.className = "starter-card kit-plate"
  card.setAttribute("aria-pressed", "false")
  if (!species.available) {
    card.disabled = true
    card.classList.add("locked")
    card.setAttribute("aria-disabled", "true")
  }

  const head = document.createElement("span")
  head.className = "starter-card-head"
  const badge = crest(species.element)
  badge.classList.add("starter-card-crest")
  const title = document.createElement("span")
  title.className = "starter-card-title"
  const element = document.createElement("span")
  element.className = "starter-card-el"
  element.textContent = species.element
  const name = document.createElement("span")
  name.className = "starter-name"
  name.textContent = species.displayName
  title.append(element, name)
  head.append(badge, title)

  const flavor = document.createElement("span")
  flavor.className = "starter-flavor"
  flavor.textContent = species.flavor

  const note = document.createElement("span")
  note.className = "starter-card-note"
  note.textContent = TEMPERAMENT_NOTE[species.temperament]

  const moves = document.createElement("span")
  moves.className = "starter-card-moves"
  for (const move of speciesMoves(species)) {
    const chip = document.createElement("span")
    chip.className = "starter-move"
    chip.textContent = move
    moves.append(chip)
  }

  card.append(head, flavor, note, moves)
  if (species.available) {
    card.addEventListener("pointerenter", () => onPreviewOnly(species))
    card.addEventListener("focus", () => onSelect(species))
    card.addEventListener("click", () => onSelect(species))
    card.addEventListener("keydown", (event) => {
      if (event.key === "ArrowRight" || event.key === "ArrowDown") {
        event.preventDefault()
        onArrow(species, 1)
      } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
        event.preventDefault()
        onArrow(species, -1)
      }
    })
  }
  return card
}

/**
 * First-run starter choice: the draft-day clearing ceremony in the Espresso
 * Trailkeeper surface. Leaves the live 3D ranch clearing open in the center;
 * cards select and preview via `onPreview`, while only the explicit
 * `Begin with <Species>` CTA commits `onChoose`.
 */
export function buildStarterChoice(
  root: HTMLElement,
  handlers: StarterHandlers,
  speciesList: readonly SpeciesDef[],
): StarterChoice {
  const overlay = document.createElement("div")
  overlay.className = "starter-overlay"

  const head = document.createElement("div")
  head.className = "starter-head"
  const kicker = document.createElement("span")
  kicker.className = "starter-kicker"
  kicker.textContent = "Draft day"
  const heading = document.createElement("h1")
  heading.className = "starter-heading"
  heading.textContent = "Choose your first partner"
  const sub = document.createElement("p")
  sub.className = "starter-sub"
  sub.textContent =
    "Meet each young partner in the clearing, then confirm your Day 1 friend."
  head.append(kicker, heading, sub)

  let selected: SpeciesDef | null =
    speciesList.find((species) => species.available) ?? speciesList[0] ?? null
  let previewedId: string | null = null

  const dock = document.createElement("div")
  dock.className = "starter-dock"

  const detail = document.createElement("div")
  detail.className = "starter-detail kit-plate"
  detail.setAttribute("aria-live", "polite")
  detail.setAttribute("aria-atomic", "true")
  const detailTop = document.createElement("div")
  detailTop.className = "starter-detail-top"
  const detailFlavor = document.createElement("span")
  detailFlavor.className = "starter-detail-flavor"
  const detailNote = document.createElement("span")
  detailNote.className = "starter-detail-note"
  detailTop.append(detailFlavor, detailNote)
  const detailMoves = document.createElement("div")
  detailMoves.className = "starter-detail-moves"
  const detailChips: HTMLSpanElement[] = []
  for (let i = 0; i < MAX_MOVE_CHIPS; i++) {
    const chip = document.createElement("span")
    chip.className = "starter-detail-move"
    detailMoves.append(chip)
    detailChips.push(chip)
  }
  detail.append(detailTop, detailMoves)

  const foot = document.createElement("div")
  foot.className = "starter-foot"
  const footCopy = document.createElement("p")
  footCopy.className = "starter-foot-copy"
  const day = document.createElement("strong")
  day.textContent = "Day 1"
  footCopy.append("Begins as a hatchling on ", day, ".")
  const beginButton = cta(`Begin with ${selected?.displayName ?? ""}`, () => {
    if (!selected?.available || !selected.id) return
    handlers.onChoose(selected.id)
  })
  beginButton.classList.add("starter-cta")
  foot.append(footCopy, beginButton)

  const cards = new Map<string, HTMLButtonElement>()
  const previewOnly = (species: SpeciesDef): void => {
    if (!species.available) return
    // Guard against spamming onPreview when hovering/focusing the active card.
    if (species.id !== previewedId) {
      previewedId = species.id
      handlers.onPreview?.(species.id)
    }
  }
  const select = (species: SpeciesDef): void => {
    if (!species.available) return
    selected = species
    for (const [id, card] of cards) {
      const isSelected = id === species.id
      card.classList.toggle("is-selected", isSelected)
      card.setAttribute("aria-pressed", isSelected ? "true" : "false")
    }
    const label = beginButton.querySelector(".kit-cta-label")
    if (label) label.textContent = `Begin with ${species.displayName}`
    detailFlavor.textContent = species.flavor
    detailNote.textContent = TEMPERAMENT_NOTE[species.temperament]
    const moves = speciesMoves(species)
    for (let i = 0; i < detailChips.length; i++) {
      const chip = detailChips[i]
      if (!chip) continue
      const move = moves[i]
      chip.textContent = move ?? ""
      chip.hidden = move === undefined
    }
    previewOnly(species)
  }

  const moveFocus = (from: SpeciesDef, delta: 1 | -1): void => {
    const idx = speciesList.findIndex((item) => item.id === from.id)
    const nextIdx = nextAvailableIndex(speciesList, idx, delta)
    if (nextIdx < 0) return
    const next = speciesList[nextIdx]
    if (!next) return
    select(next)
    cards.get(next.id)?.focus()
  }

  const grid = document.createElement("div")
  grid.className = "starter-grid"
  grid.setAttribute("role", "group")
  grid.setAttribute("aria-label", "Starter partners")
  for (const species of speciesList) {
    const card = starterCard(species, select, previewOnly, moveFocus)
    cards.set(species.id, card)
    grid.append(card)
  }
  grid.addEventListener("pointerleave", () => {
    if (selected) previewOnly(selected)
  })

  dock.append(grid, detail, foot)
  overlay.append(head, dock)
  root.appendChild(overlay)
  if (selected) select(selected)
  // Initial focus lands on the CTA so Enter drafts immediately (matching
  // smoke & starter-ranch) while Tab reaches the cards and arrow keys cycle.
  beginButton.focus()
  return {
    remove() {
      overlay.remove()
    },
  }
}

export function createStarterChoice(
  root: HTMLElement,
  handlers: StarterHandlers,
): StarterChoice {
  return buildStarterChoice(root, handlers, STARTER_SPECIES)
}
