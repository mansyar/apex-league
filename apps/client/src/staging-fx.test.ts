import { describe, expect, test } from "bun:test"
import * as THREE from "three"
import { BURST_MAX } from "./fx/bursts"
import { DECAL_MAX } from "./fx/fx-data"
import { EffectLoop, HIT_STOP_MS, HitStop, KO_HIT_STOP_MS } from "./fx/loop"
import { createBattleEffects } from "./staging-fx"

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

describe("HitStop", () => {
  test("below the threshold nothing freezes", () => {
    const clock = makeClock()
    const hs = new HitStop(clock.now)
    let hits = 0
    expect(hs.trigger(3, () => hits++)).toBe(false)
    expect(hs.active()).toBe(false)
    expect(hits).toBe(0)
  })

  test("undefined damage counts as zero (no freeze)", () => {
    const clock = makeClock()
    const hs = new HitStop(clock.now)
    expect(hs.trigger(undefined)).toBe(false)
  })

  test("at the threshold the frame freezes for HIT_STOP_MS and the punch fires", () => {
    const clock = makeClock()
    const hs = new HitStop(clock.now)
    let strength = 0
    expect(hs.trigger(4, (s) => (strength = s))).toBe(true)
    clock.advance(1)
    expect(hs.active()).toBe(true)
    expect(strength).toBeCloseTo(0.07) // 0.02 + 4/80
    clock.advance(88)
    expect(hs.active()).toBe(true)
    clock.advance(1)
    expect(hs.active()).toBe(false)
  })

  test("the camera punch strength caps at 0.09", () => {
    const clock = makeClock()
    const hs = new HitStop(clock.now)
    let strength = 0
    hs.trigger(100, (s) => (strength = s))
    expect(strength).toBe(0.09)
  })

  test("reset clears the freeze window", () => {
    const clock = makeClock()
    const hs = new HitStop(clock.now)
    hs.trigger(9)
    expect(hs.active()).toBe(true)
    hs.reset()
    expect(hs.active()).toBe(false)
  })

  test("trigger during active KO hit-stop does not shorten or extend the window", () => {
    const clock = makeClock()
    const hs = new HitStop(clock.now)
    expect(hs.triggerWindow(KO_HIT_STOP_MS)).toBe(true)
    clock.advance(50)
    expect(hs.trigger(20)).toBe(true)
    clock.advance(KO_HIT_STOP_MS - 51)
    expect(hs.active()).toBe(true)
    clock.advance(1)
    expect(hs.active()).toBe(false)
  })

  test("rapid trigger calls do not extend an active HIT_STOP_MS window", () => {
    const clock = makeClock()
    const hs = new HitStop(clock.now)
    expect(hs.trigger(10)).toBe(true)
    clock.advance(60)
    expect(hs.trigger(10)).toBe(true)
    clock.advance(HIT_STOP_MS - 61)
    expect(hs.active()).toBe(true)
    clock.advance(1)
    expect(hs.active()).toBe(false)
  })
})

