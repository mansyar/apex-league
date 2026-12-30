import { describe, expect, test } from "bun:test"
import { Group, PerspectiveCamera, Vector3 } from "three"

import { ARENA_HALF_X, ARENA_HALF_Z } from "../arena-scale"
import {
  ACTION_FRAMING,
  ARENA_FRAMING,
  MAX_ARENA_SHAKE,
  SPECTATOR_KO_ZOOM,
  SPECTATOR_SHAKE_PAD,
  SPECTATOR_SHAKE_SCALE,
} from "../camera/presets"
import { createOrbitCamera } from "../camera/rig"
import { nextShot } from "../director"
import { buildSpot } from "../roster"
import {
  arenaFramingAdjust,
  establishingFraming,
  type SpectatorFraming,
  safeSpectatorKoZoom,
  spectatorFraming,
  type TrackedFraming,
  trackedActionFraming,
  trackedFrameContainsPair,
} from "../scene-logic"

// The orbit input binds its gesture handlers to `window`. Bun's test
// runtime has no DOM, so give it a no-op host before constructing a rig.
Object.defineProperty(globalThis, "window", {
  value: { addEventListener() {}, removeEventListener() {} },
  configurable: true,
})

/**
 * F6 (responsive_foundation_20261013): the broadcast framing was tuned on
 * a wide desktop viewport. On narrow/portrait viewports the fixed radius
 * + vertical FOV crop the stage corners out of frame. The adjustment
 * backs the camera off and widens the lens as the aspect narrows, with
 * caps so a phone never ends up with an absurd telescope shot.
 *
 * The corners are the painted arena itself (`ARENA_BOUNDS` at the
 * presentation scale), so this pins the promise that no fighter can stand
 * outside the paint *and* outside the shot.
 */

/** The arena corners at the presentation scale, plus head height. */
const ARENA_CORNERS = [
  [ARENA_HALF_X, 0, ARENA_HALF_Z],
  [-ARENA_HALF_X, 0, ARENA_HALF_Z],
  [ARENA_HALF_X, 0, -ARENA_HALF_Z],
  [-ARENA_HALF_X, 0, -ARENA_HALF_Z],
  [0, 1.4, 0], // fighter head height at center
] as const

const BASE = { azimuth: 0.12, elevation: 0.55, radius: 12.5, targetY: 0.9 }
const BASE_FOV = 45

/** Project a world point through an orbit camera; returns NDC xy. */
function project(
  aspect: number,
  fov: number,
  radius: number,
  point: readonly number[],
): { x: number; y: number } {
  const cam = new PerspectiveCamera(fov, aspect, 0.1, 100)
  cam.position.set(
    radius * Math.cos(BASE.elevation) * Math.sin(BASE.azimuth),
    BASE.targetY + radius * Math.sin(BASE.elevation),
    radius * Math.cos(BASE.elevation) * Math.cos(BASE.azimuth),
  )
  cam.lookAt(0, BASE.targetY, 0)
  cam.updateProjectionMatrix()
  cam.updateMatrixWorld()
  const vec = new Vector3(point[0], point[1], point[2])
  vec.project(cam)
  return { x: vec.x, y: vec.y }
}

describe("arena framing — aspect compensation", () => {
  test("landscape keeps the broadcast framing untouched", () => {
    for (const aspect of [16 / 9, 1.6, 1.3]) {
      const adj = arenaFramingAdjust(aspect)
      expect(adj.radiusMult).toBe(1)
      expect(adj.fovAdd).toBe(0)
    }
  })

  test("portrait and tablet aspects get compensation", () => {
    for (const aspect of [768 / 1024, 390 / 844]) {
      const adj = arenaFramingAdjust(aspect)
      expect(adj.radiusMult).toBeGreaterThan(1)
      expect(adj.fovAdd).toBeGreaterThan(0)
    }
  })

  test("compensation grows monotonically as the aspect narrows", () => {
    let prevMult = 0
    let prevFov = -1
    for (let aspect = 1.19; aspect > 0.4; aspect -= 0.05) {
      const adj = arenaFramingAdjust(aspect)
      expect(adj.radiusMult).toBeGreaterThanOrEqual(prevMult)
      expect(adj.fovAdd).toBeGreaterThanOrEqual(prevFov)
      prevMult = adj.radiusMult
      prevFov = adj.fovAdd
    }
  })

  test("compensation is capped so phones get a usable shot", () => {
    for (const aspect of [0.5, 0.46, 0.2, 0]) {
      const adj = arenaFramingAdjust(aspect)
      expect(adj.radiusMult).toBeLessThanOrEqual(1.5)
      expect(adj.fovAdd).toBeLessThanOrEqual(12)
      expect(Number.isFinite(adj.radiusMult)).toBe(true)
      expect(Number.isFinite(adj.fovAdd)).toBe(true)
    }
  })

  test("uncompensated framing crops the stage at phone portrait", () => {
    // The bug this track fixes: base framing at 390x844 pushes a stage
    // corner out of frame.
    const aspect = 390 / 844
    let maxAbsX = 0
    for (const corner of ARENA_CORNERS) {
      const ndc = project(aspect, BASE_FOV, BASE.radius, corner)
      maxAbsX = Math.max(maxAbsX, Math.abs(ndc.x))
    }
    expect(maxAbsX).toBeGreaterThan(1)
  })

  test("compensated framing keeps every stage corner in frame", () => {
    for (const aspect of [16 / 9, 768 / 1024, 390 / 844, 0.5]) {
      const adj = arenaFramingAdjust(aspect)
      const fov = BASE_FOV + adj.fovAdd
      const radius = BASE.radius * adj.radiusMult
      for (const corner of ARENA_CORNERS) {
        const ndc = project(aspect, fov, radius, corner)
        expect(Math.abs(ndc.x)).toBeLessThanOrEqual(1 + 1e-6)
        expect(Math.abs(ndc.y)).toBeLessThanOrEqual(1 + 1e-6)
      }
    }
  })
})

/** The three viewports the readability promise is measured on. */
const VIEWPORTS = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "portrait", width: 393, height: 852 },
  { name: "landscape", width: 852, height: 393 },
] as const

/** Measured rendered baby-rig heights after `bodyScaleFor` normalization,
 * not the larger authored simulation cylinders. */
const BODIES = [
  { name: "ray", height: 0.082 },
  { name: "crab", height: 0.299 },
  { name: "draconic", height: 0.382 },
  { name: "tortoise", height: 0.391 },
  { name: "golem", height: 0.522 },
] as const

const actionPose = {
  azimuth: ACTION_FRAMING.azimuth,
  elevation: ACTION_FRAMING.elevation,
  targetY: ACTION_FRAMING.targetY,
  fov: BASE_FOV,
  margin: ACTION_FRAMING.margin,
  minRadius: ACTION_FRAMING.minRadius,
  maxRadius: ACTION_FRAMING.maxRadius,
} as const

const actionFrame = (
  aspect: number,
  a: { x: number; z: number },
  b: { x: number; z: number },
  overrides: Partial<typeof actionPose> = {},
  heightA = 1,
  heightB = 1,
): TrackedFraming =>
  trackedActionFraming(
    aspect,
    a,
    b,
    { ...actionPose, ...overrides },
    heightA,
    heightB,
  )

/** Project through a resolved tracked orbit pose. */
function projectTracked(
  aspect: number,
  frame: TrackedFraming,
  point: readonly [number, number, number],
): { x: number; y: number } {
  const cam = new PerspectiveCamera(frame.fov, aspect, 0.1, 200)
  cam.position.set(
    frame.targetX +
      frame.radius * Math.cos(frame.elevation) * Math.sin(frame.azimuth),
    frame.targetY + frame.radius * Math.sin(frame.elevation),
    frame.targetZ +
      frame.radius * Math.cos(frame.elevation) * Math.cos(frame.azimuth),
  )
  cam.lookAt(frame.targetX, frame.targetY, frame.targetZ)
  cam.updateProjectionMatrix()
  cam.updateMatrixWorld()
  const vec = new Vector3(point[0], point[1], point[2])
  vec.project(cam)
  return { x: vec.x, y: vec.y }
}

/** Fraction of viewport height a fighter occupies at the given position. */
function bodyFraction(
  aspect: number,
  frame: TrackedFraming,
  x: number,
  z: number,
  height: number,
): number {
  const feet = projectTracked(aspect, frame, [x, 0, z])
  const head = projectTracked(aspect, frame, [x, height, z])
  return Math.abs(head.y - feet.y) / 2
}

