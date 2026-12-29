/**
 * The bounded accent set's cap (FR-8, AC-8): impact bursts are capped at
 * BURST_MAX live instances, the oldest is recycled first (FIFO, the same
 * policy as the floor marks), and the choice is deterministic — spawn order
 * decides, never a roll. Reduced motion still spawns nothing.
 */

import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import * as THREE from "three"
import { EARTH_DUST_TINT } from "../move-fx/moves/fallback"
import { BURST_MAX, type BurstLayer, createBurstLayer } from "./bursts"
import { SHOT_TARGET_Y } from "./fx-data"
import { FX_ELEMENT_MODES } from "./glsl/element-modes"
import { EffectLoop } from "./loop"

function layerFor(
  pref: () => "full" | "reduced" = () => "full",
  frozen: () => boolean = () => false,
): {
  arena: THREE.Group
  layer: BurstLayer
  loop: EffectLoop
  frame: (ms: number) => void
} {
  const arena = new THREE.Group()
  let t = 0
  let pending: ((time: number) => void) | null = null
  const loop = new EffectLoop(
    frozen,
    () => t,
    (cb) => {
      pending = cb
      return 1
    },
    () => {
      pending = null
    },
  )
  const layer = createBurstLayer({
    arenaGroup: arena,
    loop,
    pref,
    killMesh: (mesh) => {
      arena.remove(mesh)
    },
  })
  return {
    arena,
    layer,
    loop,
    frame(ms: number) {
      t += ms
      pending?.(t)
    },
  }
}

const QUIET = { flash: false, puffs: 2, life: 100 }

function ringMaterials(arena: THREE.Group): THREE.ShaderMaterial[] {
  const out: THREE.ShaderMaterial[] = []
  arena.traverse((obj) => {
    if (
      obj instanceof THREE.Mesh &&
      obj.material instanceof THREE.ShaderMaterial
    ) {
      out.push(obj.material)
    }
  })
  return out
}

describe("burst cap", () => {
  test("the cap is stated and positive", () => {
    expect(BURST_MAX).toBe(8)
  })

  test("spawns past the cap recycle the oldest first", () => {
    const { arena, layer } = layerFor()
    for (let i = 0; i < BURST_MAX + 3; i++) {
      layer.spawn(new THREE.Vector3(i, 0, 0), undefined, QUIET)
    }
    expect(layer.live()).toBe(BURST_MAX)
    // Each live burst owns exactly its two fragments: nothing leaked, and
    // the three evicted bursts took their meshes with them.
    expect(arena.children.length).toBe(BURST_MAX * QUIET.puffs)
  })

  test("a single spawn still works and expires on its own", () => {
    const { arena, layer, frame } = layerFor()
    layer.spawn(new THREE.Vector3(), "fire", QUIET)
    expect(layer.live()).toBe(1)
    expect(arena.children.length).toBe(QUIET.puffs)
    frame(200)
    expect(layer.live()).toBe(0)
    expect(arena.children.length).toBe(0)
  })

  test("disposeAll frees every live burst", () => {
    const { arena, layer } = layerFor()
    for (let i = 0; i < 4; i++) {
      layer.spawn(new THREE.Vector3(), undefined, QUIET)
    }
    expect(layer.live()).toBe(4)
    layer.disposeAll()
    expect(layer.live()).toBe(0)
    expect(arena.children.length).toBe(0)
  })

  test("reduced motion spawns nothing", () => {
    const { arena, layer } = layerFor(() => "reduced")
    layer.spawn(new THREE.Vector3(), undefined, QUIET)
    expect(layer.live()).toBe(0)
    expect(arena.children.length).toBe(0)
  })
})

