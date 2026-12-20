/**
 * Raising page: direction-only coach guidance, then the shipped training
 * system — the four programs, the energy gate, breakthrough nights, and form.
 * Every number and every tier sentence is read from the sim, so the page
 * teaches exactly what the ranch and the arena do. Espresso layout: two
 * stacks of cards (notes/programs/breakthroughs and form/perks/discoveries).
 */

import {
  EXHAUSTED_ENERGY,
  FORM_COPY,
  HEAD_START_AP_BONUS,
  HEAD_START_DAYS,
  PRESTIGE_CHAMPION_STABLE,
  PRESTIGE_REFINED_BLOOD,
  REFINED_INHERITANCE_FRACTION,
  SICK_HEALTH,
  TRAINING_CAP,
  TRAINING_ENERGY_COST,
  TRAINING_PROGRAMS,
} from "@apex/sim"
import { RETIRE_PAST } from "../graduation/copy"
import { CONDITION_UNWELL, statLabel } from "../hud/copy-care"
import { card, ruleRow, tip } from "./common"
import { buildDiscovery } from "./discovery"

/** Raising guidance: direction-only coach voice, nothing spoiled. */
const RAISING_GUIDANCE: ReadonlyArray<string> = [
  "A healthy partner trains better — watch Energy and Health before a session.",
  "Training adds up: every session leaves a mark your partner keeps for life.",
  `Strong bonds carry on — a ${RETIRE_PAST} partner leaves an inheritance floor for the next egg.`,
  "Evolution comes with time and cups. Watch for the coach's hints.",
]

/**
 * The shipped training system (FR-15): one row per program, built from the
 * catalog's own label, blurb, primary, and trickle — never a second copy.
 */
function buildPrograms(host: HTMLElement): void {
  const programs = card("Training programs")
  for (const program of TRAINING_PROGRAMS) {
    programs.append(
      ruleRow(
        program.label,
        `${program.blurb} ${statLabel(program.primary)} +1 a paying night.`,
      ),
    )
  }
  programs.append(
    tip(
      `A paying night costs ${TRAINING_ENERGY_COST} Energy, and needs ${EXHAUSTED_ENERGY} Energy or more before recovery to count. A sick or starving night, or a night under that mark, pays nothing and costs nothing.`,
    ),
  )
  host.append(programs)
}

/** Breakthrough cadence: every third trained night, both stats capped. */
function buildBreakthroughs(host: HTMLElement): void {
  const breakthroughs = card("Breakthrough nights")
  breakthroughs.append(
    tip(
      `Every third trained night adds +1 to the program's trickle stat as well. Trained stats stop at +${TRAINING_CAP}.`,
    ),
  )
  host.append(breakthroughs)
}

/**
 * Form (FR-14, FR-15): the four tiers with their ATK consequence in the sim's
 * own words, plus the sickness pin. Only ATK moves; HP, DEF, and SPD do not.
 */
function buildForm(host: HTMLElement): void {
  const form = card("Form")
  form.append(
    tip(
      "Form reads mood, bond, and health, and it moves ATK only. The fight and every preview use these numbers, so what you read here is what the arena rolls.",
    ),
  )
  for (const copy of Object.values(FORM_COPY)) {
    form.append(ruleRow(copy.label, copy.line))
  }
  form.append(
    ruleRow(
      CONDITION_UNWELL,
      `A partner under ${SICK_HEALTH} Health is Sluggish whatever its mood.`,
    ),
  )
  host.append(form)
}

export function buildRaising(panel: HTMLElement): void {
  const layout = document.createElement("div")
  layout.className = "handbook-raising-grid"
  const left = document.createElement("div")
  left.className = "handbook-stack"
  const right = document.createElement("div")
  right.className = "handbook-stack"

  const notes = card("Coach's notes")
  for (const line of RAISING_GUIDANCE) notes.append(tip(line))
  left.append(notes)
  buildPrograms(left)
  buildBreakthroughs(left)

  buildForm(right)
  buildPerks(right)
  const discoveries = document.createElement("div")
  discoveries.className = "handbook-card"
  buildDiscovery(discoveries)
  right.append(discoveries)

  layout.append(left, right)
  panel.append(layout)
}

/** Milestone perks (FR-6): the newer prestige perks in the sim's numbers. */
function buildPerks(host: HTMLElement): void {
  const perks = card("Milestone perks")
  perks.append(
    ruleRow(
      "Refined Blood",
      `From prestige ${PRESTIGE_REFINED_BLOOD}, a bred egg's stronger parent passes ${REFINED_INHERITANCE_FRACTION} of its stats instead of 0.5.`,
    ),
    ruleRow(
      "Champion Stable",
      `From prestige ${PRESTIGE_CHAMPION_STABLE}, the hatchling gains +${HEAD_START_AP_BONUS} max AP for its first ${HEAD_START_DAYS} days, and the hatch mutation can reach +3.`,
    ),
  )
  host.append(perks)
}
