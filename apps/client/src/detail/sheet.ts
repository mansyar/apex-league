/**
 * Shared Espresso sheet frame for the Phase 3 overlays (Stable, Partner
 * details, Coach's Handbook, Gift, Hall of Fame and the Retire confirm dialog):
 * a header with kicker, title and sub line, and a footer with a small micro
 * read beside its actions. Layout lives in `graduation.css`; these helpers only
 * stamp structure and keep the existing surface/class hooks.
 */

export interface SheetHeadOptions {
  /** Small gold eyebrow above the title. */
  kicker: string
  /** Header title as it reads (the caller may repaint it later). */
  title: string
  /** Optional heading id for aria-labelledby shells. */
  titleId?: string
  /** Existing surface hook (e.g. "stable-head"); combined with `sheet-head`. */
  headClass?: string
  /** Title class override; defaults to the kit modal title. */
  titleClass?: string
  /** Sub-line class override; defaults to `sheet-sub`. */
  subClass?: string
}

export interface SheetHeadRefs {
  head: HTMLElement
  copy: HTMLElement
  kicker: HTMLElement
  title: HTMLHeadingElement
  sub: HTMLParagraphElement
}

/** Build a sheet header: copy block with kicker, title and sub line. */
export function sheetHead(options: SheetHeadOptions): SheetHeadRefs {
  const head = document.createElement("div")
  head.className = options.headClass
    ? `sheet-head ${options.headClass}`
    : "sheet-head"
  const copy = document.createElement("div")
  copy.className = "sheet-head-copy"
  const kicker = document.createElement("p")
  kicker.className = "sheet-kicker"
  kicker.textContent = options.kicker
  const title = document.createElement("h2")
  title.className = options.titleClass ?? "kit-modal-title"
  title.textContent = options.title
  if (options.titleId !== undefined) title.id = options.titleId
  const sub = document.createElement("p")
  sub.className = options.subClass ?? "sheet-sub"
  copy.append(kicker, title, sub)
  head.append(copy)
  return { head, copy, kicker, title, sub }
}

export interface SheetFootOptions {
  /** Small footer read; an empty string folds the element through `:empty`. */
  micro?: string
  /** Actions-row class override; defaults to `kit-modal-actions`. */
  actionsClass?: string
}

export interface SheetFootRefs {
  foot: HTMLElement
  micro: HTMLElement
  actions: HTMLElement
}

/** Build a sheet footer: micro read on the left, actions on the right. */
export function sheetFoot(options: SheetFootOptions = {}): SheetFootRefs {
  const foot = document.createElement("div")
  foot.className = "sheet-foot"
  const micro = document.createElement("span")
  micro.className = "sheet-micro"
  micro.textContent = options.micro ?? ""
  const actions = document.createElement("div")
  actions.className = options.actionsClass ?? "kit-modal-actions"
  foot.append(micro, actions)
  return { foot, micro, actions }
}