describe("EffectLoop", () => {
  test("the first add schedules the loop; late joiners do not re-kick it", () => {
    const clock = makeClock()
    const loop = new EffectLoop(
      () => false,
      clock.now,
      clock.schedule,
      clock.cancel,
    )
    loop.add(() => true)
    expect(clock.hasPending()).toBe(true)
    loop.add(() => true)
    // Only one pending frame despite two steps.
    clock.frame()
    expect(clock.hasPending()).toBe(true)
  })

  test("steps receive the frame delta; the loop keeps running while any step is alive", () => {
    const clock = makeClock()
    const loop = new EffectLoop(
      () => false,
      clock.now,
      clock.schedule,
      clock.cancel,
    )
    const dts: number[] = []
    loop.add((dt) => {
      dts.push(dt)
      return true
    })
    clock.advance(50)
    clock.frame()
    clock.advance(20)
    clock.frame()
    expect(dts).toEqual([50, 20])
    expect(clock.hasPending()).toBe(true)
  })

  test("an all-idle frame cancels the loop and no further frames run", () => {
    const clock = makeClock()
    const loop = new EffectLoop(
      () => false,
      clock.now,
      clock.schedule,
      clock.cancel,
    )
    const alive = false
    loop.add(() => alive)
    clock.frame()
    expect(clock.hasPending()).toBe(false)
    clock.advance(100)
    clock.frame()
    expect(clock.hasPending()).toBe(false)
  })

  test("dt is zero during a freeze and last still advances (no post-freeze spike)", () => {
    const clock = makeClock()
    const frozen = { on: false }
    const loop = new EffectLoop(
      () => frozen.on,
      clock.now,
      clock.schedule,
      clock.cancel,
    )
    const dts: number[] = []
    loop.add((dt) => {
      dts.push(dt)
      return true
    })
    clock.advance(16)
    frozen.on = true
    clock.frame()
    clock.advance(30) // freeze span passes (30 < the 100ms clamp)
    frozen.on = false
    clock.frame()
    // First frame: frozen -> 0. Second frame: only the one-frame delta
    // (if `last` had not advanced during the freeze this would clamp to 100).
    expect(dts[0]).toBe(0)
    expect(dts[1]).toBe(30)
  })

  test("dt clamps at 100ms", () => {
    const clock = makeClock()
    const loop = new EffectLoop(
      () => false,
      clock.now,
      clock.schedule,
      clock.cancel,
    )
    let seen = 0
    loop.add((dt) => {
      seen = dt
      return true
    })
    clock.advance(500)
    clock.frame()
    expect(seen).toBe(100)
  })

  test("a zero delta falls back to ~one frame (16.7ms)", () => {
    const clock = makeClock()
    const loop = new EffectLoop(
      () => false,
      clock.now,
      clock.schedule,
      clock.cancel,
    )
    let seen = 0
    loop.add((dt) => {
      seen = dt
      return true
    })
    clock.frame() // no time passed
    expect(seen).toBe(16.7)
  })

  test("stop() cancels the pending frame", () => {
    const clock = makeClock()
    const loop = new EffectLoop(
      () => false,
      clock.now,
      clock.schedule,
      clock.cancel,
    )
    loop.add(() => true)
    loop.stop()
    expect(clock.hasPending()).toBe(false)
    clock.advance(50)
    clock.frame() // must be a no-op
  })

  test("stop() drops registered steps so a later run starts clean", () => {
    const clock = makeClock()
    const loop = new EffectLoop(
      () => false,
      clock.now,
      clock.schedule,
      clock.cancel,
    )
    let stale = 0
    loop.add(() => {
      stale += 1
      return true // never finishes on its own
    })
    loop.stop()
    loop.add(() => true) // next fight restarts the loop
    clock.frame()
    expect(stale).toBe(0)
  })

  // Regression: the production defaults must stay callable. Passing
  // `requestAnimationFrame` by reference made the loop call it with the
  // loop as receiver, which throws "Illegal invocation" in a browser -
  // invisible to every other test here because they inject a fake.
  test("defaults to the global frame scheduler without losing its receiver", () => {
    const g = globalThis as unknown as {
      requestAnimationFrame: (cb: (t: number) => void) => number
      cancelAnimationFrame: (id: number) => void
    }
    const realRaf = g.requestAnimationFrame
    const realCancel = g.cancelAnimationFrame
    const queued: Array<(t: number) => void> = []
    const cancelled: number[] = []
    // A real `window.requestAnimationFrame` throws "Illegal invocation"
    // when reached through a foreign object (`loop.schedule(...)` passing
    // the loop as receiver), while a plain unqualified call is fine. The
    // stub mirrors that split. An arrow stub cannot: it ignores the
    // receiver entirely, which is how the by-reference default slipped
    // through every other test here.
    g.requestAnimationFrame = function rafStub(
      this: unknown,
      cb: (t: number) => void,
    ) {
      if (this !== undefined && this !== globalThis) {
        throw new TypeError("Illegal invocation")
      }
      queued.push(cb)
      return queued.length
    } as unknown as typeof g.requestAnimationFrame
    g.cancelAnimationFrame = function cancelStub(this: unknown, id: number) {
      if (this !== undefined && this !== globalThis) {
        throw new TypeError("Illegal invocation")
      }
      cancelled.push(id)
    } as unknown as typeof g.cancelAnimationFrame
    try {
      const loop = new EffectLoop()
      loop.add(() => true)
      expect(queued.length).toBe(1)
      loop.stop()
      expect(cancelled.length).toBe(1)
    } finally {
      g.requestAnimationFrame = realRaf
      g.cancelAnimationFrame = realCancel
    }
  })
})

