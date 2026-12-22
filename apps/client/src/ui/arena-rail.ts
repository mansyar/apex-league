/**
 * Arena Settings rail docking (FR-4, AC-4): modal overlays make every visible
 * sibling inert, including the HUD rail that holds the Settings opener. Move
 * the rail onto the open dialog surface while an arena bout runs, clear the
 * inherited inert state so its chip is clickable, and restore it after the
 * overlay on exit without weakening background isolation.
 */
export function dockArenaRail(overlay: HTMLElement): void {
  const rail = document.querySelector<HTMLElement>(".hud-rail")
  if (!rail || rail.parentElement === overlay) return
  overlay.appendChild(rail)
  rail.inert = false
  rail.removeAttribute("aria-hidden")
}

export function restoreArenaRail(overlay: HTMLElement): void {
  const rail = overlay.querySelector<HTMLElement>(":scope > .hud-rail")
  if (!rail) return
  overlay.after(rail)
  rail.inert = false
  rail.removeAttribute("aria-hidden")
}
