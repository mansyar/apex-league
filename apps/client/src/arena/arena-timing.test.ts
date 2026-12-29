import { describe, expect, test } from "bun:test"
import * as THREE from "three"
import { buildArena } from "../arena"
import { AtmosphereController } from "../atmosphere/controller"
import { ARENA_CROWD_SWAY, setArenaCrowdTime } from "./crowd"

function crowdOf(handle: ReturnType<typeof buildArena>): THREE.InstancedMesh {
  const mesh = handle.group.children.find(
    (child) =>
      child instanceof THREE.InstancedMesh &&
      child.userData.arenaRole === "crowd",
  )
  if (!(mesh instanceof THREE.InstancedMesh)) {
    throw new Error("crowd instanced mesh missing")
  }
  return mesh
}

function uniformsOf(mesh: THREE.InstancedMesh): {
  uArenaTime: { value: number }
  uArenaSeed: { value: number }
  uArenaAmplitude: { value: number }
} {
  const material = mesh.material as THREE.MeshLambertMaterial
  return material.userData.arenaCrowdUniforms as {
    uArenaTime: { value: number }
    uArenaSeed: { value: number }
    uArenaAmplitude: { value: number }
  }
}

/** Simulate the scene frame clamp: resumed frame gets dt = 0. */
function frameStep(
  controller: AtmosphereController,
  handle: ReturnType<typeof buildArena>,
  dt: number,
  reducedMotion: boolean,
): number {
  const time = controller.update(dt, reducedMotion)
  handle.update(time, reducedMotion)
  return time
}