describe("shader impact rings (FR-3, FR-6, FR-7, FR-9)", () => {
  test("ring style renders a procedural GLSL ring material per element mode", () => {
    for (const element of [
      "fire",
      "water",
      "plant",
      "electric",
      "earth",
      "wind",
    ]) {
      const { arena, layer } = layerFor()
      layer.spawn(new THREE.Vector3(), element, {
        flash: false,
        puffs: 1,
        ring: true,
        life: 300,
      })
      const materials = ringMaterials(arena)
      expect(materials.length).toBe(1)
      const mat = materials[0]
      if (!mat) throw new Error("missing ring material")
      expect(mat.fragmentShader).toContain("fxRingMask")
      expect(mat.fragmentShader).toContain(
        FX_ELEMENT_MODES[element as keyof typeof FX_ELEMENT_MODES].pattern,
      )
      expect(mat.uniforms.uRing?.value).toBe(1)
      expect(mat.uniforms.uMode?.value).toBe(
        FX_ELEMENT_MODES[element as keyof typeof FX_ELEMENT_MODES].index,
      )
      expect(mat.blending).toBe(THREE.AdditiveBlending)
      layer.disposeAll()
    }
  })

  test("unknown elements use the neutral fallback and honor tint overrides", () => {
    const { arena, layer } = layerFor()
    layer.spawn(new THREE.Vector3(), "shadow", {
      flash: false,
      puffs: 1,
      ring: true,
    })
    let mat = ringMaterials(arena)[0]
    if (!mat) throw new Error("missing neutral ring material")
    expect(mat.uniforms.uMode?.value).toBe(FX_ELEMENT_MODES.neutral.index)
    expect(mat.fragmentShader).toContain(FX_ELEMENT_MODES.neutral.pattern)
    layer.disposeAll()

    layer.spawn(new THREE.Vector3(), "earth", {
      flash: false,
      puffs: 1,
      ring: true,
      tint: EARTH_DUST_TINT,
    })
    mat = ringMaterials(arena)[0]
    if (!mat) throw new Error("missing tinted ring material")
    const tint = mat.uniforms.uTint?.value as THREE.Color
    expect(tint.getHexString()).toBe(
      new THREE.Color(EARTH_DUST_TINT).getHexString(),
    )
    expect(mat.uniforms.uMode?.value).toBe(FX_ELEMENT_MODES.earth.index)
    layer.disposeAll()
  })

  test("ring honors grounded placement, life, and progress fade", () => {
    const { arena, layer, frame } = layerFor()
    const at = new THREE.Vector3(1, 2, 3)
    layer.spawn(at, "fire", {
      flash: false,
      puffs: 0,
      ring: true,
      grounded: true,
      life: 200,
    })
    let ring = arena.children[0] as THREE.Mesh
    expect(ring.position.y).toBeCloseTo(2, 6)
    expect(ring.rotation.x).toBeCloseTo(-Math.PI / 2, 6)
    layer.disposeAll()

    layer.spawn(at, "fire", { flash: false, puffs: 0, ring: true, life: 200 })
    ring = arena.children[0] as THREE.Mesh
    expect(ring.position.y).toBeCloseTo(2 + SHOT_TARGET_Y, 6)
    const mat = ring.material as THREE.ShaderMaterial
    expect(mat.uniforms.uProgress?.value).toBe(0)
    frame(100)
    expect(mat.uniforms.uProgress?.value).toBeCloseTo(0.5, 6)
    expect(mat.uniforms.uTime?.value).toBeCloseTo(0.1, 6)
    frame(150)
    expect(layer.live()).toBe(0)
    expect(arena.children.length).toBe(0)
  })

  test("ring shader time freezes under hit-stop, pause, and reduced motion", () => {
    let frozen = false
    let reduced = false
    const { arena, layer, loop, frame } = layerFor(
      () => (reduced ? "reduced" : "full"),
      () => frozen,
    )
    layer.spawn(new THREE.Vector3(), "water", {
      flash: false,
      puffs: 0,
      ring: true,
      life: 1000,
    })
    const mat = ringMaterials(arena)[0]
    if (!mat) throw new Error("missing ring material")
    expect(mat.uniforms.uTime?.value).toBe(0)
    frame(100)
    expect(mat.uniforms.uTime?.value).toBeCloseTo(0.1, 6)

    frozen = true
    frame(100)
    expect(mat.uniforms.uTime?.value).toBeCloseTo(0.1, 6)
    frozen = false
    frame(100)
    expect(mat.uniforms.uTime?.value).toBeCloseTo(0.2, 6)

    loop.pause()
    frame(500)
    expect(mat.uniforms.uTime?.value).toBeCloseTo(0.2, 6)
    loop.resume()
    frame(100)
    expect(mat.uniforms.uTime?.value).toBeCloseTo(0.3, 6)

    reduced = true
    frame(100)
    expect(mat.uniforms.uTime?.value).toBeCloseTo(0.3, 6)
    reduced = false
    frame(100)
    expect(mat.uniforms.uTime?.value).toBeCloseTo(0.4, 6)
  })

  test("ring cap eviction frees slots and disposeAll disposes cached variants", () => {
    const { arena, layer } = layerFor()
    const materials: THREE.ShaderMaterial[] = []
    let disposed = 0
    for (let i = 0; i < BURST_MAX + 3; i++) {
      layer.spawn(new THREE.Vector3(i, 0, 0), "fire", {
        flash: false,
        puffs: 0,
        ring: true,
        life: 1000,
      })
      const mat = ringMaterials(arena).find((m) => !materials.includes(m))
      if (mat) {
        materials.push(mat)
        mat.addEventListener("dispose", () => {
          disposed += 1
        })
      }
    }
    expect(layer.live()).toBe(BURST_MAX)
    expect(arena.children.length).toBe(BURST_MAX)
    // Evicted ring meshes release refs without disposing cached variants.
    expect(disposed).toBe(0)
    const live = ringMaterials(arena)
    expect(live.length).toBe(BURST_MAX)
    const seeds = new Set(live.map((m) => m.uniforms.uSeed?.value))
    expect(seeds.size).toBe(BURST_MAX)
    layer.disposeAll()
    expect(disposed).toBe(materials.length)
  })

  test("long-lived ring keeps its material and progress when shorter rings wrap", () => {
    const { arena, layer, frame } = layerFor()
    layer.spawn(new THREE.Vector3(), "fire", {
      flash: false,
      puffs: 0,
      ring: true,
      life: 5000,
    })
    const longMat = ringMaterials(arena)[0]
    if (!longMat) throw new Error("missing long-lived ring material")
    for (let i = 0; i < 7; i++) {
      layer.spawn(new THREE.Vector3(), "fire", {
        flash: false,
        puffs: 0,
        ring: true,
        life: 100,
      })
    }
    frame(100)
    expect(layer.live()).toBe(1)
    layer.spawn(new THREE.Vector3(), "fire", {
      flash: false,
      puffs: 0,
      ring: true,
      life: 500,
    })
    const rings = ringMaterials(arena)
    expect(rings.length).toBe(2)
    const shortMat = rings.find((m) => m !== longMat)
    if (!shortMat) throw new Error("missing eighth ring material")
    expect(shortMat).not.toBe(longMat)
    frame(100)
    expect(longMat.uniforms.uProgress?.value).toBeCloseTo(0.04, 6)
    expect(shortMat.uniforms.uProgress?.value).toBeCloseTo(0.2, 6)
    layer.disposeAll()
  })

  test("disposeAll frees ring meshes and disposes cached materials once", () => {
    const { arena, layer } = layerFor()
    layer.spawn(new THREE.Vector3(), "electric", {
      flash: false,
      puffs: 0,
      ring: true,
    })
    layer.spawn(new THREE.Vector3(), "electric", {
      flash: false,
      puffs: 0,
      ring: true,
    })
    const mats = ringMaterials(arena)
    expect(mats.length).toBe(2)
    let disposed = 0
    for (const m of mats) {
      m.addEventListener("dispose", () => {
        disposed += 1
      })
    }
    layer.disposeAll()
    expect(arena.children.length).toBe(0)
    expect(disposed).toBe(2)
    layer.disposeAll()
    expect(disposed).toBe(2)
  })
})

