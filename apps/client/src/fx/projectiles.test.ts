import { describe, expect, test } from "bun:test"
import * as THREE from "three"
import { PROJECTILE_RADIUS, SHOT_ORIGIN_Y, SHOT_TARGET_Y } from "./fx-data"
import { pulseScale, shotArc } from "./fx-math"
import { FX_ELEMENT_MODES } from "./glsl/element-modes"
import { EffectLoop } from "./loop"
import { createProjectileLayer, type ProjectileLayer } from "./projectiles"

/** Deterministic clock + manual RAF pump so no real timers are involved. */
function makeClock() {
  let t = 0
  let pending: ((time: number) => void) | null = null
  return {
    now: () => t,
    advance(ms: number) {
      t += ms
    },
    schedule(cb: (time: number) => void): number {
      pending = cb
      return 7
    },
    cancel(id: number) {
      if (id === 7) pending = null
    },
    /** Run the pending frame (if any) exactly once. */
    frame() {
      const cb = pending
      pending = null
      cb?.(t)
    },
    hasPending: () => pending !== null,
  }
}

interface LayerOptions {
  pref?: () => "full" | "reduced"
  frozen?: () => boolean
  trailStyle?: "ribbon" | "segments"
  viewPosition?: () => THREE.Vector3
}

/** A layer on a fake clock whose frames advance 100ms per pump. */
function makeLayer(opts: LayerOptions = {}) {
  const clock = makeClock()
  const arenaGroup = new THREE.Group()
  const loop = new EffectLoop(
    opts.frozen ?? (() => false),
    clock.now,
    clock.schedule,
    clock.cancel,
  )
  const layer = createProjectileLayer({
    arenaGroup,
    loop,
    ...(opts.pref !== undefined ? { pref: opts.pref } : {}),
    ...(opts.trailStyle !== undefined ? { trailStyle: opts.trailStyle } : {}),
    ...(opts.viewPosition !== undefined
      ? { viewPosition: opts.viewPosition }
      : {}),
  })
  const fighter = (x: number, z: number) => {
    const group = new THREE.Group()
    group.position.set(x, 0, z)
    return { group }
  }
  return {
    layer,
    fighter,
    clock,
    loop,
    arenaGroup,
    frame: () => {
      clock.advance(100)
      clock.frame()
    },
  }
}

/** Spawn a shot across the lane and return its core mesh. */
function spawnShot(
  layer: ProjectileLayer,
  from: { group: THREE.Group },
  to: { group: THREE.Group },
  element: string,
  opts?: { size?: number; life?: number; spread?: number; moveId?: string },
): THREE.Object3D {
  layer.spawn(from, to, element, opts)
  const mesh = layer.firstMesh()
  if (mesh === null) throw new Error("the shot spawned without a core mesh")
  return mesh
}

function meshesOf(object: THREE.Object3D): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = []
  object.traverse((child) => {
    if (child instanceof THREE.Mesh) meshes.push(child)
  })
  return meshes
}

function coreMaterialOf(mesh: THREE.Object3D): THREE.ShaderMaterial {
  const first = meshesOf(mesh)[0]
  if (first === undefined) throw new Error("the core built no meshes")
  const material = first.material
  if (!(material instanceof THREE.ShaderMaterial)) {
    throw new Error("the core material is not a ShaderMaterial")
  }
  return material
}

function trailMaterialOf(layer: ProjectileLayer): THREE.ShaderMaterial {
  const mesh = layer.firstTrailMesh()
  if (!(mesh instanceof THREE.Mesh)) throw new Error("no trail mesh")
  const material = mesh.material
  if (!(material instanceof THREE.ShaderMaterial)) {
    throw new Error("the trail material is not a ShaderMaterial")
  }
  return material
}

function meshTypes(object: THREE.Object3D): string[] {
  return meshesOf(object).map((mesh) => mesh.geometry.type)
}

