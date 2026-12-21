import { describe, expect, test } from "bun:test"
import * as THREE from "three"
import { buildArena } from "../arena"
import { shouldTriggerArenaKoPulse } from "../staging"
import { setArenaCrowdPulse } from "./crowd"
import {
  ARENA_PULSE_BIG_HIT_CEIL,
  ARENA_PULSE_BIG_HIT_FLOOR,
  ARENA_PULSE_CAP,
  ARENA_PULSE_GLOW_LIFT,
  ARENA_PULSE_KO_STRENGTH,
  bigHitPulseStrength,
  isArenaKoPulseStep,
} from "./pulse"

interface CrowdPulseUniforms {
  readonly uArenaPulse: { value: number }
  readonly uArenaTime: { value: number }
}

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

function crowdUniforms(mesh: THREE.InstancedMesh): CrowdPulseUniforms {
  const material = mesh.material
  if (!(material instanceof THREE.MeshLambertMaterial)) {
    throw new Error("crowd lambert material missing")
  }
  return material.userData.arenaCrowdUniforms as CrowdPulseUniforms
}

function glowMaterialOf(handle: ReturnType<typeof buildArena>): {
  material: THREE.MeshLambertMaterial
  base: number
} {
  for (const child of handle.group.children) {
    if (!(child instanceof THREE.Mesh)) continue
    const material = child.material
    if (!(material instanceof THREE.MeshLambertMaterial)) continue
    const base = material.userData.arenaGlow
    if (typeof base === "number") return { material, base }
  }
  throw new Error("glow material missing")
}

describe("big-hit and KO pulse mapping (FR-6, AC-6)", () => {
  test("big-hit strength maps into a restrained bounded floor..ceil", () => {
    expect(bigHitPulseStrength(0)).toBe(0)
    expect(bigHitPulseStrength(-1)).toBe(0)
    expect(bigHitPulseStrength(Number.NaN)).toBe(0)
    expect(bigHitPulseStrength(Number.POSITIVE_INFINITY)).toBe(0)
    const small = bigHitPulseStrength(0.02)
    const mid = bigHitPulseStrength(0.05)
    const big = bigHitPulseStrength(0.09)
    const huge = bigHitPulseStrength(5)
    expect(small).toBeGreaterThanOrEqual(ARENA_PULSE_BIG_HIT_FLOOR)
    expect(small).toBeLessThan(mid)
    expect(mid).toBeLessThan(big)
    expect(big).toBeCloseTo(ARENA_PULSE_BIG_HIT_CEIL, 6)
    expect(huge).toBeCloseTo(ARENA_PULSE_BIG_HIT_CEIL, 6)
    expect(huge).toBeLessThanOrEqual(ARENA_PULSE_CAP)
    expect(ARENA_PULSE_KO_STRENGTH).toBeGreaterThan(ARENA_PULSE_BIG_HIT_CEIL)
    expect(ARENA_PULSE_KO_STRENGTH).toBeLessThanOrEqual(ARENA_PULSE_CAP)
  })

  test("KO pulse gate accepts only full-motion non-instant KO steps", () => {
    expect(isArenaKoPulseStep(true, false, false)).toBe(true)
    expect(isArenaKoPulseStep(true, true, false)).toBe(false)
    expect(isArenaKoPulseStep(true, false, true)).toBe(false)
    expect(isArenaKoPulseStep(undefined, false, false)).toBe(false)
    expect(isArenaKoPulseStep(false, false, false)).toBe(false)
  })

  test("staging gate keeps routine steps from pulsing", () => {
    expect(
      shouldTriggerArenaKoPulse({ kind: "down", ko: true }, false, "full"),
    ).toBe(true)
    expect(
      shouldTriggerArenaKoPulse({ kind: "down", ko: true }, true, "full"),
    ).toBe(false)
    expect(
      shouldTriggerArenaKoPulse({ kind: "down", ko: true }, false, "reduced"),
    ).toBe(false)
    for (const kind of ["melee", "impact", "projectile", "down"] as const) {
      expect(
        shouldTriggerArenaKoPulse(
          kind === "down" ? { kind } : { kind, ko: true },
          false,
          "full",
        ),
      ).toBe(false)
    }
  })
})

