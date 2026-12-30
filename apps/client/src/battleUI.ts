import {
  type BattleResult,
  type Creature,
  DOCTRINE_IDS,
  type DoctrineId,
  getFrameData,
  getMove,
  getSpecies,
  type LifeStage,
  MOVE_TIER3_DAYS,
  type MoveDef,
  requiredTierDays,
  type SpeciesDef,
  type Tactic,
} from "@apex/sim"
import type { PlaybackSpeed } from "./playbackSpeed"
import type { FightCasting } from "./staging"

/** Lower-third subline: what the fight ended on, in announcer voice.
 * Shared verbatim by the spar results screen and the cup results screen. */
export function reasonLine(verdict: Readonly<BattleResult>): string {
  if (verdict.reason === "time") return "The clock ran out on this one."
  if (verdict.reason === "double_ko")
    return "A double down — both went out together."
  return "A knockout finish."
}

/**
 * The side key with the most remaining hp, resolved by the same strict-
 * greater scan both flows used inline (an exact tie falls to the first
 * entry of `finalHp`). Returns null when the record is empty — every-hp-
 * zero still resolves, matching the tie rule.
 */
export function winningSideKey(verdict: Readonly<BattleResult>): string | null {
  let best = -Infinity
  let key: string | null = null
  for (const [side, hp] of Object.entries(verdict.finalHp)) {
    if (hp > best) {
      best = hp
      key = side
    }
  }
  return key
}

/** One arena fighter: species-resolved archetype plus the visual seed. */
export type CastFighter = FightCasting["owned"]

/**
 * Resolve one side of a fight into an arena cast. Throws when the species
 * is unknown - the message names the flow so each screen keeps its own
 * wording (cannot cast the spar / cannot cast the cup match).
 */
export function castFighter(input: {
  speciesId: string
  name: string
  seed: number
  key?: string
  stage?: LifeStage
  branch?: string | null
  context: string
}): CastFighter {
  const species = getSpecies(input.speciesId)
  if (!species) {
    throw new Error(`Unknown species: cannot cast ${input.context}`)
  }
  return {
    archetypeId: species.archetypeId,
    seed: input.seed,
    name: input.name,
    key: input.key,
    stage: input.stage,
    element: species.element,
    ...(input.branch !== undefined ? { branch: input.branch } : {}),
  }
}

/**
 * The min-2/max-4 kit toggle both pickers enforce (directly in the cup's
 * local picks; through sim validation in the spar). Returns the next
 * selection, or null when the move would break the bounds.
 */
export function toggleKitChoice(
  chosen: readonly string[],
  id: string,
  min: number,
  max: number,
): string[] | null {
  if (chosen.includes(id)) {
    if (chosen.length <= min) return null
    return chosen.filter((m) => m !== id)
  }
  if (chosen.length >= max) return null
  return [...chosen, id]
}

export interface KitPickerClasses {
  /** Unselected move class, e.g. spar-kit-move or cup-pick. */
  base: string
  /** Suffix class for a locked (untrained) move. */
  locked: string
  /** Suffix class for a chosen move. */
  chosen: string
}

/**
 * One plain-language line of a move's combat stats: power, hit chance,
 * recovery. Recovery is the engine's authored tail in ms, read from the frame
 * table the continuous engine paces moves with — the legacy `cooldown` field
 * counts actions under the frozen gauge clock and nothing on the live path
 * reads it, so it is not shown. A move with no frame row shows power and
 * accuracy only rather than a number the engine does not use. With
 * `daysToUnlock` set the line leads with the lock ("Unlocks in 3 days · …"),
 * so a locked row still tells the coach what they are waiting for. Pure
 * string — both kit pickers render it.
 */
export function moveStatLine(
  move: MoveDef,
  daysToUnlock?: number,
  evolutionUnlocks = false,
): string {
  const row = getFrameData(move.id)
  const base = `Power ${move.power} · Accuracy ${move.accuracy}%`
  const stats = row ? `${base} · Recovery ${row.recoveryMs} ms` : base
  if (daysToUnlock === undefined) return stats
  const days = daysToUnlock === 1 ? "1 day" : `${daysToUnlock} days`
  const gate = evolutionUnlocks
    ? `Unlocks in ${days} or on evolution`
    : `Unlocks in ${days}`
  return `${gate} · ${stats}`
}

/**
 * Build the kit picker rows for one creature's species kit. Pure DOM
 * assembly - the caller owns state: read the selection through chosen
 * and commit changes in onToggle (spar delegates to sim validation and
 * surfaces a rejection hint; cup clamps locally via toggleKitChoice and
 * re-renders). Each row shows the move name over a plain-language stat
 * line; a locked row leads its stat line with the unlock day. Returns a
 * fragment so the caller decides placement (spar replaceChildren on a
 * bare strip; cup appends into a shared card).
 */