describe("projectile interpreter", () => {
  test("golden: wind's streak faces downrange from its first frame", () => {
    const { layer, fighter } = makeLayer()
    const mesh = spawnShot(layer, fighter(0, 0), fighter(4, 0), "wind")
    // The spawn orientation aims the stretched +Z down the lane (here +x)
    // with y held constant, so the very first frame is streak-aligned.
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(mesh.quaternion)
    expect(forward.x).toBeCloseTo(1)
    expect(forward.y).toBeCloseTo(0)
    expect(forward.z).toBeCloseTo(0)
  })

  test("golden: wind's authored spin renders - the streak corkscrews (F1)", () => {
    const { layer, fighter, frame } = makeLayer()
    const mesh = spawnShot(layer, fighter(0, 0), fighter(4, 0), "wind")
    const before = mesh.quaternion.clone()
    frame()
    frame()
    // The interpreter-level gap: the orientation must actually change
    // across ticks, not merely carry a spin value in the look table.
    expect(mesh.quaternion.angleTo(before)).toBeGreaterThan(0)
  })

  test("golden: water's teardrop still never faces downrange (pulse path)", () => {
    const { layer, fighter, frame } = makeLayer()
    const mesh = spawnShot(layer, fighter(0, 0), fighter(4, 0), "water")
    const identity = new THREE.Quaternion()
    expect(mesh.quaternion.angleTo(identity)).toBe(0)
    frame()
    frame()
    expect(mesh.quaternion.angleTo(identity)).toBe(0)
    // The pulse branch is still the one driving water's core each frame.
    expect(mesh.scale.x).toBeCloseTo(pulseScale(200, 0.05))
  })

  test("golden: earth's boulder still tumbles but never faces downrange", () => {
    const { layer, fighter, frame } = makeLayer()
    const mesh = spawnShot(layer, fighter(0, 0), fighter(4, 0), "earth")
    const identity = new THREE.Quaternion()
    // No stretch, so no spawn orientation - the boulder starts axis-aligned.
    expect(mesh.quaternion.angleTo(identity)).toBe(0)
    const before = mesh.quaternion.clone()
    frame()
    frame()
    // Its slow authored spin still accumulates every frame.
    expect(mesh.quaternion.angleTo(before)).toBeGreaterThan(0)
  })
})

describe("Fresnel projectile core materials (FR-1, FR-8)", () => {
  const ELEMENTS = [
    "fire",
    "water",
    "plant",
    "electric",
    "earth",
    "wind",
  ] as const

  test("every element gets its per-element core and trail shader mode", () => {
    for (const element of ELEMENTS) {
      const { layer, fighter, arenaGroup } = makeLayer()
      const mesh = spawnShot(layer, fighter(0, 0), fighter(4, 0), element)
      const core = coreMaterialOf(mesh)
      const trail = trailMaterialOf(layer)
      expect(core.name).toBe(`fx-core-${element}`)
      expect(core.uniforms.uMode?.value).toBe(FX_ELEMENT_MODES[element].index)
      expect(core.fragmentShader).toContain(FX_ELEMENT_MODES[element].pattern)
      expect(core.fragmentShader).toContain("fxFresnel")
      expect(trail.name).toBe(`fx-trail-${element}`)
      expect(trail.uniforms.uMode?.value).toBe(FX_ELEMENT_MODES[element].index)
      expect(trail.fragmentShader).toContain(FX_ELEMENT_MODES[element].pattern)
      expect(trail.fragmentShader).toContain("fxFlowPhase")
      // Earth is non-luminous in both core and trail; the others glow.
      const expected =
        element === "earth" ? THREE.NormalBlending : THREE.AdditiveBlending
      expect(core.blending).toBe(expected)
      expect(trail.blending).toBe(expected)
      layer.disposeAll()
      expect(arenaGroup.children.length).toBe(0)
    }
  })

  test("all element core families share the element's Fresnel material", () => {
    const families: Record<(typeof ELEMENTS)[number], string[]> = {
      fire: ["IcosahedronGeometry", "SphereGeometry"],
      water: ["SphereGeometry"],
      plant: ["OctahedronGeometry", "OctahedronGeometry", "OctahedronGeometry"],
      electric: ["SphereGeometry"],
      earth: ["DodecahedronGeometry", "TetrahedronGeometry"],
      wind: ["OctahedronGeometry"],
    }
    for (const element of ELEMENTS) {
      const { layer, fighter } = makeLayer()
      const mesh = spawnShot(layer, fighter(0, 0), fighter(4, 0), element)
      expect(meshTypes(mesh)).toEqual(families[element])
      const core = coreMaterialOf(mesh)
      for (const child of meshesOf(mesh)) {
        expect(child.material).toBe(core)
      }
      layer.disposeAll()
    }
  })

  test("move overrides select their geometry under the element mode", () => {
    const overrides: ReadonlyArray<[string, string[]]> = [
      ["spark", ["BoxGeometry", "BoxGeometry", "BoxGeometry"]],
      [
        "cinder_shot",
        ["IcosahedronGeometry", "BoxGeometry", "BoxGeometry", "BoxGeometry"],
      ],
      ["blaze_bolt", ["CylinderGeometry", "CylinderGeometry"]],
      ["flare_dart", ["ConeGeometry"]],
      [
        "pyre_lance",
        ["CylinderGeometry", "ConeGeometry", "OctahedronGeometry"],
      ],
    ]
    for (const [moveId, types] of overrides) {
      const { layer, fighter } = makeLayer()
      const mesh = spawnShot(layer, fighter(0, 0), fighter(4, 0), "fire", {
        moveId,
      })
      expect(meshTypes(mesh)).toEqual(types)
      const core = coreMaterialOf(mesh)
      expect(core.name).toBe("fx-core-fire")
      expect(core.uniforms.uMode?.value).toBe(FX_ELEMENT_MODES.fire.index)
      for (const child of meshesOf(mesh)) {
        expect(child.material).toBe(core)
      }
      layer.disposeAll()
    }
  })
})

