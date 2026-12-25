/**
 * The Nursery's DOM builders (dynasty_breeding_20261018), split out of
 * `nursery.ts` so both modules stay under the 16 KB cap. The views come from
 * `nursery-vm.ts`; these builders only stamp the Espresso cards, species
 * chips and seeded hatch preview — no state, no handlers beyond the click
 * callback the caller passes in.
 */

import { getSpecies } from "@apex/sim"
import { elementHue } from "../element"
import { ELEMENT_LABELS } from "../handbook/common"
import { badge, crest, emptyState } from "../ui/kit"
import type {
  HatchPreview,
  NurseryParentView,
  NurserySpeciesOption,
} from "./nursery-vm"

/** A text span with a class — the one node shape the builders share. */
export function span(className: string, text: string): HTMLSpanElement {
  const node = document.createElement("span")
  node.className = className
  node.textContent = text
  return node
}

/** "Gen 2 · 3 cups" */
export function parentMeta(record: {
  generation: number
  cupsWon: number
}): string {
  const cups = `${record.cupsWon} cup${record.cupsWon === 1 ? "" : "s"}`
  return `Gen ${record.generation} · ${cups}`
}

/** "HP 88 · ATK 12 · DEF 10 · SPD 9" — the record's archived stats. */
export function parentStats(record: {
  stats: { hp: number; atk: number; def: number; spd: number }
}): string {
  return `HP ${record.stats.hp} · ATK ${record.stats.atk} · DEF ${record.stats.def} · SPD ${record.stats.spd}`
}

/** One selectable parent card: crest, name + retiring tag, meta, stats, traits. */
export function buildParentCard(
  parent: NurseryParentView,
  retiring: boolean,
  onToggle: () => void,
): HTMLButtonElement {
  const { record } = parent
  const card = document.createElement("button")
  card.type = "button"
  card.className = "nursery-parent kit-plate"
  card.dataset.generation = String(record.generation)
  card.setAttribute("aria-pressed", String(parent.selected))
  if (parent.selected) card.classList.add("is-selected")
  const nameRow = document.createElement("span")
  nameRow.className = "nursery-parent-head"
  nameRow.append(span("nursery-parent-name", record.name))
  // The retiree is the last pool record (breedingPool appends it).
  if (retiring) nameRow.append(badge("Retiring", "gold"))
  const traits = document.createElement("span")
  traits.className = "nursery-traits"
  for (const label of parent.traitLabels) {
    traits.append(badge(label, "outline", { className: "nursery-trait" }))
  }
  card.append(
    crest(record.element),
    nameRow,
    span(
      "nursery-parent-meta",
      `${parent.speciesName} · ${parentMeta(record)}`,
    ),
    span("nursery-parent-stats", parentStats(record)),
    traits,
  )
  card.addEventListener("click", onToggle)
  return card
}

/** The species chips: one affordable choice per distinct parent species. */
export function buildSpeciesButtons(
  options: readonly NurserySpeciesOption[],
  selectedId: string | null,
  onChoose: (speciesId: string) => void,
): HTMLButtonElement[] {
  return options.map((option) => {
    const button = document.createElement("button")
    button.type = "button"
    button.className = "kit-tab is-outline nursery-species-option"
    button.dataset.species = option.id
    button.setAttribute("aria-pressed", String(selectedId === option.id))
    if (selectedId === option.id) button.classList.add("is-selected")
    button.append(
      crest(option.element),
      span("nursery-species-name", option.name),
    )
    button.addEventListener("click", () => onChoose(option.id))
    return button
  })
}

/** The hint when no pair is open yet. */
export function speciesHint(): HTMLSpanElement {
  return span(
    "nursery-hint",
    "Species choices appear once two parents are paired.",
  )
}

/** The seeded hatch preview (or the empty placeholder) as panel children. */
export function buildPreviewContent(
  preview: HatchPreview | null,
): HTMLElement[] {
  if (!preview) {
    return [
      emptyState("Ready for a pairing.", {
        eyebrow: "Hatch preview",
        hint: "Pick two parents and a species to see the guaranteed floor and exact hatch.",
        className: "nursery-preview-empty",
      }),
    ]
  }
  const species = getSpecies(preview.speciesId)
  const head = document.createElement("div")
  head.className = "nursery-preview-head"
  const copy = document.createElement("div")
  copy.className = "nursery-preview-copy"
  copy.append(
    span("sheet-kicker", "Hatch preview"),
    span(
      "nursery-preview-title",
      `${preview.parentNames[0]} × ${preview.parentNames[1]}`,
    ),
    span(
      "lineage-meta",
      `${preview.speciesName} · Prestige ${preview.prestige}`,
    ),
  )
  head.append(crest(species?.element ?? "fire"), copy)

  const rows = document.createElement("div")
  rows.className = "nursery-stat-list"
  for (const row of preview.rows) {
    const line = document.createElement("div")
    line.className = "nursery-stat"
    line.append(
      span("nursery-stat-label", row.label),
      span("nursery-stat-floor", `Floor ${row.floor}`),
      span("nursery-stat-value", `Hatch ${row.value}`),
      span(
        "nursery-stat-best",
        `Best: ${row.bestParent.name} ${row.bestParent.value}`,
      ),
    )
    rows.append(line)
  }

  const traits = document.createElement("div")
  traits.className = "nursery-preview-traits"
  if (preview.traits.length === 0) {
    traits.append(span("nursery-hint", "No lineage trait carried."))
  } else {
    for (const trait of preview.traits) {
      traits.append(
        badge(trait.label, "outline", {
          className: "nursery-trait",
          title: trait.description,
        }),
      )
    }
  }
  // FR-6: the preview names the rolled secondary — the exact hatch roll.
  if (preview.affinity) {
    const label = ELEMENT_LABELS[preview.affinity] ?? preview.affinity
    const affinityBadge = badge(`${label} affinity`, "outline", {
      className: "nursery-trait",
      title:
        "A hit strong into the primary lands even when this type resists it.",
    })
    affinityBadge.style.color = `hsl(${elementHue(preview.affinity)} 70% 62%)`
    traits.append(affinityBadge)
  }

  const note = document.createElement("p")
  note.className = "nursery-note"
  note.textContent = preview.mutationNote

  return [head, rows, traits, note]
}