describe("arena pulse integration (P3.T2.1)", () => {
  test("pulse lifts crowd ripple and fixture glow, decays on arena clock", () => {
    const scene = new THREE.Scene()
    const handle = buildArena(scene)
    const crowd = crowdOf(handle)
    const uniforms = crowdUniforms(crowd)
    const glow = glowMaterialOf(handle)
    handle.setBlend(1)
    handle.update(0)
    expect(handle.pulseEnergy()).toBe(0)
    expect(uniforms.uArenaPulse.value).toBe(0)
    expect(glow.material.emissiveIntensity).toBeCloseTo(glow.base, 10)

    handle.pulse(0.8)
    expect(handle.pulseEnergy()).toBeCloseTo(0.8, 10)
    expect(uniforms.uArenaPulse.value).toBeCloseTo(0.8, 10)
    expect(glow.material.emissiveIntensity).toBeCloseTo(
      glow.base * (1 + 0.8 * ARENA_PULSE_GLOW_LIFT),
      10,
    )

    // 0.45s of the 0.9s decay window halves the envelope.
    handle.update(0.45)
    expect(handle.pulseEnergy()).toBeCloseTo(0.3, 10)
    expect(uniforms.uArenaPulse.value).toBeCloseTo(0.3, 10)
    expect(glow.material.emissiveIntensity).toBeCloseTo(
      glow.base * (1 + 0.3 * ARENA_PULSE_GLOW_LIFT),
      10,
    )

    handle.update(0.9)
    expect(handle.pulseEnergy()).toBeCloseTo(0, 10)
    expect(uniforms.uArenaPulse.value).toBeCloseTo(0, 10)
    expect(glow.material.emissiveIntensity).toBeCloseTo(glow.base, 10)
    handle.dispose()
  })

  test("rapid overlapping hits cap energy and keep glow bounded", () => {
    const scene = new THREE.Scene()
    const handle = buildArena(scene)
    const glow = glowMaterialOf(handle)
    handle.setBlend(1)
    handle.update(0)
    for (let i = 0; i < 20; i++) handle.pulse(ARENA_PULSE_KO_STRENGTH)
    expect(handle.pulseEnergy()).toBe(ARENA_PULSE_CAP)
    expect(glow.material.emissiveIntensity).toBeLessThanOrEqual(
      glow.base * (1 + ARENA_PULSE_GLOW_LIFT),
    )
    expect(crowdUniforms(crowdOf(handle)).uArenaPulse.value).toBe(
      ARENA_PULSE_CAP,
    )
    handle.update(9)
    expect(handle.pulseEnergy()).toBe(0)
    expect(glow.material.emissiveIntensity).toBeCloseTo(glow.base, 10)
    handle.dispose()
  })

  test("reduced motion zeroes existing pulses and suppresses new ones", () => {
    const scene = new THREE.Scene()
    const handle = buildArena(scene)
    const crowd = crowdOf(handle)
    const uniforms = crowdUniforms(crowd)
    const glow = glowMaterialOf(handle)
    handle.setBlend(1)
    handle.update(0)
    handle.pulse(1)
    expect(handle.pulseEnergy()).toBe(1)

    handle.update(0.1, true)
    expect(handle.pulseEnergy()).toBe(0)
    expect(uniforms.uArenaPulse.value).toBe(0)
    expect(glow.material.emissiveIntensity).toBeCloseTo(glow.base, 10)

    handle.pulse(1)
    expect(handle.pulseEnergy()).toBe(0)
    expect(uniforms.uArenaPulse.value).toBe(0)
    expect(glow.material.emissiveIntensity).toBeCloseTo(glow.base, 10)

    // Return to full motion after reduced: still idle, no stuck glow.
    handle.update(0.2, false)
    expect(handle.pulseEnergy()).toBe(0)
    expect(uniforms.uArenaPulse.value).toBe(0)
    handle.dispose()
  })

  test("pulse update reuses uniform/material refs with no per-frame allocations", () => {
    const scene = new THREE.Scene()
    const handle = buildArena(scene)
    const crowd = crowdOf(handle)
    const uniforms = crowdUniforms(crowd)
    const pulseRef = uniforms.uArenaPulse
    const timeRef = uniforms.uArenaTime
    const glow = glowMaterialOf(handle)
    const materialRef = glow.material
    handle.setBlend(1)
    for (let i = 0; i < 240; i++) {
      if (i % 30 === 0) handle.pulse(0.5)
      expect(handle.update(i / 60)).toBeUndefined()
      expect(handle.pulseEnergy()).toBeGreaterThanOrEqual(0)
      expect(handle.pulseEnergy()).toBeLessThanOrEqual(ARENA_PULSE_CAP)
    }
    expect(uniforms.uArenaPulse).toBe(pulseRef)
    expect(uniforms.uArenaTime).toBe(timeRef)
    expect(glowMaterialOf(handle).material).toBe(materialRef)
    handle.dispose()
  })

  test("crowd pulse setter clamps and settles to zero under reduced motion", () => {
    const scene = new THREE.Scene()
    const handle = buildArena(scene)
    const crowd = crowdOf(handle)
    const uniforms = crowdUniforms(crowd)
    setArenaCrowdPulse(crowd, 2)
    expect(uniforms.uArenaPulse.value).toBe(1)
    setArenaCrowdPulse(crowd, -3)
    expect(uniforms.uArenaPulse.value).toBe(0)
    setArenaCrowdPulse(crowd, Number.NaN)
    expect(uniforms.uArenaPulse.value).toBe(0)
    setArenaCrowdPulse(crowd, 0.6)
    expect(uniforms.uArenaPulse.value).toBeCloseTo(0.6, 10)
    setArenaCrowdPulse(crowd, 0.6, true)
    expect(uniforms.uArenaPulse.value).toBe(0)
    handle.dispose()
  })
})