describe("arena framing — tracked action readability (FR1/FR2/AC1)", () => {
  test("every body extreme clears 8% and 32px at both mirrored rest positions", () => {
    for (const vp of VIEWPORTS) {
      const aspect = vp.width / vp.height
      for (const body of BODIES) {
        for (const [left, right] of [
          [-1.6, 1.6],
          [1.6, -1.6],
        ] as const) {
          const frame = actionFrame(
            aspect,
            { x: left, z: 0 },
            { x: right, z: 0 },
            {},
            body.height,
            body.height,
          )
          for (const x of [left, right]) {
            const fraction = bodyFraction(aspect, frame, x, 0, body.height)
            expect(fraction).toBeGreaterThanOrEqual(0.08)
            expect(fraction * vp.height).toBeGreaterThanOrEqual(32)
          }
        }
      }
    }
  })

  test("a mixed cast keeps the smaller rendered rig readable in both mirrors", () => {
    const pairs = [
      { a: 0.082, b: 0.522 },
      { a: 0.299, b: 0.382 },
    ] as const
    for (const vp of VIEWPORTS) {
      const aspect = vp.width / vp.height
      for (const mirror of [1, -1]) {
        for (const pair of pairs) {
          const left = { x: -1.6 * mirror, z: 0 }
          const right = { x: 1.6 * mirror, z: 0 }
          const frame = actionFrame(aspect, left, right, {}, pair.a, pair.b)
          const spots = [
            { p: left, h: pair.a },
            { p: right, h: pair.b },
          ]
          for (const { p, h } of spots) {
            const fraction = bodyFraction(aspect, frame, p.x, p.z, h)
            expect(fraction).toBeGreaterThanOrEqual(0.08)
            expect(fraction * vp.height).toBeGreaterThanOrEqual(32)
            for (const y of [0, h]) {
              const ndc = projectTracked(aspect, frame, [p.x, y, p.z])
              expect(Math.abs(ndc.x)).toBeLessThanOrEqual(1 + 1e-6)
              expect(Math.abs(ndc.y)).toBeLessThanOrEqual(1 + 1e-6)
            }
          }
        }
      }
    }
  })

  test("every legal fighter pair stays in frame in tracked action", () => {
    const xs = [-ARENA_HALF_X, -1.6, 0, 1.6, ARENA_HALF_X]
    const zs = [-ARENA_HALF_Z, 0, ARENA_HALF_Z]
    const spots = xs.flatMap((x) => zs.map((z) => ({ x, z })))
    for (const vp of VIEWPORTS) {
      const aspect = vp.width / vp.height
      for (const a of spots) {
        for (const b of spots) {
          const frame = actionFrame(aspect, a, b)
          for (const p of [a, b]) {
            for (const y of [0, 1]) {
              const ndc = projectTracked(aspect, frame, [p.x, y, p.z])
              expect(Math.abs(ndc.x)).toBeLessThanOrEqual(1 + 1e-6)
              expect(Math.abs(ndc.y)).toBeLessThanOrEqual(1 + 1e-6)
            }
          }
        }
      }
    }
  })

  test("cinematic angles and victim-biased looks still contain both fighters", () => {
    const variants = [
      { azimuthDelta: 0.1, elevationDelta: 0.08, lookY: 0.7 },
      { azimuthDelta: -0.4, elevationDelta: 0.08, lookY: 0.7 },
      { azimuthDelta: 0.4, elevationDelta: 0.08, lookY: 0.7 },
    ]
    for (const vp of VIEWPORTS) {
      const aspect = vp.width / vp.height
      for (const variant of variants) {
        for (const [a, b] of [
          [
            { x: -3.2, z: -2.4 },
            { x: 3.2, z: 2.4 },
          ],
          [
            { x: -1.6, z: 0 },
            { x: 1.6, z: 0 },
          ],
          [
            { x: 3.2, z: -2.4 },
            { x: -3.2, z: 2.4 },
          ],
        ] as const) {
          const frame = trackedActionFraming(
            aspect,
            a,
            b,
            {
              ...actionPose,
              azimuth: actionPose.azimuth + variant.azimuthDelta,
              elevation: actionPose.elevation + variant.elevationDelta,
              targetY: variant.lookY,
            },
            1,
            1,
            { x: b.x, z: b.z },
          )
          for (const p of [a, b]) {
            for (const y of [0, 1]) {
              const ndc = projectTracked(aspect, frame, [p.x, y, p.z])
              expect(Math.abs(ndc.x)).toBeLessThanOrEqual(1 + 1e-6)
              expect(Math.abs(ndc.y)).toBeLessThanOrEqual(1 + 1e-6)
            }
          }
        }
      }
    }
  })

  test("the separate establishing composition contains every arena corner", () => {
    for (const vp of VIEWPORTS) {
      const aspect = vp.width / vp.height
      const wide = establishingFraming(aspect)
      expect(wide.fov).toBeGreaterThanOrEqual(BASE_FOV)
      for (const corner of ARENA_CORNERS) {
        const ndc = project(aspect, wide.fov, wide.radius, corner)
        expect(Math.abs(ndc.x)).toBeLessThanOrEqual(1 + 1e-6)
        expect(Math.abs(ndc.y)).toBeLessThanOrEqual(1 + 1e-6)
      }
    }
  })
})

/** The rig only needs a canvas for gesture listeners and viewport size. */
interface FakeCanvas {
  clientWidth: number
  clientHeight: number
  addEventListener(): void
  removeEventListener(): void
}

function fakeCanvas(width: number, height: number): FakeCanvas {
  return {
    clientWidth: width,
    clientHeight: height,
    addEventListener() {},
    removeEventListener() {},
  }
}

/** Project through a live rig camera and return both fighters' NDC bounds. */
function rigBounds(
  camera: PerspectiveCamera,
  _aspect: number,
  a: { x: number; z: number },
  b: { x: number; z: number },
): { inside: boolean; fraction: number } {
  camera.updateMatrixWorld()
  let inside = true
  for (const p of [a, b]) {
    for (const y of [0, 1]) {
      const vec = new Vector3(p.x, y, p.z).project(camera)
      inside &&= Math.abs(vec.x) <= 1 + 1e-6 && Math.abs(vec.y) <= 1 + 1e-6
    }
  }
  const head = new Vector3(a.x, 1, a.z).project(camera)
  const feet = new Vector3(a.x, 0, a.z).project(camera)
  return { inside, fraction: Math.abs(head.y - feet.y) / 2 }
}

describe("arena camera rig — composition lifecycle (AC3/AC6)", () => {
  // F2: the former reduced-motion "pins the wide shot" assertion is replaced
  // by the R1 reduced-motion test below (measured floor, containment,
  // no-shake and no-director-driven pose at all three viewports).
  test("resize and style switches keep both fighters framed", () => {
    let width = 1440
    let height = 900
    const canvas = fakeCanvas(width, height)
    const camera = new PerspectiveCamera(BASE_FOV, width / height, 0.1, 200)
    const rig = createOrbitCamera(camera, canvas as unknown as HTMLElement)
    rig.setMode("arena")
    rig.updateArena(1, 1 / 60, false)
    rig.updateArena(1.1, 1 / 60, false)
    const broadcast = camera.position.clone()

    rig.setArenaStyle("cinematic")
    rig.applyDirectorIntent({
      look: { x: 1.6, y: 0.7, z: 0 },
      radiusMult: 1.02,
      azimuthDelta: 0.1,
      elevationDelta: 0.08,
      cut: false,
      focusA: { x: -1.6, y: 0, z: 0 },
      focusB: { x: 1.6, y: 0, z: 0 },
    })
    rig.updateArena(2, 1 / 60, false)
    const cinematic = camera.position.clone()
    expect(cinematic.distanceTo(broadcast)).toBeGreaterThan(0)
    expect(
      rigBounds(camera, width / height, { x: -1.6, z: 0 }, { x: 1.6, z: 0 })
        .inside,
    ).toBe(true)

    canvas.clientWidth = 393
    canvas.clientHeight = 852
    width = 393
    height = 852
    rig.resize(width, height)
    rig.updateArena(3, 1 / 60, false)
    const bounds = rigBounds(
      camera,
      width / height,
      { x: -1.6, z: 0 },
      { x: 1.6, z: 0 },
    )
    expect(bounds.inside).toBe(true)
    expect(bounds.fraction).toBeGreaterThanOrEqual(0.08)
    expect(bounds.fraction * height).toBeGreaterThanOrEqual(32)

    rig.setArenaStyle("broadcast")
    rig.updateArena(4, 1 / 60, false)
    const backToBroadcast = camera.position.clone()
    expect(backToBroadcast.distanceTo(cinematic)).toBeGreaterThan(0)
    rig.updateArena(4.1, 1 / 60, false)
    // Settled broadcast framing is stable between frames.
    expect(camera.position.distanceTo(backToBroadcast)).toBeLessThan(1e-6)
    expect(camera.fov).toBe(BASE_FOV)

    rig.setMode("ranch")
    expect(camera.fov).toBe(BASE_FOV)
    rig.dispose()
  })
})

