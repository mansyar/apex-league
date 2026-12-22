import { describe, expect, test } from "bun:test"
import * as THREE from "three"
import type { CreatureDissolveHandle } from "../creature-fx"
import {
  advanceEvolutionFx,
  applyEvolutionFx,
  beginEvolutionFx,
  cancelRanchEvolution,
  clearRanchEvolution,
  createEvolutionFxState,
  dissolveEvolutionFx,
  EVOLUTION_RECONSTRUCT_TIME,
  failEvolutionFxHandoff,
  markEvolutionFxSwap,
  mountEvolutionFxRig,
  resetEvolutionFx,
  syncRanchEvolutionFx,
} from "./evolution-fx"
import { createRanchState } from "./state"
import type { RanchMotionDeps } from "./types"

const deps: RanchMotionDeps = {
  scene: new THREE.Scene(),
  disposeGroup: () => {},
  onCreatureMoved: () => {},
  pileX: 0,
  pileZ: 0,
}

function fakeTarget(): CreatureDissolveHandle & {
  dissolves: number[]
  reconstructs: number[]
} {
  const dissolves: number[] = []
  const reconstructs: number[] = []
  let dissolve = 0
  let reconstruct = 0
  let disposed = false
  return {
    dissolves,
    reconstructs,
    get dissolve() {
      return dissolve
    },
    get reconstruct() {
      return reconstruct
    },
    get disposed() {
      return disposed
    },
    setDissolve(value: number) {
      dissolve = value
      dissolves.push(value)
    },
    setReconstruct(value: number) {
      reconstruct = value
      reconstructs.push(value)
    },
    reset() {
      dissolve = 0
      reconstruct = 0
    },
    dispose() {
      disposed = true
      dissolve = 0
      reconstruct = 0
    },
  }
}

