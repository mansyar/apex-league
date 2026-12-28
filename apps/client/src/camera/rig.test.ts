import { describe, expect, test } from "bun:test"
import * as THREE from "three"

import {
  type TrackedFraming,
  trackedActionFraming,
  trackedFrameContainsPair,
} from "../scene-logic/framing"
import { ACTION_FRAMING, BASE_FOV } from "./presets"
import { createOrbitCamera } from "./rig"

Object.defineProperty(globalThis, "window", {
  value: { addEventListener() {}, removeEventListener() {} },
  configurable: true,
})

function fakeCanvas(width: number, height: number): HTMLElement {
  return {
    clientWidth: width,
    clientHeight: height,
    addEventListener() {},
    removeEventListener() {},
  } as unknown as HTMLElement
}

function poseFrom(
  frame: TrackedFraming,
  position: THREE.Vector3,
  look: THREE.Vector3,
): TrackedFraming {
  const delta = position.clone().sub(look)
  const radius = delta.length()
  return {
    ...frame,
    azimuth: Math.atan2(delta.x, delta.z),
    elevation: Math.asin(delta.y / radius),
    radius,
    targetX: look.x,
    targetY: look.y,
    targetZ: look.z,
  }
}

describe("arena camera guard", () => {
  test("snaps a cropped mid-glide pose to the contained director pose", () => {
    const aspect = 1280 / 720
    const camera = new THREE.PerspectiveCamera(BASE_FOV, aspect, 0.1, 200)
    const rig = createOrbitCamera(camera, fakeCanvas(1280, 720))
    const a = { x: -1.6, z: 0 }
    const b = { x: 1.6, z: 0 }
    const heightA = 0.52
    const heightB = 0.39
    const radiusA = 0.236
    const radiusB = 0.236
    rig.setMode("arena")
    rig.applyDirectorIntent({
      look: { x: 0, y: ACTION_FRAMING.targetY, z: 0 },
      radiusMult: 1,
      azimuthDelta: 0,
      elevationDelta: 0,
      cut: false,
      focusA: { x: a.x, y: 0, z: a.z },
      focusB: { x: b.x, y: 0, z: b.z },
      heightA,
      heightB,
      bodyRadiusA: radiusA,
      bodyRadiusB: radiusB,
    })
    // Clear the 0.75 s establishing beat.
    rig.updateArena(0, 1 / 60, false)
    rig.updateArena(0.8, 1 / 60, false)

    const frame = trackedActionFraming(
      aspect,
      a,
      b,
      {
        azimuth: ACTION_FRAMING.azimuth,
        elevation: ACTION_FRAMING.elevation,
        targetY: ACTION_FRAMING.targetY,
        fov: BASE_FOV,
        margin: ACTION_FRAMING.margin,
        minRadius: ACTION_FRAMING.minRadius,
        maxRadius: ACTION_FRAMING.maxRadius,
      },
      heightA,
      heightB,
      undefined,
      radiusA,
      radiusB,
    )
    const look = new THREE.Vector3(frame.targetX, frame.targetY, frame.targetZ)
    const desired = new THREE.Vector3(
      frame.targetX +
        frame.radius * Math.cos(frame.elevation) * Math.sin(frame.azimuth),
      frame.targetY + frame.radius * Math.sin(frame.elevation),
      frame.targetZ +
        frame.radius * Math.cos(frame.elevation) * Math.cos(frame.azimuth),
    )
    expect(
      trackedFrameContainsPair(
        frame,
        aspect,
        a,
        b,
        heightA,
        heightB,
        radiusA,
        radiusB,
      ),
    ).toBe(true)

    // Interpolated mid-glide pose: close enough to crop the pair while the
    // destination pose still contains it.
    const cropped = look.clone().add(new THREE.Vector3(-1.1, 0.5, 0.3))
    expect(
      trackedFrameContainsPair(
        poseFrom(frame, cropped, look),
        aspect,
        a,
        b,
        heightA,
        heightB,
        radiusA,
        radiusB,
      ),
    ).toBe(false)
    camera.position.copy(cropped)
    camera.lookAt(look)

    rig.updateArena(0.82, 0.001, false)
    expect(camera.position.distanceTo(desired)).toBeLessThan(1e-6)
    expect(
      trackedFrameContainsPair(
        poseFrom(frame, camera.position, look),
        aspect,
        a,
        b,
        heightA,
        heightB,
        radiusA,
        radiusB,
      ),
    ).toBe(true)
    rig.dispose()
  })
})
