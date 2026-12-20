/**
 * The spar's setup rows (spar_modules split, Espresso Trailkeeper Phase 4):
 * the rival read-out (name, crest, doctrine/temperament/seed line, stat
 * chips) and the combat-prep readout (partner card with stat chips and form,
 * kit-gate progress, the kit picker). Behaviour stays in spar.ts.
 */

import {
  battleStats,
  type Creature,
  type DoctrineId,
  doctrineForTactic,
  formTier,
  getSpecies,
} from "@apex/sim"
import { buildKitPicker } from "../battleUI"
import { crestGlyph, elementHue } from "../element"
import { formReadout } from "../hud/copy-care"
import { crest } from "../ui/kit"
import { DOCTRINE_LABELS, TEMPERAMENT_LINES } from "./copy"
import { kitHintMessage, kitProgress, loadoutOf, toggleKit } from "./loadout-vm"
import type { SparHandlers, SparPanelRefs, SparSetup } from "./types"

const STAT_KEYS = [
  ["HP", "hp"],
  ["ATK", "atk"],
  ["DEF", "def"],
  ["SPD", "spd"],
] as const

type StatLineValues = Readonly<{
  hp: number
  atk: number
  def: number
  spd: number
}>

/** One row of stat chips matching the partner's exact fight numbers. */
function statChips(
  stats: StatLineValues,
  trained?: StatLineValues,
): HTMLElement {
  const row = document.createElement("div")
  row.className = "spar-stat-chips"
  for (const [label, key] of STAT_KEYS) {
    const chip = document.createElement("span")
    chip.className = "spar-stat-chip"
    const bonus = trained?.[key] ?? 0
    chip.textContent = `${label} ${stats[key]}${bonus > 0 ? ` (+${bonus})` : ""}`
    row.append(chip)
  }
  return row
}

/** Card header: element crest, Gloock name and a small meta line. */
function cardHead(element: string, name: string, meta: string): HTMLElement {
  const head = document.createElement("div")
  head.className = "spar-card-head"
  const badge = crest(element)
  badge.classList.add("spar-card-crest")
  const copy = document.createElement("div")
  copy.className = "spar-card-title"
  const strong = document.createElement("strong")
  strong.className = "spar-card-name"
  strong.textContent = name
  const sub = document.createElement("span")
  sub.className = "spar-card-meta"
  sub.textContent = meta
  copy.append(strong, sub)
  head.append(badge, copy)
  return head
}

/**
 * Re-arm the tactic highlight on a fresh setup. The choice-row factory owns
 * the `.on` class once built, so a tap made in an earlier bout must be visibly
 * undone when the next opens with Press armed (FR-2). Both the Spar chip and
 * a board Fight Ghost route call this through `presentSetup`.
 */
export function markArmedTactic(
  refs: SparPanelRefs,
  doctrine: DoctrineId,
): void {
  for (const { button, value } of refs.doctrineButtons) {
    button.classList.toggle("on", value === doctrine)
  }
}

/** Write the rival's row and both fighters' cards for one setup. */
export function renderRival(
  refs: SparPanelRefs,
  setup: SparSetup,
  battleSeed: number,
): void {
  const { rivalName, rivalCrest, rivalDetail, ownedCard, rivalCard } = refs
  rivalName.textContent = setup.rival.name
  rivalCrest.innerHTML = crestGlyph(setup.rival.element)
  rivalCrest.style.setProperty("--hue", String(elementHue(setup.rival.element)))
  const rivalDoctrine =
    setup.rivalSide.doctrine ?? doctrineForTactic(setup.rivalTactic)
  rivalDetail.textContent = `Rival doctrine: ${
    DOCTRINE_LABELS[rivalDoctrine]
  } · ${TEMPERAMENT_LINES[setup.rivalSide.temperament]} · Seed ${battleSeed}`
  ownedCard.className = "spar-card"
  rivalCard.className = "spar-card"
  ownedCard.style.setProperty(
    "--hue",
    String(elementHue(setup.ownedSide.element)),
  )
  rivalCard.style.setProperty(
    "--hue",
    String(elementHue(setup.rivalSide.element)),
  )
  rivalCard.replaceChildren(
    cardHead(
      setup.rivalSide.element,
      setup.rivalSide.name,
      `${setup.rival.element} · ${TEMPERAMENT_LINES[setup.rivalSide.temperament]}`,
    ),
    statChips(setup.rivalSide.stats),
  )
}

/**
 * The combat-prep readout: partner card with effective stat chips and form
 * line, the kit-gate progress line, and the picker row (FR5). Called on open
 * and whenever the creature reference changes while the panel is up.
 */
export function refreshPrep(
  refs: SparPanelRefs,
  creature: Creature,
  onSetLoadout: SparHandlers["onSetLoadout"],
): void {
  const { ownedCard, progress, kitStrip, kitHint } = refs
  const species = getSpecies(creature.speciesId)
  if (!species) throw new Error(`Unknown species: ${creature.speciesId}`)

  // The owned card reads the fight's own stat line — `battleStats` is the seam
  // the spar's owned side resolves with — plus one form line under it. The
  // rival card stays form-neutral on purpose: rivals are generated fresh, so
  // they have no care history to read.
  ownedCard.style.setProperty("--hue", String(elementHue(species.element)))
  ownedCard.replaceChildren(
    cardHead(
      species.element,
      creature.name,
      `${species.displayName} · ${species.element}`,
    ),
    statChips(battleStats(creature), creature.trained),
  )
  const form = document.createElement("div")
  form.className = "spar-form"
  form.textContent = formReadout(formTier(creature))
  ownedCard.append(form)

  progress.textContent = kitProgress(creature, species)

  const chosen = loadoutOf(creature, species)
  const picker = buildKitPicker({
    species,
    creature,
    chosen: () => chosen,
    classes: {
      base: "spar-kit-move kit-line",
      locked: "spar-kit-locked",
      chosen: "spar-kit-chosen",
    },
    onToggle: (id) => {
      kitHint.textContent = ""
      const next = toggleKit(chosen, id)
      try {
        onSetLoadout?.(next)
      } catch (error) {
        kitHint.textContent = kitHintMessage(error)
      }
    },
  })
  kitStrip.replaceChildren(picker.fragment)
}
