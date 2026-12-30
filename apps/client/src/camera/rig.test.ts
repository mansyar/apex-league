import { describe, expect, test } from "bun:test"
import * as THREE from "three"

import {
  safeSpectatorKoZoom,
  spectatorFraming,
  type TrackedFraming,
  trackedActionFraming,
  trackedFrameContainsPair,
} from "../scene-logic/framing"
import {
  ACTION_FRAMING,
  BASE_FOV,
  MAX_ARENA_SHAKE,
  SPECTATOR_KO_ZOOM,
  SPECTATOR_SHAKE_SCALE,
  spectatorKoTarget,
} from "./presets"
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

const CONTAINMENT_VIEWPORTS = [
  { width: 1280, height: 720 },
  { width: 393, height: 852 },
  { width: 852, height: 393 },
] as const

const MEASURED_RAY = { height: 0.073514, radius: 0.136 }
const MEASURED_DRAKE = { height: 0.364, radius: 0.208 }
const MEASURED_GOLEM = { height: 0.450545, radius: 0.236 }

function isBoxContained(
  camera: THREE.PerspectiveCamera,
  p: { x: number; z: number },
  body: { height: number; radius: number },
): boolean {
  camera.updateMatrixWorld()
  for (const dx of [-body.radius, body.radius]) {
    for (const dz of [-body.radius, body.radius]) {
      for (const y of [0, body.height]) {
        const ndc = new THREE.Vector3(p.x + dx, y, p.z + dz).project(camera)
        if (Math.abs(ndc.x) > 1 + 1e-6 || Math.abs(ndc.y) > 1 + 1e-6) {
          return false
        }
      }
    }
  }
  return true
}

function spectatorBasePos(aspect: number): THREE.Vector3 {
  const f = spectatorFraming(aspect)
  return new THREE.Vector3(
    f.targetX + f.radius * Math.cos(f.elevation) * Math.sin(f.azimuth),
    f.targetY + f.radius * Math.sin(f.elevation),
    f.targetZ + f.radius * Math.cos(f.elevation) * Math.cos(f.azimuth),
  )
}

describe("felt arena shake (FR-3, AC-3)", () => {
  test("MAX_ARENA_SHAKE sits in [0.06, 0.09] with crisp ~200-250ms decay", () => {
    expect(MAX_ARENA_SHAKE).toBeGreaterThanOrEqual(0.06)
    expect(MAX_ARENA_SHAKE).toBeLessThanOrEqual(0.09)

    const camera = new THREE.PerspectiveCamera(BASE_FOV, 1280 / 720, 0.1, 200)
    const rig = createOrbitCamera(camera, fakeCanvas(1280, 720))
    rig.setArenaStyle("spectator")
    rig.setMode("arena")
    const base = spectatorBasePos(1280 / 720)

    rig.shake(1)
    // First 60fps frame after kick must stay clearly perceptible (not decayed away).
    rig.updateArena(0.05, 1 / 60, false)
    const frame1 = camera.position.distanceTo(base)
    expect(frame1).toBeGreaterThan(0.01)
    expect(frame1).toBeLessThanOrEqual(
      MAX_ARENA_SHAKE * SPECTATOR_SHAKE_SCALE * Math.hypot(1, 0.6) + 1e-6,
    )

    // After ~0.26 s the punch settles cleanly to zero with no residual drift.
    for (let i = 0; i < 16; i++) rig.updateArena(0.07 + i / 60, 1 / 60, false)
    expect(camera.position.distanceTo(base)).toBeLessThan(1e-6)
    rig.dispose()
  })

  test("max shake keeps both fighters contained across desktop and phone", () => {
    const a = { x: -1.6, z: 0 }
    const b = { x: 1.6, z: 0 }
    for (const style of ["broadcast", "spectator"] as const) {
      for (const vp of CONTAINMENT_VIEWPORTS) {
        const aspect = vp.width / vp.height
        const camera = new THREE.PerspectiveCamera(BASE_FOV, aspect, 0.1, 200)
        const rig = createOrbitCamera(camera, fakeCanvas(vp.width, vp.height))
        rig.setArenaStyle(style)
        rig.setMode("arena")
        rig.applyDirectorIntent({
          look: { x: 0, y: 0.7, z: 0 },
          radiusMult: 1,
          azimuthDelta: 0,
          elevationDelta: 0,
          cut: false,
          focusA: { x: a.x, y: 0, z: a.z },
          focusB: { x: b.x, y: 0, z: b.z },
          heightA: MEASURED_RAY.height,
          heightB: MEASURED_GOLEM.height,
          bodyRadiusA: MEASURED_RAY.radius,
          bodyRadiusB: MEASURED_GOLEM.radius,
        })
        if (style === "broadcast") {
          rig.updateArena(0, 1 / 60, false)
          rig.updateArena(0.8, 1 / 60, false)
          rig.resize(vp.width, vp.height)
        }
        rig.shake(10)
        for (let i = 0; i < 12; i++) {
          rig.updateArena(1 + i / 60, 1 / 60, false)
          expect(isBoxContained(camera, a, MEASURED_RAY)).toBe(true)
          expect(isBoxContained(camera, b, MEASURED_GOLEM)).toBe(true)
        }
        rig.dispose()
      }
    }
  })
})