/**
 * Phase 4 (FR-2 / AC-3 / AC-4): a fighter is a rendered volume, not a point.
 * These extents come from `buildSpot`'s normalized Box3 — the same measurement
 * the production camera feed consumes — and the boxes below are projected
 * through a real THREE.PerspectiveCamera, never a centre-point approximation.
 */
const measuredRig = async (archetypeId: string) => {
  const spot = await buildSpot(
    { archetypeId, seed: 7, name: archetypeId, key: "q" },
    1,
    new Group(),
  )
  return { height: spot.bodyHeight, radius: spot.bodyRadius }
}

interface Body {
  readonly height: number
  readonly radius: number
}

const measured = {
  ray: await measuredRig("ray"),
  draconic: await measuredRig("draconic"),
  axolotl: await measuredRig("axolotl"),
  golem: await measuredRig("golem"),
}

const CASTS = [
  { name: "ray/ray", a: measured.ray, b: measured.ray },
  {
    name: "draconic/draconic",
    a: measured.draconic,
    b: measured.draconic,
  },
  {
    name: "draconic/axolotl",
    a: measured.draconic,
    b: measured.axolotl,
  },
  {
    name: "axolotl/draconic",
    a: measured.axolotl,
    b: measured.draconic,
  },
  { name: "ray/golem", a: measured.ray, b: measured.golem },
  { name: "golem/ray", a: measured.golem, b: measured.ray },
] as const satisfies ReadonlyArray<{ name: string; a: Body; b: Body }>

interface ScreenBox {
  readonly minX: number
  readonly maxX: number
  readonly minY: number
  readonly maxY: number
  readonly centerX: number
}

/** Project the rendered footprint square (feet and head, +/- measured
 * radius on both ground axes) through a real perspective camera. */
function bodyScreenBox(
  aspect: number,
  frame: TrackedFraming,
  x: number,
  z: number,
  height: number,
  radius: number,
): ScreenBox {
  const cam = new PerspectiveCamera(frame.fov, aspect, 0.1, 200)
  cam.position.set(
    frame.targetX +
      frame.radius * Math.cos(frame.elevation) * Math.sin(frame.azimuth),
    frame.targetY + frame.radius * Math.sin(frame.elevation),
    frame.targetZ +
      frame.radius * Math.cos(frame.elevation) * Math.cos(frame.azimuth),
  )
  cam.lookAt(frame.targetX, frame.targetY, frame.targetZ)
  cam.updateProjectionMatrix()
  cam.updateMatrixWorld()
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  for (const dx of [-radius, radius]) {
    for (const dz of [-radius, radius]) {
      for (const y of [0, height]) {
        const ndc = new Vector3(x + dx, y, z + dz).project(cam)
        minX = Math.min(minX, ndc.x)
        maxX = Math.max(maxX, ndc.x)
        minY = Math.min(minY, ndc.y)
        maxY = Math.max(maxY, ndc.y)
      }
    }
  }
  const center = new Vector3(x, height / 2, z).project(cam)
  return { minX, maxX, minY, maxY, centerX: center.x }
}

const screenWidth = (box: ScreenBox): number => box.maxX - box.minX

/** Separation as a fraction of the two rendered half-widths. This is the
 * same metric the framing solver scores; a value above zero means the
 * silhouettes are not fully occluded. */
const separationFraction = (a: ScreenBox, b: ScreenBox): number =>
  Math.abs(a.centerX - b.centerX) /
  Math.max((screenWidth(a) + screenWidth(b)) / 2, 1e-6)

/**
 * Authoritative browser-measured baby rigs from
 * `projection-measurement-corrected.json`, not the seed-7 authored fixtures
 * used by the older separation tests. These are the smallest/ widest cases
 * that make the 0.38 centre-separation target geometrically unreachable on
 * portrait while the readability floor and containment must still hold.
 */
const MEASURED_BODIES = {
  ray: { height: 0.073514, radius: 0.136 },
  draconic: { height: 0.364, radius: 0.208 },
  golem: { height: 0.450545, radius: 0.236 },
} as const

/** Project a measured ground footprint through the LIVE rig camera. */
function liveBodyBox(
  camera: PerspectiveCamera,
  p: { x: number; z: number },
  body: Body,
): ScreenBox {
  camera.updateMatrixWorld()
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  for (const dx of [-body.radius, body.radius]) {
    for (const dz of [-body.radius, body.radius]) {
      for (const y of [0, body.height]) {
        const ndc = new Vector3(p.x + dx, y, p.z + dz).project(camera)
        minX = Math.min(minX, ndc.x)
        maxX = Math.max(maxX, ndc.x)
        minY = Math.min(minY, ndc.y)
        maxY = Math.max(maxY, ndc.y)
      }
    }
  }
  const center = new Vector3(p.x, body.height / 2, p.z).project(camera)
  return { minX, maxX, minY, maxY, centerX: center.x }
}

function expectLiveContained(
  camera: PerspectiveCamera,
  p: { x: number; z: number },
  body: Body,
): void {
  const box = liveBodyBox(camera, p, body)
  expect(box.minX).toBeGreaterThanOrEqual(-1 - 1e-6)
  expect(box.maxX).toBeLessThanOrEqual(1 + 1e-6)
  expect(box.minY).toBeGreaterThanOrEqual(-1 - 1e-6)
  expect(box.maxY).toBeLessThanOrEqual(1 + 1e-6)
}

interface PairCheck {
  readonly a: { x: number; z: number }
  readonly b: { x: number; z: number }
  readonly castA: Body
  readonly castB: Body
  readonly azimuthDelta?: number
  readonly elevationDelta?: number
  readonly targetY?: number
  readonly look?: { x: number; z: number }
}

/** One whole-body readability assertion: both silhouettes separated by more
 * than a fraction of their own widths, both fully in frame, both readable. */
function expectSeparatedPair(
  vp: (typeof VIEWPORTS)[number],
  pair: PairCheck,
  checkFloor = true,
  separationThreshold = 0.36,
): void {
  const aspect = vp.width / vp.height
  const frame = trackedActionFraming(
    aspect,
    pair.a,
    pair.b,
    {
      ...actionPose,
      azimuth: actionPose.azimuth + (pair.azimuthDelta ?? 0),
      elevation: actionPose.elevation + (pair.elevationDelta ?? 0),
      targetY: pair.targetY ?? actionPose.targetY,
    },
    pair.castA.height,
    pair.castB.height,
    pair.look,
    pair.castA.radius,
    pair.castB.radius,
  )
  const boxA = bodyScreenBox(
    aspect,
    frame,
    pair.a.x,
    pair.a.z,
    pair.castA.height,
    pair.castA.radius,
  )
  const boxB = bodyScreenBox(
    aspect,
    frame,
    pair.b.x,
    pair.b.z,
    pair.castB.height,
    pair.castB.radius,
  )
  for (const box of [boxA, boxB]) {
    expect(box.minX).toBeGreaterThanOrEqual(-1 - 1e-6)
    expect(box.maxX).toBeLessThanOrEqual(1 + 1e-6)
    expect(box.minY).toBeGreaterThanOrEqual(-1 - 1e-6)
    expect(box.maxY).toBeLessThanOrEqual(1 + 1e-6)
  }
  // A measured-extent threshold: a small gap between ground-position
  // centres cannot satisfy this when the bodies fully overlap. The centre
  // offset must be a meaningful fraction of the rendered silhouettes'
  // own widths (wide wing spans included).
  const centerGap = Math.abs(boxA.centerX - boxB.centerX)
  expect(centerGap).toBeGreaterThan(
    (separationThreshold * (screenWidth(boxA) + screenWidth(boxB))) / 2,
  )
  if (checkFloor) {
    // The 8% / 32px floor is pinned at authored rest positions. Legal
    // extremes and cinematic radius widening only promise containment.
    for (const [p, body] of [
      [pair.a, pair.castA],
      [pair.b, pair.castB],
    ] as const) {
      const fraction = bodyFraction(aspect, frame, p.x, p.z, body.height)
      expect(fraction).toBeGreaterThanOrEqual(0.08)
      expect(fraction * vp.height).toBeGreaterThanOrEqual(32)
    }
  }
}

