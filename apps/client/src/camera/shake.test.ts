import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import * as THREE from "three"
import { createCameraShake } from "./shake"

function shakeRig() {
  const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 200)
  camera.position.set(1.5, 3.2, 8.4)
  const shake = createCameraShake({ camera })
  return { camera, shake }
}

function runShakeSequence(rig: ReturnType<typeof shakeRig>): number[][] {
  const positions: number[][] = []
  rig.shake.shake(0.35)
  for (let i = 0; i < 4; i++) {
    rig.shake.update(i * 0.05, 0.05, "arena")
    positions.push(rig.camera.position.toArray())
  }
  rig.shake.shake(0.5)
  for (let i = 4; i < 8; i++) {
    rig.shake.update(i * 0.05, 0.05, "arena")
    positions.push(rig.camera.position.toArray())
  }
  return positions
}

describe("deterministic camera shake (FR-2, AC-2)", () => {
  test("two fresh instances kicked identically produce identical camera positions", () => {
    const a = shakeRig()
    const b = shakeRig()
    expect(runShakeSequence(a)).toEqual(runShakeSequence(b))
  })

  test("clear resets the phase counter so a replay matches a fresh instance", () => {
    const rig = shakeRig()
    const first = runShakeSequence(rig)
    rig.shake.clear()
    rig.camera.position.set(1.5, 3.2, 8.4)
    const second = runShakeSequence(rig)
    expect(second).toEqual(first)
  })

  test("shake returns to its anchor once decayed and ignores non-arena modes", () => {
    const { camera, shake } = shakeRig()
    const anchor = camera.position.toArray()
    shake.shake(0.2)
    shake.update(0.1, 0.016, "ranch")
    expect(camera.position.toArray()).toEqual(anchor)
    shake.update(0.2, 1.0, "arena")
    expect(camera.position.toArray()).toEqual(anchor)
    expect(shake.active()).toBe(false)
  })

  test("consecutive kicks advance phase deterministically without Math.random", () => {
    const a = shakeRig()
    const b = shakeRig()
    a.shake.shake(0.4)
    a.shake.update(0.1, 0.016, "arena")
    const firstKick = a.camera.position.toArray()

    b.shake.shake(0.4)
    b.shake.clear()
    b.camera.position.set(1.5, 3.2, 8.4)
    b.shake.shake(0.4)
    b.shake.update(0.1, 0.016, "arena")
    expect(b.camera.position.toArray()).toEqual(firstKick)

    // Second kick on the same instance uses a different deterministic phase.
    a.shake.shake(0.4)
    a.camera.position.set(1.5, 3.2, 8.4)
    a.shake.update(0.1, 0.016, "arena")
    expect(a.camera.position.toArray()).not.toEqual(firstKick)
  })

  test("shake.ts contains no Math.random", () => {
    const source = readFileSync(join(import.meta.dir, "shake.ts"), "utf8")
    expect(source).not.toMatch(/Math\.random/)
  })
})
