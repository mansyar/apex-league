/**
 * The spar-invite surface (FR-5, AC-5, Espresso Trailkeeper Phase 4): a
 * labelled modal sheet on the ranch HUD, one polite announcer, and
 * keyboard-reachable controls. No second `aria-live` region — `announcer()`
 * owns the only one, and this panel's status line is purely visual so screen
 * readers never hear a line twice.
 */
import { announcer } from "../ui/announcer"
import { icons } from "../ui/icons"
import { button, chip } from "../ui/kit"
import { closeModal, modalBackground, openModal } from "../ui/modal"
import type { LiveVerdict } from "./protocol"
import { errorCopy, type LiveStatus, statusCopy, verdictCopy } from "./state"

export interface LivePanelActions {
  create(): void
  join(code: string): void
  ready(): void
  leave(): void
}

export interface LivePanel {
  chip: HTMLButtonElement
  root: HTMLElement
  open(): void
  close(): void
  reset(): void
  focusCode(): void
  status(status: LiveStatus): void
  room(code: string): void
  verdict(
    verdict: LiveVerdict,
    selfSeat: 0 | 1 | null,
    names: readonly [string, string],
  ): void
  error(code: string): void
  reject(code: string): void
}

function line(className: string, text = ""): HTMLParagraphElement {
  const node = document.createElement("p")
  node.className = className
  node.textContent = text
  return node
}

