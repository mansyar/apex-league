import * as THREE from "three"
import { ARENA_HALF_X, ARENA_HALF_Z } from "../arena-scale"
import { ARENA_BOUNDARY_WIDTH, ARENA_PALETTE } from "./params"

/**
 * Crisp procedural court paint: the boundary frame (whose inner edge is
 * exactly the resolver's arena fence), an outer warm trim pinstripe, a
 * center ring/emblem, and corner/mid-edge court markings.
 *
 * Every piece is flat procedural geometry with a MeshBasicMaterial — no
 * textures, no assets — layered above the floor (y >= 0.014) and below the
 * FX decal base (decal marks start at y = 0.026), each on its own y layer so
 * paint never z-fights the floor, another paint layer, or decals.
 */

/** Paint/mark heights above the floor, all strictly below the decal base. */
export const ARENA_PAINT_Y = Object.freeze({
  boundary: 0.02,
  trim: 0.019,
  centerRing: 0.018,
  centerRingInner: 0.017,
  centerEmblem: 0.016,
  markings: 0.014,
} as const)

/** FX decal base height (mirrors `fx/decal.ts`; paint stays below it). */
export const ARENA_DECAL_BASE_Y = 0.026

/** Thin warm pinstripe sitting just outside the boundary frame. */
export const ARENA_TRIM_WIDTH = 0.055

/** Corner/edge court marking dimensions. */
export const ARENA_MARKING = Object.freeze({
  inset: 0.16,
  arm: 0.38,
  thick: 0.045,
} as const)

/**
 * A flat rectangular frame whose inner edge is exactly the given half
 * extents. One Shape with a rectangular hole keeps each frame to a single
 * draw call and keeps the inner footprint exact.
 */
export function rectFrameGeometry(
  innerHalfX: number,
  innerHalfZ: number,
  width: number,
): THREE.ShapeGeometry {
  const outer = new THREE.Shape()
  outer.moveTo(-innerHalfX - width, -innerHalfZ - width)
  outer.lineTo(innerHalfX + width, -innerHalfZ - width)
  outer.lineTo(innerHalfX + width, innerHalfZ + width)
  outer.lineTo(-innerHalfX - width, innerHalfZ + width)
  outer.closePath()
  const hole = new THREE.Path()
  hole.moveTo(-innerHalfX, -innerHalfZ)
  hole.lineTo(innerHalfX, -innerHalfZ)
  hole.lineTo(innerHalfX, innerHalfZ)
  hole.lineTo(-innerHalfX, innerHalfZ)
  hole.closePath()
  outer.holes.push(hole)
  return new THREE.ShapeGeometry(outer)
}

/** Four-point compass star for the center emblem. */
function emblemGeometry(): THREE.ShapeGeometry {
  const shape = new THREE.Shape()
  const outer = 0.62
  const inner = 0.22
  for (let i = 0; i < 8; i++) {
    const radius = i % 2 === 0 ? outer : inner
    const angle = (i / 8) * Math.PI * 2 - Math.PI / 2
    const x = Math.cos(angle) * radius
    const y = Math.sin(angle) * radius
    if (i === 0) shape.moveTo(x, y)
    else shape.lineTo(x, y)
  }
  shape.closePath()
  return new THREE.ShapeGeometry(shape)
}

/**
 * Single-draw-call court markings: corner brackets and mid-edge hash ticks
 * inset just inside the boundary frame. Built in the XY plane (rotated onto
 * the floor with the mesh) so all vertices stay inside the painted rect.
 */
