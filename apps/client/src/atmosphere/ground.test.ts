import { describe, expect, test } from "bun:test"
import * as THREE from "three"
import { RANCH_SKY } from "../environment"
import {
  RANCH_AMBIENT_COLOR,
  RANCH_AMBIENT_INTENSITY,
  RANCH_HEMI_GROUND_COLOR,
  RANCH_HEMI_INTENSITY,
  RANCH_HEMI_SKY_COLOR,
  RANCH_KEY_COLOR,
  RANCH_RIM_COLOR,
  RANCH_RIM_INTENSITY,
  RANCH_SUN_INTENSITY,
  RANCH_SUN_POSITION,
} from "../scene-setup"
import {
  applyGrounding,
  computeGrounding,
  computeGroundingInto,
  createGroundingBlob,
  createRanchGround,
  createRanchGroundMaterial,
  GROUND_DEEP_MOSS,
  GROUND_DRY_EARTH,
  GROUND_HORIZON,
  GROUND_LUSH,
  GROUND_MOSS,
  GROUNDING_DEFAULT_FOOTPRINT,
  GROUNDING_MAX_RADIUS,
  GROUNDING_MIN_RADIUS,
  GROUNDING_PEAK_ALPHA,
  GROUNDING_RADIUS_FACTOR,
  GROUNDING_Y,
  groundColors,
  measureBaseFootprintRadius,
} from "./ground"
import { ATMOSPHERE_HORIZON, SUN_POSITION, sunDirection } from "./palette"

/** Run a material's onBeforeCompile against a stub shader and capture it. */
function compileWithStub(material: THREE.MeshLambertMaterial): {
  vertexShader: string
  fragmentShader: string
  uniforms: Record<string, { value: unknown }>
} {
  const shader = {
    uniforms: {} as Record<string, { value: unknown }>,
    vertexShader: "#include <begin_vertex>\n",
    fragmentShader: "#include <color_fragment>\n",
  }
  const onBeforeCompile = material.onBeforeCompile as unknown as (
    s: typeof shader,
  ) => void
  onBeforeCompile(shader)
  return shader
}

describe("createRanchGround", () => {
  test("creates the named lit disc at the ranch radius, receiving shadows", () => {
    const ground = createRanchGround()
    expect(ground.name).toBe("ranch-ground")
    const geometry = ground.geometry as THREE.CircleGeometry
    expect(geometry.parameters.radius).toBe(40)
    expect(ground.receiveShadow).toBe(true)
  })

  test("material is lit Lambert (not a raw ShaderMaterial)", () => {
    const material = createRanchGroundMaterial()
    expect(material).toBeInstanceOf(THREE.MeshLambertMaterial)
    expect(material.isMeshLambertMaterial).toBe(true)
    expect(material.onBeforeCompile).toBeDefined()
  })

  test("onBeforeCompile injects world-space noise with no time uniform", () => {
    const shader = compileWithStub(createRanchGroundMaterial())
    // World-position varying from the model matrix, after begin_vertex.
    expect(shader.vertexShader).toContain("vGroundWorldPos")
    expect(shader.vertexShader).toContain("modelMatrix")
    expect(shader.vertexShader).toContain("transformed")
    // Static world-space detail: noise/fbm over world XZ, no clock.
    expect(shader.fragmentShader).toContain("vGroundWorldPos.xz")
    expect(shader.fragmentShader).toContain("atmosphereFbm")
    expect(shader.fragmentShader).toContain("atmosphereNoise")
    expect(shader.fragmentShader).not.toContain("uTime")
    expect(shader.vertexShader).not.toContain("uTime")
    // Palette injected as uniforms.
    for (const name of [
      "uGroundDeep",
      "uGroundMoss",
      "uGroundLush",
      "uGroundDry",
      "uGroundHorizon",
    ]) {
      expect(shader.uniforms[name]).toBeDefined()
      expect(shader.fragmentShader).toContain(name)
    }
  })

  test("the injected far-rim tint is exactly the RANCH_SKY seam color", () => {
    const shader = compileWithStub(createRanchGroundMaterial())
    const horizon = shader.uniforms.uGroundHorizon?.value as THREE.Color
    const expected = new THREE.Color(RANCH_SKY)
    expect(horizon.r).toBeCloseTo(expected.r, 12)
    expect(horizon.g).toBeCloseTo(expected.g, 12)
    expect(horizon.b).toBeCloseTo(expected.b, 12)
    expect(GROUND_HORIZON).toBe(ATMOSPHERE_HORIZON)
    expect(GROUND_HORIZON).toBe(RANCH_SKY)
  })

  test("injection is deterministic across materials", () => {
    const a = compileWithStub(createRanchGroundMaterial())
    const b = compileWithStub(createRanchGroundMaterial())
    expect(a.vertexShader).toBe(b.vertexShader)
    expect(a.fragmentShader).toBe(b.fragmentShader)
  })
})

