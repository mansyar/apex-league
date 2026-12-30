/**
 * The coaching room (cup_module_refactor_20261018 FR3): the fighter and
 * scouting cards, the kit picker and the tactic call. Relocated verbatim
 * from `createCup` — the pick bounds and labels live in battleUI, the
 * fresh-picks decision in view-models (initialPicks).
 */
import {
  battleStats,
  type Creature,
  getMove,
  getSpecies,
  RULE_IDS,
  RULE_LABELS,
  type RuleId,
} from "@apex/sim"
import {
  buildChoiceRow,
  buildDoctrineRow,
  buildKitPicker,
  toggleKitChoice,
} from "../battleUI"
import { elementHue } from "../element"
import { formRead } from "../hud/copy-care"
import { DOCTRINE_LABELS, DOCTRINE_PREVIEWS } from "../spar/copy"
import { CHOICE_VERB_THIRD, MOVE_NOUN } from "../spar/loadout-vm"
import { crest } from "../ui/kit"
import type { CupShared } from "./shared"
import { coachTabLabel, initialPicks } from "./view-models"

const STAT_KEYS = [
  ["HP", "hp"],
  ["ATK", "atk"],
  ["DEF", "def"],
  ["SPD", "spd"],
] as const

/** Create the coaching room over the shared cup context. */
export function createCoachRoom(shared: CupShared): {
  statRow(label: string, value: number, max?: number): HTMLElement
  openCoach(): void
  closeCoach(): void
} {
  const { mem } = shared
  const { coachTab, fighterCard, rivalCard, kitCard } = shared.coach
  let opener: HTMLElement | null = null

  const statRow = (label: string, value: number): HTMLElement => {
    const cell = document.createElement("div")
    cell.className = "cup-stat"
    const name = document.createElement("span")
    name.className = "cup-stat-name"
    name.textContent = label
    const num = document.createElement("strong")
    num.className = "cup-stat-num"
    num.textContent = String(value)
    cell.append(name, num)
    return cell
  }

  /** Card head: element crest, gold kicker and the Gloock name. */
  const cardHead = (
    element: string,
    kicker: string,
    name: string,
  ): HTMLElement => {
    const head = document.createElement("div")
    head.className = "cup-card-head"
    const badge = crest(element)
    badge.classList.add("cup-card-crest")
    const title = document.createElement("div")
    title.className = "cup-card-title"
    const eyebrow = document.createElement("span")
    eyebrow.className = "cup-card-kicker"
    eyebrow.textContent = kicker
    const strong = document.createElement("strong")
    strong.className = "cup-fighter-name"
    strong.textContent = name
    title.append(eyebrow, strong)
    head.append(badge, title)
    return head
  }

  const speciesLine = (text: string): HTMLElement => {
    const line = document.createElement("div")
    line.className = "cup-fighter-species"
    line.textContent = text
    return line
  }

  const sectionTitle = (text: string): HTMLElement => {
    const title = document.createElement("div")
    title.className = "cup-card-title tactic"
    title.textContent = text
    return title
  }

  /**
   * The form line (FR-14): the tier word in a chip, the sim's own consequence
   * sentence beside it, and — only for a sick partner — the sentence that
   * explains why the tier is pinned. Wording is `formRead`'s (the sim's copy),
   * never a second copy, so the coach room cannot drift from the fight.
   */
  const formRow = (creature: Creature): HTMLElement => {
    const view = formRead(creature)
    const row = document.createElement("div")
    row.className = "cup-form"
    const word = document.createElement("span")
    word.className = "cup-form-tier"
    word.textContent = view.label
    const line = document.createElement("span")
    line.className = "cup-form-line"
    line.textContent = view.line
    row.append(word, line)
    if (view.sickNote !== null) {
      const note = document.createElement("span")
      note.className = "cup-form-line"
      note.textContent = view.sickNote
      row.append(note)
    }
    return row
  }

  const openCoach = (): void => {
    if (!mem.state?.creature || !mem.session || !mem.pendingId) return
    opener =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    const creature = mem.state.creature
    const opponent = mem.session.nextOpponent
    if (!opponent) return
    const cs = getSpecies(creature.speciesId)
    const rs = getSpecies(opponent.speciesId)
    if (!cs || !rs) throw new Error("Unknown species: cannot open the coach")
    const entry = shared.matchOf(mem.pendingId)
    if (!entry) return
    coachTab.textContent = coachTabLabel(entry.label)
    mem.picks = initialPicks(creature)

    // Your fighter card.
    fighterCard.replaceChildren()
    fighterCard.append(
      cardHead(cs.element, "Your fighter", creature.name),
      speciesLine(`${cs.displayName} · ${cs.element}`),
    )
    // The numbers the fight will actually use: `battleStats` is the same seam
    // the owned side of a spar and the cup entry snapshot resolve with, so the
    // readout above the form line cannot disagree with the arena.
    const fight = battleStats(creature)
    const fStats = document.createElement("div")
    fStats.className = "cup-stats"
    for (const [label, key] of STAT_KEYS) {
      fStats.append(statRow(label, fight[key]))
    }
    fighterCard.append(fStats, formRow(creature))

    // Rival scouting card (tactic withheld — that is the scouting tension).
    rivalCard.replaceChildren()
    rivalCard.append(
      cardHead(rs.element, "Scouting report", opponent.name),
      speciesLine(`${rs.displayName} · ${rs.element}`),
    )
    const rStats = document.createElement("div")
    rStats.className = "cup-stats"
    for (const [label, key] of STAT_KEYS) {
      rStats.append(statRow(label, opponent.stats[key]))
    }
    const rKit = document.createElement("div")
    rKit.className = "cup-kit-list"
    for (const id of rs.kit) {
      const move = getMove(id)
      const row = document.createElement("div")
      row.className = "cup-kit-move kit-line"
      const dot = document.createElement("span")
      dot.className = "cup-move-dot"
      dot.style.background = `hsl(${elementHue(move?.element ?? rs.element)} 70% 60%)`
      const name = document.createElement("span")
      name.className = "cup-move-name"
      name.textContent = move?.displayName ?? id
      const meta = document.createElement("small")
      meta.className = "cup-move-meta"
      meta.textContent = move ? `PWR ${move.power}` : ""
      row.append(dot, name, meta)
      rKit.append(row)
    }
    const rTactic = document.createElement("div")
    rTactic.className = "cup-tactic-unknown"
    rTactic.textContent = `${CHOICE_VERB_THIRD} four of these six — tactic unknown, watch the first exchanges.`
    rivalCard.append(rStats, rKit, rTactic)

    // Your moves card: picker + tactic call.
    kitCard.replaceChildren()
    const kHead = cardHead(cs.element, "Equipped", `Your ${MOVE_NOUN}`)
    const kitCount = document.createElement("span")
    kitCount.className = "cup-kit-count"
    kHead.append(kitCount)
    kitCard.append(kHead)
    const kitRows: HTMLElement[] = []
    const renderKit = (): void => {
      const picks = mem.picks
      if (!picks) return
      const chosen = picks.loadout
      kitCount.textContent = `${chosen.length} of ${cs.kit.length} equipped`
      for (const row of kitRows) row.remove()
      kitRows.length = 0
      const picker = buildKitPicker({
        species: cs,
        creature,
        chosen: () => chosen,
        classes: { base: "cup-pick", locked: "locked", chosen: "on" },
        onToggle: (id) => {
          const live = mem.picks
          if (!live) return
          const next = toggleKitChoice(live.loadout, id, 2, 4)
          if (next) {
            live.loadout = next
            renderKit()
          }
        },
      })
      kitRows.push(...picker.rows)
      kitCard.append(picker.fragment)
    }
    renderKit()
    kitCard.append(sectionTitle("Doctrine"))
    const { row: tacticRow } = buildDoctrineRow({
      rowClass: "cup-tactic-row",
      describe: (d) => ({
        label: DOCTRINE_LABELS[d],
        preview: DOCTRINE_PREVIEWS[d],
        labelClass: "cup-tactic-label",
        previewClass: "cup-tactic-preview",
      }),
      classes: { base: "cup-tactic kit-line", on: "on" },
      initialOn: "press",
      onPick: (d) => {
        if (mem.picks) mem.picks.doctrine = d
      },
    })
    kitCard.append(tacticRow)
    kitCard.append(sectionTitle("Coach's note"))
    const { row: noteRow } = buildChoiceRow<"none" | RuleId>({
      rowClass: "cup-rule-row",
      values: ["none", ...RULE_IDS],
      describe: (r) => ({ label: r === "none" ? "No note" : RULE_LABELS[r] }),
      classes: { base: "cup-tactic cup-note-chip kit-line", on: "on" },
      initialOn: "none",
      onPick: (r) => {
        if (mem.picks) mem.picks.rule = r === "none" ? null : r
      },
    })
    kitCard.append(noteRow)

    shared.showScreen("coach")
    shared.handlers.onPresentationCue?.({ kind: "navigate" })
    // The coaching room is a screen change, not a modal: hand focus to its
    // back control so keyboard players can act without tabbing the HUD.
    // preventScroll keeps the sheet at its header on phone scroll tiers.
    shared.coach.coachBack.focus({ preventScroll: true })
  }

  const closeCoach = (): void => {
    shared.showScreen("bracket")
    shared.handlers.onPresentationCue?.({ kind: "navigate" })
    if (opener?.isConnected) opener.focus()
    opener = null
  }

  return { statRow, openCoach, closeCoach }
}
