import { describe, expect, test } from "bun:test"
import * as THREE from "three"
import { DEFAULT_PROFILE } from "./choreo"
import {
  advanceWalkPhase,
  clampStage,
  composePosition,
  composeScale,
  createFighterDriver,
  type DriveFighter,
  leanTarget,
  separateStagePair,
  shortestAngle,
  topplePose,
  yawStep,
} from "./fighter-driver"
import { applyUprightPose } from "./pose-apply"

describe("shortestAngle", () => {
  test("leaves in-range deltas untouched", () => {
    expect(shortestAngle(0.3)).toBeCloseTo(0.3)
    expect(shortestAngle(-1.2)).toBeCloseTo(-1.2)
  })

  test("wraps a delta just past π onto the short side", () => {
    // 3.2 rad is 0.083.. short of 2π; the short way is -2.94.., not +3.2.
    const wrapped = shortestAngle(Math.PI + 0.08)
    expect(wrapped).toBeLessThan(0)
    expect(Math.abs(wrapped)).toBeCloseTo(Math.PI - 0.08)
  })

  test("maps π itself to -π (the half-open [-π, π) contract)", () => {
    expect(shortestAngle(Math.PI)).toBeCloseTo(-Math.PI)
  })
})

describe("composeScale", () => {
  test("upright squash widens x/z and flattens y around the base scale", () => {
    const s = composeScale(2, 0.5, false)
    expect(s.x).toBeCloseTo(2 * 1.17)
    expect(s.y).toBeCloseTo(2 * 0.75)
    expect(s.z).toBeCloseTo(2 * 1.17)
  })

  test("downed keeps the same widen but floors the y collapse at 0.05", () => {
    const s = composeScale(1, 3, true)
    expect(s.x).toBeCloseTo(1 * (1 + 3 * 0.34))
    expect(s.y).toBeCloseTo(0.05) // 1 - 3*0.5 = -0.5 -> floored
    expect(s.z).toBeCloseTo(s.x)
  })

  test("zero squash is the untouched base scale", () => {
    const s = composeScale(1.7, 0, false)
    expect(s.x).toBeCloseTo(1.7)
    expect(s.y).toBeCloseTo(1.7)
    expect(s.z).toBeCloseTo(1.7)
  })
})

describe("composePosition", () => {
  const smooth = { x: 1, y: 0, z: 2 }

  test("adds the action offset per axis", () => {
    const p = composePosition(smooth, { x: 0.4, y: 0.2, z: -0.3 }, 0, 0, 0, 0)
    expect(p.x).toBeCloseTo(1.4)
    expect(p.z).toBeCloseTo(1.7)
  })

  test("stacks gait, breath, and the squash dip on y; sway on z", () => {
    const p = composePosition(
      smooth,
      { x: 0, y: 0, z: 0 },
      0.1,
      0.05,
      0.02,
      0.1,
    )
    expect(p.y).toBeCloseTo(0.1 + 0.05 - 0.1 * 0.42)
    expect(p.z).toBeCloseTo(2 + 0.02) // sway rides the z axis only
  })

  test("never lets the creature sink below the floor", () => {
    const p = composePosition(smooth, { x: 0, y: -1, z: 0 }, 0, 0, 0, 2)
    expect(p.y).toBe(0)
  })
})

describe("yawStep", () => {
  test("factor 1 snaps exactly onto the desired yaw", () => {
    expect(yawStep(0.5, 1.4, 1)).toBeCloseTo(1.4)
  })

  test("turns the short way across the π wrap", () => {
    // Current 3.0, desired -3.0: short path is +0.283.. through π, not
    // the long way back through 0 — factor 1 lands at 2π - 3.
    const next = yawStep(3.0, -3.0, 1)
    expect(next).toBeCloseTo(Math.PI * 2 - 3.0)
    expect(next).toBeGreaterThan(0) // arrived via the +π side
  })

  test("a partial factor closes only part of the gap", () => {
    const next = yawStep(0, 2, 0.5)
    expect(next).toBeGreaterThan(0)
    expect(next).toBeLessThan(2)
  })
})

describe("leanTarget", () => {
  test("scales with speed and the profile's lean pitch", () => {
    expect(leanTarget(2, 1)).toBeCloseTo(2 * 0.045)
  })

  test("clamps at LEAN_MAX no matter how fast the fighter moves", () => {
    expect(leanTarget(100, 1)).toBeCloseTo(0.14)
    expect(leanTarget(100, 3)).toBeCloseTo(0.14)
  })

  test("a zero-lean profile never leans", () => {
    expect(leanTarget(5, 0)).toBe(0)
  })
})