describe("timing, size, arc and spread contract", () => {
  test("size, spread, arc and life keep their authored timing", () => {
    const { layer, fighter, frame, arenaGroup } = makeLayer()
    const mesh = spawnShot(layer, fighter(0, 0), fighter(4, 0), "fire", {
      size: 2,
      spread: 0.5,
      life: 300,
    })
    const first = meshesOf(mesh)[0]
    if (first === undefined) throw new Error("fire core built no shard")
    first.geometry.computeBoundingSphere()
    const sphere = first.geometry.boundingSphere
    if (sphere === null) throw new Error("fire shard has no bounds")
    expect(sphere.radius).toBeCloseTo(PROJECTILE_RADIUS * 0.8 * 2, 6)
    expect(mesh.position.x).toBeCloseTo(0)
    expect(mesh.position.y).toBeCloseTo(SHOT_ORIGIN_Y)

    const travel = 100 / 300
    frame()
    expect(mesh.position.x).toBeCloseTo(4 * travel, 6)
    // Target chest sits below the mouth line, then the arc lifts.
    expect(mesh.position.y).toBeCloseTo(
      SHOT_ORIGIN_Y -
        (SHOT_ORIGIN_Y - SHOT_TARGET_Y) * travel +
        shotArc(travel, 0.7),
      6,
    )
    expect(mesh.position.z).toBeCloseTo(0.5 * travel, 6)

    frame()
    expect(layer.firstMesh()).not.toBeNull()
    frame()
    expect(layer.firstMesh()).toBeNull()
    expect(arenaGroup.children.length).toBe(0)
  })

  test("segment trail style keeps four trail meshes per shot", () => {
    const { layer, fighter, arenaGroup } = makeLayer({
      trailStyle: "segments",
    })
    spawnShot(layer, fighter(0, 0), fighter(4, 0), "fire")
    // Fire's core is a Group plus four lagging segment meshes.
    expect(arenaGroup.children.length).toBe(5)
    layer.disposeAll()
    expect(arenaGroup.children.length).toBe(0)
  })
})

