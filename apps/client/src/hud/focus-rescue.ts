/**
 * Focus rescue for the HUD's collapsible surfaces.
 *
 * A closed panel can hide the caret, and a slow device can move focus to
 * `<body>` before the close handler runs. Both cases have to end on a visible,
 * focusable control: a surviving open surface when there is one, otherwise the
 * closed surface's own toggle (FR-3, AC-5).
 */

export interface FocusSurface {
  node: Element
  open: boolean
  control: HTMLElement
}

const isVisible = (control: Element): boolean =>
  control.getClientRects().length > 0 &&
  getComputedStyle(control).visibility !== "hidden"

export function rescueFocus(
  surfaces: readonly FocusSurface[],
  panelJustClosed: boolean,
): void {
  const active = document.activeElement
  // Prefer an open surface, but any laid-out control beats a hidden one: a
  // phone tier hides the plate while its dock head stays visible.
  const survivor =
    surfaces.find((surface) => surface.open && isVisible(surface.control)) ??
    surfaces.find((surface) => isVisible(surface.control))
  if (!active || active === document.body) {
    if (panelJustClosed) survivor?.control.focus()
    return
  }
  // A phone-hidden plate's own toggle stays stranded.
  const stranded = surfaces.find(
    (surface) =>
      !surface.open &&
      surface.node.contains(active) &&
      !(active === surface.control && isVisible(surface.control)),
  )
  if (stranded) (survivor ?? stranded).control.focus()
}