const restPair = (mirror: 1 | -1, castA: Body, castB: Body): PairCheck => ({
  a: { x: -1.6 * mirror, z: 0 },
  b: { x: 1.6 * mirror, z: 0 },
  castA,
  castB,
})

describe("broadcast action separates rendered bodies (FR-2, AC-3/AC-4)", () => {
  test("same-height casts separate at rest in all viewports and mirrors", () => {
    for (const vp of VIEWPORTS) {
      for (const mirror of [1, -1] as const) {
        for (const cast of [CASTS[0], CASTS[1]]) {
          expectSeparatedPair(vp, restPair(mirror, cast.a, cast.b))
        }
      }
    }
  })

  test("mixed-height casts separate at rest in all viewports and mirrors", () => {
    for (const vp of VIEWPORTS) {
      for (const mirror of [1, -1] as const) {
        for (const cast of [CASTS[2], CASTS[3], CASTS[4], CASTS[5]]) {
          expectSeparatedPair(vp, restPair(mirror, cast.a, cast.b))
        }
      }
    }
  })

  test("representative legal positions keep both bodies apart and framed", () => {
    const legal: PairCheck[] = [
      {
        a: { x: -3.2, z: -2.4 },
        b: { x: 3.2, z: 2.4 },
        castA: CASTS[1].a,
        castB: CASTS[1].b,
      },
      {
        a: { x: 3.2, z: -2.4 },
        b: { x: -3.2, z: 2.4 },
        castA: CASTS[2].a,
        castB: CASTS[2].b,
      },
      {
        a: { x: -2.6, z: 0 },
        b: { x: 2.6, z: 0 },
        castA: CASTS[4].a,
        castB: CASTS[4].b,
      },
      {
        a: { x: -3.2, z: 2.4 },
        b: { x: -2.4, z: -2.4 },
        castA: CASTS[0].a,
        castB: CASTS[5].b,
      },
    ]
    for (const vp of VIEWPORTS) {
      for (const pair of legal) {
        expectSeparatedPair(vp, pair, false)
        expectSeparatedPair(
          vp,
          {
            ...pair,
            a: { x: -pair.a.x, z: -pair.a.z },
            b: { x: -pair.b.x, z: -pair.b.z },
          },
          false,
        )
      }
    }
  })

  test("cinematic offsets never reintroduce full occlusion or crop", () => {
    for (const vp of VIEWPORTS) {
      for (const azimuthDelta of [-0.4, -0.1, 0.1, 0.4]) {
        for (const cast of [CASTS[0], CASTS[1], CASTS[2], CASTS[4]]) {
          expectSeparatedPair(
            vp,
            {
              ...restPair(1, cast.a, cast.b),
              azimuthDelta,
              elevationDelta: 0.08,
              targetY: 0.7,
              look: { x: 1.6, z: 0 },
            },
            false,
            // Director look can favour one fighter; the promise here is no
            // full occlusion and no crop, not the broadcast composition.
            0.15,
          )
        }
      }
    }
  })

  test("the live rig carries measured radii from the director intent", () => {
    const width = 393
    const height = 852
    const canvas = fakeCanvas(width, height)
    const camera = new PerspectiveCamera(BASE_FOV, width / height, 0.1, 200)
    const rig = createOrbitCamera(camera, canvas as unknown as HTMLElement)
    const a = { x: -1.6, z: 0 }
    const b = { x: 1.6, z: 0 }
    rig.setMode("arena")
    rig.applyDirectorIntent({
      look: { x: 0, y: 0.7, z: 0 },
      radiusMult: 1,
      azimuthDelta: 0,
      elevationDelta: 0,
      cut: false,
      focusA: { x: a.x, y: 0, z: a.z },
      focusB: { x: b.x, y: 0, z: b.z },
      heightA: CASTS[2].a.height,
      heightB: CASTS[2].b.height,
      bodyRadiusA: CASTS[2].a.radius,
      bodyRadiusB: CASTS[2].b.radius,
    })
    for (let i = 0; i < 8; i++) rig.updateArena(i, 0.5, false)
    // Project through the LIVE camera, not a re-derived frame.
    camera.updateMatrixWorld()
    const projectBox = (body: Body, p: { x: number; z: number }): ScreenBox => {
      let minX = Infinity
      let maxX = -Infinity
      let minY = Infinity
      let maxY = -Infinity
      for (const dx of [-body.radius, body.radius]) {
        for (const dz of [-body.radius, body.radius]) {
          for (const y of [0, body.height]) {
            const ndc = new Vector3(p.x + dx, y, p.z + dz).project(camera)
            minX = Math.min(minX, ndc.x)
            maxX = Math.max(maxX, ndc.x)
            minY = Math.min(minY, ndc.y)
            maxY = Math.max(maxY, ndc.y)
          }
        }
      }
      const center = new Vector3(p.x, body.height / 2, p.z).project(camera)
      return { minX, maxX, minY, maxY, centerX: center.x }
    }
    const liveA = projectBox(CASTS[2].a, a)
    const liveB = projectBox(CASTS[2].b, b)
    const centerGap = Math.abs(liveA.centerX - liveB.centerX)
    expect(centerGap).toBeGreaterThan(
      (0.36 * (screenWidth(liveA) + screenWidth(liveB))) / 2,
    )
    rig.dispose()
  })
})

describe("R1 — containment-safe arena lifecycle (F1)", () => {
  /** Feed the live rig the authoritative measured heights/radii. The same
   * intent object is the measurement seam; broadcast ignores its choreography. */
  const feed = (
    rig: ReturnType<typeof createOrbitCamera>,
    a: { x: number; z: number },
    b: { x: number; z: number },
    cinematic: boolean,
  ): void => {
    rig.applyDirectorIntent({
      look: { x: b.x, y: 0.7, z: b.z },
      radiusMult: cinematic ? 1.05 : 1,
      azimuthDelta: cinematic ? 0.4 : 0,
      elevationDelta: cinematic ? 0.08 : 0,
      cut: false,
      focusA: { x: a.x, y: 0, z: a.z },
      focusB: { x: b.x, y: 0, z: b.z },
      heightA: MEASURED_BODIES.ray.height,
      heightB: MEASURED_BODIES.draconic.height,
      bodyRadiusA: MEASURED_BODIES.ray.radius,
      bodyRadiusB: MEASURED_BODIES.draconic.radius,
    })
  }

  test("first and every broadcast update contains all measured corners", () => {
    for (const vp of VIEWPORTS) {
      const camera = new PerspectiveCamera(
        BASE_FOV,
        vp.width / vp.height,
        0.1,
        200,
      )
      const rig = createOrbitCamera(
        camera,
        fakeCanvas(vp.width, vp.height) as unknown as HTMLElement,
      )
      let a = { x: -1.6, z: 0 }
      let b = { x: 1.6, z: 0 }
      rig.setMode("arena")
      feed(rig, a, b, false)
      for (let i = 0; i < 8; i++) {
        if (i === 4) {
          a = { x: -3.2, z: -2.4 }
          b = { x: 3.2, z: 2.4 }
          feed(rig, a, b, false)
        }
        rig.updateArena(i / 60, 1 / 60, false)
        expectLiveContained(camera, a, MEASURED_BODIES.ray)
        expectLiveContained(camera, b, MEASURED_BODIES.draconic)
      }
      rig.dispose()
    }
  })

  test("first and every cinematic update contains all measured corners", () => {
    for (const vp of VIEWPORTS) {
      const camera = new PerspectiveCamera(
        BASE_FOV,
        vp.width / vp.height,
        0.1,
        200,
      )
      const rig = createOrbitCamera(
        camera,
        fakeCanvas(vp.width, vp.height) as unknown as HTMLElement,
      )
      const a = { x: -1.6, z: 0 }
      const b = { x: 1.6, z: 0 }
      rig.setMode("arena")
      rig.setArenaStyle("cinematic")
      feed(rig, a, b, true)
      for (let i = 0; i < 8; i++) {
        rig.updateArena(i / 60, 1 / 60, false)
        expectLiveContained(camera, a, MEASURED_BODIES.ray)
        expectLiveContained(camera, b, MEASURED_BODIES.draconic)
      }
      rig.dispose()
    }
  })
})

