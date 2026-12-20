/**
 * The trainer surface (FR-8, FR-11, AC-8): one quiet chip beside Settings and
 * Handbook, and one small modal behind it — trainer id, name, passphrase,
 * sign-in, sign-out, and the sync status as a sentence.
 *
 * The chip only exists when the build has a cloud at all (`createCloudSave`
 * returns null otherwise), so a local-only build looks exactly as it did
 * before this track (AC-11).
 *
 * This module is deliberately thin: the words live in `./copy`, the
 * conversation lives in `./sync`, and nothing here decides whether the game
 * keeps playing. A failed request paints a sentence; it never blocks, and it
 * never touches the save.
 */
import { sheetFoot, sheetHead } from "../detail/sheet"
import { announcer } from "../ui/announcer"
import { icons } from "../ui/icons"
import { button, chip } from "../ui/kit"
import { closeModal, modalBackground, modalIcons, openModal } from "../ui/modal"
import {
  cloudQueueLine,
  cloudStatusLine,
  PASSPHRASE_NOTICE,
  signInFailureLine,
} from "./copy"
import type { TrainerCredentials } from "./credentials"
import type { CloudStatus, CloudSync } from "./sync"

/** Shown once in the panel body: how signed-in imports behave. */
const IMPORT_NOTICE =
  "Signed-in imports become the newest cloud save; if an upload fails, the local save stays pending and never gets overwritten."

export interface CloudPanel {
  /** The modal root — append once. Starts hidden. */
  root: HTMLElement
  /** The chip that opens it — append into the HUD's chip cluster. */
  chip: HTMLButtonElement
  open: () => void
  close: () => void
  /** Paint the quiet status (the composition root's sync subscription). */
  paint: (status: CloudStatus) => void
}

function field(labelText: string, input: HTMLInputElement): HTMLElement {
  const row = document.createElement("label")
  row.className = "kit-field cloud-row"
  const name = document.createElement("span")
  name.className = "kit-field-label cloud-label"
  name.textContent = labelText
  row.append(name, input)
  return row
}

function textInput(placeholder: string): HTMLInputElement {
  const input = document.createElement("input")
  input.className = "kit-input cloud-input"
  input.type = "text"
  input.autocomplete = "off"
  input.placeholder = placeholder
  return input
}