describe("evolution dissolve/reconstruct envelope", () => {
  test("starts inert at zero", () => {
    const fx = createEvolutionFxState()
    expect(fx).toEqual({
      phase: "idle",
      dissolve: 0,
      reconstruct: 0,
      elapsed: 0,
    })
  })

  test("baby-to-juvenile: dissolves across glow, holds at swap, reconstructs in", () => {
    const fx = createEvolutionFxState()
    beginEvolutionFx(fx, "growth", false)
    expect(fx.phase).toBe("dissolving")
    // Walk frames never dissolve; non-glow phases are ignored.
    dissolveEvolutionFx(fx, "walk", 0)
    expect(fx.dissolve).toBe(0)
    dissolveEvolutionFx(fx, "glow", 0.25)
    const first = fx.dissolve
    expect(first).toBeGreaterThan(0)
    expect(first).toBeLessThan(0.5)
    dissolveEvolutionFx(fx, "glow", 0.5)
    expect(fx.dissolve).toBeCloseTo(0.5, 5)
    // Monotonic even when progress regresses.
    dissolveEvolutionFx(fx, "glow", 0.25)
    expect(fx.dissolve).toBeCloseTo(0.5, 5)
    dissolveEvolutionFx(fx, "glow", 1)
    expect(fx.dissolve).toBeCloseTo(1, 5)

    markEvolutionFxSwap(fx)
    expect(fx.phase).toBe("awaiting-mount")
    expect(fx.dissolve).toBe(1)
    expect(fx.reconstruct).toBe(0)
    // Reconstruct does not advance while the outgoing rig is still mounted.
    advanceEvolutionFx(fx, 1 / 60, false)
    expect(fx.reconstruct).toBe(0)

    expect(mountEvolutionFxRig(fx, false)).toBe(true)
    expect(fx.phase).toBe("reconstructing")
    expect(fx.dissolve).toBe(0)
    expect(fx.reconstruct).toBe(1)

    advanceEvolutionFx(fx, 1 / 60, false)
    const afterOne = fx.reconstruct
    expect(afterOne).toBeGreaterThan(0)
    expect(afterOne).toBeLessThan(1)
    advanceEvolutionFx(fx, 1 / 60, false)
    expect(fx.reconstruct).toBeLessThan(afterOne)
    expect(fx.reconstruct).toBeGreaterThanOrEqual(0)

    // 0.6s at 60fps finishes exactly and drops inert.
    const rest = Math.ceil(EVOLUTION_RECONSTRUCT_TIME * 60)
    for (let i = 0; i < rest; i++) {
      advanceEvolutionFx(fx, 1 / 60, false)
    }
    expect(fx).toEqual({
      phase: "idle",
      dissolve: 0,
      reconstruct: 0,
      elapsed: 0,
    })
  })

  test("juvenile-to-champion: same envelope, deterministic and inert after settle", () => {
    const runPath = () => {
      const fx = createEvolutionFxState()
      beginEvolutionFx(fx, "growth", false)
      dissolveEvolutionFx(fx, "glow", 0.75)
      markEvolutionFxSwap(fx)
      mountEvolutionFxRig(fx, false)
      const samples: number[] = []
      for (let i = 0; i < 20; i++) {
        advanceEvolutionFx(fx, 1 / 60, false)
        samples.push(fx.reconstruct)
      }
      return { fx, samples }
    }
    const a = runPath()
    const b = runPath()
    expect(a.samples).toEqual(b.samples)
    for (const sample of a.samples) {
      expect(Number.isFinite(sample)).toBe(true)
      expect(sample).toBeGreaterThanOrEqual(0)
      expect(sample).toBeLessThanOrEqual(1)
    }
    resetEvolutionFx(a.fx)
    expect(a.fx.phase).toBe("idle")
    expect(a.fx.dissolve).toBe(0)
    expect(a.fx.reconstruct).toBe(0)
  })

  test("reduced motion stays inert on both growth transitions", () => {
    const fx = createEvolutionFxState()
    beginEvolutionFx(fx, "growth", true)
    expect(fx.phase).toBe("idle")
    dissolveEvolutionFx(fx, "glow", 1)
    markEvolutionFxSwap(fx)
    expect(mountEvolutionFxRig(fx, true)).toBe(false)
    advanceEvolutionFx(fx, 1 / 60, true)
    expect(fx.dissolve).toBe(0)
    expect(fx.reconstruct).toBe(0)
    // Toggling reduced mid-reconstruct resets inert immediately.
    beginEvolutionFx(fx, "growth", false)
    dissolveEvolutionFx(fx, "glow", 1)
    markEvolutionFxSwap(fx)
    mountEvolutionFxRig(fx, false)
    advanceEvolutionFx(fx, 1 / 60, false)
    advanceEvolutionFx(fx, 1 / 60, true)
    expect(fx.phase).toBe("idle")
    expect(fx.dissolve).toBe(0)
    expect(fx.reconstruct).toBe(0)
  })

  test("send-off never dissolves or reconstructs", () => {
    const fx = createEvolutionFxState()
    beginEvolutionFx(fx, "send-off", false)
    expect(fx.phase).toBe("idle")
    dissolveEvolutionFx(fx, "glow", 1)
    markEvolutionFxSwap(fx)
    expect(fx.dissolve).toBe(0)
    expect(fx.reconstruct).toBe(0)
    expect(mountEvolutionFxRig(fx, false)).toBe(false)
    advanceEvolutionFx(fx, 1 / 60, false)
    expect(fx).toEqual({
      phase: "idle",
      dissolve: 0,
      reconstruct: 0,
      elapsed: 0,
    })
  })

  test("hidden-tab dt pause and oversized/negative dt stay finite and clamped", () => {
    const fx = createEvolutionFxState()
    beginEvolutionFx(fx, "growth", false)
    markEvolutionFxSwap(fx)
    mountEvolutionFxRig(fx, false)
    // Hidden-tab resume frame reports dt 0: hold the current reconstruction.
    advanceEvolutionFx(fx, 0, false)
    expect(fx.reconstruct).toBe(1)
    // Oversized dt advances by at most 0.1s.
    advanceEvolutionFx(fx, 5, false)
    expect(fx.elapsed).toBeCloseTo(0.1, 5)
    expect(fx.reconstruct).toBeLessThan(1)
    expect(fx.reconstruct).toBeGreaterThan(0.9)
    const held = fx.reconstruct
    advanceEvolutionFx(fx, Number.NaN, false)
    advanceEvolutionFx(fx, Number.POSITIVE_INFINITY, false)
    advanceEvolutionFx(fx, -2, false)
    expect(fx.reconstruct).toBe(held)
    // Excessively large total still converges to inert.
    for (let i = 0; i < 20; i++) advanceEvolutionFx(fx, 5, false)
    expect(fx.phase).toBe("idle")
    expect(fx.dissolve).toBe(0)
    expect(fx.reconstruct).toBe(0)
  })

  test("failed or superseded handoff restores the mounted rig visible", () => {
    const fx = createEvolutionFxState()
    beginEvolutionFx(fx, "growth", false)
    dissolveEvolutionFx(fx, "glow", 1)
    markEvolutionFxSwap(fx)
    failEvolutionFxHandoff(fx)
    expect(fx.dissolve).toBe(0)
    expect(fx.reconstruct).toBe(0)
    expect(fx.phase).toBe("idle")

    beginEvolutionFx(fx, "growth", false)
    markEvolutionFxSwap(fx)
    mountEvolutionFxRig(fx, false)
    advanceEvolutionFx(fx, 1 / 60, false)
    failEvolutionFxHandoff(fx)
    expect(fx.reconstruct).toBe(0)
    expect(fx.phase).toBe("idle")
  })

  test("non-finite progress never yields NaN/Infinity", () => {
    const fx = createEvolutionFxState()
    beginEvolutionFx(fx, "growth", false)
    for (const progress of [Number.NaN, Number.POSITIVE_INFINITY, -1, 2]) {
      dissolveEvolutionFx(fx, "glow", progress)
      expect(Number.isFinite(fx.dissolve)).toBe(true)
      expect(fx.dissolve).toBeGreaterThanOrEqual(0)
      expect(fx.dissolve).toBeLessThanOrEqual(1)
    }
  })

  test("apply writes to a target once per side and tolerates null", () => {
    const fx = createEvolutionFxState()
    const target = fakeTarget()
    applyEvolutionFx(null, fx)
    applyEvolutionFx(target, fx)
    beginEvolutionFx(fx, "growth", false)
    dissolveEvolutionFx(fx, "glow", 0.5)
    applyEvolutionFx(target, fx)
    expect(target.dissolves).toEqual([0, 0.5])
    expect(target.reconstructs).toEqual([0, 0])
  })

  test("sync and clear reset the mounted handle and day latch; cancel settles idle callback", () => {
    const s = createRanchState(deps)
    const target = fakeTarget()
    s.creatureDissolve = target
    s.evolutionDay = 3
    s.day = 3
    s.evolutionSwap = {
      archetypeId: "draconic",
      seed: 1,
      stage: "juvenile",
      branch: null,
    }
    beginEvolutionFx(s.evolutionFx, "growth", false)
    dissolveEvolutionFx(s.evolutionFx, "glow", 1)
    syncRanchEvolutionFx(s)
    expect(target.dissolves[target.dissolves.length - 1]).toBe(1)

    let done = 0
    s.evolutionDone = () => {
      done++
    }
    clearRanchEvolution(s)
    expect(s.evolutionSwap).toBeNull()
    expect(s.evolutionDay).toBe(-1)
    expect(s.evolutionFx.dissolve).toBe(0)
    expect(s.evolutionFx.reconstruct).toBe(0)
    expect(target.dissolves[target.dissolves.length - 1]).toBe(0)
    expect(target.reconstructs[target.reconstructs.length - 1]).toBe(0)
    // clear does not fire a callback on its own.
    expect(done).toBe(0)
    expect(s.evolutionDone).not.toBeNull()

    // Cancelling while not owned by the frame settles the pending callback.
    cancelRanchEvolution(s)
    expect(done).toBe(1)
    expect(s.evolutionDone).toBeNull()
  })
})
