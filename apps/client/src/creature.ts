/**
 * Shared three.js creature assembly from @apex/voxel generator output.
 * Parts are built pivot-relative (same contract as the GLB exporter), so
 * rotating a mesh around its pivot animates the joint.
 */
import { getBranch, LEGACY_BRANCH } from "@apex/sim"
import type { CreatureBuild, Dna, Palette, Stage } from "@apex/voxel"
import {
  bakeVertexColors,
  DRAKE_GRID,
  type MeshePart,
  meshGrid,
  VOXEL_SIZE,
  voxelize,
} from "@apex/voxel"
import * as THREE from "three"
import {
  createGeometryBroker,
  type GeometryBroker,
  type GeometryBrokerOptions,
} from "./voxel/broker"
import type {
  CreatureGeometryRequest,
  GeometryPart,
  GeometryPayload,
} from "./voxel/protocol"

export interface CreatureGroupOptions {
  grey?: boolean
  flat?: boolean
}

/** Injectable broker seam for the async builders (tests, shared wiring). */
export interface GeometryBrokerSeam {
  broker?: GeometryBroker
  /** Build a fresh broker from options instead of the shared default. */
  brokerOptions?: GeometryBrokerOptions
}

export interface CreatureGroupAsyncOptions
  extends CreatureGroupOptions,
    GeometryBrokerSeam {
  stage?: Stage
  grid?: number
}

interface ColorSource {
  colors: Record<string, [number, number, number]>
  palettes?: Record<string, Palette>
}

/** A part's palette, or the single colour it has always rendered in. */
function paletteFor(source: ColorSource, partName: string): Palette {
  return source.palettes?.[partName] ?? [source.colors[partName] ?? [1, 0, 1]]
}

let sharedBroker: GeometryBroker | null = null
let nextRequestId = 0

/**
 * The shared broker for worker-backed assembly, created lazily. Tests can
 * inject a broker or broker options instead of touching the shared one.
 */
export function geometryBrokerFor(seam: GeometryBrokerSeam): GeometryBroker {
  if (seam.broker) return seam.broker
  if (seam.brokerOptions) return createGeometryBroker(seam.brokerOptions)
  if (!sharedBroker) sharedBroker = createGeometryBroker()
  return sharedBroker
}

/** Unique request id for one geometry request on a broker. */
export function nextGeometryRequestId(): number {
  nextRequestId += 1
  return nextRequestId
}

interface NamedGeometry {
  name: string
  geometry: THREE.BufferGeometry
}

function assembleCreatureGroup(
  parts: NamedGeometry[],
  source: Pick<
    GeometryPayload,
    "pivots" | "parents" | "colors" | "palettes" | "dna" | "voxelSize"
  >,
  options: CreatureGroupOptions,
): THREE.Group {
  const creature = new THREE.Group()
  for (const { name, geometry } of parts) {
    // `flat` drops the baked vertex colour (AO levels, surface classes,
    // dappling) and paints each part with its base coat, so the surface
    // language can be compared against the plain silhouette in one tab.
    const base = paletteFor(source, name)[0] ?? [1, 0, 1]
    const material = options.grey
      ? new THREE.MeshLambertMaterial({ color: 0x9a9a9a })
      : options.flat
        ? new THREE.MeshLambertMaterial({
            color: new THREE.Color(base[0], base[1], base[2]),
          })
        : new THREE.MeshLambertMaterial({ vertexColors: true })
    const mesh = new THREE.Mesh(geometry, material)
    const pivot = source.pivots[name]
    mesh.position.set(pivot?.[0] ?? 0, pivot?.[1] ?? 0, pivot?.[2] ?? 0)
    mesh.name = name
    creature.add(mesh)
  }
  // Wire the rig hierarchy declared by the archetype: re-parent each child
  // under its parent with position compensation so meshes keep their world
  // placement. Offsets come from the declared pivots (not live positions) so
  // multi-level chains stay correct. Animating a parent (body breath, head
  // bob, tail sway) now carries its children instead of separating at joints.
  const pivotOf = (name: string): THREE.Vector3 => {
    const p = source.pivots[name]
    if (!p) throw new Error(`part "${name}" has no pivot`)
    return new THREE.Vector3(p[0], p[1], p[2])
  }
  for (const [childName, parentName] of Object.entries(source.parents)) {
    const child = creature.getObjectByName(childName)
    const parent = creature.getObjectByName(parentName)
    if (!child || !parent) continue
    const offset = pivotOf(childName).sub(pivotOf(parentName))
    parent.add(child)
    child.position.copy(offset)
  }
  creature.scale.setScalar(source.voxelSize)
  creature.userData.dna = source.dna
  return creature
}

