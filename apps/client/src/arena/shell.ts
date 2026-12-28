import * as THREE from "three"
import { ARENA_BOWL, ARENA_GEOMETRY_BUDGET, ARENA_PALETTE } from "./params"

/**
 * Layered backdrop/roof shell and broadcast fixtures. A single enclosing
 * inside-out dome (role "backdrop") swallows the ranch sky; inside it a
 * slate drum, canopy ring, warm inner trim, instanced truss ribs, light
 * banks and scoreboard-like frames build the broadcast silhouette. All
 * geometry is merged or instanced, texture-free, and sits outside the
 * painted court and inside the dome so no sky seam can show.
 */

const SEGMENTS = ARENA_GEOMETRY_BUDGET.standSegments

export const ARENA_SHELL = Object.freeze({
  backdropRadius: ARENA_BOWL.backdropRadius,
  drumRadius: ARENA_BOWL.shellDrumRadius,
  canopyInnerRadius: 10.7,
  canopyOuterRadius: 12.6,
  canopyInnerY: 3.75,
  canopyOuterY: 4.45,
  trimInnerY: 3.82,
  trimHeight: 0.14,
  trussRadius: 12.3,
  trussHeight: 1.3,
  trussBaseY: 3.85,
  lightBankRadius: 11.2,
  lightBankY: 3.7,
  scoreboardRadius: 11.8,
  scoreboardY: 3.1,
} as const)

/** Fixture accent base intensities (scaled to zero by setBlend). */
export const ARENA_SHELL_TRIM_GLOW = 0.9
export const ARENA_SHELL_LIGHT_GLOW = 1.1
export const ARENA_SHELL_SCOREBOARD_GLOW = 0.7

function lathe(
  points: ReadonlyArray<readonly [number, number]>,
): THREE.LatheGeometry {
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

function piece(
  name: string,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  role: string,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = name
  mesh.userData.arenaRole = role
  return mesh
}

function instanced(
  name: string,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  count: number,
  place: (index: number, matrix: THREE.Matrix4) => void,
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, count)
  const matrix = new THREE.Matrix4()
  for (let i = 0; i < count; i++) {
    place(i, matrix)
    mesh.setMatrixAt(i, matrix)
  }
  mesh.instanceMatrix.needsUpdate = true
  mesh.name = name
  mesh.userData.arenaRole = "fixture"
  return mesh
}