describe("ground palette", () => {
  test("is multi-stop with every earthy stop distinct", () => {
    const stops = [
      GROUND_DEEP_MOSS,
      GROUND_MOSS,
      GROUND_LUSH,
      GROUND_DRY_EARTH,
      GROUND_HORIZON,
    ]
    expect(new Set(stops).size).toBe(stops.length)
    expect(stops.length).toBeGreaterThanOrEqual(4)
    // The legacy mid-moss tone survives as one of the stops.
    expect(GROUND_MOSS).toBe(0x3a4d34)
  })

  test("groundColors carries the seam color as a fresh Color", () => {
    const colors = groundColors()
    const expected = new THREE.Color(RANCH_SKY)
    expect(colors.horizon.r).toBeCloseTo(expected.r, 12)
    expect(colors.horizon.g).toBeCloseTo(expected.g, 12)
    expect(colors.horizon.b).toBeCloseTo(expected.b, 12)
    expect(colors.deep).not.toBe(colors.moss)
  })
})

describe("computeGrounding", () => {
  test("follows pet XZ exactly and sits just above the ground", () => {
    const placement = computeGrounding({ x: 1.25, z: -2.5 }, 0.8)
    expect(placement.x).toBe(1.25)
    expect(placement.z).toBe(-2.5)
    expect(placement.y).toBe(GROUNDING_Y)
    expect(GROUNDING_Y).toBeGreaterThan(0)
    expect(placement.visible).toBe(true)
  })

  test("blob radius is proportional to the footprint", () => {
    const small = computeGrounding({ x: 0, z: 0 }, 0.5)
    const large = computeGrounding({ x: 0, z: 0 }, 1.0)
    expect(small.radius).toBeCloseTo(0.5 * GROUNDING_RADIUS_FACTOR, 12)
    expect(large.radius).toBeCloseTo(2 * small.radius, 12)
    expect(large.scale).toBe(large.radius)
  })

  test("radius clamps are sane (huge and degenerate footprints)", () => {
    expect(computeGrounding({ x: 0, z: 0 }, 1000).radius).toBe(
      GROUNDING_MAX_RADIUS,
    )
    expect(computeGrounding({ x: 0, z: 0 }, 0.0001).radius).toBe(
      GROUNDING_MIN_RADIUS,
    )
    expect(computeGrounding({ x: 0, z: 0 }, Number.NaN).radius).toBeCloseTo(
      GROUNDING_DEFAULT_FOOTPRINT * GROUNDING_RADIUS_FACTOR,
      12,
    )
    expect(computeGrounding({ x: 0, z: 0 }, -3).radius).toBeCloseTo(
      GROUNDING_DEFAULT_FOOTPRINT * GROUNDING_RADIUS_FACTOR,
      12,
    )
  })

  test("non-finite pet XZ reads as the origin, never NaN", () => {
    const placement = computeGrounding(
      { x: Number.NaN, z: Number.POSITIVE_INFINITY },
      0.8,
    )
    expect(placement.x).toBe(0)
    expect(placement.z).toBe(0)
  })

  test("hidden at/below the ranch-blend threshold (arena rule)", () => {
    expect(computeGrounding({ x: 0, z: 0 }, 0.8, 0).visible).toBe(false)
    expect(computeGrounding({ x: 0, z: 0 }, 0.8, 0.001).visible).toBe(false)
    expect(computeGrounding({ x: 0, z: 0 }, 0.8, 0.002).visible).toBe(true)
    expect(computeGrounding({ x: 0, z: 0 }, 0.8, 1).visible).toBe(true)
    expect(computeGrounding({ x: 0, z: 0 }, 0.8, Number.NaN).visible).toBe(
      false,
    )
  })
})

describe("computeGroundingInto", () => {
  const scratch = () => ({
    x: 0,
    z: 0,
    y: 0,
    scale: 0,
    radius: 0,
    visible: false,
  })

  test("matches computeGrounding exactly across representative inputs", () => {
    const cases: Array<{
      label: string
      x: number
      z: number
      footprint: number
      blend: number
    }> = [
      { label: "normal", x: 1.25, z: -2.5, footprint: 0.8, blend: 1 },
      { label: "huge footprint clamps", x: 0, z: 0, footprint: 1000, blend: 1 },
      {
        label: "tiny footprint clamps",
        x: 0,
        z: 0,
        footprint: 0.0001,
        blend: 1,
      },
      { label: "blend 0 hides", x: 0, z: 0, footprint: 0.8, blend: 0 },
      {
        label: "blend at threshold hides",
        x: 0,
        z: 0,
        footprint: 0.8,
        blend: 0.001,
      },
      {
        label: "NaN footprint defaults",
        x: 0,
        z: 0,
        footprint: Number.NaN,
        blend: 1,
      },
      {
        label: "NaN blend hides",
        x: 0,
        z: 0,
        footprint: 0.8,
        blend: Number.NaN,
      },
      {
        label: "non-finite XZ reads origin",
        x: Number.NaN,
        z: Number.POSITIVE_INFINITY,
        footprint: 0.8,
        blend: 1,
      },
    ]
    for (const c of cases) {
      const expected = computeGrounding(
        { x: c.x, z: c.z },
        c.footprint,
        c.blend,
      )
      const actual = computeGroundingInto(
        scratch(),
        c.x,
        c.z,
        c.footprint,
        c.blend,
      )
      expect(actual).toEqual(expected)
    }
  })

  test("rewrites and returns the same scratch object", () => {
    const out = scratch()
    const first = computeGroundingInto(out, 1, 2, 0.8, 1)
    expect(first).toBe(out)
    const second = computeGroundingInto(out, 3, 4, 0.5, 0)
    expect(second).toBe(out)
    expect(out.x).toBe(3)
    expect(out.z).toBe(4)
    expect(out.visible).toBe(false)
  })
})