describe("R1 — reduced-motion readable broadcast (F2)", () => {
  test("tracks the readable broadcast shot with no shake or director pose", () => {
    for (const vp of VIEWPORTS) {
      const aspect = vp.width / vp.height
      const camera = new PerspectiveCamera(BASE_FOV, aspect, 0.1, 200)
      const rig = createOrbitCamera(
        camera,
        fakeCanvas(vp.width, vp.height) as unknown as HTMLElement,
      )
      const a = { x: -1.6, z: 0 }
      const b = { x: 1.6, z: 0 }
      const ray = MEASURED_BODIES.ray
      const golem = MEASURED_BODIES.golem
      rig.setMode("arena")
      // Extreme choreography in the intent must not reach a reduced frame;
      // only the live measurements/focus are consumed.
      rig.applyDirectorIntent({
        look: { x: b.x, y: 2, z: b.z },
        radiusMult: 4,
        azimuthDelta: 0.4,
        elevationDelta: 0.2,
        cut: true,
        focusA: { x: a.x, y: 0, z: a.z },
        focusB: { x: b.x, y: 0, z: b.z },
        heightA: ray.height,
        heightB: golem.height,
        bodyRadiusA: ray.radius,
        bodyRadiusB: golem.radius,
      })
      rig.shake(20)
      rig.updateArena(0, 1 / 60, true)
      const expected = trackedActionFraming(
        aspect,
        a,
        b,
        actionPose,
        ray.height,
        golem.height,
        undefined,
        ray.radius,
        golem.radius,
      )
      const expectedPos = new Vector3(
        expected.targetX +
          expected.radius *
            Math.cos(expected.elevation) *
            Math.sin(expected.azimuth),
        expected.targetY + expected.radius * Math.sin(expected.elevation),
        expected.targetZ +
          expected.radius *
            Math.cos(expected.elevation) *
            Math.cos(expected.azimuth),
      )
      expect(camera.position.distanceTo(expectedPos)).toBeLessThan(1e-6)
      expect(camera.fov).toBeCloseTo(expected.fov, 6)
      expect(camera.fov).not.toBeCloseTo(establishingFraming(aspect).fov, 3)
      for (const [p, body] of [
        [a, ray],
        [b, golem],
      ] as const) {
        const fraction = bodyFraction(aspect, expected, p.x, p.z, body.height)
        expect(fraction).toBeGreaterThanOrEqual(0.08)
        expect(fraction * vp.height).toBeGreaterThanOrEqual(32)
        expectLiveContained(camera, p, body)
      }
      const pinned = camera.position.clone()
      rig.applyDirectorIntent({
        look: { x: a.x, y: 1.5, z: a.z },
        radiusMult: 0.5,
        azimuthDelta: -0.4,
        elevationDelta: 0.2,
        cut: true,
        focusA: { x: a.x, y: 0, z: a.z },
        focusB: { x: b.x, y: 0, z: b.z },
        heightA: ray.height,
        heightB: golem.height,
        bodyRadiusA: ray.radius,
        bodyRadiusB: golem.radius,
      })
      rig.updateArena(0.5, 1 / 60, true)
      expect(camera.position.distanceTo(pinned)).toBe(0)
      expect(camera.fov).toBeCloseTo(expected.fov, 6)
      rig.dispose()
    }
  })
})

describe("R1 — real measured ray separation fallback (F4)", () => {
  test("portrait ray casts stay distinct when the 0.38 target is unreachable", () => {
    const vp = VIEWPORTS[1]
    const aspect = vp.width / vp.height
    const pairs = [
      { name: "ray/ray", a: MEASURED_BODIES.ray, b: MEASURED_BODIES.ray },
      { name: "ray/golem", a: MEASURED_BODIES.ray, b: MEASURED_BODIES.golem },
      {
        name: "ray/draconic",
        a: MEASURED_BODIES.ray,
        b: MEASURED_BODIES.draconic,
      },
    ] as const
    for (const pair of pairs) {
      for (const mirror of [1, -1] as const) {
        const a = { x: -1.6 * mirror, z: 0 }
        const b = { x: 1.6 * mirror, z: 0 }
        const frame = trackedActionFraming(
          aspect,
          a,
          b,
          actionPose,
          pair.a.height,
          pair.b.height,
          undefined,
          pair.a.radius,
          pair.b.radius,
        )
        const boxA = bodyScreenBox(
          aspect,
          frame,
          a.x,
          a.z,
          pair.a.height,
          pair.a.radius,
        )
        const boxB = bodyScreenBox(
          aspect,
          frame,
          b.x,
          b.z,
          pair.b.height,
          pair.b.radius,
        )
        for (const box of [boxA, boxB]) {
          expect(box.minX).toBeGreaterThanOrEqual(-1 - 1e-6)
          expect(box.maxX).toBeLessThanOrEqual(1 + 1e-6)
          expect(box.minY).toBeGreaterThanOrEqual(-1 - 1e-6)
          expect(box.maxY).toBeLessThanOrEqual(1 + 1e-6)
        }
        for (const [p, body] of [
          [a, pair.a],
          [b, pair.b],
        ] as const) {
          const fraction = bodyFraction(aspect, frame, p.x, p.z, body.height)
          expect(fraction).toBeGreaterThanOrEqual(0.08)
          expect(fraction * vp.height).toBeGreaterThanOrEqual(32)
        }
        const score = separationFraction(boxA, boxB)
        // Explicit fallback floor: silhouettes remain distinct, not fully
        // occluded. The 0.38 value is a target, not a guarantee; these real
        // wide/short portrait profiles cannot reach it at the readability
        // floor, so the solver keeps its best readable candidate.
        expect(score).toBeGreaterThanOrEqual(0.1)
        expect(score).toBeLessThan(0.38)
      }
    }
  })
})