export function buildKitPicker(options: {
  species: SpeciesDef
  creature: Creature
  chosen: () => readonly string[]
  classes: KitPickerClasses
  onToggle: (id: string) => void
}): { fragment: DocumentFragment; rows: HTMLButtonElement[] } {
  const { species, creature } = options
  const chosen = options.chosen()
  const fragment = document.createDocumentFragment()
  const rows: HTMLButtonElement[] = []
  species.kit.forEach((id, index) => {
    const move = getMove(id)
    const name = move?.displayName ?? id
    const required = requiredTierDays(index, creature.stage)
    const locked = creature.trainingDays < required
    const row = document.createElement("button")
    row.type = "button"
    row.className = locked
      ? `${options.classes.base} ${options.classes.locked}`
      : chosen.includes(id)
        ? `${options.classes.base} ${options.classes.chosen}`
        : options.classes.base
    const nameEl = document.createElement("span")
    nameEl.className = "kit-move-name"
    nameEl.textContent = name
    row.append(nameEl)
    if (move) {
      const statEl = document.createElement("span")
      statEl.className = "kit-move-stat"
      statEl.textContent = moveStatLine(
        move,
        locked ? required - creature.trainingDays : undefined,
        locked && required === MOVE_TIER3_DAYS && creature.stage === "baby",
      )
      row.append(statEl)
    }
    row.disabled = locked
    if (!locked) {
      row.addEventListener("click", () => options.onToggle(id))
    }
    rows.push(row)
    fragment.append(row)
  })
  return { fragment, rows }
}

export interface ChoiceButton<T extends string> {
  button: HTMLButtonElement
  value: T
}

/** A choice row's shape, shared by tactics and doctrines. */
export interface ChoiceRowOptions<T extends string> {
  /** Class for the row container itself (`spar-tactics` / `cup-tactic-row`). */
  rowClass: string
  values: readonly T[]
  describe: (value: T) => {
    label: string
    preview?: string
    labelClass?: string
    previewClass?: string
  }
  classes: { base: string; on?: string }
  initialOn?: T
  onPick: (value: T) => void
}

/**
 * Build a choice row shared by the spar (label + preview, click starts the
 * fight) and the cup (plain labels, select-then-go). When onClass is given
 * the factory owns the .on selection state; without it buttons stay
 * stateless and every click goes to onPick.
 */
export function buildChoiceRow<T extends string>(
  options: ChoiceRowOptions<T>,
): { row: HTMLDivElement; buttons: ChoiceButton<T>[] } {
  const row = document.createElement("div")
  row.className = options.rowClass
  const buttons: ChoiceButton<T>[] = []
  for (const value of options.values) {
    const button = document.createElement("button")
    button.type = "button"
    button.className = options.classes.base
    const described = options.describe(value)
    if (described.preview !== undefined) {
      const label = document.createElement("span")
      label.className = described.labelClass ?? ""
      label.textContent = described.label
      const preview = document.createElement("span")
      preview.className = described.previewClass ?? ""
      preview.textContent = described.preview
      button.append(label, preview)
    } else {
      button.textContent = described.label
    }
    button.addEventListener("click", () => {
      if (options.classes.on) {
        for (const { button: selected } of buttons) {
          selected.classList.toggle(options.classes.on, selected === button)
        }
      }
      options.onPick(value)
    })
    buttons.push({ button, value })
    row.append(button)
  }
  if (options.initialOn && options.classes.on) {
    const first = buttons.find((b) => b.value === options.initialOn)
    first?.button.classList.add(options.classes.on)
  }
  return { row, buttons }
}

/** A tactic button, kept for callers that still speak the legacy names. */
export interface TacticButton extends ChoiceButton<Tactic> {
  tactic: Tactic
}

/** The legacy two-button tactic row (kept until Phase 5's migration). */
export function buildTacticRow(
  options: Omit<ChoiceRowOptions<Tactic>, "values">,
): { row: HTMLDivElement; buttons: TacticButton[] } {
  const { row, buttons } = buildChoiceRow<Tactic>({
    ...options,
    values: ["balanced", "specials"],
  })
  return {
    row,
    buttons: buttons.map((entry) => ({ ...entry, tactic: entry.value })),
  }
}

/** The four-doctrine row the spar and the cup use (FR-11). */
export function buildDoctrineRow(
  options: Omit<ChoiceRowOptions<DoctrineId>, "values">,
): { row: HTMLDivElement; buttons: ChoiceButton<DoctrineId>[] } {
  return buildChoiceRow<DoctrineId>({ ...options, values: DOCTRINE_IDS })
}

/**
 * Focus trapping now lives in `ui/focus.ts` (disabled controls skipped,
 * more focusable roles); kept re-exported so existing overlays and their
 * imports keep one entry point.
 */
export { focusTrap } from "./ui/focus"

/**
 * What a speed button should show: the driver's own toggle speeds, plus
 * "paced" for a paced run's start state (which reads as normal speed).
 */
export type SpeedButtonMode = PlaybackSpeed | "paced"

/**
 * Fast-forward toggle copy + pressed state, shared by the spar and cup
 * playback controls so the two never drift (mode is the driver's pace).
 */
export function renderSpeedButton(
  button: HTMLButtonElement,
  mode: SpeedButtonMode,
): void {
  const fast = mode === "fast"
  button.textContent = fast ? "Normal speed" : "Fast-forward"
  button.setAttribute("aria-pressed", fast ? "true" : "false")
}

/** Pause/replay controls: split into battlePause.ts for the 16 KB module cap,
 * re-exported here so both battle chromes keep one import surface. */
export {
  buildPlaybackPill,
  createPausePresenter,
  type PauseButtonState,
  type PausePresenter,
  pauseButtonView,
  renderPauseButton,
} from "./battlePause"
