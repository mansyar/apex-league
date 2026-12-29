import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import type * as THREE from "three"
import type { ArenaGrade } from "../arena/grade"
import { AtmosphereController } from "../atmosphere/controller"
import {
  CREATURE_FX_REDUCED_UNIFORM,
  CREATURE_FX_TIME_UNIFORM,
  resetCreatureFxClock,
} from "../creature-fx/clock"
import { bindActiveHitStop } from "../fx/loop"
import type { OrbitCameraRig } from "../orbit-camera"
import type { RanchMotion } from "../ranch/motion"
import { createSceneFrame } from "./frame"
import type { ArenaFrameSink } from "./types"

interface RafStub {
  restore(): void
  runFrame(atSeconds: number): void
  pending(): boolean
}

function stubRaf(nowBox: { value: number }): RafStub {
  const originalRaf = globalThis.requestAnimationFrame
  const originalCancel = globalThis.cancelAnimationFrame
  const originalNow = Object.getOwnPropertyDescriptor(performance, "now")
  let nextId = 1
  let pendingId = 0
  let callback: (() => void) | null = null
  globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => {
    const id = nextId++
    pendingId = id
    callback = () => cb(nowBox.value * 1000)
    return id
  }) as typeof globalThis.requestAnimationFrame
  globalThis.cancelAnimationFrame = ((id: number) => {
    if (id === pendingId) {
      pendingId = 0
      callback = null
    }
  }) as typeof globalThis.cancelAnimationFrame
  Object.defineProperty(performance, "now", {
    configurable: true,
    writable: true,
    value: () => nowBox.value * 1000,
  })
  return {
    pending: () => callback !== null,
    runFrame(atSeconds: number) {
      nowBox.value = atSeconds
      const run = callback
      callback = null
      pendingId = 0
      if (!run) throw new Error("no frame scheduled")
      run()
    },
    restore() {
      globalThis.requestAnimationFrame = originalRaf
      globalThis.cancelAnimationFrame = originalCancel
      if (originalNow) Object.defineProperty(performance, "now", originalNow)
    },
  }
}

interface WindowStub {
  restore(): void
}

function stubWindow(): WindowStub {
  const target = globalThis as unknown as { window?: unknown }
  const original = target.window
  const listeners = new Map<string, Array<() => void>>()
  target.window = {
    devicePixelRatio: 1,
    addEventListener(type: string, fn: () => void) {
      const list = listeners.get(type) ?? []
      list.push(fn)
      listeners.set(type, list)
    },
    removeEventListener(type: string, fn: () => void) {
      const list = listeners.get(type) ?? []
      listeners.set(
        type,
        list.filter((entry) => entry !== fn),
      )
    },
  }
  return {
    restore() {
      target.window = original
    },
  }
}

function createHost(options: {
  atmosphere?: AtmosphereController
  reduced: () => boolean
  arena?: () => ArenaFrameSink | null
  grade?: { current: ArenaGrade | null }
}) {
  let renders = 0
  const renderer = {
    render() {
      renders += 1
    },
    setSize() {},
    setPixelRatio() {},
    domElement: {
      addEventListener() {},
    },
  } as unknown as THREE.WebGLRenderer
  const camera = {
    aspect: 1,
    updateProjectionMatrix() {},
  } as unknown as THREE.PerspectiveCamera
  const cameraRig = {
    mode: () => "ranch" as const,
    updateArena() {},
    resize() {},
  } as unknown as OrbitCameraRig
  const motion = {
    update() {},
  } as unknown as RanchMotion
  const container = {
    clientWidth: 800,
    clientHeight: 600,
  } as unknown as HTMLElement
  return {
    host: {
      container,
      renderer,
      scene: {} as THREE.Scene,
      camera,
      composer: { current: null },
      motion,
      cameraRig,
      reducedMotion: options.reduced,
      ...(options.atmosphere ? { atmosphere: options.atmosphere } : {}),
      ...(options.arena ? { arena: options.arena } : {}),
      ...(options.grade ? { grade: options.grade } : {}),
    },
    renders: () => renders,
  }
}