export function createArenaShell(): THREE.Mesh[] {
  const s = ARENA_SHELL
  const cast: THREE.Mesh[] = []

  // Enclosing backdrop dome (role "backdrop" keeps the painted-rect scan
  // focused on ground-level structure; every vertex is far outside it).
  const backdrop = new THREE.Mesh(
    new THREE.SphereGeometry(
      s.backdropRadius,
      ARENA_GEOMETRY_BUDGET.backdropWidthSegments,
      ARENA_GEOMETRY_BUDGET.backdropHeightSegments,
    ),
    new THREE.MeshBasicMaterial({
      color: ARENA_PALETTE.backdrop,
      side: THREE.BackSide,
    }),
  )
  backdrop.name = "arena-shell-backdrop"
  backdrop.userData.arenaRole = "backdrop"
  cast.push(backdrop)

  // Inner slate drum layered in front of the dome.
  cast.push(
    piece(
      "arena-shell-drum",
      lathe([
        [s.drumRadius - 0.8, 0],
        [s.drumRadius - 0.4, 1.5],
        [s.drumRadius - 0.1, 3.1],
        [s.drumRadius, 4.6],
      ]),
      lambert(ARENA_PALETTE.backdropDeep, ARENA_PALETTE.canopy, 0.35),
      "structure",
    ),
  )

  // Sloping canopy ring over the stands, with a warm inner lip trim.
  cast.push(
    piece(
      "arena-shell-canopy",
      lathe([
        [s.canopyInnerRadius, s.canopyInnerY],
        [s.canopyInnerRadius, s.canopyInnerY + 0.25],
        [s.canopyOuterRadius, s.canopyOuterY],
        [s.canopyOuterRadius, s.canopyOuterY - 0.25],
        [s.canopyInnerRadius, s.canopyInnerY],
      ]),
      lambert(ARENA_PALETTE.canopy, ARENA_PALETTE.backdropDeep, 0.5),
      "structure",
    ),
  )
  cast.push(
    piece(
      "arena-shell-trim",
      lathe([
        [s.canopyInnerRadius - 0.03, s.trimInnerY],
        [s.canopyInnerRadius - 0.03, s.trimInnerY + s.trimHeight],
      ]),
      lambert(
        ARENA_PALETTE.fasciaGlow,
        ARENA_PALETTE.fasciaGlow,
        ARENA_SHELL_TRIM_GLOW,
        ARENA_SHELL_TRIM_GLOW,
      ),
      "structure",
    ),
  )

  const pos = new THREE.Vector3()
  const quat = new THREE.Quaternion()
  const one = new THREE.Vector3(1, 1, 1)
  const euler = new THREE.Euler()

  // Truss ribs around the canopy perimeter.
  const ribCount = ARENA_GEOMETRY_BUDGET.fixtureTrussRibs
  cast.push(
    instanced(
      "arena-shell-truss",
      new THREE.BoxGeometry(0.16, s.trussHeight, 0.26),
      lambert(ARENA_PALETTE.truss, ARENA_PALETTE.standEmissive, 0.35),
      ribCount,
      (i, matrix) => {
        const angle = (i / ribCount) * Math.PI * 2
        pos.set(
          Math.sin(angle) * s.trussRadius,
          s.trussBaseY + s.trussHeight / 2,
          Math.cos(angle) * s.trussRadius,
        )
        euler.set(0, angle, 0)
        quat.setFromEuler(euler)
        matrix.compose(pos, quat, one)
      },
    ),
  )

  // Warm light banks suspended under the canopy lip.
  const bankCount = ARENA_GEOMETRY_BUDGET.fixtureLightBanks
  cast.push(
    instanced(
      "arena-shell-light-banks",
      new THREE.BoxGeometry(1.1, 0.26, 0.42),
      lambert(
        ARENA_PALETTE.fixture,
        ARENA_PALETTE.fixture,
        ARENA_SHELL_LIGHT_GLOW,
        ARENA_SHELL_LIGHT_GLOW,
      ),
      bankCount,
      (i, matrix) => {
        const angle = ((i + 0.5) / bankCount) * Math.PI * 2
        pos.set(
          Math.sin(angle) * s.lightBankRadius,
          s.lightBankY,
          Math.cos(angle) * s.lightBankRadius,
        )
        euler.set(0, angle, 0)
        quat.setFromEuler(euler)
        matrix.compose(pos, quat, one)
      },
    ),
  )

  // Scoreboard-like frames with a warm lower trim strip.
  const boardCount = ARENA_GEOMETRY_BUDGET.fixtureScoreboards
  const boardAngle = (i: number): number =>
    (i / boardCount) * Math.PI * 2 + Math.PI / 4
  cast.push(
    instanced(
      "arena-shell-scoreboards",
      new THREE.BoxGeometry(2.3, 1.15, 0.22),
      lambert(ARENA_PALETTE.scoreboard, 0x000000, 1),
      boardCount,
      (i, matrix) => {
        const angle = boardAngle(i)
        pos.set(
          Math.sin(angle) * s.scoreboardRadius,
          s.scoreboardY,
          Math.cos(angle) * s.scoreboardRadius,
        )
        euler.set(0, angle, 0)
        quat.setFromEuler(euler)
        matrix.compose(pos, quat, one)
      },
    ),
  )
  cast.push(
    instanced(
      "arena-shell-scoreboard-trim",
      new THREE.BoxGeometry(2.3, 0.09, 0.24),
      lambert(
        ARENA_PALETTE.fasciaGlow,
        ARENA_PALETTE.fasciaGlow,
        ARENA_SHELL_SCOREBOARD_GLOW,
        ARENA_SHELL_SCOREBOARD_GLOW,
      ),
      boardCount,
      (i, matrix) => {
        const angle = boardAngle(i)
        pos.set(
          Math.sin(angle) * s.scoreboardRadius,
          s.scoreboardY - 0.62,
          Math.cos(angle) * s.scoreboardRadius,
        )
        euler.set(0, angle, 0)
        quat.setFromEuler(euler)
        matrix.compose(pos, quat, one)
      },
    ),
  )

  return cast
}