describe("R2 — hard-cut action and deterministic establishing beat", () => {
  const ray = MEASURED_BODIES.ray
  const drake = MEASURED_BODIES.draconic

  const framePosition = (frame: TrackedFraming): Vector3 =>
    new Vector3(
      frame.targetX +
        frame.radius * Math.cos(frame.elevation) * Math.sin(frame.azimuth),
      frame.targetY + frame.radius * Math.sin(frame.elevation),
      frame.targetZ +
        frame.radius * Math.cos(frame.elevation) * Math.cos(frame.azimuth),
    )

  /** Both fighters move on every frame around their authored rest lanes; the
   * 8% / 32px floor is a rest-promise, while containment holds everywhere. */
  const movingPair = (
    i: number,
  ): { a: { x: number; z: number }; b: { x: number; z: number } } => ({
    a: { x: -1.6 + i * 0.03, z: -0.4 + i * 0.03 },
    b: { x: 1.6 - i * 0.03, z: 0.4 - i * 0.03 },
  })

  const feed = (
    rig: ReturnType<typeof createOrbitCamera>,
    a: { x: number; z: number },
    b: { x: number; z: number },
    cinematic: boolean,
  ): void => {
    rig.applyDirectorIntent({
      look: { x: b.x, y: 0.7, z: b.z },
      // The solver must ignore any widening multiplier; a victim look and a
      // modest elevation offset are the only allowed cinematic variation.
      radiusMult: cinematic ? 3 : 1,
      azimuthDelta: cinematic ? 0.4 : 0,
      elevationDelta: cinematic ? 0.08 : 0,
      cut: false,
      focusA: { x: a.x, y: 0, z: a.z },
      focusB: { x: b.x, y: 0, z: b.z },
      heightA: ray.height,
      heightB: drake.height,
      bodyRadiusA: ray.radius,
      bodyRadiusB: drake.radius,
    })
  }

  const skipBeat = (rig: ReturnType<typeof createOrbitCamera>): void => {
    rig.updateArena(0, 1 / 60, false)
    rig.updateArena(0.8, 1 / 60, false)
  }

  const expectWide = (
    camera: PerspectiveCamera,
    aspect: number,
    a: { x: number; z: number },
    b: { x: number; z: number },
  ): void => {
    const wide = establishingFraming(aspect)
    const widePos = new Vector3(
      wide.radius * Math.cos(BASE.elevation) * Math.sin(BASE.azimuth),
      BASE.targetY + wide.radius * Math.sin(BASE.elevation),
      wide.radius * Math.cos(BASE.elevation) * Math.cos(BASE.azimuth),
    )
    expect(camera.fov).toBeCloseTo(wide.fov, 6)
    expect(camera.position.distanceTo(widePos)).toBeLessThan(1e-6)
    camera.updateMatrixWorld()
    for (const x of [-ARENA_HALF_X, ARENA_HALF_X]) {
      for (const z of [-ARENA_HALF_Z, ARENA_HALF_Z]) {
        const ndc = new Vector3(x, 0, z).project(camera)
        expect(Math.abs(ndc.x)).toBeLessThanOrEqual(1 + 1e-6)
        expect(Math.abs(ndc.y)).toBeLessThanOrEqual(1 + 1e-6)
      }
    }
    expectLiveContained(camera, a, ray)
    expectLiveContained(camera, b, drake)
  }

  /** Exact tracked-action pose, for hard cuts (reduced motion / style cut). */
  const exactActionFrame = (
    aspect: number,
    a: { x: number; z: number },
    b: { x: number; z: number },
  ): TrackedFraming =>
    trackedActionFraming(
      aspect,
      a,
      b,
      actionPose,
      ray.height,
      drake.height,
      undefined,
      ray.radius,
      drake.radius,
    )

  /** Every eased or damped arena frame still contains both bodies. */
  const expectContainedAction = (
    camera: PerspectiveCamera,
    a: { x: number; z: number },
    b: { x: number; z: number },
    readable = false,
    tolerance = 1e-6,
  ): void => {
    expect(Number.isFinite(camera.fov)).toBe(true)
    expect(camera.fov).toBeGreaterThanOrEqual(15)
    expect(camera.fov).toBeLessThanOrEqual(BASE_FOV + 1e-6)
    for (const [p, body] of [
      [a, ray],
      [b, drake],
    ] as const) {
      const box = liveBodyBox(camera, p, body)
      expect(box.minX).toBeGreaterThanOrEqual(-1 - tolerance)
      expect(box.maxX).toBeLessThanOrEqual(1 + tolerance)
      expect(box.minY).toBeGreaterThanOrEqual(-1 - tolerance)
      expect(box.maxY).toBeLessThanOrEqual(1 + tolerance)
      if (readable) {
        expect((box.maxY - box.minY) / 2).toBeGreaterThanOrEqual(0.08)
      }
    }
  }

  test("0.75-second establishing beat holds the whole arena, then transitions to action", () => {
    for (const vp of VIEWPORTS) {
      const aspect = vp.width / vp.height
      const camera = new PerspectiveCamera(BASE_FOV, aspect, 0.1, 200)
      const rig = createOrbitCamera(
        camera,
        fakeCanvas(vp.width, vp.height) as unknown as HTMLElement,
      )
      const { a, b } = movingPair(0)
      rig.setMode("arena")
      feed(rig, a, b, false)
      for (let step = 0; step < 12; step++) {
        rig.updateArena(0.02 + step * 0.06, 1 / 60, false)
        expectWide(camera, aspect, a, b)
      }
      const widePosition = camera.position.clone()
      rig.updateArena(0.8, 1 / 60, false)
      // After the beat the camera transitions into the contained action pose.
      expect(camera.position.distanceTo(widePosition)).toBeGreaterThan(0.05)
      // Coarse settling steps converge onto the readable action pose.
      rig.updateArena(0.85, 0.5, false)
      rig.updateArena(0.9, 0.5, false)
      expectContainedAction(camera, a, b, true)
      // A resize is a composition cut to the exact containment-safe pose.
      rig.resize(vp.width, vp.height)
      const exact = exactActionFrame(aspect, a, b)
      expect(camera.position.distanceTo(framePosition(exact))).toBeLessThan(
        1e-6,
      )
      rig.dispose()
    }
  })

  test("reduced motion skips the establishing beat and cuts straight to action", () => {
    for (const vp of VIEWPORTS) {
      const aspect = vp.width / vp.height
      const camera = new PerspectiveCamera(BASE_FOV, aspect, 0.1, 200)
      const rig = createOrbitCamera(
        camera,
        fakeCanvas(vp.width, vp.height) as unknown as HTMLElement,
      )
      const { a, b } = movingPair(0)
      rig.setMode("arena")
      feed(rig, a, b, false)
      rig.updateArena(0, 1 / 60, true)
      expect(camera.fov).not.toBeCloseTo(establishingFraming(aspect).fov, 3)
      const exact = exactActionFrame(aspect, a, b)
      expect(camera.position.distanceTo(framePosition(exact))).toBeLessThan(
        1e-6,
      )
      expectContainedAction(camera, a, b, true)
      rig.dispose()
    }
  })

  test("moving broadcast pair damps smoothly with readable bodies on every frame", () => {
    for (const vp of VIEWPORTS) {
      const aspect = vp.width / vp.height
      const camera = new PerspectiveCamera(BASE_FOV, aspect, 0.1, 200)
      const rig = createOrbitCamera(
        camera,
        fakeCanvas(vp.width, vp.height) as unknown as HTMLElement,
      )
      rig.setMode("arena")
      skipBeat(rig)
      feed(rig, movingPair(0).a, movingPair(0).b, false)
      rig.resize(vp.width, vp.height)
      let prev = camera.position.clone()
      for (let i = 0; i < 7; i++) {
        const { a, b } = movingPair(i)
        feed(rig, a, b, false)
        rig.updateArena(1 + i / 60, 1 / 60, false)
        expectContainedAction(camera, a, b, true)
        // Smooth tracking: no teleport between adjacent frames.
        expect(camera.position.distanceTo(prev)).toBeLessThan(1.2)
        prev = camera.position.clone()
      }
      rig.dispose()
    }
  })

  test("moving cinematic pair eases director swings with bounded shake", () => {
    for (const vp of VIEWPORTS) {
      const aspect = vp.width / vp.height
      const camera = new PerspectiveCamera(BASE_FOV, aspect, 0.1, 200)
      const rig = createOrbitCamera(
        camera,
        fakeCanvas(vp.width, vp.height) as unknown as HTMLElement,
      )
      rig.setMode("arena")
      skipBeat(rig)
      feed(rig, movingPair(0).a, movingPair(0).b, true)
      rig.setArenaStyle("cinematic")
      rig.resize(vp.width, vp.height)
      let prev = camera.position.clone()
      for (let i = 0; i < 7; i++) {
        const { a, b } = movingPair(i)
        feed(rig, a, b, true)
        rig.shake(20)
        rig.updateArena(1 + i / 60, 1 / 60, false)
        expectContainedAction(camera, a, b, i > 0)
        expect(camera.position.distanceTo(prev)).toBeLessThan(1.2)
        prev = camera.position.clone()
      }
      rig.dispose()
    }
  })

  test("director azimuth/elevation deltas and KO orbit sweep move the eased shot", () => {
    for (const vp of VIEWPORTS) {
      const aspect = vp.width / vp.height
      const camera = new PerspectiveCamera(BASE_FOV, aspect, 0.1, 200)
      const rig = createOrbitCamera(
        camera,
        fakeCanvas(vp.width, vp.height) as unknown as HTMLElement,
      )
      rig.setMode("arena")
      skipBeat(rig)
      const { a, b } = movingPair(0)
      feed(rig, a, b, true)
      rig.setArenaStyle("cinematic")
      rig.updateArena(1, 1 / 60, false)
      const straight = camera.position.clone()
      rig.applyDirectorIntent({
        look: { x: b.x, y: 0.7, z: b.z },
        radiusMult: 1.1,
        azimuthDelta: 0.4, // KO_ORBIT_SWEEP at the end of the KO beat
        elevationDelta: 0.08,
        cut: false,
        focusA: { x: a.x, y: 0, z: a.z },
        focusB: { x: b.x, y: 0, z: b.z },
        heightA: ray.height,
        heightB: drake.height,
        bodyRadiusA: ray.radius,
        bodyRadiusB: drake.radius,
      })
      rig.updateArena(1 + 0.2, 0.2, false)
      expect(camera.position.distanceTo(straight)).toBeGreaterThan(0.01)
      expectContainedAction(camera, a, b)
      rig.dispose()
    }
  })
})

