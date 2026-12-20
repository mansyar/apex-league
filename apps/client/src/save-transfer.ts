import {
  type CupSession,
  getSpecies,
  type SaveData,
  type SaveImportReason,
} from "@apex/sim"
import { TIER_NAME } from "./tier-name"
import { chip } from "./ui/kit"
import { closeModal, modalBackground, modalIcons, openModal } from "./ui/modal"

/**
 * Save transfer helpers (release_polish_20261018 Phase 3).
 *
 * The parsing/validation core lives in the sim (`inspectSaveImport`); this
 * module owns the player-facing copy and the confirmation dialog so the UI can
 * stay calm and explicit about a destructive replace.
 */

/** Why a transfer is refused: the sim's import verdicts plus "mid-battle". */
export type TransferReason = SaveImportReason | "busy"

/** Import only while idle — a live cup session is presentation state. */
export function importBlocked(session: CupSession | null): boolean {
  return session !== null
}

/** Calm coach copy for every refusal path. */
export function transferNotice(reason: TransferReason): string {
  switch (reason) {
    case "busy":
      return "Finish or forfeit the cup first — saves can't swap mid-battle."
    case "future-version":
      return "That save is from a newer version of Apex League."
    case "malformed":
      return "That file isn't an Apex League save."
    case "invalid":
      return "That save is damaged — nothing was changed."
  }
}

/** One-line description of the file the player is about to adopt. */
export function importSummary(data: SaveData): string {
  const { state } = data
  const partner = state.creature?.name ?? "no partner yet"
  const cups = state.cupsWon
  return `Day ${state.day} · ${partner} · Gen ${state.lineage.generation} · ${cups} ${cups === 1 ? "cup" : "cups"}`
}

/** One labeled fact row in the replace-save dialog. */
export interface ImportSummaryRow {
  label: string
  value: string
}

/** The imported save's own file stamp, in a stable UTC form. */
export function savedOnLabel(savedAt: number): string {
  if (!Number.isFinite(savedAt) || savedAt <= 0) return "Unknown"
  const iso = new Date(savedAt).toISOString()
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`
}

/**
 * The imported save's facts as labeled rows: partner, generation/cups,
 * ladder standing and file stamp — every value read from the file itself.
 */
export function importSummaryRows(data: SaveData): ImportSummaryRow[] {
  const { state } = data
  const creature = state.creature
  const species = creature
    ? (getSpecies(creature.speciesId)?.displayName ?? creature.speciesId)
    : null
  const cups = state.cupsWon
  const ladder = state.ladder
  return [
    {
      label: "Imported partner",
      value: creature ? `${creature.name} · ${species}` : "No partner yet",
    },
    {
      label: "Generation",
      value: `Gen ${state.lineage.generation} · ${cups} ${cups === 1 ? "cup" : "cups"}`,
    },
    {
      label: "Ladder",
      value: `${TIER_NAME[ladder.tier]} ${ladder.subTier} · ${ladder.points} pts`,
    },
    { label: "Saved on", value: savedOnLabel(data.savedAt) },
  ]
}

export interface ImportModalRefs {
  root: HTMLElement
  /** Show the confirm step for a validated save; nothing is written yet. */
  ask: (data: SaveData) => void
  close: () => void
}

export interface ImportModalOptions {
  /** The current ranch's one-line summary, or null when none is stored. */
  currentSummary?: () => string | null
}

/**
 * Replace-save confirmation: a deliberate two-step mirroring the reset modal.
 * The caller only sees `onConfirm` after the player explicitly accepts.
 */
export function buildImportModal(
  onConfirm: (data: SaveData) => void,
  options: ImportModalOptions = {},
): ImportModalRefs {
  const root = document.createElement("div")
  root.className = "kit-modal import-modal"
  root.classList.add("is-hidden")
  root.setAttribute("role", "dialog")
  root.setAttribute("aria-modal", "true")
  root.setAttribute("aria-label", "Replace save")

  const box = document.createElement("div")
  box.className = "kit-plate kit-modal-box dialog-box import-box"
  const icon = document.createElement("div")
  icon.className = "dialog-icon"
  icon.setAttribute("aria-hidden", "true")
  icon.innerHTML = modalIcons.upload
  const kicker = document.createElement("p")
  kicker.className = "dialog-kicker"
  kicker.textContent = "Save transfer"
  const title = document.createElement("h2")
  title.className = "kit-modal-title dialog-title"
  title.textContent = "Replace this save?"
  const text = document.createElement("p")
  text.className = "kit-modal-text dialog-copy"
  const summary = document.createElement("div")
  summary.className = "import-summary"
  const current = document.createElement("p")
  current.className = "dialog-copy dialog-current"
  const actions = document.createElement("div")
  actions.className = "kit-modal-actions dialog-actions"
  const cancel = chip({
    label: "Keep this save",
    variant: "dim",
    onClick: () => close(),
  })
  const confirm = document.createElement("button")
  confirm.className = "kit-button kit-button-danger"
  confirm.type = "button"
  confirm.textContent = "Replace save"
  actions.append(cancel, confirm)
  box.append(icon, kicker, title, text, summary, current, actions)
  root.append(box)

  let pending: SaveData | null = null

  // Open/close, focus trap, scrim-click, Escape, and return-focus are the
  // shared modal helper's (ui/modal).
  function close(): void {
    closeModal(root)
    pending = null
  }

  function summaryRow(row: ImportSummaryRow): HTMLElement {
    const item = document.createElement("div")
    item.className = "summary-row"
    const label = document.createElement("span")
    label.textContent = row.label
    const value = document.createElement("strong")
    value.textContent = row.value
    item.append(label, value)
    return item
  }

  function ask(data: SaveData): void {
    pending = data
    text.textContent = `${importSummary(data)} — this replaces your current ranch.`
    summary.replaceChildren(...importSummaryRows(data).map(summaryRow))
    const existing = options.currentSummary?.() ?? null
    current.textContent =
      existing === null
        ? "No current ranch is stored on this device yet. The imported file becomes the local save."
        : `Your current ranch (${existing}) is replaced. The imported file becomes the local save.`
    openModal(root, {
      box,
      initialFocus: confirm,
      background: modalBackground(root),
    })
  }

  confirm.addEventListener("click", () => {
    const data = pending
    close()
    if (data) onConfirm(data)
  })

  return { root, ask, close }
}