describe("EffectLoop — hidden-tab pause (F5)", () => {
  test("pause cancels the pending frame and keeps the steps registered", () => {
    const clock = makeClock()
    const loop = new EffectLoop(
      () => false,
      clock.now,
      clock.schedule,
      clock.cancel,
    )
    let runs = 0
    loop.add(() => {
      runs++
      return true
    })
    expect(clock.hasPending()).toBe(true)
    loop.pause()
    expect(clock.hasPending()).toBe(false)
    clock.advance(1000)
    clock.frame() // nothing pending: the hidden gap runs nothing
    expect(runs).toBe(0)
    // The step survived the pause; resume picks it straight back up.
    loop.resume()
    expect(clock.hasPending()).toBe(true)
    clock.frame()
    expect(runs).toBe(1)
  })

  test("resume re-anchors the clock: the first frame back gets a normal dt", () => {
    const clock = makeClock()
    const loop = new EffectLoop(
      () => false,
      clock.now,
      clock.schedule,
      clock.cancel,
    )
    const dts: number[] = []
    loop.add((dt) => {
      dts.push(dt)
      return true
    })
    clock.frame() // first frame: the 16.7ms fallback
    loop.pause()
    clock.advance(5000) // the whole hidden span
    loop.resume()
    clock.frame()
    // Without the re-anchor this frame would report the clamped gap (100ms);
    // with it the effect continues as if barely a frame had passed.
    expect(dts[dts.length - 1]).toBeLessThan(50)
  })

  test("pause and resume are idempotent", () => {
    const clock = makeClock()
    let scheduled = 0
    const loop = new EffectLoop(
      () => false,
      clock.now,
      (cb) => {
        scheduled++
        return clock.schedule(cb)
      },
      clock.cancel,
    )
    loop.add(() => true)
    loop.pause()
    loop.pause()
    expect(clock.hasPending()).toBe(false)
    const before = scheduled
    loop.resume()
    loop.resume()
    // A second resume must not kick a second frame.
    expect(scheduled).toBe(before + 1)
    expect(clock.hasPending()).toBe(true)
  })

  test("a step added while paused does not start the loop", () => {
    const clock = makeClock()
    const loop = new EffectLoop(
      () => false,
      clock.now,
      clock.schedule,
      clock.cancel,
    )
    loop.pause()
    loop.add(() => true)
    expect(clock.hasPending()).toBe(false)
    loop.resume()
    expect(clock.hasPending()).toBe(true)
  })

  test("stop clears the pause so a reused loop schedules normally", () => {
    const clock = makeClock()
    const loop = new EffectLoop(
      () => false,
      clock.now,
      clock.schedule,
      clock.cancel,
    )
    loop.pause()
    loop.stop()
    loop.add(() => true)
    expect(clock.hasPending()).toBe(true)
  })
})

/** Effects wired to the deterministic fake clock (no real timers). */
function makeEffects(pref: () => "full" | "reduced" = () => "full") {
  const clock = makeClock()
  const arenaGroup = new THREE.Group()
  const effects = createBattleEffects({
    arenaGroup,
    pref,
    onBigHit: { current: null },
    now: clock.now,
    schedule: clock.schedule,
    cancel: clock.cancel,
  })
  return { clock, arenaGroup, effects }
}

/** A stand-in fighter handle with a world position. */
function actor(x = 0, z = 0): { group: THREE.Group } {
  const group = new THREE.Group()
  group.position.set(x, 0, z)
  return { group }
}

