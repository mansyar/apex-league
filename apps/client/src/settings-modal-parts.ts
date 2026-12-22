/**
 * Settings modal parts: the preference chips, the volume/setting rows, and the
 * rail entries. Split from `settings-modal.ts` to keep both modules under the
 * 12 KB client cap; the public surface stays on `settings-modal.ts`.
 */

import { shellIcons } from "./hud/icons"
import {
  arenaCameraAccessibleLabel,
  arenaCameraLabel,
  volumePercent,
} from "./hud/settings"
import { chip } from "./ui/kit"

/** The settings chip trio plus the cluster wrapper they float in. */
export interface SettingsChipRefs {
  motionWrap: HTMLElement
  motionChip: HTMLButtonElement
  cameraChip: HTMLButtonElement
  soundChip: HTMLButtonElement
  resetChip: HTMLButtonElement
}

/**
 * Build the three settings chips. Handlers are optional: the design mock
 * wires its own live toggle, while the settings modal attaches listeners
 * itself (the modal owns close-then-open for the reset flow).
 */
export function buildSettingsChips(
  opts: {
    onToggleReducedMotion?: () => void
    onToggleArenaCamera?: () => void
    /** Flips the persisted audio mute toggle (save v13). */
    onToggleMuted?: () => void
    /** Opens the reset-confirm modal (built by buildResetModal). */
    onNewGame?: () => void
  } = {},
): SettingsChipRefs {
  const motionChip = chip({
    label: "Motion: full",
    variant: "dim",
    onClick: opts.onToggleReducedMotion,
  })
  const motionWrap = document.createElement("div")
  motionWrap.className = "hud-motion"
  motionWrap.append(motionChip)

  const cameraChip = chip({
    label: arenaCameraLabel("spectator"),
    variant: "dim",
    onClick: opts.onToggleArenaCamera,
  })
  cameraChip.classList.add("camera-chip")
  cameraChip.setAttribute("aria-label", arenaCameraAccessibleLabel("spectator"))
  motionWrap.append(cameraChip)
  const soundChip = chip({
    label: "Sound: on",
    variant: "dim",
    onClick: opts.onToggleMuted,
  })
  soundChip.classList.add("sound-chip")
  motionWrap.append(soundChip)
  const resetChip = chip({
    label: "New game",
    variant: "dim",
    onClick: opts.onNewGame,
  })
  // Ranch-only: the arena hide-list targets this class.
  resetChip.classList.add("new-game-chip")
  motionWrap.append(resetChip)
  return { motionWrap, motionChip, cameraChip, soundChip, resetChip }
}

/** Which audio bus a slider edits (save v16). */
export type VolumeBus = "music" | "sfx"

/** One labeled 0-100 volume row; `input` is live, `change` is the commit. */
export function buildVolumeRow(
  labelText: string,
  hintText: string,
  onInput: (value: number) => void,
  onChange: (value: number) => void,
): { row: HTMLElement; sync: (value: number) => void } {
  const row = document.createElement("div")
  row.className = "setting-row"
  const copy = document.createElement("div")
  copy.className = "setting-copy"
  const label = document.createElement("strong")
  label.textContent = labelText
  const hint = document.createElement("span")
  hint.textContent = hintText
  copy.append(label, hint)
  const control = document.createElement("div")
  control.className = "settings-slider-row"
  const slider = document.createElement("input")
  slider.className = "kit-slider settings-volume-slider"
  slider.type = "range"
  slider.min = "0"
  slider.max = "100"
  slider.step = "1"
  slider.value = "100"
  slider.setAttribute("aria-label", labelText)
  const value = document.createElement("output")
  value.className = "settings-volume-value"
  value.textContent = "100%"
  slider.addEventListener("input", () => {
    value.textContent = `${slider.value}%`
    onInput(Number(slider.value) / 100)
  })
  slider.addEventListener("change", () => onChange(Number(slider.value) / 100))
  control.append(slider, value)
  row.append(copy, control)
  return {
    row,
    sync: (level) => {
      const percent = volumePercent(level)
      slider.value = String(percent)
      value.textContent = `${percent}%`
    },
  }
}

/** One settings row: titled copy on the left, its control on the right. */
export function settingRow(
  titleText: string,
  hintText: string,
  control: HTMLElement,
  rowClass = "",
): HTMLElement {
  const row = document.createElement("div")
  row.className = rowClass ? `setting-row ${rowClass}` : "setting-row"
  const copy = document.createElement("div")
  copy.className = "setting-copy"
  const title = document.createElement("strong")
  title.textContent = titleText
  const hint = document.createElement("span")
  hint.textContent = hintText
  copy.append(title, hint)
  row.append(copy, control)
  return row
}

/**
 * The rail's Handbook entry: the Book glyph + short label, accessible name
 * "Coach's Handbook". Class hooks stay so the shell and tests share one seam.
 */
export function buildHandbookEntry(
  openHandbook: () => void,
): HTMLButtonElement {
  const entry = chip({
    label: "Book",
    glyph: shellIcons.book,
    variant: "dim",
    onClick: openHandbook,
  })
  entry.classList.add("handbook-chip", "rail-entry")
  entry.title = "Coach's Handbook"
  entry.setAttribute("aria-label", "Coach's Handbook")
  return entry
}

/** The rail's Settings entry: the Gear glyph + short label. */
export function buildSettingsEntry(
  openSettings: () => void,
): HTMLButtonElement {
  const entry = chip({
    label: "Gear",
    glyph: shellIcons.gear,
    variant: "dim",
    onClick: openSettings,
  })
  entry.classList.add("settings-chip", "rail-entry")
  entry.title = "Settings"
  entry.setAttribute("aria-label", "Settings")
  return entry
}

/**
 * The top-left preference cluster: the Settings entry chip and the
 * Handbook entry chip inside the shared `.hud-motion` wrapper. Kept for the
 * dev-only mock page; the live shell builds the rail entries above.
 */
export function buildPrefCluster(
  openSettings: () => void,
  openHandbook: () => void,
): HTMLElement {
  const wrap = document.createElement("div")
  wrap.className = "hud-motion"
  const settingsChip = chip({
    label: "Settings",
    variant: "dim",
    onClick: openSettings,
  })
  settingsChip.classList.add("settings-chip")
  const handbookChip = chip({
    label: "Handbook",
    variant: "dim",
    onClick: openHandbook,
  })
  handbookChip.classList.add("handbook-chip")
  wrap.append(settingsChip, handbookChip)
  return wrap
}