describe("arena ambient crowd timing", () => {
  test("freezes shader time under reduced motion without resetting", () => {
    const scene = new THREE.Scene()
    const handle = buildArena(scene)
    handle.setBlend(1)
    const controller = new AtmosphereController()
    const uniforms = uniformsOf(crowdOf(handle))

    const t1 = frameStep(controller, handle, 0.5, false)
    expect(t1).toBe(0.5)
    expect(uniforms.uArenaTime.value).toBe(0.5)

    const frozen = frameStep(controller, handle, 2.0, true)
    expect(frozen).toBe(0.5)
    expect(uniforms.uArenaTime.value).toBe(0.5)

    const stillFrozen = frameStep(controller, handle, 1.5, true)
    expect(stillFrozen).toBe(0.5)
    expect(uniforms.uArenaTime.value).toBe(0.5)

    const resumed = frameStep(controller, handle, 0.25, false)
    expect(resumed).toBeCloseTo(0.75, 12)
    expect(uniforms.uArenaTime.value).toBeCloseTo(0.75, 12)
    handle.dispose()
  })

  test("pause/resume has no snap because the resume frame carries dt = 0", () => {
    const scene = new THREE.Scene()
    const handle = buildArena(scene)
    handle.setBlend(1)
    const controller = new AtmosphereController()
    const uniforms = uniformsOf(crowdOf(handle))

    let time = frameStep(controller, handle, 0.1, false)
    time = frameStep(controller, handle, 0.1, false)
    expect(time).toBeCloseTo(0.2, 12)
    const pausedAt = uniforms.uArenaTime.value
    expect(pausedAt).toBeCloseTo(0.2, 12)

    // Hidden-tab pause: no frame updates; resume frame dt = 0.
    const resumeTime = frameStep(controller, handle, 0, false)
    expect(resumeTime).toBe(pausedAt)
    expect(uniforms.uArenaTime.value).toBe(pausedAt)

    const next = frameStep(controller, handle, 0.016, false)
    expect(next - resumeTime).toBeCloseTo(0.016, 12)
    expect(uniforms.uArenaTime.value).toBeCloseTo(0.216, 12)

    // Matches an uninterrupted stream bit-for-bit at the same elapsed time.
    const continuous = new AtmosphereController()
    const total = 0.1 + 0.1 + 0 + 0.016
    expect(continuous.update(total, false)).toBeCloseTo(next, 12)
    handle.dispose()
  })

  test("shader parameters are deterministic and time ignores bad values", () => {
    expect(Object.isFrozen(ARENA_CROWD_SWAY)).toBe(true)
    expect(ARENA_CROWD_SWAY.seed).toBeGreaterThanOrEqual(0)
    expect(ARENA_CROWD_SWAY.seed).toBeLessThan(1)
    expect(ARENA_CROWD_SWAY.amplitude).toBeGreaterThan(0)
    expect(ARENA_CROWD_SWAY.amplitude).toBeLessThan(0.1)
    expect(ARENA_CROWD_SWAY.speed).toBeGreaterThan(0)
    expect(ARENA_CROWD_SWAY.bobSpeed).toBeGreaterThan(0)

    const scene = new THREE.Scene()
    const handle = buildArena(scene)
    handle.setBlend(1)
    const crowd = crowdOf(handle)
    const uniforms = uniformsOf(crowd)
    expect(uniforms.uArenaSeed.value).toBe(ARENA_CROWD_SWAY.seed)
    expect(uniforms.uArenaAmplitude.value).toBe(ARENA_CROWD_SWAY.amplitude)
    expect(uniforms.uArenaTime.value).toBe(0)

    handle.update(Number.NaN)
    expect(uniforms.uArenaTime.value).toBe(0)
    handle.update(Number.POSITIVE_INFINITY)
    expect(uniforms.uArenaTime.value).toBe(0)
    handle.update(1.5)
    expect(uniforms.uArenaTime.value).toBe(1.5)
    handle.update(-1)
    expect(uniforms.uArenaTime.value).toBe(-1)
    setArenaCrowdTime(crowd, 2, true)
    expect(uniforms.uArenaTime.value).toBe(-1)
    handle.dispose()
  })

  test("update allocates nothing per frame and reuses buffers", () => {
    const scene = new THREE.Scene()
    const handle = buildArena(scene)
    handle.setBlend(1)
    const crowd = crowdOf(handle)
    const material = crowd.material as THREE.MeshLambertMaterial
    const uniforms = uniformsOf(crowd)
    const uniformRefs = {
      time: uniforms.uArenaTime,
      seed: uniforms.uArenaSeed,
      amplitude: uniforms.uArenaAmplitude,
    }
    const matrixBuffer = crowd.instanceMatrix.array
    const colorBuffer = crowd.instanceColor?.array
    const phaseBuffer = crowd.geometry.getAttribute("aCrowdPhase").array
    const instanceMatrix = crowd.instanceMatrix

    for (let i = 0; i < 240; i++) {
      const result = handle.update(i / 60)
      expect(result).toBeUndefined()
    }
    expect(uniforms.uArenaTime).toBe(uniformRefs.time)
    expect(uniforms.uArenaSeed).toBe(uniformRefs.seed)
    expect(uniforms.uArenaAmplitude).toBe(uniformRefs.amplitude)
    expect(uniforms.uArenaTime.value).toBeCloseTo(239 / 60, 10)
    expect(crowd.instanceMatrix).toBe(instanceMatrix)
    expect(crowd.instanceMatrix.array).toBe(matrixBuffer)
    expect(crowd.instanceColor?.array).toBe(colorBuffer)
    expect(crowd.geometry.getAttribute("aCrowdPhase").array).toBe(phaseBuffer)
    expect(material.userData.arenaCrowdUniforms).toBe(uniforms)

    // Updating time must not re-upload the static instance payload.
    const version = crowd.instanceMatrix.version
    const phaseVersion = (
      crowd.geometry.getAttribute(
        "aCrowdPhase",
      ) as THREE.InstancedBufferAttribute
    ).version
    handle.update(99)
    expect(crowd.instanceMatrix.version).toBe(version)
    expect(
      (
        crowd.geometry.getAttribute(
          "aCrowdPhase",
        ) as THREE.InstancedBufferAttribute
      ).version,
    ).toBe(phaseVersion)
    handle.dispose()
  })

  test("keeps arena facade and swap lifecycle contracts intact", () => {
    const scene = new THREE.Scene()
    const handle = buildArena(scene)
    expect(handle.group.name).toBe("arena")
    expect(typeof handle.setBlend).toBe("function")
    expect(typeof handle.dispose).toBe("function")
    expect(typeof handle.update).toBe("function")
    handle.setBlend(1)
    handle.update(2.25)
    const uniforms = uniformsOf(crowdOf(handle))
    expect(uniforms.uArenaTime.value).toBe(2.25)
    handle.setBlend(0)
    expect(handle.group.visible).toBe(false)
    handle.update(3.5)
    expect(uniforms.uArenaTime.value).toBe(2.25)
    handle.dispose()
    expect(scene.children).toHaveLength(0)
    expect(() => handle.dispose()).not.toThrow()
  })
})
