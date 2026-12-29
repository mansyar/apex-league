import { describe, expect, test } from "bun:test"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import * as THREE from "three"
import { buildArena } from "../arena"
import { AtmosphereController } from "../atmosphere/controller"
import type { SceneHandle } from "../scene"
import { createSwap } from "../swap"
import { computeCrowdPlacements } from "./crowd"
import { ARENA_GRADE, createArenaGrade } from "./grade"
import {
  ARENA_BOWL,
  ARENA_CROWD_CAPSULE,
  ARENA_GEOMETRY_BUDGET,
  ARENA_SEATING_BANDS,
  arenaCrowdCapacity,
} from "./params"
import {
  ARENA_PULSE_CAP,
  ARENA_PULSE_KO_STRENGTH,
  bigHitPulseStrength,
} from "./pulse"

type Glow = { material: THREE.MeshLambertMaterial; base: number }
type UniformValue = { value: number }

function crowdOf(handle: ReturnType<typeof buildArena>): THREE.InstancedMesh {
  const mesh = handle.group.children.find(
    (child) =>
      child instanceof THREE.InstancedMesh &&
      child.userData.arenaRole === "crowd",
  )
  if (!(mesh instanceof THREE.InstancedMesh)) {
    throw new Error("crowd missing")
  }
  return mesh
}

function crowdUniforms(mesh: THREE.InstancedMesh): {
  uArenaTime: UniformValue
  uArenaPulse: UniformValue
} {
  return (mesh.material as THREE.MeshLambertMaterial).userData
    .arenaCrowdUniforms as {
    uArenaTime: UniformValue
    uArenaPulse: UniformValue
  }
}

function hazeUniforms(handle: ReturnType<typeof buildArena>): UniformValue[] {
  const out: UniformValue[] = []
  for (const child of handle.group.children) {
    if (!(child instanceof THREE.Mesh || child instanceof THREE.Points))
      continue
    if (child.userData.arenaRole !== "haze") continue
    const list = Array.isArray(child.material)
      ? child.material
      : [child.material]
    for (const material of list) {
      const uniforms = material.userData.arenaHazeUniforms as
        | { uTime: UniformValue; uBlend: UniformValue }
        | undefined
      if (uniforms) out.push(uniforms.uTime, uniforms.uBlend)
    }
  }
  return out
}

function glowOf(handle: ReturnType<typeof buildArena>): Glow {
  for (const child of handle.group.children) {
    if (!(child instanceof THREE.Mesh)) continue
    const material = child.material
    if (!(material instanceof THREE.MeshLambertMaterial)) continue
    const base = material.userData.arenaGlow
    if (typeof base === "number") return { material, base }
  }
  throw new Error("glow material missing")
}

function frameStep(
  controller: AtmosphereController,
  handle: ReturnType<typeof buildArena>,
  dt: number,
  reduced: boolean,
): number {
  const time = controller.update(dt, reduced)
  handle.update(time, reduced)
  return time
}

