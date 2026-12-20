import { isRecord } from "../http/body"

/**
 * The compact ghost preview the public board lists. It carries only what the
 * board card and fight setup need — never the rival side, stats, or event log,
 * which stay behind the single-ghost download.
 */
export type GhostPreview = {
  simVersion: number
  seed: number
  day: number
  round: number
  player: {
    name: string
    element: string
    kit: string[]
  }
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0
}

/**
 * Extracts the compact preview from a full bundle or an already-compact
 * preview. Returns `null` for malformed legacy data instead of throwing so one
 * bad stored row cannot break the whole board.
 */
export function ghostPreview(value: unknown): GhostPreview | null {
  if (!isRecord(value)) return null
  if (!isNonNegativeInteger(value.simVersion)) return null
  if (!isNonNegativeInteger(value.seed)) return null
  if (!isNonNegativeInteger(value.day)) return null
  if (!isNonNegativeInteger(value.round)) return null
  const player = value.player
  if (!isRecord(player)) return null
  if (typeof player.name !== "string" || typeof player.element !== "string") {
    return null
  }
  if (!Array.isArray(player.kit)) return null
  if (!player.kit.every((move) => typeof move === "string")) return null
  return {
    simVersion: value.simVersion,
    seed: value.seed,
    day: value.day,
    round: value.round,
    player: {
      name: player.name,
      element: player.element,
      kit: [...player.kit],
    },
  }
}

/** Serializes the preview extracted from a bundle, or `null` if malformed. */
export function previewJson(value: unknown): string | null {
  const preview = ghostPreview(value)
  return preview === null ? null : JSON.stringify(preview)
}

/** Parses a stored preview or legacy payload string; never throws. */
export function parsePreviewJson(
  value: string | null | undefined,
): GhostPreview | null {
  if (typeof value !== "string") return null
  try {
    return ghostPreview(JSON.parse(value))
  } catch {
    return null
  }
}
