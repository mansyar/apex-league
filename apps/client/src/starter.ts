import { getMove, type SpeciesDef, STARTER_SPECIES } from "@apex/sim"
import { crest, cta } from "./ui/kit"

export interface StarterHandlers {
  onChoose: (speciesId: string) => void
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

/** The first four catalog moves, named from the sim catalog. */
function speciesMoves(species: SpeciesDef): string[] {
  return species.kit.slice(0, 4).map((id) => getMove(id)?.displayName ?? id)
}

function starterCard(
  species: SpeciesDef,
  onChoose: (id: string) => void,
  onPreview: (species: SpeciesDef) => void,
) {
  const card = document.createElement("button")
  card.type = "button"
  card.className = "starter-card kit-plate"
  if (!species.available) {
    card.disabled = true
    card.classList.add("locked")
  }

  const head = document.createElement("span")
  head.className = "starter-card-head"
  const badge = crest(species.element)
  badge.classList.add("starter-card-crest")
  const title = document.createElement("span")
  title.className = "starter-card-title"
  const element = document.createElement("span")
  element.className = "starter-card-el"
  element.textContent = `${species.element} · ${species.displayName}`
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
    card.addEventListener("pointerenter", () => onPreview(species))
    card.addEventListener("focus", () => onPreview(species))
    card.addEventListener("click", () => onChoose(species.id))
  } else {
    card.setAttribute("aria-disabled", "true")
  }
  return card
}

/**
 * First-run starter choice: the draft-day picker in the Espresso Trailkeeper
 * surface. Three partner cards over the deep ranch backdrop; picking a card
 * still commits immediately (one gesture, same as before). The footer CTA
 * mirrors the focused/selected card so keyboard and pointer players can also
 * confirm from the draft-day bar.
 */
export function createStarterChoice(
  root: HTMLElement,
  handlers: StarterHandlers,
): StarterChoice {
  const overlay = document.createElement("div")
  overlay.className = "starter-overlay"

  const wrap = document.createElement("div")
  wrap.className = "starter-wrap"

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
    "Three young partners are waiting in the warm grass. Pick the one you'll raise from hatchling to champion."
  head.append(kicker, heading, sub)

  let selected: SpeciesDef =
    STARTER_SPECIES.find((species) => species.available) ??
    STARTER_SPECIES[0] ??
    ({ id: "", displayName: "", element: "fire" } as SpeciesDef)

  const cards = new Map<string, HTMLButtonElement>()
  const select = (species: SpeciesDef): void => {
    if (!species.available) return
    selected = species
    for (const [id, card] of cards) {
      card.classList.toggle("is-selected", id === species.id)
    }
    const label = beginButton.querySelector(".kit-cta-label")
    if (label) label.textContent = `Begin with ${species.displayName}`
  }

  const grid = document.createElement("div")
  grid.className = "starter-grid"
  for (const species of STARTER_SPECIES) {
    const card = starterCard(species, handlers.onChoose, select)
    cards.set(species.id, card)
    grid.append(card)
  }

  const foot = document.createElement("div")
  foot.className = "starter-foot"
  const footCopy = document.createElement("p")
  footCopy.className = "starter-foot-copy"
  const day = document.createElement("strong")
  day.textContent = "Day 1"
  footCopy.append(
    "Your first partner begins as a hatchling on ",
    day,
    ". There is no wrong pick — only a different first friend.",
  )
  const beginButton = cta(`Begin with ${selected.displayName}`, () =>
    handlers.onChoose(selected.id),
  )
  beginButton.classList.add("starter-cta")
  foot.append(footCopy, beginButton)

  wrap.append(head, grid, foot)
  overlay.append(wrap)
  root.appendChild(overlay)
  select(selected)
  // First run is keyboard-reachable immediately: the picker is the only task.
  grid.querySelector<HTMLButtonElement>("button")?.focus()
  return {
    remove() {
      overlay.remove()
    },
  }
}