describe("spectator full-motion shake & KO slow-zoom (FR-4, AC-4)", () => {
  test("spectatorKoTarget smoothsteps progress and clamps safely", () => {
    expect(spectatorKoTarget(undefined)).toBe(0)
    expect(spectatorKoTarget(0)).toBe(0)
    expect(spectatorKoTarget(-1)).toBe(0)
    expect(spectatorKoTarget(Number.NaN)).toBe(0)
    expect(spectatorKoTarget(0.5)).toBeCloseTo(SPECTATOR_KO_ZOOM * 0.5, 6)
    expect(spectatorKoTarget(1)).toBeCloseTo(SPECTATOR_KO_ZOOM, 6)
    expect(spectatorKoTarget(2)).toBeCloseTo(SPECTATOR_KO_ZOOM, 6)
  })

  test("safeSpectatorKoZoom returns 0 rather than cropping extreme pairs", () => {
    expect(
      safeSpectatorKoZoom(
        1,
        1280 / 720,
        { x: -3.2, z: -2.4 },
        { x: 3.2, z: 2.4 },
        MEASURED_GOLEM.height,
        MEASURED_GOLEM.height,
        MEASURED_GOLEM.radius,
        MEASURED_GOLEM.radius,
      ),
    ).toBe(0)
    expect(
      safeSpectatorKoZoom(
        1,
        1280 / 720,
        { x: -1.6, z: 0 },
        { x: 1.6, z: 0 },
        MEASURED_RAY.height,
        MEASURED_DRAKE.height,
        MEASURED_RAY.radius,
        MEASURED_DRAKE.radius,
      ),
    ).toBeCloseTo(SPECTATOR_KO_ZOOM, 6)
  })

  test("full-motion spectator keeps neutral wide framing, zooms on KO, and stays static when reduced", () => {
    const a = { x: -1.6, z: 0 }
    const b = { x: 1.6, z: 0 }
    for (const vp of CONTAINMENT_VIEWPORTS) {
      const aspect = vp.width / vp.height
      const basePos = spectatorBasePos(aspect)
      const baseFrame = spectatorFraming(aspect)
      const camera = new THREE.PerspectiveCamera(BASE_FOV, aspect, 0.1, 200)
      const rig = createOrbitCamera(camera, fakeCanvas(vp.width, vp.height))
      rig.setArenaStyle("spectator")
      rig.setMode("arena")

      // Neutral combat stays at exact wide base framing.
      rig.applyDirectorIntent({
        look: { x: 0, y: 0.7, z: 0 },
        radiusMult: 1,
        azimuthDelta: 0.1,
        elevationDelta: 0,
        cut: false,
        koProgress: 0,
        focusA: { x: a.x, y: 0, z: a.z },
        focusB: { x: b.x, y: 0, z: b.z },
        heightA: MEASURED_RAY.height,
        heightB: MEASURED_DRAKE.height,
        bodyRadiusA: MEASURED_RAY.radius,
        bodyRadiusB: MEASURED_DRAKE.radius,
      })
      rig.updateArena(0.1, 1 / 60, false)
      expect(camera.position.distanceTo(basePos)).toBeLessThan(1e-6)
      expect(camera.fov).toBeCloseTo(baseFrame.fov, 6)

      // Full-motion KO slowly zooms in without cropping either fighter.
      const look = new THREE.Vector3(
        baseFrame.targetX,
        baseFrame.targetY,
        baseFrame.targetZ,
      )
      for (let i = 0; i < 12; i++) {
        rig.applyDirectorIntent({
          look: { x: b.x, y: 0.7, z: b.z },
          radiusMult: 1,
          azimuthDelta: 0.4,
          elevationDelta: 0.08,
          cut: false,
          koProgress: 1,
          focusA: { x: a.x, y: 0, z: a.z },
          focusB: { x: b.x, y: 0, z: b.z },
          heightA: MEASURED_RAY.height,
          heightB: MEASURED_DRAKE.height,
          bodyRadiusA: MEASURED_RAY.radius,
          bodyRadiusB: MEASURED_DRAKE.radius,
        })
        rig.updateArena(0.2 + i / 60, 1 / 60, false)
        expect(isBoxContained(camera, a, MEASURED_RAY)).toBe(true)
        expect(isBoxContained(camera, b, MEASURED_DRAKE)).toBe(true)
      }
      const zoomedDist = camera.position.distanceTo(look)
      expect(zoomedDist).toBeLessThan(baseFrame.radius - 0.1)
      expect(zoomedDist).toBeGreaterThanOrEqual(
        baseFrame.radius * (1 - SPECTATOR_KO_ZOOM) - 1e-6,
      )

      // Reduced motion suppresses both KO zoom and shake immediately.
      rig.shake(10)
      rig.updateArena(0.5, 1 / 60, true)
      expect(camera.position.distanceTo(basePos)).toBeLessThan(1e-6)

      // New fight (mode round-trip) starts unzoomed at exact wide framing.
      rig.setMode("ranch")
      rig.setMode("arena")
      expect(camera.position.distanceTo(basePos)).toBeLessThan(1e-6)
      rig.dispose()
    }
  })

  test("rapid rematch (<400 ms) clears stale KO directorIntent on setMode", () => {
    const aspect = 1280 / 720
    const basePos = spectatorBasePos(aspect)
    const camera = new THREE.PerspectiveCamera(BASE_FOV, aspect, 0.1, 200)
    const rig = createOrbitCamera(camera, fakeCanvas(1280, 720))
    rig.setArenaStyle("spectator")
    rig.setMode("arena")
    rig.applyDirectorIntent({
      look: { x: 1.6, y: 0.7, z: 0 },
      radiusMult: 1,
      azimuthDelta: 0,
      elevationDelta: 0,
      cut: false,
      koProgress: 1,
      focusA: { x: -1.6, y: 0, z: 0 },
      focusB: { x: 1.6, y: 0, z: 0 },
      heightA: MEASURED_RAY.height,
      heightB: MEASURED_DRAKE.height,
      bodyRadiusA: MEASURED_RAY.radius,
      bodyRadiusB: MEASURED_DRAKE.radius,
    })
    rig.updateArena(0.1, 1 / 60, false)
    expect(camera.position.distanceTo(basePos)).toBeGreaterThan(0.01)

    // Immediate rematch while intentAt is still fresh (<400 ms).
    rig.setMode("ranch")
    rig.setMode("arena")
    rig.updateArena(0.2, 1 / 60, false)
    expect(camera.position.distanceTo(basePos)).toBeLessThan(1e-6)
    rig.dispose()
  })

  test("portrait camera shake offsets camera-local right, not look axis", () => {
    const aspect = 393 / 852
    const basePos = spectatorBasePos(aspect)
    const camera = new THREE.PerspectiveCamera(BASE_FOV, aspect, 0.1, 200)
    const rig = createOrbitCamera(camera, fakeCanvas(393, 852))
    rig.setArenaStyle("spectator")
    rig.setMode("arena")
    rig.shake(1)
    rig.updateArena(0.06, 1 / 60, false)
    const delta = camera.position.clone().sub(basePos)
    const fwdX = -basePos.x
    const fwdZ = -basePos.z
    const fwdLen = Math.hypot(fwdX, fwdZ)
    expect(Math.abs(delta.z)).toBeGreaterThan(0.01)
    expect(Math.abs(delta.x)).toBeLessThan(1e-4)
    expect(Math.abs((delta.x * fwdX + delta.z * fwdZ) / fwdLen)).toBeLessThan(
      1e-6,
    )
    rig.dispose()
  })
})