describe("spectator framing — close venue seat (FR-1, NFR-1, NFR-4)", () => {
  test("resolves a tight low seat with upper tiers and fixtures in frame", () => {
    for (const vp of VIEWPORTS) {
      const aspect = vp.width / vp.height
      const frame = spectatorFraming(aspect)
      expect(frame.targetX).toBe(0)
      expect(frame.targetY).toBeLessThan(ARENA_FRAMING.targetY)
      expect(frame.targetZ).toBe(0)
      expect(frame.elevation).toBeLessThan(ARENA_FRAMING.elevation)
      expect(frame.radius).toBeLessThan(ARENA_FRAMING.radius)
      expect(frame.fov).toBeLessThan(BASE_FOV)
      const camera = new PerspectiveCamera(frame.fov, aspect, 0.1, 200)
      camera.position.copy(spectatorPosition(frame))
      camera.lookAt(frame.targetX, frame.targetY, frame.targetZ)
      camera.updateMatrixWorld()
      // Far-side upper seating tier, fascia lip and scoreboard all read.
      const forwardX = -Math.sin(frame.azimuth)
      const forwardZ = -Math.cos(frame.azimuth)
      for (const [radius, y] of [
        [9.8, 2.15],
        [10.5, 3.25],
        [11.8, 3.1],
      ] as const) {
        const ndc = new Vector3(
          forwardX * radius,
          y,
          forwardZ * radius,
        ).project(camera)
        expect(Math.abs(ndc.x)).toBeLessThan(1)
        expect(ndc.y).toBeGreaterThan(-1)
        expect(ndc.y).toBeLessThan(1)
      }
    }
    const desktop = spectatorFraming(1440 / 900)
    const portrait = spectatorFraming(393 / 852)
    expect(portrait.azimuth).toBeGreaterThan(desktop.azimuth)
    expect(portrait.radius).toBeLessThan(desktop.radius)
  })

  test("keeps FOV and distance finite and bounded for degenerate aspects", () => {
    const aspects = [
      0,
      -1,
      Number.NaN,
      0.05,
      0.5,
      1.2,
      3,
      100,
      Number.POSITIVE_INFINITY,
    ]
    for (const aspect of aspects) {
      const frame = spectatorFraming(aspect)
      for (const value of [
        frame.targetX,
        frame.targetY,
        frame.targetZ,
        frame.azimuth,
        frame.elevation,
        frame.radius,
        frame.fov,
      ]) {
        expect(Number.isFinite(value)).toBe(true)
      }
      expect(frame.radius).toBeGreaterThanOrEqual(4 - 1e-9)
      expect(frame.radius).toBeLessThanOrEqual(6 + 1e-9)
      expect(frame.fov).toBeGreaterThanOrEqual(30 - 1e-9)
      expect(frame.fov).toBeLessThanOrEqual(BASE_FOV + 1e-9)
    }
  })

  test("depends only on aspect, never on fighter positions or intents", () => {
    for (const vp of VIEWPORTS) {
      const aspect = vp.width / vp.height
      const first = spectatorFraming(aspect)
      const second = spectatorFraming(aspect)
      expect(second).toEqual(first)
    }
  })
})

const spectatorPosition = (frame: SpectatorFraming): Vector3 =>
  new Vector3(
    frame.targetX +
      frame.radius * Math.cos(frame.elevation) * Math.sin(frame.azimuth),
    frame.targetY + frame.radius * Math.sin(frame.elevation),
    frame.targetZ +
      frame.radius * Math.cos(frame.elevation) * Math.cos(frame.azimuth),
  )

function expectSpectatorPose(
  camera: PerspectiveCamera,
  aspect: number,
  pair?: { a: { x: number; z: number }; b: { x: number; z: number } },
): void {
  const frame = spectatorFraming(aspect)
  expect(camera.fov).toBeCloseTo(frame.fov, 6)
  expect(camera.position.distanceTo(spectatorPosition(frame))).toBeLessThan(
    1e-6,
  )
  camera.updateMatrixWorld()
  if (pair) {
    expectLiveContained(camera, pair.a, MEASURED_BODIES.ray)
    expectLiveContained(camera, pair.b, MEASURED_BODIES.draconic)
  }
}

/** Projected fighter height in CSS pixels through the live camera. */
function spectatorHeightPx(
  camera: PerspectiveCamera,
  viewportHeight: number,
  p: { x: number; z: number },
  body: { height: number; radius: number },
): number {
  const box = liveBodyBox(camera, p, body)
  return ((box.maxY - box.minY) / 2) * viewportHeight
}

