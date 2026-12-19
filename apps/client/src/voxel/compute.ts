/**
 * Pure geometry compute shared by the worker entry and the synchronous
 * fallback. Both paths call this function, so their payloads are
 * byte-identical by construction: voxelize → greedy mesh → pivot-relative
 * positions → baked vertex colours, plus the build's assembly metadata.
 */
import {
  bakeVertexColors,
  type CreatureBuild,
  generate,
  generateProp,
  meshGrid,
  type Palette,
  type Stage,
  VOXEL_SIZE,
  voxelize,
} from "@apex/voxel"
import {
  assertGeometryRequest,
  type GeometryPart,
  type GeometryPayload,
  type GeometryRequest,
} from "./protocol"

function paletteFor(build: CreatureBuild, partName: string): Palette {
  return build.palettes?.[partName] ?? [build.colors[partName] ?? [1, 0, 1]]
}

function buildParts(build: CreatureBuild, grid: number): GeometryPart[] {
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
    return {
      name: part.name,
      positions,
      normals: new Float32Array(part.normals),
      indices: new Uint32Array(part.indices),
      colors: bakeVertexColors(part, paletteFor(build, part.name)),
    }
  })
}

/**
 * Compute one geometry payload. Throws on invalid requests, unknown
 * archetype/prop ids, and invalid stage/seed/grid values without caching.
 */
export function computeGeometry(request: GeometryRequest): GeometryPayload {
  assertGeometryRequest(request)
  if (request.kind === "creature") {
    const stage: Stage = request.stage ?? "baby"
    const { dna, build, def } = generate(request.archetype, request.seed, stage)
    const grid = request.grid ?? def.grid
    return {
      id: request.id,
      kind: "creature",
      assetId: request.archetype,
      seed: request.seed,
      stage,
      grid,
      voxelSize: VOXEL_SIZE,
      dna,
      parts: buildParts(build, grid),
      pivots: build.pivots,
      parents: build.parents,
      colors: build.colors,
      ...(build.palettes ? { palettes: build.palettes } : {}),
    }
  }
  const { dna, build, def } = generateProp(request.propId, request.seed)
  const grid = request.grid ?? def.grid
  return {
    id: request.id,
    kind: "prop",
    assetId: request.propId,
    seed: request.seed,
    stage: null,
    grid,
    voxelSize: VOXEL_SIZE,
    dna,
    parts: buildParts(build, grid),
    pivots: build.pivots,
    parents: build.parents,
    colors: build.colors,
    ...(build.palettes ? { palettes: build.palettes } : {}),
  }
}
