/**
 * Shared modal helper (ui_cleanliness_20261027 Phase 1): one owner for
 * open/close across every overlay — display class, focus trap, scrim-click,
 * Escape, and return-focus with an unmounted-target fallback.
 *
 * Roots start hidden via the `is-hidden` class (kit.css hides every overlay
 * root that wears it); the helper only toggles that class. No overlay writes
 * `style.display` on its modal path anymore.
 *
 * Opt-in `background` isolation makes chosen elements inert and aria-hidden
 * for the overlay's lifetime, restoring their exact prior attributes on close
 * (nested-safe: the last relevant close restores).
 */

import { focusablesIn, focusTrap } from "./focus"

const glyph = (body: string): string =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`

/** Inline chrome glyphs for the shared Espresso dialog shells. */
export const modalIcons = {
  warning: glyph(
    '<path d="M12 3.5 2.8 19.5h18.4L12 3.5z"/><path d="M12 9.5v4.5M12 17h.01"/>',
  ),
  upload: glyph(
    '<path d="M12 16V5M7.5 9.5 12 5l4.5 4.5"/><path d="M5 19h14"/>',
  ),
  download: glyph(
    '<path d="M12 5v11M7.5 11.5 12 16l4.5-4.5"/><path d="M5 19h14"/>',
  ),
  cloud: glyph(
    '<path d="M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6 9.5 4.25 4.25 0 0 0 7 18z"/>',
  ),
  info: glyph('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5h.01"/>'),
  refresh: glyph(
    '<path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4.5v5h-5"/>',
  ),
} as const

export interface OpenModalOptions {
  /** The focus-trap scope. Defaults to the root itself. */
  box?: HTMLElement | null
  /** Where focus lands on open. Defaults to the first focusable in box. */
  initialFocus?: HTMLElement | null
  /** Cleanup that runs on every close (generation bump, host hide, ...). */
  onClose?: () => void
  /** Clicking the scrim (target === root) closes. Defaults true. */
  dismissOnScrim?: boolean
  /** Escape closes. Defaults true; blocking dialogs pass false. */
  dismissOnEscape?: boolean
  /**
   * Background elements made inert + aria-hidden while open. Omitted means
   * no isolation at all, so existing overlays keep their current behavior.
   */
  background?: HTMLElement | readonly HTMLElement[]
  /**
   * Explicit focus target on close. Omitted captures `document.activeElement`
   * at open time; an element wins over that capture; `null` stores no opener
   * and keeps the body fallback.
   */
  returnFocusTo?: HTMLElement | null
}

export interface CloseModalOptions {
  /** Hand focus back to the opener. Defaults true; commits pass false. */
  returnFocus?: boolean
  /** Run the stored onClose cleanup. Defaults true. */
  notify?: boolean
}

interface ModalRecord {
  box: HTMLElement
  opener: HTMLElement | null
  onClose: (() => void) | null
  dismissOnScrim: boolean
  dismissOnEscape: boolean
  background: readonly HTMLElement[]
  keydown: (event: KeyboardEvent) => void
  click: (event: MouseEvent) => void
}

const records = new WeakMap<HTMLElement, ModalRecord>()

interface IsolationState {
  /** Open roots currently isolating this target; only zero restores. */
  count: number
  /** Exact attribute values from before the first mutation. */
  inert: string | null
  ariaHidden: string | null
}

/**
 * Weak keys keep this bookkeeping from retaining detached background nodes,
 * so overlapping roots can share a target without a leaked global registry.
 */
const isolations = new WeakMap<HTMLElement, IsolationState>()

function backgroundList(
  background: HTMLElement | readonly HTMLElement[] | undefined,
): readonly HTMLElement[] {
  if (!background) return []
  const list = Array.isArray(background) ? background : [background]
  return [...new Set(list)]
}

/** Make targets inert/hidden, recording exact prior state once per target. */
function isolateBackground(targets: readonly HTMLElement[]): void {
  for (const target of targets) {
    let state = isolations.get(target)
    if (!state) {
      state = {
        count: 0,
        inert: target.getAttribute("inert"),
        ariaHidden: target.getAttribute("aria-hidden"),
      }
      isolations.set(target, state)
    }
    state.count += 1
    target.inert = true
    target.setAttribute("aria-hidden", "true")
  }
}

/** Restore the exact prior attributes when the last isolating root closes. */
function restoreBackground(targets: readonly HTMLElement[]): void {
  for (const target of targets) {
    const state = isolations.get(target)
    if (!state) continue
    state.count -= 1
    if (state.count > 0) continue
    if (state.inert === null) target.removeAttribute("inert")
    else target.setAttribute("inert", state.inert)
    if (state.ariaHidden === null) target.removeAttribute("aria-hidden")
    else target.setAttribute("aria-hidden", state.ariaHidden)
    isolations.delete(target)
  }
}

/** instanceof without throwing when the DOM is stubbed or absent. */
function isElement(node: unknown): node is HTMLElement {
  const ctor = (globalThis as { HTMLElement?: unknown }).HTMLElement
  return typeof ctor === "function" && node instanceof (ctor as never)
}

/** True while the overlay is showing (no `is-hidden` class). */
export function isModalOpen(root: HTMLElement): boolean {
  return !root.classList.contains("is-hidden")
}

/**
 * The visible siblings an overlay isolates while it is open: every child of
 * its parent except itself and anything already hidden. The list is captured
 * once at open time and not re-read, so a sibling that shows later is not
 * isolated until the dialog is reopened.
 *
 * Hidden siblings are deliberately skipped: a nested dialog starts hidden,
 * and the outer dialog must not make it inert before it opens. When the
 * nested dialog opens, the outer one is the visible sibling it isolates.
 */
export function modalBackground(overlay: HTMLElement): HTMLElement[] {
  const parent = overlay.parentElement
  if (!parent) return []
  return Array.from(parent.children).filter(
    (child): child is HTMLElement =>
      child !== overlay &&
      isElement(child) &&
      !child.classList.contains("is-hidden"),
  )
}

/** Focus the opener when it is still mounted, else a sane fallback. */
function returnFocusTo(opener: HTMLElement | null): void {
  if (opener?.isConnected) {
    opener.focus()
    return
  }
  const body = globalThis.document?.body
  if (isElement(body)) {
    if (!body.hasAttribute("tabindex")) body.setAttribute("tabindex", "-1")
    body.focus({ preventScroll: true })
  }
}

/** First keyboard target inside the trap scope, if any. */
function firstFocusable(box: HTMLElement): HTMLElement | null {
  return focusablesIn(box)[0] ?? null
}

function ensureWired(root: HTMLElement, box: HTMLElement): ModalRecord {
  const existing = records.get(root)
  if (existing && existing.box === box) return existing
  if (existing) {
    root.removeEventListener("keydown", existing.keydown)
    root.removeEventListener("click", existing.click)
  }
  const record: ModalRecord = {
    box,
    opener: null,
    onClose: null,
    dismissOnScrim: true,
    dismissOnEscape: true,
    background: [],
    keydown: (event) => {
      focusTrap(record.box)(event)
      if (event.key === "Escape" && record.dismissOnEscape) {
        event.stopPropagation()
        closeModal(root)
      }
    },
    click: (event) => {
      if (record.dismissOnScrim && event.target === root) closeModal(root)
    },
  }
  root.addEventListener("keydown", record.keydown)
  root.addEventListener("click", record.click)
  records.set(root, record)
  return record
}

/**
 * Show an overlay: remember the opener, wire trap + scrim + Escape once,
 * reveal via the `is-hidden` class, and land focus on `initialFocus`
 * (else the first focusable in box).
 */
export function openModal(
  root: HTMLElement,
  opts: OpenModalOptions = {},
): void {
  const box = opts.box ?? root
  const record = ensureWired(root, box)
  record.box = box
  record.onClose = opts.onClose ?? null
  record.dismissOnScrim = opts.dismissOnScrim ?? true
  record.dismissOnEscape = opts.dismissOnEscape ?? true
  const active = globalThis.document?.activeElement
  const captured = isElement(active) ? active : null
  record.opener =
    opts.returnFocusTo === undefined ? captured : opts.returnFocusTo
  record.background = backgroundList(opts.background)
  isolateBackground(record.background)
  root.classList.remove("is-hidden")
  const target = opts.initialFocus ?? firstFocusable(box)
  target?.focus()
}

/**
 * Hide an overlay: idempotent (a close for an already-hidden root is a
 * no-op with no notify and no focus move), then cleanup, then return-focus.
 */
export function closeModal(
  root: HTMLElement,
  opts: CloseModalOptions = {},
): void {
  const record = records.get(root)
  if (!isModalOpen(root)) return
  root.classList.add("is-hidden")
  // The opener can live in the isolated background, so restore it before any
  // cleanup or focus handoff — and still hand focus back if cleanup throws.
  try {
    if (record) restoreBackground(record.background)
    const notify = opts.notify ?? true
    if (notify) {
      try {
        record?.onClose?.()
      } finally {
        if (record) record.onClose = null
      }
    } else if (record) {
      record.onClose = null
    }
  } finally {
    if (opts.returnFocus ?? true) {
      returnFocusTo(record?.opener ?? null)
      if (record) record.opener = null
    } else if (record) {
      record.opener = null
    }
  }
}