describe("spectator camera rig — fixed close seat (FR-1/FR-2/AC-1/AC-2)", () => {
  const ray = MEASURED_BODIES.ray
  const drake = MEASURED_BODIES.draconic

  const makeRig = (width: number, height: number) => {
    const canvas = fakeCanvas(width, height)
    const camera = new PerspectiveCamera(BASE_FOV, width / height, 0.1, 200)
    const rig = createOrbitCamera(camera, canvas as unknown as HTMLElement)
    return { canvas, camera, rig, aspect: width / height }
  }

  const shotContext = (
    i: number,
    kind: "melee" | "down",
  ): Parameters<typeof nextShot>[0] => ({
    step:
      kind === "melee"
        ? {
            kind: "melee",
            t: 0.35,
            tick: i,
            reaction: "knockback",
            damage: 14,
          }
        : { kind: "down", t: 0.7, tick: i, reaction: "down", ko: true },
    actor: { x: -1.6 + (i % 5) * 0.1, y: 0, z: -0.2 },
    target: { x: 1.6 - (i % 5) * 0.1, y: 0, z: 0.2 },
    projectile: null,
    heightA: ray.height,
    heightB: drake.height,
    bodyRadiusA: ray.radius,
    bodyRadiusB: drake.radius,
  })

  test("keeps fighters >=75 px desktop and >=55 px phone (AC-3)", () => {
    for (const [width, height, floor] of [
      [1280, 800, 75],
      [393, 852, 55],
    ] as const) {
      const { camera, rig, aspect } = makeRig(width, height)
      rig.setArenaStyle("spectator")
      rig.setMode("arena")
      camera.updateMatrixWorld()
      const px = spectatorHeightPx(
        camera,
        height,
        { x: -1.6, z: 0 },
        MEASURED_BODIES.draconic,
      )
      expect(px).toBeGreaterThanOrEqual(floor)
      expect(aspect).toBeGreaterThan(0)
      rig.dispose()
    }
  })

  test("holds wide base on neutral frames, adds restrained shake and KO zoom in full motion", () => {
    for (const vp of VIEWPORTS) {
      const { camera, rig, aspect } = makeRig(vp.width, vp.height)
      rig.setArenaStyle("spectator")
      rig.setMode("arena")
      const a = { x: -1.6, z: 0 }
      const b = { x: 1.6, z: 0 }
      const baseFrame = spectatorFraming(aspect)
      const basePos = spectatorPosition(baseFrame)
      const look = new Vector3(
        baseFrame.targetX,
        baseFrame.targetY,
        baseFrame.targetZ,
      )
      expectSpectatorPose(camera, aspect, { a, b })
      const startQuaternion = camera.quaternion.clone()
      const maxShake =
        MAX_ARENA_SHAKE * SPECTATOR_SHAKE_SCALE * Math.hypot(1, 0.6) + 1e-6
      for (let i = 0; i < 8; i++) {
        rig.applyDirectorIntent(nextShot(shotContext(i, "melee")))
        rig.shake(30)
        rig.updateArena(0.1 + i / 60, 1 / 60, false)
        const moved = i % 5
        const pair = {
          a: { x: -1.6 + moved * 0.1, z: -0.2 },
          b: { x: 1.6 - moved * 0.1, z: 0.2 },
        }
        expect(camera.fov).toBeCloseTo(baseFrame.fov, 6)
        expect(camera.position.distanceTo(basePos)).toBeLessThanOrEqual(
          maxShake,
        )
        expect(camera.quaternion.angleTo(startQuaternion)).toBeLessThan(1e-6)
        expectLiveContained(camera, pair.a, MEASURED_BODIES.ray)
        expectLiveContained(camera, pair.b, MEASURED_BODIES.draconic)
      }
      // KO intent zooms in smoothly without cropping either fighter.
      for (let i = 0; i < 8; i++) {
        rig.applyDirectorIntent(nextShot(shotContext(i, "down")))
        rig.updateArena(0.3 + i / 60, 1 / 60, false)
        expectLiveContained(camera, a, MEASURED_BODIES.ray)
        expectLiveContained(camera, b, MEASURED_BODIES.draconic)
      }
      const dist = camera.position.distanceTo(look)
      expect(dist).toBeLessThan(baseFrame.radius)
      expect(dist).toBeGreaterThanOrEqual(
        baseFrame.radius * (1 - SPECTATOR_KO_ZOOM) - 1e-6,
      )
      rig.dispose()
    }
  })

  test("switching to spectator mid-battle cuts to wide and cancels intent", () => {
    for (const vp of VIEWPORTS) {
      const { camera, rig, aspect } = makeRig(vp.width, vp.height)
      rig.setMode("arena")
      rig.updateArena(0, 1 / 60, false)
      rig.updateArena(0.8, 1 / 60, false)
      rig.setArenaStyle("cinematic")
      rig.applyDirectorIntent(nextShot(shotContext(0, "melee")))
      rig.updateArena(1, 1 / 60, false)
      expect(
        camera.position.distanceTo(spectatorPosition(spectatorFraming(aspect))),
      ).toBeGreaterThan(1e-3)
      rig.shake(25)
      rig.setArenaStyle("spectator")
      expectSpectatorPose(camera, aspect)
      rig.applyDirectorIntent(nextShot(shotContext(1, "down")))
      rig.shake(25)
      rig.updateArena(1.1, 1 / 60, false)
      const baseFrame = spectatorFraming(aspect)
      const maxOffset =
        baseFrame.radius * SPECTATOR_KO_ZOOM +
        MAX_ARENA_SHAKE * SPECTATOR_SHAKE_SCALE * Math.hypot(1, 0.6) +
        1e-6
      expect(
        camera.position.distanceTo(spectatorPosition(baseFrame)),
      ).toBeLessThanOrEqual(maxOffset)

      rig.setArenaStyle("broadcast")
      expect(
        camera.position.distanceTo(spectatorPosition(spectatorFraming(aspect))),
      ).toBeGreaterThan(1e-3)
      rig.updateArena(1.2, 1 / 60, false)
      const broadcastPos = camera.position.clone()
      rig.updateArena(1.25, 1 / 60, false)
      expect(camera.position.distanceTo(broadcastPos)).toBeLessThan(1e-6)
      rig.setArenaStyle("spectator")
      expectSpectatorPose(camera, aspect)
      rig.dispose()
    }
  })

  test("switching to spectator during the establishing beat cuts clean and settles", () => {
    for (const vp of VIEWPORTS) {
      const { camera, rig, aspect } = makeRig(vp.width, vp.height)
      rig.setMode("arena")
      rig.updateArena(0, 1 / 60, false)
      rig.applyDirectorIntent(nextShot(shotContext(2, "melee")))
      rig.setArenaStyle("spectator")
      expectSpectatorPose(camera, aspect)
      const basePos = spectatorPosition(spectatorFraming(aspect))
      const maxShake =
        MAX_ARENA_SHAKE * SPECTATOR_SHAKE_SCALE * Math.hypot(1, 0.6) + 1e-6
      for (let i = 0; i < 5; i++) {
        rig.shake(20)
        rig.updateArena(0.1 + i / 60, 1 / 60, false)
        expect(camera.position.distanceTo(basePos)).toBeLessThanOrEqual(
          maxShake,
        )
      }
      rig.updateArena(1, 0.5, false)
      expectSpectatorPose(camera, aspect)
      rig.dispose()
    }
  })

  test("resizes and rematches recompute the wide shot without drift", () => {
    const { canvas, camera, rig } = makeRig(1440, 900)
    rig.setArenaStyle("spectator")
    rig.setMode("arena")
    expectSpectatorPose(camera, 1440 / 900)
    for (const vp of VIEWPORTS) {
      canvas.clientWidth = vp.width
      canvas.clientHeight = vp.height
      rig.resize(vp.width, vp.height)
      expectSpectatorPose(camera, vp.width / vp.height)
      rig.updateArena(1 + vp.width / 1000, 1 / 60, false)
      expectSpectatorPose(camera, vp.width / vp.height)
    }
    rig.setMode("ranch")
    expect(camera.fov).toBeCloseTo(BASE_FOV, 6)
    rig.setMode("arena")
    expectSpectatorPose(camera, 852 / 393)
    rig.dispose()
  })

  test("stays fixed wide under reduced motion", () => {
    for (const vp of VIEWPORTS) {
      const { camera, rig, aspect } = makeRig(vp.width, vp.height)
      rig.setArenaStyle("spectator")
      rig.setMode("arena")
      rig.updateArena(0, 1 / 60, true)
      expectSpectatorPose(camera, aspect)
      rig.applyDirectorIntent(nextShot(shotContext(0, "melee")))
      rig.shake(30)
      rig.updateArena(0.05, 1 / 60, true)
      expectSpectatorPose(camera, aspect)
      rig.updateArena(0.1, 1 / 60, false)
      expectSpectatorPose(camera, aspect)
      rig.dispose()
    }
  })

  test("round-trips the ranch orbit and lens with no stale camera state", () => {
    const { camera, rig } = makeRig(1440, 900)
    const initial = {
      position: camera.position.clone(),
      quaternion: camera.quaternion.clone(),
      fov: camera.fov,
    }
    rig.setArenaStyle("spectator")
    // Selecting a style on the ranch must not move the player's camera.
    expect(camera.position.distanceTo(initial.position)).toBeLessThan(1e-9)
    expect(camera.fov).toBe(initial.fov)
    rig.setMode("arena")
    expectSpectatorPose(camera, 1440 / 900)
    rig.applyDirectorIntent(nextShot(shotContext(0, "down")))
    rig.shake(30)
    rig.updateArena(1, 1 / 60, false)
    rig.setMode("ranch")
    expect(camera.fov).toBe(initial.fov)
    expect(camera.position.distanceTo(initial.position)).toBeLessThan(1e-9)
    expect(camera.quaternion.angleTo(initial.quaternion)).toBeLessThan(1e-9)
    rig.setMode("arena")
    expectSpectatorPose(camera, 1440 / 900)
    rig.setMode("ranch")
    expect(camera.position.distanceTo(initial.position)).toBeLessThan(1e-9)
    expect(camera.fov).toBe(initial.fov)
    rig.dispose()
  })

  test("safeSpectatorKoZoom guards zero radii and reserves shake margin near edges", () => {
    const aspect = 1280 / 720
    const a = { x: -1.6, z: 0 }
    const b = { x: 1.6, z: 0 }
    expect(safeSpectatorKoZoom(1, aspect, a, b, 0.3, 0.3, 0, 0)).toBe(0)

    const base = spectatorFraming(aspect)
    const zoomed = { ...base, radius: base.radius * (1 - SPECTATOR_KO_ZOOM) }
    const h = 0.35
    const r = 0.2
    // Place fighter right inside zoomed edge without pad, outside with pad.
    let edgeX = 1.6
    for (let x = 1.6; x <= 4.0; x += 0.01) {
      const fitsRaw = trackedFrameContainsPair(
        zoomed,
        aspect,
        { x: -x, z: 0 },
        { x, z: 0 },
        h,
        h,
        r,
        r,
      )
      const fitsPadded = trackedFrameContainsPair(
        zoomed,
        aspect,
        { x: -x, z: 0 },
        { x, z: 0 },
        h + SPECTATOR_SHAKE_PAD,
        h + SPECTATOR_SHAKE_PAD,
        r + SPECTATOR_SHAKE_PAD,
        r + SPECTATOR_SHAKE_PAD,
      )
      if (fitsRaw && !fitsPadded) {
        edgeX = x
        break
      }
    }
    expect(edgeX).toBeGreaterThan(1.6)
    expect(
      safeSpectatorKoZoom(
        1,
        aspect,
        { x: -edgeX, z: 0 },
        { x: edgeX, z: 0 },
        h,
        h,
        r,
        r,
      ),
    ).toBeLessThan(SPECTATOR_KO_ZOOM)
  })
})