export function buildCloudPanel(opts: {
  sync: CloudSync
  /** The credentials currently stored, or null when signed out. */
  credentials: () => TrainerCredentials | null
  /**
   * How many changes are waiting for the cloud (FR-14): when positive, the
   * panel reads the count in words beside the status. Absent, the queue
   * line stays hidden — the status sentence still says what to do.
   */
  queued?: () => number
}): CloudPanel {
  const { sync, credentials, queued } = opts

  const root = document.createElement("div")
  root.className = "kit-modal cloud-modal"
  root.classList.add("is-hidden")
  root.setAttribute("role", "dialog")
  root.setAttribute("aria-modal", "true")
  root.setAttribute("aria-label", "Trainer cloud")

  const box = document.createElement("div")
  box.className = "kit-plate kit-modal-box cloud-box"

  // Stated before any passphrase is chosen — no reset, and the id is the
  // credential (the spec's two hard statements, in the coach's voice).
  const head = sheetHead({
    kicker: "Account",
    title: "Trainer cloud",
    headClass: "cloud-head",
  })
  head.sub.textContent = PASSPHRASE_NOTICE
  const closeIcon = document.createElement("button")
  closeIcon.type = "button"
  closeIcon.className = "kit-icon-button cloud-close"
  closeIcon.setAttribute("aria-label", "Close trainer cloud")
  closeIcon.innerHTML = icons.close
  head.head.append(closeIcon)

  const body = document.createElement("div")
  body.className = "cloud-body"

  const syncCard = document.createElement("div")
  syncCard.className = "cloud-sync-card"
  const syncDot = document.createElement("span")
  syncDot.className = "cloud-sync-dot"
  syncDot.setAttribute("aria-hidden", "true")
  const status = document.createElement("p")
  status.className = "cloud-status"
  // FR-5: the polite announcement now comes from the single shared region
  // below (via `say`), so this paragraph is visual-only — leaving an implicit
  // `role="status"` here would make screen readers speak every line twice.

  // The offline queue reads in words beside the status (FR-14): a queued
  // ghost or save is a sentence, never an icon the player must decode.
  const queue = document.createElement("p")
  queue.className = "cloud-queue"
  queue.setAttribute("role", "status")
  queue.hidden = true

  // FR-5: Retry is offered only when the cloud actually failed, and only
  // when a signed-in trainer can retry (F6). While an attempt is in flight
  // it stays put, disabled, so keyboard focus never drops out of the modal
  // (F2); when it is finally hidden while focused, hand focus to Done first.
  const retryChip = chip({
    label: "Retry",
    variant: "accent",
    glyph: modalIcons.refresh,
  })
  retryChip.classList.add("cloud-retry", "is-hidden")
  retryChip.setAttribute("aria-label", "Retry cloud sync")
  syncCard.append(syncDot, status, retryChip)

  const nameInput = textInput("Ranch name")
  const idInput = textInput("Trainer id")
  const passInput = document.createElement("input")
  passInput.className = "kit-input cloud-input"
  passInput.type = "password"
  passInput.autocomplete = "current-password"
  passInput.placeholder = "Passphrase"

  // Two rows: the pair a player acts with, then the quieter sign-out beside
  // Done. Three chips in one row wrap their own labels at 393px.
  const actions = document.createElement("div")
  actions.className = "kit-modal-actions cloud-actions"
  const signIn = chip({ label: "Sign in" })
  const create = button({ label: "Create trainer" })
  actions.append(signIn, create)

  const signOut = chip({ label: "Sign out", variant: "dim" })
  const closeChip = chip({ label: "Done", variant: "dim" })
  const footer = sheetFoot({
    micro: "Cloud save · optional",
    actionsClass: "kit-modal-actions cloud-footer-actions",
  })
  footer.actions.append(signOut, closeChip)

  const notice = document.createElement("p")
  notice.className = "cloud-notice"
  const noticeIcon = document.createElement("span")
  noticeIcon.className = "cloud-notice-icon"
  noticeIcon.setAttribute("aria-hidden", "true")
  noticeIcon.innerHTML = modalIcons.info
  const noticeText = document.createElement("span")
  noticeText.textContent = IMPORT_NOTICE
  notice.append(noticeIcon, noticeText)

  // A real form around the three fields: a password input outside one makes
  // the browser log a DOM notice, and Enter is the obvious way to sign in.
  const form = document.createElement("form")
  form.className = "cloud-form"
  form.append(
    field("Ranch name", nameInput),
    field("Trainer id", idInput),
    field("Passphrase", passInput),
  )

  body.append(syncCard, queue, form, actions, notice)
  box.append(head.head, body, footer.foot)
  root.append(box)

  const chipEl = chip({ label: "Cloud", variant: "dim", onClick: () => open() })
  chipEl.classList.add("cloud-chip")
  chipEl.title = "Trainer cloud"

  // Open/close, focus trap, scrim-click, Escape, and return-focus are the
  // shared modal helper's (ui/modal).
  function say(message: string): void {
    status.textContent = message
    // Sign-in / create / sign-out are the cloud's save/load events. Speak the
    // same status sentence politely on the one shared region; never move focus.
    announcer().say(message)
  }

  function open(): void {
    paintFields()
    paint(sync.status())
    openModal(root, {
      box,
      initialFocus: idInput,
      background: modalBackground(root),
    })
  }

  function close(): void {
    closeModal(root)
  }

  /** The signed-in fields only make sense for the trainer they belong to. */
  function paintFields(): void {
    const stored = credentials()
    signOut.classList.toggle("is-hidden", stored === null)
    idInput.value = stored?.id ?? idInput.value
    nameInput.value = stored?.name ?? nameInput.value
  }

  let retrying = false

  function paint(next: CloudStatus, note?: string): void {
    const message = note ?? cloudStatusLine(next)
    say(message)
    // Logged-out, offline-with-queue, and stale-snapshot states read
    // differently in words (FR-14): the queue count is its own sentence.
    const line = cloudQueueLine(queued?.() ?? 0)
    queue.hidden = line === null
    queue.textContent = line ?? ""
    chipEl.dataset.sync = next.kind
    syncCard.dataset.sync = next.kind
    // Text carries the meaning; the dot only reinforces it (accessibility:
    // colour is never the only carrier).
    chipEl.title = cloudStatusLine(next)
    const hideRetry =
      credentials() === null || (!retrying && next.kind !== "error")
    if (hideRetry && document.activeElement === retryChip) closeChip.focus()
    retryChip.classList.toggle("is-hidden", hideRetry)
    if (retrying) retryChip.setAttribute("aria-disabled", "true")
  }

  async function run(action: () => Promise<{ ok: boolean; reason?: string }>) {
    signIn.setAttribute("aria-disabled", "true")
    create.setAttribute("aria-disabled", "true")
    const result = await action()
    signIn.removeAttribute("aria-disabled")
    create.removeAttribute("aria-disabled")
    const failure =
      !result.ok && result.reason ? signInFailureLine(result.reason) : null
    if (failure === null) passInput.value = ""
    paintFields()
    if (failure !== null && credentials() === null) {
      // Signed out, the failed action's own line must survive the paint (F6).
      paint(sync.status(), failure)
      return
    }
    if (failure !== null) say(failure)
    paint(sync.status())
  }

  signIn.addEventListener("click", () => {
    void run(() => sync.signIn(idInput.value, passInput.value))
  })
  retryChip.addEventListener("click", () => {
    if (retrying || sync.status().kind !== "error" || credentials() === null)
      return
    retrying = true
    retryChip.setAttribute("aria-disabled", "true")
    void sync
      .retry()
      .catch(() => undefined)
      .finally(() => {
        retrying = false
        retryChip.removeAttribute("aria-disabled")
        paint(sync.status())
      })
  })
  create.addEventListener("click", () => {
    void run(() => sync.createTrainer(nameInput.value, passInput.value))
  })
  signOut.addEventListener("click", () => {
    sync.signOut()
    passInput.value = ""
    paintFields()
    paint(sync.status())
  })
  closeChip.addEventListener("click", close)
  closeIcon.addEventListener("click", close)
  form.addEventListener("submit", (event) => {
    event.preventDefault()
    void run(() => sync.signIn(idInput.value, passInput.value))
  })

  return { root, chip: chipEl, open, close, paint }
}

/**
 * Append the trainer card and keep it painted from the live sync status.
 * The composition root calls this last so the card stacks above every other
 * overlay (same kit-modal layer; DOM order wins).
 */
export function mountCloudPanel(
  parent: HTMLElement,
  panel: CloudPanel,
  sync: CloudSync,
): void {
  parent.append(panel.root)
  sync.subscribe((status) => panel.paint(status))
  panel.paint(sync.status())
}
