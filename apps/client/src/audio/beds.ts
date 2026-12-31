/**
 * Scene → procedural Web Audio music-bed metadata table. All three beds share
 * the D-major Apex League harmonic motif defined in `synth-stingers.ts` and
 * synthesized in `synth-beds.ts` — zero bundled `.ogg` audio loops remain.
 */

/** The scenes a procedural bed exists for. */
export type BedScene = "ranch" | "arena" | "cup"

/** Every bed scene, listed so metadata and tests check completeness. */
export const BED_SCENES: readonly BedScene[] = [
  "ranch",
  "arena",
  "cup",
] as const

/** High-level musical description of one procedural bed scene. */
export interface BedSummary {
  readonly key: string
  readonly bpm: number
  readonly character: string
}

/** Scene → procedural synthesis summary (shared D-major tonal center). */
export const bedMeta: Record<BedScene, BedSummary> = {
  ranch: {
    key: "D-major",
    bpm: 86,
    character: "Warm pastoral acoustic-folk pluck, pad, and breeze shimmer",
  },
  arena: {
    key: "D-major",
    bpm: 124,
    character: "Driving broadcast pulse, bass ostinato, and crowd shimmer",
  },
  cup: {
    key: "D-major",
    bpm: 132,
    character: "Elevated championship anthem, warm brass pad, and crowd glow",
  },
}
