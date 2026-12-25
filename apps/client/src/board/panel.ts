/**
 * The board surface (FR-5, FR-6, AC-4, AC-5): one quiet chip beside Cloud and
 * one modal behind it with all four boards — rank, name and value per row,
 * the served rank rendered verbatim, ties included.
 *
 * The modal fetches on every open and paints what comes back: live boards
 * from the server, the last snapshot with a quiet offline note when the
 * server is out of reach, or a calm error line when no snapshot was ever
 * written. Nothing here throws and nothing here touches the save.
 */
import type { BoardEntry, GhostBoardEntry } from "../cloud/api"
import type { GhostBoardLoad } from "../cloud/ghosts"
import { sheetFoot, sheetHead } from "../detail/sheet"
import { icons } from "../ui/icons"
import { chip, emptyState } from "../ui/kit"
import { closeModal, modalBackground, openModal } from "../ui/modal"
import { createTabs } from "../ui/tabs"
import {
  BOARD_CATEGORIES,
  BOARD_CHIP_LABEL,
  BOARD_EMPTY_COPY,
  BOARD_EMPTY_HINT,
  BOARD_ERROR_COPY,
  BOARD_LOADING_COPY,
  BOARD_TITLE,
  boardCategoryLabel,
  boardOfflineLine,
} from "./copy"
import type { BoardLoad } from "./fetch"
import { buildGhostSection } from "./ghost-section"
import type { CategoryBoards } from "./snapshot"

export interface BoardPanel {
  /** The modal root — append once. Starts hidden. */
  root: HTMLElement
  /** The chip that opens it — append into the HUD's chip cluster. */
  chip: HTMLButtonElement
  open: () => void
  close: () => void
}

interface CategorySection {
  list: HTMLElement
  empty: HTMLElement
}

/** One ranked row: the served rank, name and value, in that order. */
function boardRow(entry: BoardEntry): HTMLElement {
  const item = document.createElement("li")
  item.className = "board-row"
  const rank = document.createElement("span")
  rank.className = "board-rank"
  // The rank is the server's, verbatim — ties already share one.
  rank.textContent = String(entry.rank)
  const name = document.createElement("span")
  name.className = "board-name"
  name.textContent = entry.name
  const value = document.createElement("span")
  value.className = "board-value"
  value.textContent = String(entry.value)
  item.append(rank, name, value)
  return item
}

