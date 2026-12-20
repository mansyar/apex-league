/**
 * The shared modal shell (graduation_modules split): confirm and Hall of Fame
 * are the same Espresso dialog with different contents — a sheet header
 * (kicker, title with its aria-labelledby id, copy) above the body, plus the
 * actions row. Open/close, focus trap, scrim-click, Escape, and return-focus
 * are the shared modal helper's (ui/modal) — the shell only stamps the hidden
 * root and its header.
 */

export interface ModalShell {
  root: HTMLDivElement
  box: HTMLDivElement
  /** The header wrapper holding the kicker, title and copy. */
  head: HTMLDivElement
  kicker: HTMLParagraphElement
  title: HTMLHeadingElement
  text: HTMLParagraphElement
  actions: HTMLDivElement
}

export function modalShell(id: string, extraClass?: string): ModalShell {
  const root = document.createElement("div")
  root.className = "kit-modal"
  root.classList.add("is-hidden")
  root.setAttribute("role", "dialog")
  root.setAttribute("aria-modal", "true")
  root.setAttribute("aria-labelledby", id)
  const box = document.createElement("div")
  box.className = "kit-plate kit-modal-box"
  if (extraClass !== undefined) box.classList.add(extraClass)
  const head = document.createElement("div")
  head.className = "sheet-head"
  const copy = document.createElement("div")
  copy.className = "sheet-head-copy"
  const kicker = document.createElement("p")
  kicker.className = "sheet-kicker"
  const title = document.createElement("h2")
  title.className = "kit-modal-title"
  title.id = id
  const text = document.createElement("p")
  text.className = "kit-modal-text"
  copy.append(kicker, title, text)
  head.append(copy)
  const actions = document.createElement("div")
  actions.className = "kit-modal-actions"
  box.append(head)
  root.append(box)
  return { root, box, head, kicker, title, text, actions }
}
