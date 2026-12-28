import * as THREE from "three"
import {
  ARENA_BOWL,
  ARENA_GEOMETRY_BUDGET,
  ARENA_PALETTE,
  ARENA_SEATING_BANDS,
} from "./params"

/**
 * Procedural multi-tier stadium bowl: barrier wall + accent cap, stepped
 * seating bands, fascia panel with an emissive trim strip, and a concourse
 * circulation band. Every piece is a single surface of revolution (one
 * LatheGeometry per material, merged across all tiers/bands), stays at or
 * outside the show-floor apron, and owns its geometry/material
 * so the arena facade can dispose the set exactly once.
 */

const SEGMENTS = ARENA_GEOMETRY_BUDGET.standSegments

/** Base emissive intensities for the bowl accents (scaled by setBlend). */
export const ARENA_BOWL_BARRIER_GLOW = 0.55
export const ARENA_BOWL_FASCIA_GLOW = 0.8

type ProfilePoint = readonly [radius: number, y: number]

function lathe(points: readonly ProfilePoint[]): THREE.LatheGeometry {
  return new THREE.LatheGeometry(
    points.map(([radius, y]) => new THREE.Vector2(radius, y)),
    SEGMENTS,
  )
}

function lambert(
  color: number,
  emissive: number,
  emissiveIntensity: number,
  glow?: number,
): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({
    color,
    emissive,
    emissiveIntensity,
    side: THREE.DoubleSide,
  })
  if (glow !== undefined) {
    material.emissiveIntensity = 0
    material.userData.arenaGlow = glow
  }
  return material
}

function bowlPiece(
  name: string,
  geometry: THREE.BufferGeometry,
  material: THREE.MeshLambertMaterial,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = name
  mesh.userData.arenaRole = "structure"
  return mesh
}

/** Stepped stands profile: inner riser then each band's tread + riser. */
function standsProfile(): ProfilePoint[] {
  const points: ProfilePoint[] = [
    [
      ARENA_SEATING_BANDS[0]?.innerRadius ?? ARENA_GEOMETRY_BUDGET.floorRadius,
      0,
    ],
  ]
  for (const band of ARENA_SEATING_BANDS) {
    points.push([band.innerRadius, band.topY], [band.outerRadius, band.topY])
  }
  return points
}

export function createArenaBowl(): THREE.Mesh[] {
  const apron = ARENA_BOWL.apronRadius
  const wallTop = ARENA_BOWL.barrierHeight
  const wallOuter = apron + ARENA_BOWL.barrierThickness
  const fasciaR = ARENA_BOWL.fasciaRadius
  const fasciaTop = ARENA_BOWL.fasciaTopY
  const topTierY =
    ARENA_SEATING_BANDS[ARENA_SEATING_BANDS.length - 1]?.topY ?? 2.15

  // Barrier body: inner face, cap, outer face.
  const barrier = bowlPiece(
    "arena-bowl-barrier",
    lathe([
      [apron, 0],
      [apron, wallTop],
      [wallOuter, wallTop],
      [wallOuter, 0],
    ]),
    lambert(ARENA_PALETTE.stand, ARENA_PALETTE.standEmissive, 0.9),
  )
  barrier.castShadow = true

  // Warm cream cap riding the barrier top edge.
  const barrierTrim = bowlPiece(
    "arena-bowl-barrier-trim",
    lathe([
      [apron, wallTop],
      [apron, wallTop + 0.08],
      [wallOuter + 0.04, wallTop + 0.08],
      [wallOuter + 0.04, wallTop],
    ]),
    lambert(
      ARENA_PALETTE.trim,
      ARENA_PALETTE.trim,
      0.55,
      ARENA_BOWL_BARRIER_GLOW,
    ),
  )

  // Terraced seating tiers rising away from the floor.
  const stands = bowlPiece(
    "arena-bowl-stands",
    lathe(standsProfile()),
    lambert(ARENA_PALETTE.stand, ARENA_PALETTE.standEmissive, 0.9),
  )

  // Fascia panel wrapping the outer rim above the top tier.
  const fascia = bowlPiece(
    "arena-bowl-fascia",
    lathe([
      [fasciaR, topTierY],
      [fasciaR, fasciaTop],
      [fasciaR + 0.35, fasciaTop],
      [fasciaR + 0.35, fasciaTop - 0.8],
    ]),
    lambert(ARENA_PALETTE.fascia, ARENA_PALETTE.backdropDeep, 0.45),
  )

  // Emissive warm trim strip set into the fascia face.
  const fasciaTrim = bowlPiece(
    "arena-bowl-fascia-trim",
    lathe([
      [fasciaR - 0.01, fasciaTop - 0.34],
      [fasciaR - 0.01, fasciaTop - 0.2],
    ]),
    lambert(
      ARENA_PALETTE.fasciaGlow,
      ARENA_PALETTE.fasciaGlow,
      0.8,
      ARENA_BOWL_FASCIA_GLOW,
    ),
  )

  // Concourse circulation band on the fascia rim.
  const circulation = bowlPiece(
    "arena-bowl-circulation",
    lathe([
      [fasciaR + 0.35, fasciaTop - 1.0],
      [fasciaR + 0.64, fasciaTop - 0.88],
      [fasciaR + 0.64, fasciaTop - 0.76],
      [fasciaR + 0.35, fasciaTop - 0.88],
    ]),
    lambert(ARENA_PALETTE.walkway, ARENA_PALETTE.standEmissive, 0.35),
  )

  return [barrier, barrierTrim, stands, fascia, fasciaTrim, circulation]
}