/** Every unique material currently attached under the arena group. */
function arenaMaterials(arena: THREE.Group): THREE.Material[] {
  const unique = new Set<THREE.Material>()
  arena.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    const material = obj.material
    if (Array.isArray(material)) {
      for (const m of material) unique.add(m)
    } else {
      unique.add(material)
    }
  })
  return [...unique]
}

function shaderTimeValues(arena: THREE.Group): number[] {
  return arenaMaterials(arena).map((material) => {
    expect(material instanceof THREE.ShaderMaterial).toBe(true)
    const uniform = (material as THREE.ShaderMaterial).uniforms.uTime
    return typeof uniform?.value === "number" ? uniform.value : Number.NaN
  })
}

/** Attach dispose listeners; returns the live dispose counter. */
function watchDisposals(materials: readonly THREE.Material[]): () => number {
  let disposed = 0
  for (const material of materials) {
    material.addEventListener("dispose", () => {
      disposed += 1
    })
  }
  return () => disposed
}

describe("BattleEffects projectile shader lifecycle (FR-7, FR-9)", () => {
  test("disposeAll clears arena children and disposes shared materials once", () => {
    const { arenaGroup, effects, clock } = makeEffects()
    const from = actor(-1, 0)
    const to = actor(1, 0)
    effects.spawnProjectile(from, to, "fire", { moveId: "spark" })
    expect(arenaGroup.children.length).toBeGreaterThan(0)

    const unique = arenaMaterials(arenaGroup)
    expect(unique.length).toBe(2)
    const disposed = watchDisposals(unique)

    effects.disposeAll()
    expect(arenaGroup.children.length).toBe(0)
    expect(disposed()).toBe(unique.length)
    expect(clock.hasPending()).toBe(false)
  })
})

describe("BattleEffects Phase 3 shader lifecycle (FR-3, FR-4, FR-5, FR-9)", () => {
  test("sequential spawn/clear within a fight reuses cached materials until disposeAll", () => {
    const { arenaGroup, effects, clock } = makeEffects()
    const at = new THREE.Vector3(0, 0, 0)
    const caster = { group: new THREE.Group() }
    effects.spawnProjectile(actor(-2, 0), actor(2, 0), "fire", {
      moveId: "spark",
      life: 100,
    })
    effects.spawnDecal(at, "water", 4)
    effects.setCharge(caster, "electric", 0.6)
    const projectileMat = arenaMaterials(arenaGroup)[0]
    const orbMat = arenaMaterials(arenaGroup).find((m) =>
      (m as THREE.ShaderMaterial).name.includes("orb"),
    )
    if (!projectileMat || !orbMat) throw new Error("missing first materials")
    let disposed = 0
    for (const mat of [projectileMat, orbMat]) {
      mat.addEventListener("dispose", () => {
        disposed += 1
      })
    }
    clock.advance(100)
    clock.frame()
    effects.clearCharge()
    effects.setCharge(caster, "electric", 0.6)
    effects.spawnProjectile(actor(-2, 0), actor(2, 0), "fire", {
      moveId: "spark",
      life: 100,
    })
    const reused = arenaMaterials(arenaGroup)
    expect(reused).toContain(projectileMat)
    expect(reused).toContain(orbMat)
    expect(disposed).toBe(0)
    effects.disposeAll()
    expect(disposed).toBeGreaterThanOrEqual(2)
    expect(clock.hasPending()).toBe(false)
  })

  test("ring, charge orb, and decal shaders share one clean dispose path", () => {
    const { arenaGroup, effects, clock } = makeEffects()
    const at = new THREE.Vector3(0, 0, 0)
    effects.spawnBurst(at, "fire", { flash: false, puffs: 0, ring: true })
    effects.spawnDecal(at, "water", 4)
    const caster = { group: new THREE.Group() }
    effects.setCharge(caster, "electric", 0.6)
    expect(arenaGroup.children.length).toBe(3)

    const materials = arenaMaterials(arenaGroup)
    for (const material of materials) {
      expect(material instanceof THREE.ShaderMaterial).toBe(true)
    }
    const disposed = watchDisposals(materials)

    effects.clearCharge()
    expect(arenaGroup.children.length).toBe(2)
    effects.disposeAll()
    expect(arenaGroup.children.length).toBe(0)
    expect(disposed()).toBe(materials.length)
    expect(clock.hasPending()).toBe(false)
  })
})