describe("deterministic burst scatter (FR-1, AC-1)", () => {
  interface ParticleSnapshot {
    pos: number[]
    rot: number[]
    scale: number[]
  }

  function snapshotParticles(arena: THREE.Group): ParticleSnapshot[] {
    return arena.children.map((child) => ({
      pos: child.position.toArray(),
      rot: [child.rotation.x, child.rotation.y, child.rotation.z],
      scale: child.scale.toArray(),
    }))
  }

  function runBurstSequence(
    rig: ReturnType<typeof layerFor>,
  ): ParticleSnapshot[][] {
    const snapshots: ParticleSnapshot[][] = []
    rig.layer.spawn(new THREE.Vector3(-1.2, 0.3, 0.4), "fire", {
      flash: false,
      puffs: 5,
      ring: false,
      sway: 1.4,
      life: 600,
    })
    rig.layer.spawn(new THREE.Vector3(2.1, 0, -0.5), "water", {
      flash: false,
      puffs: 4,
      ring: true,
      sway: 0.9,
      life: 600,
    })
    snapshots.push(snapshotParticles(rig.arena))
    for (let step = 0; step < 3; step++) {
      rig.frame(80)
      snapshots.push(snapshotParticles(rig.arena))
    }
    return snapshots
  }

  test("two fresh layers given identical spawns produce bit-identical trajectories and sway", () => {
    const a = layerFor()
    const b = layerFor()
    const traceA = runBurstSequence(a)
    const traceB = runBurstSequence(b)
    expect(traceA).toEqual(traceB)
    a.layer.disposeAll()
    b.layer.disposeAll()
  })

  test("disposeAll resets the deterministic sequence identically", () => {
    const rig = layerFor()
    const first = runBurstSequence(rig)
    rig.layer.disposeAll()
    const second = runBurstSequence(rig)
    expect(second).toEqual(first)
    rig.layer.disposeAll()
  })

  test("scatter varies with element, ring flag, and quantized position", () => {
    const fire = layerFor()
    const water = layerFor()
    const ring = layerFor()
    const moved = layerFor()
    const base = { flash: false, puffs: 4, sway: 1.2, life: 600 }
    fire.layer.spawn(new THREE.Vector3(0, 0, 0), "fire", {
      ...base,
      ring: false,
    })
    water.layer.spawn(new THREE.Vector3(0, 0, 0), "water", {
      ...base,
      ring: false,
    })
    ring.layer.spawn(new THREE.Vector3(0, 0, 0), "fire", {
      ...base,
      ring: true,
    })
    moved.layer.spawn(new THREE.Vector3(1.5, 0, 0), "fire", {
      ...base,
      ring: false,
    })
    fire.frame(100)
    water.frame(100)
    ring.frame(100)
    moved.frame(100)
    expect(snapshotParticles(water.arena)).not.toEqual(
      snapshotParticles(fire.arena),
    )
    expect(snapshotParticles(ring.arena)).not.toEqual(
      snapshotParticles(fire.arena),
    )
    expect(snapshotParticles(moved.arena)).not.toEqual(
      snapshotParticles(fire.arena),
    )
    fire.layer.disposeAll()
    water.layer.disposeAll()
    ring.layer.disposeAll()
    moved.layer.disposeAll()
  })

  test("bursts.ts contains no Math.random", () => {
    const source = readFileSync(join(import.meta.dir, "bursts.ts"), "utf8")
    expect(source).not.toMatch(/Math\.random/)
  })
})