describe("shader resource lifecycle and cleanup", () => {
  test("shared materials stay cached after the last shot retires until disposeAll", () => {
    const { layer, fighter, frame, arenaGroup } = makeLayer()
    layer.spawn(fighter(0, 0), fighter(4, 0), "fire", { life: 100 })
    layer.spawn(fighter(0, 0), fighter(4, 0), "fire", { life: 400 })
    const firstCore = layer.firstMesh()
    if (firstCore === null) throw new Error("first shot missing")
    const core = coreMaterialOf(firstCore)
    const trail = trailMaterialOf(layer)
    const geometry = meshesOf(firstCore)[0]?.geometry
    if (geometry === undefined) throw new Error("first core has no geometry")
    let coreDisposed = 0
    let trailDisposed = 0
    let geometryDisposed = 0
    core.addEventListener("dispose", () => {
      coreDisposed += 1
    })
    trail.addEventListener("dispose", () => {
      trailDisposed += 1
    })
    geometry.addEventListener("dispose", () => {
      geometryDisposed += 1
    })

    frame()
    // First shot retired; the second still holds the shared materials.
    expect(geometryDisposed).toBe(1)
    expect(coreDisposed).toBe(0)
    expect(trailDisposed).toBe(0)
    expect(arenaGroup.children.length).toBe(2)

    frame()
    frame()
    frame()
    expect(layer.firstMesh()).toBeNull()
    // Cached variants stay resident after refs hit zero until teardown.
    expect(coreDisposed).toBe(0)
    expect(trailDisposed).toBe(0)
    expect(arenaGroup.children.length).toBe(0)
    layer.disposeAll()
    expect(coreDisposed).toBe(1)
    expect(trailDisposed).toBe(1)
    // Idempotent teardown never double-disposes the shared handles.
    layer.disposeAll()
    expect(coreDisposed).toBe(1)
    expect(trailDisposed).toBe(1)
  })

  test("sequential non-overlapping shots reuse cached shader materials", () => {
    const { layer, fighter, frame } = makeLayer()
    layer.spawn(fighter(0, 0), fighter(4, 0), "fire", { life: 100 })
    const firstCore = coreMaterialOf(layer.firstMesh() ?? new THREE.Group())
    const firstTrail = trailMaterialOf(layer)
    let disposed = 0
    firstCore.addEventListener("dispose", () => {
      disposed += 1
    })
    firstTrail.addEventListener("dispose", () => {
      disposed += 1
    })
    frame()
    expect(layer.firstMesh()).toBeNull()
    expect(disposed).toBe(0)
    layer.spawn(fighter(0, 0), fighter(4, 0), "fire", { life: 100 })
    expect(coreMaterialOf(layer.firstMesh() ?? new THREE.Group())).toBe(
      firstCore,
    )
    expect(trailMaterialOf(layer)).toBe(firstTrail)
    frame()
    expect(disposed).toBe(0)
    layer.disposeAll()
    expect(disposed).toBe(2)
  })

  test("repeated spawn and dispose cycles leave no children or material growth", () => {
    const { layer, fighter, arenaGroup } = makeLayer()
    const seen = new Set<THREE.ShaderMaterial>()
    let disposed = 0
    for (let i = 0; i < 5; i++) {
      layer.spawn(fighter(0, 0), fighter(4, 0), "fire")
      const core = coreMaterialOf(layer.firstMesh() ?? new THREE.Group())
      const trail = trailMaterialOf(layer)
      // Full teardown disposes cached variants, so the next fight builds fresh handles.
      expect(seen.has(core)).toBe(false)
      expect(seen.has(trail)).toBe(false)
      for (const material of [core, trail]) {
        seen.add(material)
        material.addEventListener("dispose", () => {
          disposed += 1
        })
      }
      expect(arenaGroup.children.length).toBe(2)
      layer.disposeAll()
      expect(arenaGroup.children.length).toBe(0)
    }
    expect(seen.size).toBe(10)
    expect(disposed).toBe(10)
  })

  test("disposeAll clears every shot and releases cached materials", () => {
    for (const trailStyle of ["ribbon", "segments"] as const) {
      const { layer, fighter, arenaGroup } = makeLayer({ trailStyle })
      layer.spawn(fighter(0, 0), fighter(4, 0), "fire")
      layer.spawn(fighter(0, 0), fighter(4, 0), "water")
      const core = coreMaterialOf(layer.firstMesh() ?? new THREE.Group())
      const trail = trailMaterialOf(layer)
      let coreDisposed = 0
      let trailDisposed = 0
      core.addEventListener("dispose", () => {
        coreDisposed += 1
      })
      trail.addEventListener("dispose", () => {
        trailDisposed += 1
      })
      expect(arenaGroup.children.length).toBeGreaterThan(0)
      layer.disposeAll()
      expect(arenaGroup.children.length).toBe(0)
      expect(layer.firstMesh()).toBeNull()
      expect(coreDisposed).toBe(1)
      expect(trailDisposed).toBe(1)
      layer.disposeAll()
      expect(coreDisposed).toBe(1)
      expect(trailDisposed).toBe(1)
    }
  })
})