describe("scene frame shared creature FX clock (FR-6, AC-6)", () => {
  let raf: RafStub | null = null
  let win: WindowStub | null = null
  let frames: ReturnType<typeof createSceneFrame> | null = null

  beforeEach(() => {
    resetCreatureFxClock()
  })

  afterEach(() => {
    frames?.dispose()
    frames = null
    win?.restore()
    win = null
    raf?.restore()
    raf = null
    bindActiveHitStop(null)
    resetCreatureFxClock()
  })

  test("advances shared FX time from the atmosphere clock", () => {
    const atmosphere = new AtmosphereController()
    const now = { value: 0 }
    raf = stubRaf(now)
    win = stubWindow()
    const built = createHost({ atmosphere, reduced: () => false })
    frames = createSceneFrame(built.host)
    raf.runFrame(0.1)
    expect(CREATURE_FX_TIME_UNIFORM.value).toBeCloseTo(0.1, 6)
    raf.runFrame(0.2)
    expect(CREATURE_FX_TIME_UNIFORM.value).toBeCloseTo(0.2, 6)
    expect(CREATURE_FX_TIME_UNIFORM.value).toBe(atmosphere.update(0, false))
    expect(CREATURE_FX_REDUCED_UNIFORM.value).toBe(0)
    expect(built.renders()).toBe(2)
  })

  test("reduced motion freezes the shared FX clock while sheen stays available", () => {
    let reduced = false
    const atmosphere = new AtmosphereController()
    const now = { value: 0 }
    raf = stubRaf(now)
    win = stubWindow()
    const built = createHost({ atmosphere, reduced: () => reduced })
    frames = createSceneFrame(built.host)
    raf.runFrame(0.1)
    const frozen = CREATURE_FX_TIME_UNIFORM.value
    expect(frozen).toBeCloseTo(0.1, 6)
    reduced = true
    raf.runFrame(0.2)
    expect(CREATURE_FX_TIME_UNIFORM.value).toBe(frozen)
    expect(CREATURE_FX_REDUCED_UNIFORM.value).toBe(1)
    raf.runFrame(0.3)
    expect(CREATURE_FX_TIME_UNIFORM.value).toBe(frozen)
    expect(CREATURE_FX_REDUCED_UNIFORM.value).toBe(1)
    reduced = false
    raf.runFrame(0.4)
    expect(CREATURE_FX_TIME_UNIFORM.value).toBeGreaterThan(frozen)
    expect(CREATURE_FX_REDUCED_UNIFORM.value).toBe(0)
  })

  test("hidden-tab pause holds the shared clock and resume does not jump", () => {
    const atmosphere = new AtmosphereController()
    const now = { value: 0 }
    raf = stubRaf(now)
    win = stubWindow()
    const built = createHost({ atmosphere, reduced: () => false })
    frames = createSceneFrame(built.host)
    raf.runFrame(0.1)
    expect(CREATURE_FX_TIME_UNIFORM.value).toBeCloseTo(0.1, 6)
    expect(raf.pending()).toBe(true)
    frames.setPaused(true)
    expect(raf.pending()).toBe(false)
    const held = CREATURE_FX_TIME_UNIFORM.value
    frames.setPaused(false)
    expect(raf.pending()).toBe(true)
    raf.runFrame(30)
    expect(CREATURE_FX_TIME_UNIFORM.value).toBe(held)
    raf.runFrame(30.1)
    expect(CREATURE_FX_TIME_UNIFORM.value).toBeGreaterThan(held)
    expect(CREATURE_FX_TIME_UNIFORM.value - held).toBeLessThanOrEqual(0.11)
  })

  test("hit-stop holds the shared FX clock without a jump on release", () => {
    const atmosphere = new AtmosphereController()
    const now = { value: 0 }
    raf = stubRaf(now)
    win = stubWindow()
    const built = createHost({ atmosphere, reduced: () => false })
    frames = createSceneFrame(built.host)
    raf.runFrame(0.1)
    const held = CREATURE_FX_TIME_UNIFORM.value
    expect(held).toBeCloseTo(0.1, 6)
    bindActiveHitStop(() => true)
    raf.runFrame(0.2)
    raf.runFrame(0.3)
    expect(CREATURE_FX_TIME_UNIFORM.value).toBe(held)
    bindActiveHitStop(() => false)
    raf.runFrame(0.4)
    expect(CREATURE_FX_TIME_UNIFORM.value).toBeGreaterThan(held)
    expect(CREATURE_FX_TIME_UNIFORM.value - held).toBeLessThanOrEqual(0.11)
  })

  test("lightweight hosts without atmosphere leave FX uniforms inert", () => {
    const now = { value: 0 }
    raf = stubRaf(now)
    win = stubWindow()
    const built = createHost({ reduced: () => false })
    frames = createSceneFrame(built.host)
    raf.runFrame(1)
    expect(CREATURE_FX_TIME_UNIFORM.value).toBe(0)
    expect(CREATURE_FX_REDUCED_UNIFORM.value).toBe(0)
    expect(built.renders()).toBe(1)
  })

  test("dispose resets the shared creature FX clock to inert defaults", () => {
    const atmosphere = new AtmosphereController()
    const now = { value: 0 }
    raf = stubRaf(now)
    win = stubWindow()
    let reduced = false
    const built = createHost({ atmosphere, reduced: () => reduced })
    frames = createSceneFrame(built.host)
    raf.runFrame(0.1)
    expect(CREATURE_FX_TIME_UNIFORM.value).toBeGreaterThan(0)
    reduced = true
    raf.runFrame(0.2)
    expect(CREATURE_FX_REDUCED_UNIFORM.value).toBe(1)
    frames.dispose()
    expect(CREATURE_FX_TIME_UNIFORM.value).toBe(0)
    expect(CREATURE_FX_REDUCED_UNIFORM.value).toBe(0)
    expect(raf.pending()).toBe(false)
  })

  test("skips arenaSink.update while group.visible is false and resumes when visible", () => {
    const atmosphere = new AtmosphereController()
    const now = { value: 0 }
    raf = stubRaf(now)
    win = stubWindow()
    const group = { visible: false }
    const calls: Array<{ time: number; reduced?: boolean }> = []
    const sink: ArenaFrameSink = {
      group,
      update(time, reducedMotion) {
        calls.push({ time, reduced: reducedMotion })
      },
    }
    const built = createHost({
      atmosphere,
      reduced: () => false,
      arena: () => sink,
    })
    frames = createSceneFrame(built.host)

    raf.runFrame(0.1)
    raf.runFrame(0.2)
    expect(calls).toHaveLength(0)

    group.visible = true
    raf.runFrame(0.3)
    expect(calls).toHaveLength(1)
    expect(calls[0]?.time).toBeCloseTo(0.3, 6)
    expect(calls[0]?.reduced).toBe(false)

    group.visible = false
    raf.runFrame(0.4)
    expect(calls).toHaveLength(1)
  })

  test("treats lightweight arena sinks without group as visible", () => {
    const atmosphere = new AtmosphereController()
    const now = { value: 0 }
    raf = stubRaf(now)
    win = stubWindow()
    let calls = 0
    const sink: ArenaFrameSink = {
      update() {
        calls += 1
      },
    }
    const built = createHost({
      atmosphere,
      reduced: () => false,
      arena: () => sink,
    })
    frames = createSceneFrame(built.host)

    raf.runFrame(0.1)
    expect(calls).toBe(1)
  })

  test("skips pulseEnergy reads and passes zero energy to grade while hidden", () => {
    const atmosphere = new AtmosphereController()
    const now = { value: 0 }
    raf = stubRaf(now)
    win = stubWindow()
    const group = { visible: false }
    let pulseReads = 0
    const sink: ArenaFrameSink = {
      group,
      update() {},
      pulseEnergy() {
        pulseReads += 1
        return 0.75
      },
    }
    const gradeCalls: Array<{
      time: number
      reduced: boolean
      energy: number
    }> = []
    const grade = {
      current: {
        update(time: number, reduced: boolean, energy: number) {
          gradeCalls.push({ time, reduced, energy })
        },
        dispose() {},
      } as unknown as ArenaGrade,
    }
    const built = createHost({
      atmosphere,
      reduced: () => false,
      arena: () => sink,
      grade,
    })
    frames = createSceneFrame(built.host)

    raf.runFrame(0.1)
    expect(pulseReads).toBe(0)
    expect(gradeCalls).toHaveLength(1)
    expect(gradeCalls[0]).toEqual({ time: 0.1, reduced: false, energy: 0 })

    group.visible = true
    raf.runFrame(0.2)
    expect(pulseReads).toBe(1)
    expect(gradeCalls).toHaveLength(2)
    expect(gradeCalls[1]?.time).toBeCloseTo(0.2, 6)
    expect(gradeCalls[1]?.reduced).toBe(false)
    expect(gradeCalls[1]?.energy).toBe(0.75)

    group.visible = false
    raf.runFrame(0.3)
    expect(pulseReads).toBe(1)
    expect(gradeCalls).toHaveLength(3)
    expect(gradeCalls[2]?.energy).toBe(0)
  })
})