export function courtMarkingsGeometry(
  halfX: number,
  halfZ: number,
): THREE.BufferGeometry {
  const { inset, arm, thick } = ARENA_MARKING
  const positions: number[] = []
  const quad = (cx: number, cy: number, w: number, h: number): void => {
    const x0 = cx - w / 2
    const x1 = cx + w / 2
    const y0 = cy - h / 2
    const y1 = cy + h / 2
    positions.push(
      x0,
      y0,
      0,
      x1,
      y0,
      0,
      x1,
      y1,
      0,
      x0,
      y0,
      0,
      x1,
      y1,
      0,
      x0,
      y1,
      0,
    )
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      quad(
        sx * (halfX - inset - arm / 2),
        sz * (halfZ - inset - thick / 2),
        arm,
        thick,
      )
      quad(
        sx * (halfX - inset - thick / 2),
        sz * (halfZ - inset - arm / 2),
        thick,
        arm,
      )
    }
    quad(sx * (halfX - inset - 0.13), 0, 0.26, thick)
  }
  for (const sz of [-1, 1]) {
    quad(0, sz * (halfZ - inset - 0.13), thick, 0.26)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  )
  return geometry
}

function flatPaintMesh(
  geometry: THREE.BufferGeometry,
  material: THREE.MeshBasicMaterial,
  name: string,
  y: number,
  role = "paint",
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material)
  mesh.rotation.x = -Math.PI / 2
  mesh.position.y = y
  mesh.name = name
  mesh.userData.arenaRole = role
  return mesh
}

/**
 * Luminance ceiling for flat court paint (FR-1): with the raised bloom
 * threshold, unscaled ivory lines still clipped into a glow. Scaling the
 * paint palette down keeps the markings crisp while leaving intentional
 * emissives and elemental FX above the bloom threshold.
 */
export const ARENA_PAINT_LUMINANCE = 0.78

function paintColor(color: number): THREE.Color {
  return new THREE.Color(color).multiplyScalar(ARENA_PAINT_LUMINANCE)
}

function translucentPaint(
  color: number,
  opacity: number,
): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color: paintColor(color),
    transparent: true,
    opacity,
    depthWrite: false,
  })
}

/**
 * Build every painted court part as direct children for the arena group
 * (no nested group wrappers). The boundary inner footprint is exactly
 * ARENA_HALF_X × ARENA_HALF_Z, aligned with the resolver fence.
 */
export function createArenaPaint(): THREE.Mesh[] {
  const boundary = flatPaintMesh(
    rectFrameGeometry(ARENA_HALF_X, ARENA_HALF_Z, ARENA_BOUNDARY_WIDTH),
    new THREE.MeshBasicMaterial({ color: paintColor(ARENA_PALETTE.floorLine) }),
    "arena-boundary",
    ARENA_PAINT_Y.boundary,
  )

  const trim = flatPaintMesh(
    rectFrameGeometry(
      ARENA_HALF_X + ARENA_BOUNDARY_WIDTH,
      ARENA_HALF_Z + ARENA_BOUNDARY_WIDTH,
      ARENA_TRIM_WIDTH,
    ),
    new THREE.MeshBasicMaterial({ color: paintColor(ARENA_PALETTE.trim) }),
    "arena-boundary-trim",
    ARENA_PAINT_Y.trim,
  )

  const centerRing = flatPaintMesh(
    new THREE.RingGeometry(1.52, 1.62, 64),
    translucentPaint(ARENA_PALETTE.floorLine, 0.65),
    "arena-center-ring",
    ARENA_PAINT_Y.centerRing,
  )

  const centerRingInner = flatPaintMesh(
    new THREE.RingGeometry(0.9, 0.96, 48),
    translucentPaint(ARENA_PALETTE.floorLine, 0.38),
    "arena-center-ring-inner",
    ARENA_PAINT_Y.centerRingInner,
  )

  const emblem = flatPaintMesh(
    emblemGeometry(),
    translucentPaint(ARENA_PALETTE.trim, 0.45),
    "arena-center-emblem",
    ARENA_PAINT_Y.centerEmblem,
  )

  const markings = flatPaintMesh(
    courtMarkingsGeometry(ARENA_HALF_X, ARENA_HALF_Z),
    translucentPaint(ARENA_PALETTE.floorLine, 0.35),
    "arena-court-markings",
    ARENA_PAINT_Y.markings,
  )

  return [boundary, trim, centerRing, centerRingInner, emblem, markings]
}
