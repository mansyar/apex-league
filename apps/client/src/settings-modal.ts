/**
 * Settings modal (coach_knowledge_20261016 Phase 5): the three floating
 * settings chips (motion / camera style / new game) consolidated into one
 * modal behind a single Settings chip. 1:1 relocation — same chips, same
 * labels, same handlers, zero new behavior. The chips keep their surface
 * classes, so the cross-surface rules stay honest: the camera row only
 * exists inside the arena (it is a battle-presentation control) and the
 * new game row only in the ranch, exactly as the floating chips did.
 */

import { SAVE_VERSION } from "@apex/sim"
import { sheetFoot, sheetHead } from "./detail/sheet"
import {
  buildHandbookEntry,
  buildPrefCluster,
  buildSettingsChips,
  buildSettingsEntry,
  buildVolumeRow,
  type SettingsChipRefs,
  settingRow,
  type VolumeBus,
} from "./settings-modal-parts"
import { icons } from "./ui/icons"
import { chip } from "./ui/kit"
import { closeModal, modalBackground, modalIcons, openModal } from "./ui/modal"

export {
  buildHandbookEntry,
  buildPrefCluster,
  buildSettingsEntry,
  type SettingsChipRefs,
  type VolumeBus,
}

export interface SettingsModalRefs {
  root: HTMLElement
  /** Show the settings modal (focus lands on the motion chip). */
  open: () => void
  /** Live chip refs — update() mirrors preference labels onto them. */
  motionChip: HTMLButtonElement
  cameraChip: HTMLButtonElement
  soundChip: HTMLButtonElement
  resetChip: HTMLButtonElement
  /** Mirror the persisted mix onto the two sliders (0..1 bus levels). */
  setVolumes: (volumes: { music: number; sfx: number }) => void
  /** Show (or clear, with "") a calm notice under the rows. */
  notice: (message: string, warn?: boolean) => void
  /** Disable import while a cup session is live. */
  setImportBlocked: (blocked: boolean) => void
}

/**
 * Build the settings modal around the chip trio. Hidden until open();
 * Escape, the backdrop, and the footer button all close it, restoring
 * focus to the opener. New game closes this modal first, then hands off
 * to the reset-confirm modal — the same deliberate two-step as before.
 */