export function buildCreatureMeshes(
  build: CreatureBuild,
  grid: number = DRAKE_GRID,
): Array<{ part: MeshePart; geometry: THREE.BufferGeometry }> {
  const voxels = voxelize(build.fields, grid)
  const meshes = meshGrid(voxels)
  return meshes.map((part) => {
    const pivot = build.pivots[part.name]
    const px = pivot?.[0] ?? 0
    const py = pivot?.[1] ?? 0
    const pz = pivot?.[2] ?? 0
    const positions = new Float32Array(part.positions.length)
    for (let i = 0; i < part.positions.length; i += 3) {
      positions[i] = (part.positions[i] ?? 0) - px
      positions[i + 1] = (part.positions[i + 1] ?? 0) - py
      positions[i + 2] = (part.positions[i + 2] ?? 0) - pz
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3))
    geometry.setAttribute(
      "normal",
      new THREE.BufferAttribute(new Float32Array(part.normals), 3),
    )
    geometry.setAttribute(
      "color",
      new THREE.BufferAttribute(
        bakeVertexColors(part, paletteFor(build, part.name)),
        3,
      ),
    )
    geometry.setIndex(part.indices)
    return { part, geometry }
  })
}

/** Mount one worker payload part, copying its buffers so the cache stays
 * untouched by later geometry disposal or attribute edits. */
export function geometryFromPart(part: GeometryPart): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute(
    "position",
    new THREE.BufferAttribute(new Float32Array(part.positions), 3),
  )
  geometry.setAttribute(
    "normal",
    new THREE.BufferAttribute(new Float32Array(part.normals), 3),
  )
  geometry.setAttribute(
    "color",
    new THREE.BufferAttribute(new Float32Array(part.colors), 3),
  )
  geometry.setIndex(Array.from(part.indices))
  return geometry
}

export function buildCreatureGroup(
  dna: Dna,
  build: CreatureBuild,
  grid: number = DRAKE_GRID,
  options: CreatureGroupOptions = {},
): THREE.Group {
  const parts = buildCreatureMeshes(build, grid).map(({ part, geometry }) => ({
    name: part.name,
    geometry,
  }))
  return assembleCreatureGroup(
    parts,
    {
      pivots: build.pivots,
      parents: build.parents,
      colors: build.colors,
      palettes: build.palettes,
      dna,
      voxelSize: VOXEL_SIZE,
    },
    options,
  )
}

/**
 * Worker-backed creature group: request geometry through the shared broker,
 * then mount the payload. Assembly is byte-for-byte the synchronous rig's
 * geometry, pivot offsets, parent chain, materials and group scale.
 */
export async function buildCreatureGroupAsync(
  archetype: string,
  seed: number,
  options: CreatureGroupAsyncOptions = {},
): Promise<THREE.Group> {
  const request: CreatureGeometryRequest = {
    id: nextGeometryRequestId(),
    kind: "creature",
    archetype,
    seed,
    ...(options.stage !== undefined ? { stage: options.stage } : {}),
    ...(options.grid !== undefined ? { grid: options.grid } : {}),
  }
  const payload = await geometryBrokerFor(options).request(request)
  const parts = payload.parts.map((part) => ({
    name: part.name,
    geometry: geometryFromPart(part),
  }))
  return assembleCreatureGroup(parts, payload, options)
}

/**
 * The per-instance accent wash for an earned branch (FR-10): a near-white
 * colour in the branch's own hue. Vertex colours carry the coat, so the
 * multiplier only shifts the tint — it never repaints the partner.
 *
 * Returns null for no branch, `legacy` (the old line earns no accent), and
 * unknown ids, so a stale save can never invent a colour.
 */
export function branchTint(
  branch: string | null | undefined,
): THREE.Color | null {
  if (!branch || branch === LEGACY_BRANCH.id) return null
  const def = getBranch(branch)
  if (!def) return null
  // High lightness + moderate saturation: a wash, not a repaint.
  return new THREE.Color().setHSL(def.accentHue / 360, 0.62, 0.8)
}

/**
 * Apply the branch wash in place to every mesh's material colour. This is
 * the only property touched — no geometry, material, mesh, or draw call is
 * added, and each creature owns its own materials, so tinting one partner
 * can never touch another. Returns whether a tint was applied.
 */
export function applyBranchTint(
  group: THREE.Object3D,
  branch: string | null | undefined,
): boolean {
  const tint = branchTint(branch)
  if (!tint) return false
  group.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return
    const material = object.material
    if (material instanceof THREE.MeshLambertMaterial) {
      material.color.copy(tint)
    }
  })
  return true
}