describe("measureBaseFootprintRadius", () => {
  test("measures the widest span normalized to unit holder scale", () => {
    const group = new THREE.Group()
    group.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 2)))
    group.scale.setScalar(2)
    // World widest span is 4 (z) at holder scale 2 → base radius 1.
    expect(measureBaseFootprintRadius(group)).toBeCloseTo(1, 12)
  })

  test("degenerate groups read the default footprint", () => {
    expect(measureBaseFootprintRadius(new THREE.Group())).toBe(
      GROUNDING_DEFAULT_FOOTPRINT,
    )
  })
})

describe("createGroundingBlob + applyGrounding", () => {
  test("creates the soft transparent contact disc above the ground", () => {
    const blob = createGroundingBlob()
    expect(blob.name).toBe("ranch-grounding-blob")
    expect(blob.renderOrder).toBeGreaterThan(0)
    expect(blob.visible).toBe(false)
    const material = blob.material as THREE.ShaderMaterial
    expect(material.isShaderMaterial).toBe(true)
    expect(material.transparent).toBe(true)
    expect(material.depthWrite).toBe(false)
    const alpha = material.uniforms.uAlpha?.value as number
    expect(alpha).toBe(GROUNDING_PEAK_ALPHA)
    expect(alpha).toBeGreaterThan(0)
    expect(alpha).toBeLessThanOrEqual(0.4)
    expect(material.fragmentShader).toContain("smoothstep")
  })

  test("applyGrounding places, scales, and shows/hides the blob", () => {
    const blob = createGroundingBlob()
    applyGrounding(blob, computeGrounding({ x: 2, z: 3 }, 1, 1))
    expect(blob.position.x).toBe(2)
    expect(blob.position.z).toBe(3)
    expect(blob.position.y).toBe(GROUNDING_Y)
    expect(blob.scale.x).toBeCloseTo(1 * GROUNDING_RADIUS_FACTOR, 12)
    expect(blob.scale.z).toBe(blob.scale.x)
    expect(blob.visible).toBe(true)

    applyGrounding(blob, computeGrounding({ x: 2, z: 3 }, 1, 0))
    expect(blob.visible).toBe(false)
  })
})

describe("retuned ranch light palette (scene-setup constants)", () => {
  test("pins the reskinned rig colors and intensities", () => {
    expect(RANCH_KEY_COLOR).toBe(0xffbe6b)
    expect(RANCH_RIM_COLOR).toBe(0xff8a52)
    expect(RANCH_AMBIENT_COLOR).toBe(0xa79cc8)
    expect(RANCH_HEMI_SKY_COLOR).toBe(0xd78fa3)
    expect(RANCH_HEMI_GROUND_COLOR).toBe(0x33473a)
    expect(RANCH_AMBIENT_INTENSITY).toBe(0.35)
    expect(RANCH_HEMI_INTENSITY).toBe(1.25)
    expect(RANCH_SUN_INTENSITY).toBe(2.4)
    expect(RANCH_RIM_INTENSITY).toBe(0.75)
  })

  test("sun stays warmer/stronger than the old rig and ember-toned", () => {
    expect(RANCH_SUN_INTENSITY).toBeGreaterThan(2.0)
    expect(RANCH_KEY_COLOR).not.toBe(RANCH_RIM_COLOR)
    expect(RANCH_HEMI_SKY_COLOR).not.toBe(RANCH_HEMI_GROUND_COLOR)
  })

  test("sun position still matches the sky direction (4,6,2) normalized", () => {
    expect(RANCH_SUN_POSITION).toEqual([4, 6, 2])
    expect(SUN_POSITION).toEqual([4, 6, 2])
    const dir = sunDirection()
    const length = Math.hypot(4, 6, 2)
    expect(dir.x).toBeCloseTo(4 / length, 12)
    expect(dir.y).toBeCloseTo(6 / length, 12)
    expect(dir.z).toBeCloseTo(2 / length, 12)
    expect(dir.length()).toBeCloseTo(1, 12)
  })
})