describe("advanceWalkPhase", () => {
  test("advances with distance travelled scaled by the gait frequency", () => {
    expect(advanceWalkPhase(1, 2, 0.5, 2)).toBeCloseTo(1 + 2 * 0.5 * 5.2 * 2)
  })

  test("standing still never advances the phase", () => {
    expect(advanceWalkPhase(3, 0, 0.016, 1)).toBeCloseTo(3)
  })
})

describe("clampStage", () => {
  test("keeps in-bounds targets untouched", () => {
    const s = clampStage(1, -1)
    expect(s.x).toBe(1)
    expect(s.z).toBe(-1)
  })

  test("funnels overshoot back inside the painted ring", () => {
    const s = clampStage(9, -7)
    expect(s.x).toBe(3.2)
    expect(s.z).toBe(-2.4)
  })
})

describe("separateStagePair", () => {
  test("separates coincident and clinching bodies by 1.05x summed radius", () => {
    for (const [ax, az, bx, bz] of [
      [0, 0, 0, 0],
      [0.05, 0, -0.05, 0],
      [1.2, 0.3, 1.05, 0.25],
    ] as const) {
      const a = { x: ax, z: az, bodyRadius: 0.208 }
      const b = { x: bx, z: bz, bodyRadius: 0.136 }
      separateStagePair(a, b)
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(
        (a.bodyRadius + b.bodyRadius) * 1.05 - 1e-6,
      )
      expect(Math.abs(a.x)).toBeLessThanOrEqual(3.2)
      expect(Math.abs(a.z)).toBeLessThanOrEqual(2.4)
      expect(Math.abs(b.x)).toBeLessThanOrEqual(3.2)
      expect(Math.abs(b.z)).toBeLessThanOrEqual(2.4)
    }
  })

  test("recovers separation when one body is clamped against the court edge", () => {
    const a = { x: 3.2, z: 2.4, bodyRadius: 0.236 }
    const b = { x: 3.1, z: 2.3, bodyRadius: 0.208 }
    separateStagePair(a, b)
    expect(a.x).toBe(3.2)
    expect(a.z).toBe(2.4)
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(
      (a.bodyRadius + b.bodyRadius) * 1.05 - 1e-6,
    )
  })
})

describe("topplePose", () => {
  test("mid-fall pitches onto the back away from the rival at a lift", () => {
    const p = topplePose(1, 0.5, 0.1)
    expect(p.rotZ).toBeCloseTo(-Math.PI / 4)
    expect(p.rotX).toBeCloseTo(0.1)
    expect(p.y).toBeCloseTo(0.14)
  })

  test("fully fallen lies flat with the full quarter-turn", () => {
    const p = topplePose(-1, 1, 0)
    expect(p.rotZ).toBeCloseTo(Math.PI / 2) // away = -1 flips the sign
    expect(p.y).toBeCloseTo(0.28)
  })

  test("fall 0 is upright on the floor", () => {
    const p = topplePose(1, 0, 0)
    expect(p.rotZ).toBeCloseTo(0) // -1 * (π/2) * 0 → -0 is fine
    expect(p.y).toBe(0)
  })
})