describe("arena ownership and disposal (FR-11, NFR-5)", () => {
  test("disposes every geometry/material once, frees shadows, and detaches all children", () => {
    const scene = new THREE.Scene()
    const handle = buildArena(scene)
    const geometries = new Map<THREE.BufferGeometry, number>()
    const materials = new Map<THREE.Material, number>()
    const lights: THREE.Light[] = []
    const children = [...handle.group.children]
    for (const child of children) {
      if (child instanceof THREE.Light) lights.push(child)
      if (!(child instanceof THREE.Mesh || child instanceof THREE.Points))
        continue
      const geometry = child.geometry
      geometries.set(geometry, 0)
      const list = Array.isArray(child.material)
        ? child.material
        : [child.material]
      for (const material of list) materials.set(material, 0)
    }
    expect(geometries.size).toBeGreaterThan(0)
    expect(materials.size).toBeGreaterThan(0)
    expect(lights).toHaveLength(4)
    for (const geometry of geometries.keys()) {
      geometry.addEventListener("dispose", () => {
        geometries.set(geometry, (geometries.get(geometry) ?? 0) + 1)
      })
    }
    for (const material of materials.keys()) {
      material.addEventListener("dispose", () => {
        materials.set(material, (materials.get(material) ?? 0) + 1)
      })
    }
    const shadow = lights.find(
      (light): light is THREE.DirectionalLight =>
        light instanceof THREE.DirectionalLight && light.castShadow,
    )?.shadow
    expect(shadow).toBeDefined()
    let shadowDisposes = 0
    const fakeMap = {
      dispose: () => {
        shadowDisposes++
      },
    } as unknown as THREE.WebGLRenderTarget
    if (shadow) shadow.map = fakeMap

    handle.setBlend(1)
    handle.update(0.2)
    handle.pulse(1)
    handle.dispose()
    for (const count of geometries.values()) expect(count).toBe(1)
    for (const count of materials.values()) expect(count).toBe(1)
    expect(shadowDisposes).toBe(1)
    expect(handle.group.children).toHaveLength(0)
    for (const child of children) expect(child.parent).toBeNull()
    expect(scene.children).toHaveLength(0)
    expect(handle.pulseEnergy()).toBe(0)

    // Repeated disposal and late calls touch no resource a second time.
    handle.setBlend(1)
    handle.update(2)
    handle.pulse(1)
    handle.dispose()
    for (const count of geometries.values()) expect(count).toBe(1)
    for (const count of materials.values()) expect(count).toBe(1)
    expect(shadowDisposes).toBe(1)
    expect(scene.children).toHaveLength(0)
  })

  test("repeated create/dispose cycles leave no paths, children, or shared resources", () => {
    const scene = new THREE.Scene()
    scene.fog = new THREE.Fog(0x000000, 1, 2)
    const geometries = new Set<THREE.BufferGeometry>()
    const materials = new Set<THREE.Material>()
    for (let i = 0; i < 4; i++) {
      const handle = buildArena(scene)
      expect(scene.children).toEqual([handle.group])
      handle.setBlend(1)
      handle.update(i)
      for (const child of handle.group.children) {
        if (!(child instanceof THREE.Mesh || child instanceof THREE.Points))
          continue
        expect(geometries.has(child.geometry)).toBe(false)
        geometries.add(child.geometry)
        const list = Array.isArray(child.material)
          ? child.material
          : [child.material]
        for (const material of list) {
          expect(materials.has(material)).toBe(false)
          materials.add(material)
        }
      }
      handle.dispose()
      expect(scene.children).toHaveLength(0)
    }
    // A fresh set never aliases GPU resources from disposed sets.
    const last = buildArena(scene)
    for (const child of last.group.children) {
      if (!(child instanceof THREE.Mesh || child instanceof THREE.Points))
        continue
      expect(geometries.has(child.geometry)).toBe(false)
    }
    last.dispose()
  })

  test("interrupted/repeated swaps settle promises, finish states, and leave no rAFs", async () => {
    const previousRaf = globalThis.requestAnimationFrame
    const previousCancel = globalThis.cancelAnimationFrame
    const queue = new Map<number, (t: number) => void>()
    let nextId = 1
    globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => {
      const id = nextId++
      queue.set(id, (t) => cb(t))
      return id
    }) as typeof globalThis.requestAnimationFrame
    globalThis.cancelAnimationFrame = ((id: number) => {
      queue.delete(id)
    }) as typeof globalThis.cancelAnimationFrame
    const originalNow = performance.now
    performance.now = () => 0
    try {
      const scene = new THREE.Scene()
      const arena = buildArena(scene)
      let ranchBlend = 1
      let mode: "ranch" | "arena" = "ranch"
      const sceneHandle = {
        setRanchBlend(k: number) {
          ranchBlend = k
        },
        setCameraMode(next: "ranch" | "arena") {
          mode = next
        },
      } as unknown as SceneHandle
      const swap = createSwap(sceneHandle, arena)

      const enter1 = swap.enterArena()
      expect(swap.isArena()).toBe(true)
      // Frame 1: arena camera mode/composer activate before the 700 ms dissolve.
      expect(mode as string).toBe("arena")
      expect(queue.size).toBe(1)
      const exit1 = swap.exitArena()
      expect(swap.isArena()).toBe(false)
      await enter1
      expect(queue.size).toBe(1)
      const enter2 = swap.enterArena()
      expect(mode as string).toBe("arena")
      await exit1
      expect(queue.size).toBe(1)
      expect(() => swap.enterArena()).not.toThrow()
      expect(queue.size).toBe(1)
      const [frame] = [...queue.values()]
      queue.clear()
      performance.now = () => 700
      frame?.(700)
      await enter2
      expect(swap.isArena()).toBe(true)
      expect(ranchBlend).toBe(0)
      expect(arena.group.visible).toBe(true)
      expect(mode as string).toBe("arena")
      expect(queue.size).toBe(0)

      // Reduced motion: instant cut, no frame scheduled.
      swap.setMotionReduced(true)
      await swap.exitArena()
      expect(ranchBlend).toBe(1)
      expect(arena.group.visible).toBe(false)
      expect(mode as string).toBe("ranch")
      expect(queue.size).toBe(0)
      await swap.enterArena()
      expect(mode as string).toBe("arena")
      expect(arena.group.visible).toBe(true)
      expect(queue.size).toBe(0)
      arena.dispose()
    } finally {
      globalThis.requestAnimationFrame = previousRaf
      globalThis.cancelAnimationFrame = previousCancel
      performance.now = originalNow
    }
  })

  test("arena modules add no listeners, timers, or animation loops", () => {
    const dir = import.meta.dir
    const sources = [
      readFileSync(join(dir, "../arena.ts"), "utf8"),
      ...readdirSync(dir)
        .filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts"))
        .map((name) => readFileSync(join(dir, name), "utf8")),
    ]
    for (const source of sources) {
      expect(source).not.toMatch(/\b(add|remove)EventListener\s*\(/)
      expect(source).not.toMatch(
        /\b(setTimeout|setInterval|requestAnimationFrame)\s*\(/,
      )
      expect(source).not.toMatch(/\bAudio\s*\(|\bAudioContext\b/)
    }
  })
})

describe("arena motion, clock, and overlap edge cases (FR-10, AC-10)", () => {
  test("reduced-motion toggle mid-pulse freezes time and clears pulse without stuck glow", () => {
    const scene = new THREE.Scene()
    const handle = buildArena(scene)
    const controller = new AtmosphereController()
    const crowd = crowdOf(handle)
    const cUniforms = crowdUniforms(crowd)
    const hUniforms = hazeUniforms(handle)
    const glow = glowOf(handle)
    handle.setBlend(1)

    frameStep(controller, handle, 0.2, false)
    handle.pulse(ARENA_PULSE_KO_STRENGTH)
    const active = handle.pulseEnergy()
    expect(active).toBeGreaterThan(0)
    expect(cUniforms.uArenaPulse.value).toBeCloseTo(active, 10)
    expect(glow.material.emissiveIntensity).toBeGreaterThan(glow.base)
    const hazeTime = hUniforms[0]
    const hazeBlend = hUniforms[1]
    expect(hazeTime?.value).toBeCloseTo(0.2, 10)

    // Flip reduced on: clock frozen, pulse/flaring zero, static visuals stay.
    frameStep(controller, handle, 5, true)
    expect(cUniforms.uArenaTime.value).toBeCloseTo(0.2, 10)
    expect(hazeTime?.value).toBeCloseTo(0.2, 10)
    expect(hazeBlend?.value).toBe(1)
    expect(handle.pulseEnergy()).toBe(0)
    expect(cUniforms.uArenaPulse.value).toBe(0)
    expect(glow.material.emissiveIntensity).toBeCloseTo(glow.base, 10)
    handle.pulse(1)
    expect(handle.pulseEnergy()).toBe(0)
    expect(glow.material.emissiveIntensity).toBeCloseTo(glow.base, 10)

    // Flip back full: resumes from the frozen phase with no residual pulse.
    frameStep(controller, handle, 0.1, false)
    expect(cUniforms.uArenaTime.value).toBeCloseTo(0.3, 10)
    expect(hazeTime?.value).toBeCloseTo(0.3, 10)
    expect(handle.pulseEnergy()).toBe(0)
    expect(glow.material.emissiveIntensity).toBeCloseTo(glow.base, 10)
    handle.dispose()
  })

  test("hidden-tab resume dt=0 holds pulse/time and the next frame steps only its delta", () => {
    const scene = new THREE.Scene()
    const handle = buildArena(scene)
    handle.setBlend(1)
    const controller = new AtmosphereController()
    const crowd = crowdOf(handle)
    const uniforms = crowdUniforms(crowd)
    frameStep(controller, handle, 0.2, false)
    handle.pulse(0.8)
    const held = handle.pulseEnergy()
    expect(held).toBeGreaterThan(0)

    // Resume frame carries dt = 0: no snap, no pulse decay.
    const resumeTime = frameStep(controller, handle, 0, false)
    expect(resumeTime).toBeCloseTo(0.2, 12)
    expect(handle.pulseEnergy()).toBeCloseTo(held, 12)
    expect(uniforms.uArenaTime.value).toBeCloseTo(0.2, 12)

    // Negative/non-finite deltas are no-ops; next real frame decays linearly.
    expect(frameStep(controller, handle, -1, false)).toBeCloseTo(0.2, 12)
    expect(frameStep(controller, handle, Number.NaN, false)).toBeCloseTo(
      0.2,
      12,
    )
    expect(handle.pulseEnergy()).toBeCloseTo(held, 12)
    frameStep(controller, handle, 0.1, false)
    expect(uniforms.uArenaTime.value).toBeCloseTo(0.3, 12)
    expect(handle.pulseEnergy()).toBeLessThan(held)
    expect(handle.pulseEnergy()).toBeGreaterThanOrEqual(0)
    handle.dispose()
  })

  test("dt clamp bounds a long frame gap and zero/negative step freezes a pulse", () => {
    const scene = new THREE.Scene()
    const handle = buildArena(scene)
    handle.setBlend(1)
    handle.pulse(1)
    handle.update(0)
    handle.pulse(1)
    expect(handle.pulseEnergy()).toBe(ARENA_PULSE_CAP)
    // Frame loop clamps a hidden-tab gap to 0.1s. 0.1/0.9 of energy decays.
    handle.update(0.1)
    expect(handle.pulseEnergy()).toBeCloseTo(ARENA_PULSE_CAP * (8 / 9), 10)
    const atZero = handle.pulseEnergy()
    handle.update(0.2)
    expect(handle.pulseEnergy()).toBeLessThan(atZero)
    expect(handle.pulseEnergy()).toBeGreaterThanOrEqual(0)
    handle.update(2)
    expect(handle.pulseEnergy()).toBe(0)
    handle.dispose()
  })

  test("rapid overlapping big-hit/KO pulses cap, settle, and stay bounded", () => {
    const scene = new THREE.Scene()
    const handle = buildArena(scene)
    const glow = glowOf(handle)
    const uniforms = crowdUniforms(crowdOf(handle))
    handle.setBlend(1)
    handle.update(0)
    const strengths = [
      bigHitPulseStrength(0.05),
      ARENA_PULSE_KO_STRENGTH,
      bigHitPulseStrength(0.2),
      ARENA_PULSE_KO_STRENGTH,
    ]
    for (let round = 0; round < 6; round++) {
      for (const strength of strengths) {
        handle.pulse(strength)
        expect(handle.pulseEnergy()).toBeGreaterThanOrEqual(0)
        expect(handle.pulseEnergy()).toBeLessThanOrEqual(ARENA_PULSE_CAP)
        expect(glow.material.emissiveIntensity).toBeLessThanOrEqual(
          glow.base * (1 + 0.42),
        )
      }
      handle.update((round + 1) * 0.05)
    }
    expect(uniforms.uArenaPulse.value).toBeLessThanOrEqual(ARENA_PULSE_CAP)
    handle.update(20)
    expect(handle.pulseEnergy()).toBe(0)
    expect(uniforms.uArenaPulse.value).toBe(0)
    expect(glow.material.emissiveIntensity).toBeCloseTo(glow.base, 10)
    handle.dispose()
  })
})

describe("arena structural budgets, allocations, and manifests (FR-12, NFR-1)", () => {
  test("crowd instances match capacity and stay inside seating/fascia clearance", () => {
    const scene = new THREE.Scene()
    const handle = buildArena(scene)
    const crowd = crowdOf(handle)
    const placements = computeCrowdPlacements()
    const capacity = arenaCrowdCapacity()
    expect(capacity).toBeLessThanOrEqual(
      ARENA_GEOMETRY_BUDGET.maxInstancedCrowd,
    )
    expect(crowd.count).toBe(capacity)
    expect(placements).toHaveLength(capacity)
    const matrix = new THREE.Matrix4()
    const position = new THREE.Vector3()
    for (let i = 0; i < capacity; i++) {
      const p = placements[i]
      if (!p) throw new Error("placement missing")
      crowd.getMatrixAt(i, matrix)
      position.setFromMatrixPosition(matrix)
      expect(position.x).toBeCloseTo(p.x, 4)
      expect(position.y).toBeCloseTo(p.y, 4)
      expect(position.z).toBeCloseTo(p.z, 4)
      const band = ARENA_SEATING_BANDS[p.band]
      if (!band) throw new Error("band missing")
      const radius = Math.hypot(p.x, p.z)
      const capsuleRadius =
        ARENA_CROWD_CAPSULE.radius * Math.max(p.scaleX, p.scaleZ)
      expect(radius - capsuleRadius).toBeGreaterThanOrEqual(band.innerRadius)
      expect(radius + capsuleRadius).toBeLessThanOrEqual(band.outerRadius)
      const top = p.y + ARENA_CROWD_CAPSULE.halfHeight * p.scaleY
      expect(top).toBeLessThan(ARENA_BOWL.fasciaTopY)
      expect(p.y).toBeGreaterThanOrEqual(band.topY)
    }
    handle.dispose()
  })

  test("seating bands, bowl envelope, and merged/instanced drawable budget agree", () => {
    const bands = ARENA_SEATING_BANDS
    expect(bands.length).toBe(ARENA_GEOMETRY_BUDGET.crowdTierCount)
    for (let i = 0; i < bands.length; i++) {
      const band = bands[i]
      if (!band) throw new Error("band missing")
      expect(band.crowdRadius).toBeGreaterThan(band.innerRadius)
      expect(band.crowdRadius).toBeLessThan(band.outerRadius)
      if (i > 0) {
        const prev = bands[i - 1]
        if (!prev) throw new Error("prev band missing")
        expect(band.innerRadius).toBeCloseTo(prev.outerRadius, 10)
        expect(band.topY).toBeGreaterThan(prev.topY)
      }
    }
    expect(bands[0]?.innerRadius).toBeGreaterThan(ARENA_BOWL.apronRadius)
    expect(bands[bands.length - 1]?.outerRadius).toBeLessThanOrEqual(
      ARENA_BOWL.fasciaRadius,
    )
    expect(ARENA_GEOMETRY_BUDGET.floorRadius).toBeLessThanOrEqual(
      bands[0]?.innerRadius ?? 0,
    )
    expect(ARENA_BOWL.shellDrumRadius).toBeLessThan(ARENA_BOWL.backdropRadius)

    const scene = new THREE.Scene()
    const handle = buildArena(scene)
    const meshes = handle.group.children.filter(
      (child): child is THREE.Mesh => child instanceof THREE.Mesh,
    )
    const points = handle.group.children.filter(
      (child): child is THREE.Points => child instanceof THREE.Points,
    )
    const instanced = meshes.filter(
      (mesh) => mesh instanceof THREE.InstancedMesh,
    )
    const renderables = meshes.length + points.length
    expect(renderables).toBeLessThanOrEqual(ARENA_GEOMETRY_BUDGET.maxDrawCalls)
    expect(instanced.length).toBeLessThanOrEqual(
      ARENA_GEOMETRY_BUDGET.maxInstancedDraws,
    )
    const roleCount = (role: string): number =>
      meshes.filter((mesh) => mesh.userData.arenaRole === role).length
    expect(roleCount("crowd")).toBe(1)
    expect(roleCount("floor")).toBe(1)
    expect(roleCount("structure")).toBe(9)
    expect(roleCount("backdrop")).toBe(1)
    expect(roleCount("fixture")).toBe(4)
    expect(roleCount("paint")).toBe(6)
    expect(handle.group.children.some((c) => c instanceof THREE.Group)).toBe(
      false,
    )
    handle.dispose()
  })

  test("per-frame update/pulse/grade reuses every object and shader uniform", () => {
    const scene = new THREE.Scene()
    const handle = buildArena(scene)
    const grade = createArenaGrade()
    const children = [...handle.group.children]
    const glow = glowOf(handle)
    const uniforms = crowdUniforms(crowdOf(handle))
    const uTime = uniforms.uArenaTime
    const uPulse = uniforms.uArenaPulse
    const gradeUniforms = grade.uniforms
    const gradeRefs = {
      pass: grade.pass,
      tDiffuse: gradeUniforms.tDiffuse,
      uBlend: gradeUniforms.uBlend,
      uTime: gradeUniforms.uTime,
      uPulse: gradeUniforms.uPulse,
      shadow: gradeUniforms.uShadowTint,
      highlight: gradeUniforms.uHighlightTint,
    }
    const geometryRefs = children
      .filter((c): c is THREE.Mesh => c instanceof THREE.Mesh)
      .map((mesh) => [mesh.geometry, mesh.material] as const)
    handle.setBlend(1)
    grade.setBlend(1)
    for (let i = 0; i < 180; i++) {
      const t = i / 60
      handle.update(t)
      if (i % 24 === 0) handle.pulse(0.6)
      grade.update(t, false, handle.pulseEnergy())
      if (i % 30 === 0) handle.setBlend(i % 60 === 0 ? 1 : 0.5)
    }
    expect(handle.group.children).toEqual(children)
    expect(uniforms.uArenaTime).toBe(uTime)
    expect(uniforms.uArenaPulse).toBe(uPulse)
    expect(glowOf(handle).material).toBe(glow.material)
    expect(grade.pass).toBe(gradeRefs.pass)
    expect(grade.uniforms.tDiffuse).toBe(gradeRefs.tDiffuse)
    expect(grade.uniforms.uBlend).toBe(gradeRefs.uBlend)
    expect(grade.uniforms.uTime).toBe(gradeRefs.uTime)
    expect(grade.uniforms.uPulse).toBe(gradeRefs.uPulse)
    expect(grade.uniforms.uShadowTint).toBe(gradeRefs.shadow)
    expect(grade.uniforms.uHighlightTint).toBe(gradeRefs.highlight)
    children
      .filter((c): c is THREE.Mesh => c instanceof THREE.Mesh)
      .forEach((mesh, i) => {
        const ref = geometryRefs[i]
        expect(ref).toBeDefined()
        if (!ref) return
        expect(mesh.geometry).toBe(ref[0])
        expect(mesh.material).toBe(ref[1])
      })
    expect(ARENA_GRADE.grainFramesPerSecond).toBeGreaterThan(0)
    grade.dispose()
    handle.dispose()
  })

  test("package manifests pin the same dependencies and arena modules load no assets", () => {
    const src = import.meta.dir
    const root = JSON.parse(
      readFileSync(join(src, "../../../../package.json"), "utf8"),
    ) as {
      dependencies?: Record<string, string>
      devDependencies?: Record<string, string>
    }
    const client = JSON.parse(
      readFileSync(join(src, "../../package.json"), "utf8"),
    ) as {
      dependencies: Record<string, string>
      devDependencies: Record<string, string>
    }
    const voxel = JSON.parse(
      readFileSync(
        join(src, "../../../../packages/voxel/package.json"),
        "utf8",
      ),
    ) as {
      dependencies?: Record<string, string>
      devDependencies?: Record<string, string>
    }
    const sim = JSON.parse(
      readFileSync(join(src, "../../../../packages/sim/package.json"), "utf8"),
    ) as {
      dependencies?: Record<string, string>
      devDependencies?: Record<string, string>
    }
    expect(root.dependencies).toBeUndefined()
    expect(Object.keys(root.devDependencies ?? {}).sort()).toEqual([
      "@biomejs/biome",
      "@types/bun",
      "playwright",
      "typescript",
      "wrangler",
    ])
    expect(Object.keys(client.dependencies).sort()).toEqual([
      "@apex/sim",
      "@apex/voxel",
      "three",
    ])
    expect(Object.keys(client.devDependencies).sort()).toEqual([
      "@types/three",
      "vite",
    ])
    expect(voxel.dependencies).toBeUndefined()
    expect(Object.keys(voxel.devDependencies ?? {}).sort()).toEqual([
      "playwright",
    ])
    expect(sim.dependencies).toBeUndefined()
    expect(sim.devDependencies).toBeUndefined()
    expect(Object.keys(client.dependencies)).not.toContain("three/addons")
    expect(client.dependencies.three).toBe("^0.186.1")

    const files = [
      join(src, "../arena.ts"),
      ...readdirSync(src)
        .filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts"))
        .map((name) => join(src, name)),
    ]
    for (const file of files) {
      const source = readFileSync(file, "utf8")
      expect(source).not.toMatch(
        /\.(png|jpe?g|webp|gif|svg|glb|gltf|hdr|exr|ktx2?|mp3|wav|ogg)\b/i,
      )
      expect(source).not.toMatch(
        /\b(TextureLoader|CubeTextureLoader|GLTFLoader|FileLoader|ImageLoader|fetch)\s*\(/,
      )
    }
  })
})