export function buildBoardPanel(opts: {
  load: () => Promise<BoardLoad>
  /**
   * The ghost board behind the same modal (FR-4): champions with badge,
   * preview, and Fight. Absent without a cloud — the four score boards
   * stand alone, and the fight callback closes the modal when the bout
   * opens (true) so the player lands in the spar.
   */
  ghosts?: {
    load: () => Promise<GhostBoardLoad>
    onFight: (entry: GhostBoardEntry) => boolean
  }
}): BoardPanel {
  const { load } = opts
  const ghostSource = opts.ghosts ?? null
  // `close` is a hoisted declaration below: the Fight callback only runs
  // after the build, so closing from here is safe.
  const ghost = ghostSource
    ? buildGhostSection((entry) => {
        if (ghostSource.onFight(entry)) close()
      })
    : null

  const root = document.createElement("div")
  root.className = "kit-modal board-modal"
  root.classList.add("is-hidden")
  root.setAttribute("role", "dialog")
  root.setAttribute("aria-modal", "true")
  root.setAttribute("aria-label", BOARD_TITLE)

  const box = document.createElement("div")
  box.className = "kit-plate kit-modal-box board-box"

  const head = sheetHead({
    kicker: "League records",
    title: BOARD_TITLE,
    headClass: "board-head",
  })
  head.sub.textContent =
    "The best trainers in the league — plus ghost rivals left behind by cup champions."
  const closeIcon = document.createElement("button")
  closeIcon.type = "button"
  closeIcon.className = "kit-icon-button board-close"
  closeIcon.setAttribute("aria-label", "Close leaderboards")
  closeIcon.innerHTML = icons.close
  head.head.append(closeIcon)

  const body = document.createElement("div")
  body.className = "board-body"
  const top = document.createElement("div")
  top.className = "boards-top"

  const status = document.createElement("p")
  status.className = "board-status"
  status.setAttribute("role", "status")

  const sections: CategorySection[] = []
  const tabs = createTabs({
    ariaLabel: "Board categories",
    idPrefix: "board",
    tabs: BOARD_CATEGORIES.map((category) => ({
      label: boardCategoryLabel(category),
      build: (panel) => {
        panel.className = "board-category"
        const list = document.createElement("ul")
        list.className = "board-list"
        const empty = emptyState(BOARD_EMPTY_COPY, {
          eyebrow: "Open board",
          hint: BOARD_EMPTY_HINT,
          className: "board-empty",
        })
        empty.hidden = true
        panel.append(list, empty)
        sections.push({ list, empty })
      },
    })),
  })
  tabs.tablist.classList.add("board-tabs")
  top.append(tabs.tablist)
  const panels = document.createElement("div")
  panels.className = "board-panels"
  panels.append(...tabs.panels)

  body.append(top, status, panels)
  // The ghost board rides the same modal, last: badge, preview, and Fight
  // per champion. Without a cloud the score boards stand alone.
  if (ghost) body.append(ghost.element)

  const foot = sheetFoot({ micro: "4 boards · Ghost rivals" })
  const closeButton = document.createElement("button")
  closeButton.className = "kit-button"
  closeButton.type = "button"
  closeButton.textContent = "Back to the ranch"
  foot.actions.append(closeButton)
  box.append(head.head, body, foot.foot)
  root.append(box)

  const chipEl = chip({
    label: BOARD_CHIP_LABEL,
    variant: "dim",
    onClick: () => open(),
  })
  chipEl.classList.add("boards-chip")
  chipEl.title = BOARD_TITLE

  // Open generations: a slow fetch from a closed visit never repaints.
  let generation = 0

  function paintBoards(boards: CategoryBoards): void {
    BOARD_CATEGORIES.forEach((category, index) => {
      const section = sections[index]
      if (!section) return
      const entries = boards[category]
      section.list.replaceChildren(...entries.map(boardRow))
      section.empty.hidden = entries.length > 0
    })
  }

  function paint(result: BoardLoad): void {
    status.dataset.state = result.kind
    if (result.kind === "unavailable") {
      for (const section of sections) {
        section.list.replaceChildren()
        section.empty.hidden = true
      }
      status.textContent = BOARD_ERROR_COPY
      return
    }
    paintBoards(result.boards)
    // A snapshot says it is a snapshot and how stale (FR-12): the boards
    // are the last ones seen, and the age rides in the same sentence.
    status.textContent =
      result.kind === "snapshot"
        ? boardOfflineLine(result.fetchedAt, Date.now())
        : ""
  }

  function open(): void {
    // Closing bumps the generation too, via the helper's onClose below, so
    // a slow fetch from a dismissed visit never repaints.
    openModal(root, {
      box,
      initialFocus: closeButton,
      background: modalBackground(root),
      onClose: () => {
        generation += 1
      },
    })
    for (const section of sections) {
      section.list.replaceChildren()
      section.empty.hidden = true
    }
    status.dataset.state = "loading"
    status.textContent = BOARD_LOADING_COPY
    generation += 1
    const seen = generation
    void load().then((result) => {
      if (seen !== generation) return
      paint(result)
    })
    // The ghost board fetches beside the scores under the same generation
    // guard: a slow answer from a closed visit never repaints.
    if (ghost && ghostSource) {
      void ghostSource.load().then((result) => {
        if (seen !== generation) return
        ghost.paint(result)
      })
    }
  }

  function close(): void {
    closeModal(root)
  }

  closeButton.addEventListener("click", close)
  closeIcon.addEventListener("click", close)

  return { root, chip: chipEl, open, close }
}