/** The modal is built once and reused for every invite. */
export function createLivePanel(actions: LivePanelActions): LivePanel {
  const chipButton = chip({
    label: "Live PvP",
    variant: "dim",
  })

  const root = document.createElement("div")
  root.className = "kit-modal is-hidden live-modal"
  root.setAttribute("role", "dialog")
  root.setAttribute("aria-modal", "true")
  root.setAttribute("aria-label", "Live spar invite")
  root.dataset.status = "idle"

  const box = document.createElement("div")
  box.className = "kit-plate kit-modal-box live-box"

  const head = document.createElement("div")
  head.className = "sheet-head live-head"
  const headCopy = document.createElement("div")
  headCopy.className = "sheet-head-copy"
  const kicker = line("sheet-kicker", "Live spar · optional")
  const title = document.createElement("h2")
  title.className = "kit-modal-title"
  title.textContent = "Live spar invite"
  const notice = line(
    "kit-modal-text live-notice",
    "Share a room code with one friend. Your passphrase travels in the channel — never in the link.",
  )
  headCopy.append(kicker, title, notice)
  const closeIcon = document.createElement("button")
  closeIcon.type = "button"
  closeIcon.className = "kit-icon-button live-close"
  closeIcon.setAttribute("aria-label", "Close live spar")
  closeIcon.innerHTML = icons.close
  closeIcon.addEventListener("click", () => actions.leave())
  head.append(headCopy, closeIcon)

  const body = document.createElement("div")
  body.className = "live-body"

  const codeRow = document.createElement("div")
  codeRow.className = "live-code-row"
  const field = document.createElement("label")
  field.className = "live-field kit-field"
  const fieldLabel = document.createElement("span")
  fieldLabel.className = "live-label kit-field-label"
  fieldLabel.textContent = "Room code"
  const codeInput = document.createElement("input")
  codeInput.className = "live-code-input kit-input"
  codeInput.type = "text"
  codeInput.maxLength = 12
  codeInput.placeholder = "e.g. A1B2C3"
  codeInput.autocomplete = "off"
  codeInput.spellcheck = false
  field.append(fieldLabel, codeInput)

  const startControls = document.createElement("div")
  startControls.className = "live-controls live-start-controls"
  const joinButton = button({
    label: "Join room",
    onClick: () => actions.join(codeInput.value),
  })
  const createButton = button({ label: "Create room", onClick: actions.create })
  joinButton.classList.add("live-ghost")
  createButton.classList.add("live-primary")
  startControls.append(joinButton, createButton)
  codeRow.append(field, startControls)

  const note = line(
    "live-note",
    "One friend per room. A code only works while the host is waiting.",
  )

  const roomCard = document.createElement("div")
  roomCard.className = "live-room-card is-hidden"
  const roomRow = document.createElement("div")
  roomRow.className = "live-room is-hidden"
  const roomLabel = document.createElement("span")
  roomLabel.className = "live-label"
  roomLabel.textContent = "Your code"
  const roomCode = document.createElement("strong")
  roomCode.className = "live-room-code"
  roomRow.append(roomLabel, roomCode)

  const matchControls = document.createElement("div")
  matchControls.className = "live-controls live-match-controls is-hidden"
  const readyButton = button({ label: "Ready", onClick: actions.ready })
  const leaveButton = button({ label: "Back to ranch", onClick: actions.leave })
  readyButton.classList.add("live-primary")
  leaveButton.classList.add("live-ghost")
  matchControls.append(readyButton, leaveButton)
  roomCard.append(roomRow, matchControls)

  const status = line("live-status", statusCopy("idle"))
  const result = line("live-result is-hidden")

  const optionalNote = line(
    "live-optional-note",
    "Live spar is optional and not part of the cup ladder.",
  )

  body.append(codeRow, note, roomCard, status, result, optionalNote)

  const foot = document.createElement("div")
  foot.className = "sheet-foot live-foot"
  const micro = document.createElement("span")
  micro.className = "sheet-micro live-micro"
  micro.textContent = "Live spar · no AP cost"
  const footActions = document.createElement("div")
  footActions.className = "kit-modal-actions"
  const closeButton = button({ label: "Close", onClick: actions.leave })
  closeButton.classList.add("live-ghost")
  footActions.append(closeButton)
  foot.append(micro, footActions)

  box.append(head, body, foot)
  root.append(box)

  /** Clear the room lock so the entry form can be retried. */
  function unlockForm(clearCode: boolean): void {
    if (clearCode) codeInput.value = ""
    roomCode.textContent = ""
    codeInput.disabled = false
    createButton.disabled = false
    joinButton.disabled = false
    readyButton.disabled = false
    roomCard.classList.add("is-hidden")
    roomRow.classList.add("is-hidden")
    matchControls.classList.add("is-hidden")
  }

  /** Clear the per-invite state so the next open starts a fresh room. */
  function reset(): void {
    unlockForm(true)
    result.textContent = ""
    result.classList.add("is-hidden")
    status.textContent = statusCopy("idle")
    root.dataset.status = "idle"
  }

  function showModal(initialFocus: HTMLElement): void {
    openModal(root, {
      box,
      initialFocus,
      background: modalBackground(root),
      // The invite is a deliberate step: the scrim does not dismiss it, but
      // Escape leaves the room and both explicit buttons still work.
      dismissOnScrim: false,
      returnFocusTo: chipButton,
      // Escape (and any other direct dismiss) must run the same leave path as
      // the buttons so the socket and server room are released.
      onClose: () => actions.leave(),
    })
  }

  function open(): void {
    reset()
    showModal(codeInput)
  }

  /** Hide for the bout or explicit leave without invoking leave twice. */
  function hideModal(): void {
    closeModal(root, { notify: false })
  }

  function close(): void {
    // The opener captured at open is the chip, so focus lands back there.
    hideModal()
  }

  function showError(code: string): void {
    const text = errorCopy(code)
    result.textContent = text
    result.classList.remove("is-hidden")
    status.textContent = statusCopy("error")
    root.dataset.status = "error"
    announcer().say(text)
  }

  return {
    chip: chipButton,
    root,

    open,
    close,
    reset,

    focusCode() {
      codeInput.focus()
      codeInput.select()
    },

    status(next) {
      root.dataset.status = next
      status.textContent = statusCopy(next)
      readyButton.disabled =
        next === "fighting" ||
        next === "connecting" ||
        next === "verdict" ||
        next === "closed"
      if (next === "fighting") {
        // Keep a compact, non-occluding leave control during the bout (styled
        // by [data-status="fighting"]) and land focus on it after Ready turns
        // disabled.
        if (!root.classList.contains("is-hidden")) leaveButton.focus()
        announcer().say(statusCopy(next))
        return
      }
      if (next === "closed") {
        // An unexpected socket close returns the player to the entry form:
        // nothing stays locked over a room that no longer exists.
        unlockForm(true)
        result.textContent = ""
        result.classList.add("is-hidden")
        if (root.classList.contains("is-hidden")) {
          showModal(codeInput)
        } else {
          codeInput.focus()
          codeInput.select?.()
        }
        announcer().say(statusCopy(next))
        return
      }
      // Verdict copy is announced by verdict(); "Bout complete." must not
      // overwrite it in the single live region.
      if (next === "waiting" || next === "ready" || next === "error") {
        announcer().say(statusCopy(next))
      }
    },

    room(code) {
      roomCode.textContent = code
      roomCard.classList.remove("is-hidden")
      roomRow.classList.remove("is-hidden")
      matchControls.classList.remove("is-hidden")
      result.textContent = ""
      result.classList.add("is-hidden")
      codeInput.value = code
      codeInput.disabled = true
      createButton.disabled = true
      joinButton.disabled = true
      // The focused entry control just became disabled; land on the room's
      // always-enabled exit so focus never drops to the body.
      if (!root.classList.contains("is-hidden")) leaveButton.focus()
    },

    verdict(verdict, selfSeat, names) {
      const copy = verdictCopy(verdict, selfSeat, names)
      result.textContent = `${copy.title} — ${copy.sub}`
      result.classList.remove("is-hidden")
      readyButton.disabled = true
      announcer().say(`${copy.title}. ${copy.sub}`)
      if (root.classList.contains("is-hidden")) {
        showModal(leaveButton)
      } else {
        leaveButton.focus()
      }
    },

    error: showError,

    reject(code) {
      unlockForm(false)
      showError(code)
      if (!root.classList.contains("is-hidden")) {
        codeInput.focus()
        codeInput.select?.()
      }
    },
  }
}