describe("cross-layer fake-clock integration (FR-7, NFR-2, NFR-4, NFR-5)", () => {
  /** Populate one of every live layer and return the populated arena. */
  function spawnAll(
    arenaGroup: THREE.Group,
    effects: ReturnType<typeof makeEffects>["effects"],
  ) {
    const from = actor(-2, 0)
    const to = actor(2, 0)
    effects.spawnProjectile(from, to, "fire", { moveId: "spark", life: 2000 })
    effects.spawnBurst(new THREE.Vector3(0, 0, 0), "water", {
      flash: false,
      puffs: 0,
      ring: true,
      life: 2000,
    })
    effects.spawnDecal(new THREE.Vector3(0, 0, 0), "earth", 4)
    effects.setCharge(actor(0, 1), "electric", 0.6)
    expect(arenaGroup.children.length).toBe(5)
  }

  test("hit-stop freezes cores, trails, rings, orb, decals and resumes without a snap", () => {
    const { clock, arenaGroup, effects } = makeEffects()
    spawnAll(arenaGroup, effects)
    const core = arenaGroup.children[0] as THREE.Mesh
    const decalMesh = arenaGroup.children[3] as THREE.Mesh
    const ringMat = arenaMaterials(arenaGroup).find(
      (m) => m instanceof THREE.ShaderMaterial && m.name.startsWith("fx-ring"),
    ) as THREE.ShaderMaterial | undefined
    expect(ringMat).toBeDefined()
    const ringProgress = () =>
      typeof ringMat?.uniforms.uProgress?.value === "number"
        ? ringMat.uniforms.uProgress.value
        : Number.NaN

    clock.advance(100)
    clock.frame()
    expect(shaderTimeValues(arenaGroup)).toEqual(
      shaderTimeValues(arenaGroup).map(() => 0.1),
    )
    const frozenCoreX = core.position.x
    const frozenDecalScale = decalMesh.scale.x
    const frozenRing = ringProgress()

    // A big hit opens the 90ms hit-stop window.
    expect(effects.hitStop.trigger(4)).toBe(true)
    clock.advance(30)
    clock.frame()
    clock.advance(30)
    clock.frame()
    expect(effects.hitStop.active()).toBe(true)
    // Every layer held: shader time, core position, decal pop, ring progress.
    expect(shaderTimeValues(arenaGroup).every((t) => t === 0.1)).toBe(true)
    expect(core.position.x).toBe(frozenCoreX)
    expect(decalMesh.scale.x).toBe(frozenDecalScale)
    expect(ringProgress()).toBe(frozenRing)
    expect(clock.hasPending()).toBe(true)

    // The window closes; the next frame advances by one normal delta (30ms),
    // not the whole 90ms frozen span.
    clock.advance(30)
    clock.frame()
    expect(effects.hitStop.active()).toBe(false)
    expect(
      shaderTimeValues(arenaGroup).every((t) => Math.abs(t - 0.13) < 1e-9),
    ).toBe(true)
    expect(core.position.x).not.toBe(frozenCoreX)
    expect(decalMesh.scale.x).not.toBe(frozenDecalScale)
    expect(ringProgress()).toBeGreaterThan(frozenRing)

    effects.disposeAll()
    expect(arenaGroup.children.length).toBe(0)
    expect(clock.hasPending()).toBe(false)
  })

  test("hidden-tab pause holds every layer mid-play and resumes without a snap", () => {
    const { clock, arenaGroup, effects } = makeEffects()
    spawnAll(arenaGroup, effects)
    const core = arenaGroup.children[0] as THREE.Mesh
    clock.advance(100)
    clock.frame()
    expect(
      shaderTimeValues(arenaGroup).every((t) => Math.abs(t - 0.1) < 1e-9),
    ).toBe(true)
    const frozenCoreX = core.position.x
    const frozenTimes = shaderTimeValues(arenaGroup)

    effects.setPaused(true)
    expect(clock.hasPending()).toBe(false)
    clock.advance(5000) // the whole hidden span
    clock.frame() // nothing pending: no layer ticks
    expect(shaderTimeValues(arenaGroup)).toEqual(frozenTimes)
    expect(core.position.x).toBe(frozenCoreX)

    effects.setPaused(false)
    expect(clock.hasPending()).toBe(true)
    clock.advance(25)
    clock.frame()
    // Re-anchored: a 25ms step, not the 100ms clamp or a 5s jump.
    expect(
      shaderTimeValues(arenaGroup).every((t) => Math.abs(t - 0.125) < 1e-9),
    ).toBe(true)
    expect(core.position.x).not.toBe(frozenCoreX)

    effects.disposeAll()
    expect(arenaGroup.children.length).toBe(0)
    expect(clock.hasPending()).toBe(false)
  })

  test("reduced motion suppresses new pops and freezes existing shader time", () => {
    let mode: "full" | "reduced" = "full"
    const { clock, arenaGroup, effects } = makeEffects(() => mode)
    spawnAll(arenaGroup, effects)
    const materials = arenaMaterials(arenaGroup)
    clock.advance(100)
    clock.frame()
    expect(
      shaderTimeValues(arenaGroup).every((t) => Math.abs(t - 0.1) < 1e-9),
    ).toBe(true)

    mode = "reduced"
    effects.spawnBurst(new THREE.Vector3(1, 0, 1), "wind", { ring: true })
    effects.spawnDecal(new THREE.Vector3(1, 0, 1), "plant", 4)
    effects.setCharge(actor(1, 1), "plant", 1)
    expect(arenaGroup.children.length).toBe(5) // no new burst/decal/orb
    expect(arenaMaterials(arenaGroup).length).toBe(materials.length)

    for (let frame = 0; frame < 3; frame++) {
      clock.advance(100)
      clock.frame()
    }
    // Existing layers stay visible while every shader clock is frozen.
    expect(arenaGroup.children.length).toBe(5)
    expect(
      shaderTimeValues(arenaGroup).every((t) => Math.abs(t - 0.1) < 1e-9),
    ).toBe(true)

    mode = "full"
    clock.advance(50)
    clock.frame()
    expect(
      shaderTimeValues(arenaGroup).every((t) => Math.abs(t - 0.15) < 1e-9),
    ).toBe(true)
    effects.disposeAll()
    expect(arenaGroup.children.length).toBe(0)
    expect(clock.hasPending()).toBe(false)

    // Reduced from the start: bursts/decals/orb skip, while an in-flight
    // shot keeps its existing visibility rule and freezes shader time.
    const reduced = makeEffects(() => "reduced")
    reduced.effects.spawnBurst(new THREE.Vector3(), "fire", { ring: true })
    reduced.effects.spawnDecal(new THREE.Vector3(), "fire", 4)
    reduced.effects.setCharge(actor(), "fire", 1)
    expect(reduced.arenaGroup.children.length).toBe(0)
    reduced.effects.spawnProjectile(actor(-1, 0), actor(1, 0), "fire", {
      moveId: "spark",
      life: 3000,
    })
    expect(reduced.arenaGroup.children.length).toBeGreaterThan(0)
    reduced.clock.advance(100)
    reduced.clock.frame()
    expect(shaderTimeValues(reduced.arenaGroup).every((t) => t === 0)).toBe(
      true,
    )
    reduced.effects.disposeAll()
    expect(reduced.arenaGroup.children.length).toBe(0)
  })

  test("cap saturation holds across bursts, decals, projectiles and the orb", () => {
    const { clock, arenaGroup, effects } = makeEffects()
    const elements = [
      "fire",
      "water",
      "plant",
      "electric",
      "earth",
      "wind",
      undefined,
    ]
    const at = new THREE.Vector3(0, 0, 0)
    for (let index = 0; index < BURST_MAX + 4; index++) {
      effects.spawnBurst(at, elements[index % elements.length], {
        flash: false,
        puffs: 0,
        ring: true,
        life: 1000,
      })
    }
    expect(arenaGroup.children.length).toBe(BURST_MAX)
    for (let index = 0; index < DECAL_MAX + 4; index++) {
      effects.spawnDecal(at, elements[index % elements.length], 4)
    }
    expect(arenaGroup.children.length).toBe(BURST_MAX + DECAL_MAX)
    for (let index = 0; index < 3; index++) {
      effects.spawnProjectile(
        actor(-2, index),
        actor(2, index),
        elements[index],
        {
          life: 3000,
        },
      )
    }
    effects.setCharge(actor(), "wind", 0.7)
    expect(arenaGroup.children.length).toBe(BURST_MAX + DECAL_MAX + 3 * 2 + 1)

    clock.advance(100)
    clock.frame()
    // Still bounded while the loop is live.
    expect(arenaGroup.children.length).toBe(BURST_MAX + DECAL_MAX + 3 * 2 + 1)
    const materials = arenaMaterials(arenaGroup)
    const disposed = watchDisposals(materials)
    effects.disposeAll()
    expect(arenaGroup.children.length).toBe(0)
    expect(disposed()).toBe(materials.length)
    expect(clock.hasPending()).toBe(false)
  })

  test("repeated spawn and clear cycles leave no leaked children or materials", () => {
    const { clock, arenaGroup, effects } = makeEffects()
    const materialsPerCycle: number[] = []
    const childrenPerCycle: number[] = []
    for (let cycle = 0; cycle < 5; cycle++) {
      const at = new THREE.Vector3(cycle, 0, -cycle)
      effects.spawnProjectile(actor(-2, 0), actor(2, 0), "fire", {
        moveId: "spark",
        life: 2000,
      })
      effects.spawnBurst(at, "water", {
        flash: false,
        puffs: 0,
        ring: true,
        life: 2000,
      })
      effects.spawnDecal(at, "earth", 4)
      effects.setCharge(actor(0, 1), "electric", 0.6)
      childrenPerCycle.push(arenaGroup.children.length)
      const materials = arenaMaterials(arenaGroup)
      materialsPerCycle.push(materials.length)
      const disposed = watchDisposals(materials)
      clock.advance(50)
      clock.frame()
      effects.disposeAll()
      effects.disposeAll() // idempotent clear
      expect(arenaGroup.children.length).toBe(0)
      expect(disposed()).toBe(materials.length)
      expect(clock.hasPending()).toBe(false)
    }
    expect(childrenPerCycle).toEqual([5, 5, 5, 5, 5])
    expect(new Set(materialsPerCycle).size).toBe(1)
  })

  test("every element and the neutral fallback flow through all layers and clear", () => {
    const { clock, arenaGroup, effects } = makeEffects()
    const elements: Array<string | undefined> = [
      undefined,
      "fire",
      "water",
      "plant",
      "electric",
      "earth",
      "wind",
    ]
    const from = actor(-2, 0)
    const to = actor(2, 0)
    const at = new THREE.Vector3(0, 0, 0)
    for (const element of elements) {
      effects.spawnProjectile(from, to, element, { life: 2000 })
      effects.spawnBurst(at, element, {
        flash: false,
        puffs: 0,
        ring: true,
        life: 2000,
      })
      effects.spawnDecal(at, element, 4)
      effects.setCharge(actor(0, 1), element, 0.6)
      expect(arenaGroup.children.length).toBe(5)
      clock.advance(50)
      clock.frame()
      expect(
        shaderTimeValues(arenaGroup).every((t) => Math.abs(t - 0.05) < 1e-9),
      ).toBe(true)
      const materials = arenaMaterials(arenaGroup)
      const disposed = watchDisposals(materials)
      effects.disposeAll()
      expect(arenaGroup.children.length).toBe(0)
      expect(disposed()).toBe(materials.length)
      expect(clock.hasPending()).toBe(false)
    }
  })
})
