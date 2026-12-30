import { buildCreatureDetail } from "../creature-detail"
import { buildGiftChip, buildGiftModal } from "../gift"
import { buildHandbook } from "../handbook"
import {
  buildHandbookEntry,
  buildSettingsEntry,
  buildSettingsModal,
} from "../settings-modal"
import { buildStableChip, buildStableModal } from "../stable"
import { buildCommandDock, guardBlockedTap } from "./dock"
import { rescueFocus } from "./focus-rescue"
import { assembleOverflow, buildOverflow } from "./overflow"
import { createPanelAccordion, type PanelTier } from "./panel-accordion"
import {
  buildCreaturePlate,
  buildLineagePlate,
  buildScoreBug,
  wireLineage,
} from "./plates"
import { buildResetModal } from "./settings"
import type { HudShell, HudShellHandlers, HudViewState } from "./types"
import { advanceWhisper, buildWhisper, trainingWhisper } from "./whisper"

/** Builds and wires the Trailkeeper shell in createHud's order. */
export function createHudShell(
  root: HTMLElement,
  handlers: HudShellHandlers,
): HudShell {
  const phoneQuery = window.matchMedia("(max-width: 767.98px)")
  const shortLandscapeQuery = window.matchMedia(
    "(orientation: landscape) and (max-height: 500px)",
  )
  const tabletQuery = window.matchMedia("(max-width: 1023.98px)")
  const currentTier = (): PanelTier =>
    shortLandscapeQuery.matches
      ? "short-landscape"
      : phoneQuery.matches
        ? "phone"
        : "independent"
  const view: HudViewState = {
    current: null,
    folioOpen: false,
    pickerOpen: false,
    overflowOpen: false,
    renaming: false,
    lineageOpen: false,
  }
  // One owner for folio, picker and More on every tier (FR-1).
  const accordion = createPanelAccordion(view, currentTier())
  let previousTier = currentTier()

  const scoreBug = buildScoreBug()
  const creaturePlate = buildCreaturePlate()
  const whisper = buildWhisper()
  const {
    root: folio,
    detailButton,
    closeButton,
    headRow,
    nameInput,
    renameButton,
    renameConfirm,
    renameCancel,
    editRow,
    statusTicker,
  } = creaturePlate

  const dock = buildCommandDock({
    onCare: (action) => {
      const entry = dock.actionButtons.find((item) => item.action === action)
      if (
        entry &&
        guardBlockedTap(entry.button, (message) => whisper.say(message))
      ) {
        return
      }
      handlers.onCare(action)
    },
    onTrain: (program) => {
      // Toggling the picked program again clears it.
      const assigned = view.current?.creature?.trainingProgram ?? null
      const next = assigned === program ? null : program
      transition(() => {
        accordion.close("picker")
        handlers.onTrain(next)
      })
      const now = view.current?.creature?.trainingProgram ?? null
      if (now === next) whisper.say(trainingWhisper(next))
    },
    // Escape leaves the picker without moving the ribbon.
    onClosePicker: () => {
      if (!view.pickerOpen) return
      transition(() => accordion.close("picker"))
      dock.trainButton.focus()
    },
    onAdvanceDay: () => {
      handlers.onAdvanceDay()
      const current = view.current
      if (current?.creature) whisper.say(advanceWhisper(current.day))
    },
    onGraduate: () => handlers.onGraduate(),
  })
  const { root: cluster } = dock
  const advanceSummary = document.createElement("p")
  advanceSummary.className = "advance-summary"
  advanceSummary.setAttribute("role", "status")
  cluster.append(advanceSummary)

  // Top bar: identity, day/AP sun-path and the slim Book/Stable/Gear rail.
  const lineage = buildLineagePlate()
  wireLineage(lineage, view, () => handlers.onOpenHallOfFame())

  const { resetModal, open: openReset } = buildResetModal(
    () => handlers.onReset(),
    () => document.querySelector<HTMLElement>(".settings-chip")?.focus(),
  )
  const settings = buildSettingsModal({
    onToggleReducedMotion: () => handlers.onToggleReducedMotion(),
    onToggleArenaCamera: () => handlers.onToggleArenaCamera(),
    onToggleMuted: () => handlers.onToggleMuted(),
    onVolume: (bus, value, commit) => handlers.onVolume(bus, value, commit),
    onDownloadSave: () => handlers.onDownloadSave(),
    onImportFile: (file) => handlers.onImportFile(file),
    isImportBlocked: () => handlers.isImportBlocked(),
    onNewGame: () => {
      openReset()
    },
  })
  const handbook = buildHandbook()
  const handbookChip = buildHandbookEntry(() => handbook.open())
  const settingsChip = buildSettingsEntry(() => settings.open())
  const creatureDetail = buildCreatureDetail()

  // The one-time Silver reward chip shows only while an egg waits.
  const gift = buildGiftModal(() => handlers.onHatchGift())
  const giftChip = buildGiftChip(() => {
    const current = view.current
    if (!current) return
    gift.open(current)
  })

  // Stable chip opens the reserve; swaps and renames route to handlers.
  const stable = buildStableModal({
    onBringToRanch: (creatureId) => handlers.onBringToRanch(creatureId),
    onRename: (creatureId, name) => handlers.onRenameStable(creatureId, name),
    // Keyboard returns to the visible partner plate in the ribbon.
    onSwapped: () => dock.partnerSegment.focus(),
  })
  const stableChip = buildStableChip(() => {
    const current = view.current
    if (!current) return
    stable.open(current)
  })

  const rail = document.createElement("nav")
  rail.className = "hud-rail rail"
  rail.setAttribute("aria-label", "Ranch menu")
  const overflow = buildOverflow()
  rail.append(handbookChip, stableChip, settingsChip, overflow.toggle)

  const overflowController = assembleOverflow(
    overflow,
    view,
    {
      giftChip,
      extraChips: handlers.extraChips ?? [],
      mount: rail,
    },
    {
      onToggle: () => {
        if (view.overflowOpen) transition(() => accordion.close("overflow"))
        else transition(() => accordion.open("overflow"), true)
      },
      // More Escape returns focus to its toggle.
      onEscape: () => {
        transition(() => accordion.close("overflow"))
        overflow.toggle.focus()
      },
    },
  )

  // The Compass Ribbon lives centered at the bottom; its folio, whisper and
  // hint callout float above it from the same wrapper.
  const compassWrap = document.createElement("div")
  compassWrap.className = "compass-wrap"
  compassWrap.append(cluster, folio, whisper.root)
  const ranch = compassWrap
  root.append(
    lineage.root,
    scoreBug.root,
    rail,
    compassWrap,
    resetModal,
    creatureDetail.root,
    gift.root,
    stable.root,
    handbook.root,
    settings.root,
  )

  // The one DOM/ARIA pass for all three panels (FR-1).
  function syncDom(focusPanel: boolean): void {
    folio.classList.toggle("is-hidden", !view.folioOpen)
    dock.partnerSegment.setAttribute("aria-expanded", String(view.folioOpen))
    dock.picker.style.display = view.pickerOpen ? "" : "none"
    dock.trainButton.setAttribute("aria-expanded", String(view.pickerOpen))
    dock.root.dataset.picking = view.pickerOpen ? "true" : "false"
    overflowController.apply(focusPanel)
  }

  // Closed panel hid the caret? Focus a survivor, else its own toggle (FR-3).
  function keepFocusVisible(panelJustClosed = false): void {
    rescueFocus(
      [
        {
          node: folio,
          open: view.folioOpen,
          control: dock.partnerSegment,
        },
        {
          node: dock.picker,
          open: view.pickerOpen,
          control: dock.trainButton,
        },
        {
          node: overflow.panel,
          open: view.overflowOpen,
          control: overflow.toggle,
        },
      ],
      panelJustClosed,
    )
  }

  /** Controller → DOM → focus → paint. */
  function transition(change: () => void, focusPanel = false): void {
    const openBefore = [view.folioOpen, view.overflowOpen, view.pickerOpen]
    change()
    const openAfter = [view.folioOpen, view.overflowOpen, view.pickerOpen]
    const closedOne = openBefore.some(
      (wasOpen, index) => wasOpen && !openAfter[index],
    )
    syncDom(focusPanel)
    keepFocusVisible(closedOne)
    if (view.current) shell.render(view.current)
  }

  syncDom(false)

  const shell: HudShell = {
    view,
    refs: {
      scoreBug,
      creaturePlate,
      dock,
      settings,
      creatureDetail,
      gift,
      giftChip,
      stable,
      stableChip,
      rail,
      lineage,
      ranch,
      overflow,
      whisper,
    },
    render: () => {},
    closeRename: () => closeRename(false),
  }

  // Partner plate toggles the folio; opening it folds the picker away.
  dock.partnerSegment.addEventListener("click", () => {
    if (view.folioOpen) {
      closeRename(false)
      transition(() => accordion.close("folio"))
    } else {
      transition(() => {
        accordion.close("picker")
        accordion.open("folio")
      })
    }
  })

  // Training summary toggles its picker after the folio folds away; blocked
  // taps whisper why without opening the picker.
  dock.trainButton.addEventListener("click", () => {
    if (guardBlockedTap(dock.trainButton, (message) => whisper.say(message))) {
      return
    }
    if (view.pickerOpen) {
      transition(() => accordion.close("picker"))
      return
    }
    transition(() => {
      accordion.close("folio")
      accordion.open("picker")
    }, true)
    const target =
      dock.pickerRows.find((row) => row.button.tabIndex === 0) ??
      dock.pickerRows[0]
    target?.button.focus()
  })

  // Folio head opens partner details with fresh values.
  detailButton.addEventListener("click", () => {
    if (view.current?.creature) creatureDetail.open(view.current)
  })
  closeButton.addEventListener("click", () => {
    closeRename(false)
    transition(() => accordion.close("folio"))
    dock.partnerSegment.focus()
  })
  folio.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || event.target === nameInput) return
    event.preventDefault()
    transition(() => accordion.close("folio"))
    dock.partnerSegment.focus()
  })

  // Inline rename: Enter confirms, Escape cancels.
  const openRename = () => {
    const current = view.current
    if (!current?.creature || current.phase === "cup") return
    view.renaming = true
    nameInput.value = current.creature.name
    headRow.style.display = "none"
    editRow.style.display = ""
    nameInput.focus()
    nameInput.select()
  }
  function closeRename(focusBack: boolean) {
    view.renaming = false
    editRow.style.display = "none"
    headRow.style.display = ""
    if (!focusBack || !view.folioOpen) return
    const target =
      renameButton.style.display === "none" ? detailButton : renameButton
    target.focus()
  }
  const confirmRename = () => {
    if (!view.current) return
    if (handlers.onRename(nameInput.value)) closeRename(true)
    else statusTicker.say("Renaming waits until the cup is done.")
  }
  renameButton.addEventListener("click", openRename)
  renameCancel.addEventListener("click", () => closeRename(true))
  renameConfirm.addEventListener("click", confirmRename)
  nameInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") confirmRename()
    if (event.key === "Escape") {
      event.preventDefault()
      closeRename(true)
    }
  })

  // Mobile changes hold panels; only two independent tiers re-derive.
  function onViewportChange(): void {
    const nextTier = currentTier()
    accordion.setTier(nextTier)
    const tierChanged = previousTier !== nextTier
    previousTier = nextTier
    syncDom(false)
    // A tier change can hide the focused control outright, and a slow device
    // may already have moved focus to <body> by the time this runs.
    keepFocusVisible(tierChanged)
    if (view.current) shell.render(view.current)
  }
  phoneQuery.addEventListener("change", onViewportChange)
  shortLandscapeQuery.addEventListener("change", onViewportChange)
  tabletQuery.addEventListener("change", onViewportChange)

  return shell
}
