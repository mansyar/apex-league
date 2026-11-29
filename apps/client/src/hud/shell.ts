import { buildCreatureDetail } from "../creature-detail"
import { buildGiftChip, buildGiftModal } from "../gift"
import { buildHandbook } from "../handbook"
import { buildPrefCluster, buildSettingsModal } from "../settings-modal"
import { buildStableChip, buildStableModal } from "../stable"
import { buildCommandDock } from "./dock"
import { createDockCollapseSession } from "./dock-collapse"
import {
  assembleOverflow,
  buildOverflow,
  type OverflowController,
  seatOverflowBelow,
} from "./overflow"
import {
  createPanelAccordion,
  type PanelTier,
  preservesAcrossTierChange,
} from "./panel-accordion"
import {
  buildCreaturePlate,
  buildLineagePlate,
  buildScoreBug,
  wireLineage,
} from "./plates"
import { buildResetModal } from "./settings"
import type { HudShell, HudShellHandlers, HudViewState } from "./types"

/** Builds and wires every plate, modal and dock in createHud's order. */
export function createHudShell(
  root: HTMLElement,
  handlers: HudShellHandlers,
): HudShell {
  // Viewport defaults are inputs; the controller reconciles them before paint.
  const phoneQuery = window.matchMedia("(max-width: 767.98px)")
  const shortLandscapeQuery = window.matchMedia(
    "(orientation: landscape) and (max-height: 500px)",
  )
  const startsCollapsed = phoneQuery.matches
  const plateStartsFolded = startsCollapsed || shortLandscapeQuery.matches
  const currentTier = (): PanelTier =>
    shortLandscapeQuery.matches
      ? "short-landscape"
      : phoneQuery.matches
        ? "phone"
        : "independent"
  const dockCollapse = createDockCollapseSession(window.innerWidth)
  const view: HudViewState = {
    current: null,
    pickerOpen: false,
    creatureOpen: !plateStartsFolded,
    dockOpen: dockCollapse.dockOpen(),
    renaming: false,
    // More and lineage fold on phones, open where there is room.
    overflowOpen: !startsCollapsed,
    lineageOpen: !startsCollapsed,
  }
  // One owner for creature, dock and overflow on every tier (FR-1).
  const accordion = createPanelAccordion(view, currentTier())
  let previousTier = currentTier()

  // Shared builders; update() owns their values.
  const scoreBug = buildScoreBug()
  const creaturePlate = buildCreaturePlate()
  const {
    root: lowerThird,
    creatureHead,
    collapseButton,
    headRow,
    nameInput,
    renameButton,
    renameConfirm,
    renameCancel,
    editRow,
    statusTicker,
  } = creaturePlate

  // Care/pick go to handlers; train-toggle and collapse stay local.
  const dock = buildCommandDock({
    onCare: (action) => handlers.onCare(action),
    onTrain: (program) => {
      // Toggling the picked program again clears it.
      const assigned = view.current?.creature?.trainingProgram ?? null
      view.pickerOpen = false
      handlers.onTrain(assigned === program ? null : program)
    },
    // Escape leaves the picker without folding the dock.
    onClosePicker: () => {
      if (!view.pickerOpen) return
      view.pickerOpen = false
      if (view.current) shell.render(view.current)
      trainButton.focus()
    },
    onAdvanceDay: () => handlers.onAdvanceDay(),
    onGraduate: () => handlers.onGraduate(),
  })
  const { root: cluster, dockHead, trainButton } = dock
  // The eve-of-advance summary sits after the frozen dock CTA.
  const advanceSummary = document.createElement("p")
  advanceSummary.className = "advance-summary"
  advanceSummary.setAttribute("role", "status")
  cluster.append(advanceSummary)

  // The HUD cluster keeps only the settings entry chip.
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
  // Handbook: one persistent ranch chip.
  const handbook = buildHandbook()
  const motionWrap = buildPrefCluster(
    () => settings.open(),
    () => handbook.open(),
  )
  // Partner details read fresh on every open.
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
    // Keyboard returns to the changed partner plate.
    onSwapped: () => creatureHead.focus(),
  })
  const stableChip = buildStableChip(() => {
    const current = view.current
    if (!current) return
    stable.open(current)
  })

  // Lineage is built before overflow so the open panel seats below it.
  const lineage = buildLineagePlate()

  // Secondary chips fold behind More; Settings stays primary.
  const overflow = buildOverflow()
  const overflowController: OverflowController = assembleOverflow(
    overflow,
    view,
    {
      handbookChip: motionWrap.querySelector(".handbook-chip"),
      giftChip,
      stableChip,
      extraChips: handlers.extraChips ?? [],
      mount: motionWrap,
      anchor: lineage.root,
    },
    {
      onToggle: () => {
        if (view.overflowOpen) transition(() => accordion.close("overflow"))
        else transition(() => accordion.open("overflow"), true)
      },
      // More Escape returns focus to its toggle.
      onEscape: () => {
        const dockWasOpen = view.dockOpen
        accordion.close("overflow")
        alignDockSession(dockWasOpen)
        syncDom(false)
        overflow.toggle.focus()
      },
    },
  )
  const reseatOverflow = (): void => {
    if (view.overflowOpen) {
      seatOverflowBelow(overflow, motionWrap, lineage.root)
    }
  }
  wireLineage(lineage, view, () => handlers.onOpenHallOfFame(), reseatOverflow)

  // A stack wrapper lets the phone tier lay both plates as a column.
  const hudStack = document.createElement("div")
  hudStack.className = "hud-stack"
  hudStack.append(lowerThird, cluster)
  // Ranch flow column.
  const ranch = document.createElement("div")
  ranch.className = "hud-ranch"
  ranch.append(motionWrap, lineage.root, hudStack)
  // createHud appends the callout last.
  root.append(
    scoreBug.root,
    ranch,
    resetModal,
    creatureDetail.root,
    gift.root,
    stable.root,
    handbook.root,
    settings.root,
  )

  // The one DOM/ARIA pass for all three panels (FR-1).
  function syncDom(focusPanel: boolean): void {
    lowerThird.classList.toggle("is-collapsed", !view.creatureOpen)
    collapseButton.setAttribute("aria-expanded", String(view.creatureOpen))
    cluster.classList.toggle("is-collapsed", !view.dockOpen)
    dockHead.setAttribute("aria-expanded", String(view.dockOpen))
    overflowController.apply(focusPanel)
  }

  // Controller-driven dock changes must adopt the session (FR-8).
  function alignDockSession(dockWasOpen: boolean): void {
    if (view.dockOpen !== dockWasOpen) dockCollapse.set(view.dockOpen)
  }

  // Closed panel hid the caret? Focus a survivor, else its own toggle (FR-3).
  function keepFocusVisible(): void {
    const active = document.activeElement
    if (!active || active === document.body) return
    // Exempt the control only while it is laid out and visible; a
    // phone-hidden plate's toggle stays stranded (F1/F2).
    const visibleControl = (control: Element): boolean =>
      control.getClientRects().length > 0 &&
      getComputedStyle(control).visibility !== "hidden"
    const surfaces = [
      { node: cluster, open: view.dockOpen, control: dockHead },
      { node: lowerThird, open: view.creatureOpen, control: collapseButton },
      {
        node: overflow.panel,
        open: view.overflowOpen,
        control: overflow.toggle,
      },
    ]
    const stranded = surfaces.find(
      (surface) =>
        !surface.open &&
        surface.node.contains(active) &&
        !(active === surface.control && visibleControl(surface.control)),
    )
    if (!stranded) return
    const survivor = surfaces.find((surface) => surface.open) ?? stranded
    survivor.control.focus()
  }

  /** Controller → session → DOM → focus → paint. */
  function transition(change: () => void, focusPanel = false): void {
    const dockWasOpen = view.dockOpen
    change()
    alignDockSession(dockWasOpen)
    syncDom(focusPanel)
    keepFocusVisible()
    if (view.current) shell.render(view.current)
  }

  // Initial paint uses the reconciled state.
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
      motionWrap,
      lineage,
      ranch,
      overflow,
    },
    render: () => {},
    closeRename: () => closeRename(),
  }

  // Picker focus enters the sheet at narrow widths.
  trainButton.addEventListener("click", () => {
    view.pickerOpen = !view.pickerOpen
    if (view.current) shell.render(view.current)
    if (view.pickerOpen) dock.pickerRows[0]?.button.focus()
  })

  // Head tap opens partner details with fresh values.
  creatureHead.addEventListener("click", () => {
    if (view.current?.creature) creatureDetail.open(view.current)
  })

  collapseButton.addEventListener("click", () => {
    if (view.creatureOpen) transition(() => accordion.close("creature"))
    else transition(() => accordion.open("creature"))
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
  const closeRename = () => {
    view.renaming = false
    editRow.style.display = "none"
    headRow.style.display = ""
  }
  const confirmRename = () => {
    if (!view.current) return
    if (handlers.onRename(nameInput.value)) closeRename()
    else statusTicker.say("Renaming waits until the cup is done.")
  }
  renameButton.addEventListener("click", openRename)
  renameCancel.addEventListener("click", closeRename)
  renameConfirm.addEventListener("click", confirmRename)
  nameInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") confirmRename()
    if (event.key === "Escape") closeRename()
  })

  dockHead.addEventListener("click", () => {
    // Explicit head click is the session override.
    const open = dockCollapse.toggle()
    if (open) transition(() => accordion.open("dock"))
    else transition(() => accordion.close("dock"))
  })

  // Mobile changes hold panels/session; only two independent tiers re-derive.
  function onViewportChange(): void {
    const nextTier = currentTier()
    dockCollapse.onViewportChange(window.innerWidth)
    accordion.setTier(nextTier)
    if (preservesAcrossTierChange(previousTier, nextTier)) {
      dockCollapse.set(view.dockOpen)
    } else {
      const sessionOpen = dockCollapse.dockOpen()
      if (sessionOpen !== view.dockOpen) {
        if (sessionOpen) accordion.open("dock")
        else accordion.close("dock")
      }
    }
    previousTier = nextTier
    syncDom(false)
    keepFocusVisible()
    if (view.current) shell.render(view.current)
  }
  const tabletQuery = window.matchMedia("(max-width: 1023.98px)")
  phoneQuery.addEventListener("change", onViewportChange)
  shortLandscapeQuery.addEventListener("change", onViewportChange)
  tabletQuery.addEventListener("change", onViewportChange)

  return shell
}