describe("stream poses in the driver", () => {
  function fighterAt(x: number): DriveFighter {
    return {
      name: "ember",
      key: "left",
      group: new THREE.Group(),
      stage: new THREE.Vector3(x, 0, 0),
      smooth: new THREE.Vector3(x, 0, 0),
      velocity: new THREE.Vector3(),
      offset: new THREE.Vector3(),
      squash: { s: 0, v: 0 },
      walkPhase: 0,
      phase: 0,
      baseScale: 1,
      profile: DEFAULT_PROFILE,
      down: false,
      away: 1,
      fall: 0,
      lean: { pitch: 0, roll: 0 },
      baseColors: new Map(),
    }
  }

  function stepOnce(c: DriveFighter, other: DriveFighter): void {
    const driver = createFighterDriver({
      pair: () => [
        [c, other],
        [other, c],
      ],
      pref: () => "full",
    })
    driver.syncClock(1000)
    driver.step(1016)
  }

  test("no pose leaves the composed pose untouched", () => {
    const c = fighterAt(0)
    stepOnce(c, fighterAt(0))
    expect(c.group.rotation.x).toBe(0)
    expect(c.group.rotation.z).toBe(0)
    expect(c.group.position.x).toBe(0)
  })

  test("a clinch separates smooth and stage by the rendered radii sum", () => {
    const a = fighterAt(0)
    const b = fighterAt(0)
    a.bodyRadius = 0.236
    b.bodyRadius = 0.236
    stepOnce(a, b)
    const min = (a.bodyRadius + b.bodyRadius) * 1.05
    expect(min).toBeCloseTo(0.4956, 6)
    expect(
      Math.hypot(a.smooth.x - b.smooth.x, a.smooth.z - b.smooth.z),
    ).toBeGreaterThanOrEqual(min - 1e-6)
    expect(
      Math.hypot(a.stage.x - b.stage.x, a.stage.z - b.stage.z),
    ).toBeGreaterThanOrEqual(min - 1e-6)
  })

  test("a flinch leans the body back and recoils it along away", () => {
    const c = fighterAt(0)
    c.pose = "flinch"
    c.poseK = 1
    stepOnce(c, fighterAt(0))
    expect(c.group.rotation.x).toBeLessThan(-0.1)
    expect(c.group.position.x).toBeCloseTo(0.12)
  })

  test("a crouch dips the body to the floor and coils it forward", () => {
    const c = fighterAt(0)
    c.pose = "crouch"
    c.poseK = 1
    stepOnce(c, fighterAt(0))
    expect(c.group.rotation.x).toBeCloseTo(0.16)
    expect(c.group.position.y).toBe(0)
  })

  test("a crumple folds forward, deeper than any crouch", () => {
    const c = fighterAt(0)
    c.pose = "crumple"
    c.poseK = 1
    stepOnce(c, fighterAt(0))
    expect(c.group.rotation.x).toBeCloseTo(0.38)
    expect(c.group.rotation.z).toBeCloseTo(0.08)
    expect(c.group.position.y).toBe(0)
  })

  test("a roll tucks forward into its run without recoiling", () => {
    const c = fighterAt(0)
    c.pose = "roll"
    c.poseK = 1
    stepOnce(c, fighterAt(0))
    expect(c.group.rotation.x).toBeGreaterThan(0.2)
    expect(c.group.position.x).toBe(0)
    expect(c.group.position.y).toBe(0)
  })

  test("a sideways roll tips the body into the roll (R1/F3)", () => {
    const forward = fighterAt(0)
    forward.pose = "roll"
    forward.poseK = 1
    stepOnce(forward, fighterAt(0))
    const c = fighterAt(0)
    c.pose = "roll"
    c.poseK = 1
    c.poseLateral = 1
    stepOnce(c, fighterAt(0))
    expect(c.group.rotation.z).toBeGreaterThan(0.2)
    // The forward tuck gives way to the sideways tip.
    expect(c.group.rotation.x).toBeLessThan(forward.group.rotation.x)
  })

  test("a recoil leans back harder than any flinch and shoves along away", () => {
    const c = fighterAt(0)
    c.pose = "recoil"
    c.poseK = 1
    stepOnce(c, fighterAt(0))
    expect(c.group.rotation.x).toBeLessThan(-0.2)
    expect(c.group.position.x).toBeCloseTo(0.2)
  })

  test("a roll and a recoil plant the gait (no skate, no vibration)", () => {
    // Mid-stride phase: the |sin| bob reads at full amplitude.
    const free = fighterAt(0)
    free.walkPhase = 0.5
    stepOnce(free, fighterAt(0))
    for (const pose of ["roll", "recoil"] as const) {
      const planted = fighterAt(0)
      planted.walkPhase = 0.5
      planted.pose = pose
      planted.poseK = 1
      stepOnce(planted, fighterAt(0))
      expect(
        Math.abs(free.group.position.y - planted.group.position.y),
      ).toBeGreaterThan(0.03)
    }
  })

  test("a press leans into the foe with squash and no recoil", () => {
    const c = fighterAt(0)
    c.pose = "press"
    c.poseK = 1
    stepOnce(c, fighterAt(0))
    expect(c.group.rotation.x).toBeGreaterThan(0)
    expect(c.group.position.x).toBe(0)
    expect(c.group.scale.y).toBeLessThan(c.group.scale.x)
  })

  test("the extracted pose seam applies a flinch identically (R2/F7)", () => {
    const via = fighterAt(0)
    via.pose = "flinch"
    via.poseK = 1
    stepOnce(via, fighterAt(0))
    const direct = fighterAt(0)
    direct.pose = "flinch"
    direct.poseK = 1
    applyUprightPose(direct, fighterAt(0), {
      now: 1016,
      dt: 0.016,
      life: 1,
      speed: 0,
    })
    expect(direct.group.rotation.x).toBeCloseTo(via.group.rotation.x)
    expect(direct.group.rotation.y).toBeCloseTo(via.group.rotation.y)
    expect(direct.group.rotation.z).toBeCloseTo(via.group.rotation.z)
    expect(direct.group.position.x).toBeCloseTo(via.group.position.x)
    expect(direct.group.position.y).toBeCloseTo(via.group.position.y)
    expect(direct.group.position.z).toBeCloseTo(via.group.position.z)
    expect(direct.group.scale.x).toBeCloseTo(via.group.scale.x)
    expect(direct.group.scale.y).toBeCloseTo(via.group.scale.y)
    expect(direct.group.scale.z).toBeCloseTo(via.group.scale.z)
  })
})