describe("shader clock freeze (FR-7)", () => {
  test("core and trail shader time advance with the effect clock", () => {
    const { layer, fighter, frame } = makeLayer()
    const mesh = spawnShot(layer, fighter(0, 0), fighter(4, 0), "water")
    const core = coreMaterialOf(mesh)
    const trail = trailMaterialOf(layer)
    expect(core.uniforms.uTime?.value).toBe(0)
    expect(trail.uniforms.uTime?.value).toBe(0)
    frame()
    expect(core.uniforms.uTime?.value).toBeCloseTo(0.1, 6)
    expect(trail.uniforms.uTime?.value).toBeCloseTo(0.1, 6)
    frame()
    expect(core.uniforms.uTime?.value).toBeCloseTo(0.2, 6)
    expect(trail.uniforms.uTime?.value).toBeCloseTo(0.2, 6)
  })

  test("hit-stop freezes shader time and resumes without a jump", () => {
    const frozen = { on: false }
    const { layer, fighter, frame } = makeLayer({
      frozen: () => frozen.on,
    })
    const mesh = spawnShot(layer, fighter(0, 0), fighter(4, 0), "fire")
    const core = coreMaterialOf(mesh)
    const trail = trailMaterialOf(layer)
    frame()
    expect(core.uniforms.uTime?.value).toBeCloseTo(0.1, 6)
    frozen.on = true
    frame()
    frame()
    expect(core.uniforms.uTime?.value).toBeCloseTo(0.1, 6)
    expect(trail.uniforms.uTime?.value).toBeCloseTo(0.1, 6)
    frozen.on = false
    frame()
    expect(core.uniforms.uTime?.value).toBeCloseTo(0.2, 6)
    expect(trail.uniforms.uTime?.value).toBeCloseTo(0.2, 6)
  })

  test("pause holds shader time and resume continues from the same phase", () => {
    const { layer, fighter, frame, clock, loop } = makeLayer()
    const mesh = spawnShot(layer, fighter(0, 0), fighter(4, 0), "fire")
    const core = coreMaterialOf(mesh)
    const trail = trailMaterialOf(layer)
    frame()
    expect(core.uniforms.uTime?.value).toBeCloseTo(0.1, 6)
    loop.pause()
    expect(clock.hasPending()).toBe(false)
    clock.advance(5000)
    clock.frame()
    expect(core.uniforms.uTime?.value).toBeCloseTo(0.1, 6)
    expect(trail.uniforms.uTime?.value).toBeCloseTo(0.1, 6)
    loop.resume()
    frame()
    expect(core.uniforms.uTime?.value).toBeCloseTo(0.2, 6)
    expect(trail.uniforms.uTime?.value).toBeCloseTo(0.2, 6)
  })

  test("reduced motion freezes shader flow while the shot stays visible", () => {
    let reduced = false
    const { layer, fighter, frame } = makeLayer({
      pref: () => (reduced ? "reduced" : "full"),
    })
    const mesh = spawnShot(layer, fighter(0, 0), fighter(4, 0), "fire")
    const core = coreMaterialOf(mesh)
    const trail = trailMaterialOf(layer)
    frame()
    expect(core.uniforms.uTime?.value).toBeCloseTo(0.1, 6)
    reduced = true
    frame()
    frame()
    expect(core.uniforms.uTime?.value).toBeCloseTo(0.1, 6)
    expect(trail.uniforms.uTime?.value).toBeCloseTo(0.1, 6)
    expect(mesh.position.x).toBeGreaterThan(0)
    reduced = false
    frame()
    expect(core.uniforms.uTime?.value).toBeCloseTo(0.2, 6)
    expect(trail.uniforms.uTime?.value).toBeCloseTo(0.2, 6)
  })
})

describe("camera-facing trail ribbon wiring (FR-5)", () => {
  test("passes live viewPosition into ribbon update on spawn and each frame", () => {
    const camPos = new THREE.Vector3(0, 8, 6)
    const { layer, fighter, frame } = makeLayer({
      viewPosition: () => camPos,
    })
    spawnShot(layer, fighter(0, 0), fighter(4, 0), "wind")
    const trailMesh = layer.firstTrailMesh()
    if (!(trailMesh instanceof THREE.Mesh)) throw new Error("no trail mesh")
    const positions = trailMesh.geometry.getAttribute("position")
      .array as Float32Array
    const spawnSpanZ = Math.abs((positions[2] ?? 0) - (positions[5] ?? 0))
    expect(spawnSpanZ).toBeGreaterThan(0.01)

    // Move camera directly overhead (+Y); next frame re-orients ribbon span toward Z.
    camPos.set(2, 10, 0)
    frame()
    const top = new THREE.Vector3(
      positions[0] ?? 0,
      positions[1] ?? 0,
      positions[2] ?? 0,
    )
    const bottom = new THREE.Vector3(
      positions[3] ?? 0,
      positions[4] ?? 0,
      positions[5] ?? 0,
    )
    const span = top.clone().sub(bottom)
    const center = top.clone().add(bottom).multiplyScalar(0.5)
    const toCam = camPos.clone().sub(center).normalize()
    expect(span.dot(toCam)).toBeCloseTo(0, 5)
    expect(Math.abs(span.z)).toBeGreaterThan(Math.abs(span.y))
    layer.disposeAll()
  })
})
