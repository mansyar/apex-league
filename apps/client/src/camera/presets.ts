/**
 * Camera framing constants, moved verbatim out of `orbit-camera.ts`.
 */

/** Base vertical FOV; the wide establishing shot widens the lens on narrow
 * viewports (see arenaFramingAdjust). Tracked action framing keeps this FOV
 * and changes distance instead, so fighters stay legible on phones. */
export const BASE_FOV = 45

/**
 * Wide establishing composition: the arena-only shot that contains every
 * painted corner (`ARENA_BOUNDS` at the presentation scale, ±3.2 on X,
 * ±2.4 on Z) with margin. Used for the stable reduced-motion broadcast.
 */
export const ARENA_FRAMING = {
  azimuth: 0.12,
  elevation: 0.55,
  radius: 12.5,
  targetY: 0.9,
} as const

/**
 * Tracked action composition. The camera looks down the arena's long axis
 * (azimuth ≈ π/2), so two fighters at the authored rest lane separate in
 * depth instead of width — that is what keeps each one above 8% of a
 * portrait viewport's height. The rig derives the radius from the live pair
 * positions: `margin` is the frustum safety factor, `minRadius`/`maxRadius`
 * bound the dolly. `trackedActionFraming` also sets the lens from the smaller
 * *rendered* rig height so even the flattest species clears 8% / 32 px; the
 * wide shot and scale normalization are unchanged.
 */
export const ACTION_FRAMING = {
  azimuth: Math.PI / 2,
  elevation: 0,
  targetY: 0.85,
  margin: 1.1,
  minRadius: 1.4,
  maxRadius: 60,
} as const

/**
 * Venue-seat Spectator composition. Tight enough that a 0.30–0.45-unit
 * fighter fills ≥75 px on 1280×800 and ≥55 px on 393×852, low enough that
 * the upper seating tiers, fascia, scoreboards and canopy lip all read above
 * the court. On portrait the seat rotates down the arena's long axis so the
 * rest-lane pair separates in depth instead of cropping off the sides.
 */
export const SPECTATOR_FRAMING = {
  azimuth: 0.12,
  portraitAzimuth: Math.PI / 2,
  elevation: 0.1,
  targetY: 0.42,
  radius: 4.8,
  portraitRadius: 4.5,
  fov: 40,
} as const

/** Cosmetic arena punch ceiling (world units) — felt yet containment-safe. */
export const MAX_ARENA_SHAKE = 0.075

/** Exponential shake decay rate (1/s); crisp ~200–240 ms settle tail. */
export const ARENA_SHAKE_DECAY = 18

/** Shake scale for wide spectator framing (restrained vs broadcast/cinematic). */
export const SPECTATOR_SHAKE_SCALE = 0.65

/** Conservative shake margin (world units) reserved during spectator KO zoom. */
export const SPECTATOR_SHAKE_PAD = MAX_ARENA_SHAKE * SPECTATOR_SHAKE_SCALE

/** Maximum subtle radius reduction for full-motion spectator KO slow-zoom. */
export const SPECTATOR_KO_ZOOM = 0.12

/** Slow-ease rate (1/s) for spectator KO zoom in/out. */
export const SPECTATOR_KO_ZOOM_EASE = 3.5

/** Smoothstepped KO zoom fraction (0..SPECTATOR_KO_ZOOM) from intent progress. */
export function spectatorKoTarget(koProgress: number | undefined): number {
  if (koProgress === undefined || !Number.isFinite(koProgress)) return 0
  const t = Math.min(1, Math.max(0, koProgress))
  if (t <= 0) return 0
  return t * t * (3 - 2 * t) * SPECTATOR_KO_ZOOM
}

/** Apply camera-local right + vertical shake (zero-alloc). Optional frame/fits attenuates to stay contained. */
export function applyLocalShake(
  pos: {
    x: number
    y: number
    z: number
    set(x: number, y: number, z: number): unknown
  },
  target: { x: number; y: number; z: number },
  sx: number,
  sy: number,
  frame?: {
    targetX: number
    targetY: number
    targetZ: number
    azimuth: number
    elevation: number
    radius: number
  },
  fits?: () => boolean,
): void {
  const bx = pos.x
  const by = pos.y
  const bz = pos.z
  const dx = bx - target.x
  const dy = by - target.y
  const dz = bz - target.z
  const rLen = Math.hypot(dz, -dx)
  const rx = rLen > 1e-6 ? dz / rLen : 1
  const rz = rLen > 1e-6 ? -dx / rLen : 0
  if (!frame || !fits) {
    pos.set(bx + rx * sx, by + sy, bz + rz * sx)
    return
  }
  const dist = Math.hypot(dx, dy, dz)
  frame.azimuth = Math.atan2(dx, dz)
  frame.elevation = Math.asin(dy / Math.max(dist, 1e-6))
  frame.radius = dist
  for (let m = 1; m > 0.01; m *= 0.5) {
    const ox = rx * sx * m
    const oy = sy * m
    const oz = rz * sx * m
    frame.targetX = target.x + ox
    frame.targetY = target.y + oy
    frame.targetZ = target.z + oz
    if (fits()) {
      pos.set(bx + ox, by + oy, bz + oz)
      return
    }
  }
}