export function buildSettingsModal(
  opts: {
    onToggleReducedMotion?: () => void
    onToggleArenaCamera?: () => void
    /** Flips the persisted audio mute toggle (save v13). */
    onToggleMuted?: () => void
    /** Opens the reset-confirm modal (built by buildResetModal). */
    onNewGame?: () => void
    /** Downloads a session-free export of the current save. */
    onDownloadSave?: () => void
    /** Handles a picked save file (parse, confirm, write). */
    onImportFile?: (file: File) => void
    /** True while a cup/battle session blocks a save swap. */
    isImportBlocked?: () => boolean
    /**
     * A volume slider moved (save v16): `commit` is false for live input and
     * true on release, so callers can audition without a save per pixel.
     */
    onVolume?: (bus: VolumeBus, value: number, commit: boolean) => void
  } = {},
): SettingsModalRefs {
  const { motionChip, cameraChip, soundChip, resetChip } = buildSettingsChips()
  motionChip.classList.add("settings-seg")
  cameraChip.classList.add("settings-seg")
  soundChip.classList.add("settings-seg")

  const root = document.createElement("div")
  root.className = "kit-modal settings-modal"
  root.classList.add("is-hidden")
  root.setAttribute("role", "dialog")
  root.setAttribute("aria-modal", "true")
  root.setAttribute("aria-label", "Settings")
  const box = document.createElement("div")
  box.className = "kit-plate kit-modal-box settings-box"

  const head = sheetHead({
    kicker: "Ranch",
    title: "Settings",
    headClass: "settings-head",
  })
  head.sub.textContent =
    "Motion, camera, sound, and save tools for this device."
  const closeIcon = document.createElement("button")
  closeIcon.type = "button"
  closeIcon.className = "kit-icon-button settings-close"
  closeIcon.setAttribute("aria-label", "Close settings")
  closeIcon.innerHTML = icons.close
  head.head.append(closeIcon)

  const body = document.createElement("div")
  body.className = "settings-body"

  const panel = document.createElement("div")
  panel.className = "kit-panel settings-panel"
  const rows = document.createElement("div")
  rows.className = "settings-rows"
  const music = buildVolumeRow(
    "Music volume",
    "Gentle background score.",
    (value) => opts.onVolume?.("music", value, false),
    (value) => opts.onVolume?.("music", value, true),
  )
  const sfx = buildVolumeRow(
    "SFX volume",
    "Impacts, chirps, and care confirmations.",
    (value) => opts.onVolume?.("sfx", value, false),
    (value) => opts.onVolume?.("sfx", value, true),
  )
  rows.append(
    settingRow(
      "Motion",
      "Camera drift, bursts, and creature flourishes.",
      motionChip,
    ),
    settingRow(
      "Camera",
      "Framing during cups and sparring bouts.",
      cameraChip,
      "settings-camera-row",
    ),
    settingRow("Sound", "Ambient ranch and battle cues.", soundChip),
    music.row,
    sfx.row,
  )
  panel.append(rows)

  // Save transfer (Phase 3): download is always safe; import is a two-step
  // replace and is refused while a cup session is live.
  const saveTool = document.createElement("div")
  saveTool.className = "settings-save"
  const saveHead = document.createElement("div")
  saveHead.className = "settings-save-head"
  const saveCopy = document.createElement("div")
  const saveTitle = document.createElement("strong")
  saveTitle.textContent = "Save tools"
  const saveMeta = document.createElement("span")
  saveMeta.className = "settings-save-meta"
  saveMeta.textContent = `Local save · schema v${SAVE_VERSION}`
  saveCopy.append(saveTitle, saveMeta)
  saveHead.append(saveCopy)
  const transfer = document.createElement("div")
  transfer.className = "settings-transfer"
  const download = chip({
    label: "Download save",
    glyph: modalIcons.download,
    variant: "dim",
    onClick: () => opts.onDownloadSave?.(),
  })
  const importChip = chip({
    label: "Import save",
    glyph: modalIcons.upload,
    variant: "dim",
    onClick: () => {
      if (importBlocked()) return
      importInput.click()
    },
  })
  const importInput = document.createElement("input")
  importInput.className = "settings-import-input"
  importInput.type = "file"
  importInput.accept = ".json,application/json"
  importInput.hidden = true
  transfer.append(download, importChip, importInput)
  saveTool.append(saveHead, transfer)

  const newGame = document.createElement("div")
  newGame.className = "kit-panel settings-newgame"
  const newGameCopy = document.createElement("div")
  newGameCopy.className = "setting-copy"
  const newGameTitle = document.createElement("strong")
  newGameTitle.textContent = "New game"
  const newGameHint = document.createElement("span")
  newGameHint.textContent = "Start a fresh ranch after a two-step confirmation."
  newGameCopy.append(newGameTitle, newGameHint)
  newGame.append(newGameCopy, resetChip)

  const notice = document.createElement("p")
  notice.className = "settings-notice"
  notice.setAttribute("role", "status")
  notice.hidden = true

  body.append(panel, saveTool, newGame, notice)

  const foot = sheetFoot({ micro: "Local settings" })
  const close = document.createElement("button")
  close.className = "kit-button"
  close.type = "button"
  close.textContent = "Done"
  foot.actions.append(close)

  let importIsBlocked = false
  const importBlocked = (): boolean => {
    importIsBlocked = opts.isImportBlocked?.() ?? false
    if (importIsBlocked) say("Finish or forfeit the cup first.", true)
    return importIsBlocked
  }
  importInput.addEventListener("change", () => {
    const file = importInput.files?.[0]
    importInput.value = ""
    if (file) opts.onImportFile?.(file)
  })

  function say(message: string, warn = false): void {
    notice.hidden = message === ""
    notice.textContent = message
    notice.classList.toggle("is-warn", warn)
  }

  motionChip.addEventListener("click", () => opts.onToggleReducedMotion?.())
  cameraChip.addEventListener("click", () => opts.onToggleArenaCamera?.())
  soundChip.addEventListener("click", () => opts.onToggleMuted?.())
  resetChip.addEventListener("click", () => {
    closeNow()
    opts.onNewGame?.()
  })

  // Open/close, focus trap, scrim-click, Escape, and return-focus are the
  // shared modal helper's (ui/modal).
  function closeNow(): void {
    closeModal(root)
  }
  close.addEventListener("click", closeNow)
  closeIcon.addEventListener("click", closeNow)

  box.append(head.head, body, foot.foot)
  root.append(box)
  return {
    root,
    open: () => {
      say("")
      importIsBlocked = opts.isImportBlocked?.() ?? false
      importChip.disabled = importIsBlocked
      importChip.setAttribute("aria-disabled", String(importIsBlocked))
      openModal(root, {
        box,
        initialFocus: motionChip,
        background: modalBackground(root),
      })
    },
    motionChip,
    cameraChip,
    soundChip,
    resetChip,
    setVolumes: ({ music: musicLevel, sfx: sfxLevel }) => {
      music.sync(musicLevel)
      sfx.sync(sfxLevel)
    },
    notice: say,
    setImportBlocked: (blocked) => {
      importIsBlocked = blocked
      importChip.disabled = blocked
      importChip.setAttribute("aria-disabled", String(blocked))
    },
  }
}
