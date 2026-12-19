/**
 * Explicit opt-in for the Live PvP surface (FR-5, FR-6, NFR-4). The Live
 * slice is a dummy-fighter preview, so a build must say yes on purpose; an
 * API origin alone no longer exposes the chip.
 */
export const LIVE_PVP_FLAG = "VITE_ENABLE_LIVE_PVP"

const TRUTHY_FLAG_VALUES = new Set(["1", "true", "yes"])

/** True only for a trimmed, case-insensitive `1`, `true`, or `yes`. */
export function parseLivePvpFlag(raw: string | null | undefined): boolean {
  if (typeof raw !== "string") return false
  return TRUTHY_FLAG_VALUES.has(raw.trim().toLowerCase())
}

/** Live PvP needs both a non-empty API origin and the explicit flag. */
export function livePvpEnabled(
  apiOrigin: string | null | undefined,
  flag: string | null | undefined,
): boolean {
  if (typeof apiOrigin !== "string" || apiOrigin.trim() === "") return false
  return parseLivePvpFlag(flag)
}
