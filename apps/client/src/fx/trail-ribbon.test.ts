import { describe, expect, test } from "bun:test"
import * as THREE from "three"
import { lookFor, PROJECTILE_ARC, type ShotLook } from "../move-fx"
import { MOVE_SHOT_LOOK } from "../move-fx/looks"
import { trailRadius } from "./fx-data"
import { shotArc, trailLag } from "./fx-math"
import { createFxShaderMaterial } from "./glsl/material-factory"
import { EffectLoop } from "./loop"
import { createProjectileLayer } from "./projectiles"
import { buildTrail } from "./shot-geometry"
import {
  buildTrailRibbon,
  TRAIL_RIBBON_SAMPLES,
  trailRibbonProfile,
} from "./trail-ribbon"

const FAMILIES: ReadonlyArray<ShotLook["trail"]> = [
  "embers",
  "droplets",
  "seeds",
  "orbs",
  "dust",
  "streaks",
]

function minimalLook(trail: ShotLook["trail"]): ShotLook {
  return { geometry: "orb", arc: 1, trail }
}

function positionsOf(mesh: THREE.Mesh): Float32Array {
  const attr = mesh.geometry.getAttribute("position")
  return attr.array as Float32Array
}

describe("shader-driven trail ribbon (FR-2, FR-8)", () => {
  test("builds one quad strip with four samples and the provided shader", () => {
    expect(TRAIL_RIBBON_SAMPLES).toBe(4)
    const material = createFxShaderMaterial({
      kind: "trail",
      element: "wind",
    })
    const ribbon = buildTrailRibbon(lookFor("wind"), 1, material)
    expect(ribbon.mesh).toBeInstanceOf(THREE.Mesh)
    expect(ribbon.mesh.material).toBe(material)
    expect(ribbon.mesh.frustumCulled).toBe(false)
    const geometry = ribbon.mesh.geometry
    expect(geometry.getAttribute("position").count).toBe(
      TRAIL_RIBBON_SAMPLES * 2,
    )
    expect(geometry.getAttribute("uv").count).toBe(TRAIL_RIBBON_SAMPLES * 2)
    expect(geometry.getAttribute("normal").count).toBe(TRAIL_RIBBON_SAMPLES * 2)
    expect(geometry.getIndex()?.count).toBe((TRAIL_RIBBON_SAMPLES - 1) * 12)
  })

  test("updates strip vertices along the path with family taper widths", () => {
    const material = createFxShaderMaterial({
      kind: "trail",
      element: "water",
    })
    const look = minimalLook("droplets")
    const ribbon = buildTrailRibbon(look, 1, material)
    const from = new THREE.Vector3(0, 0, 0)
    const dir = new THREE.Vector3(4, 0, 0)
    ribbon.update(from, dir, 1, 1)
    const p = positionsOf(ribbon.mesh)
    const profile = trailRibbonProfile("droplets")
    for (let i = 0; i < TRAIL_RIBBON_SAMPLES; i++) {
      const lag = trailLag(1, i)
      const expectedX = dir.x * lag
      const expectedY = dir.y * lag + shotArc(lag, 1)
      const width = trailRadius(1, i) * (profile[i] ?? 0)
      const o = i * 6
      expect(p[o] ?? Number.NaN).toBeCloseTo(expectedX, 6)
      expect(p[o + 1] ?? Number.NaN).toBeCloseTo(expectedY + width, 6)
      expect(p[o + 2] ?? Number.NaN).toBeCloseTo(0, 6)
      expect(p[o + 3] ?? Number.NaN).toBeCloseTo(expectedX, 6)
      expect(p[o + 4] ?? Number.NaN).toBeCloseTo(expectedY - width, 6)
      expect(p[o + 5] ?? Number.NaN).toBeCloseTo(0, 6)
    }
    // Moving travel pushes the strip downrange.
    const initialFirstX = p[0] ?? Number.NaN
    ribbon.update(from, dir, 0.5, 0)
    const moved = positionsOf(ribbon.mesh)
    expect(moved[0] ?? Number.NaN).toBeLessThan(initialFirstX)
  })

  test("all six trail families keep distinct profiles and four samples", () => {
    const profiles = new Set<string>()
    for (const family of FAMILIES) {
      const profile = trailRibbonProfile(family)
      expect(profile).toHaveLength(TRAIL_RIBBON_SAMPLES)
      for (const width of profile) expect(width).toBeGreaterThan(0)
      profiles.add(profile.join(","))
      const look = minimalLook(family)
      const material = createFxShaderMaterial({
        kind: "trail",
        element: "earth",
      })
      const ribbon = buildTrailRibbon(look, 1, material)
      expect(ribbon.mesh.geometry.getAttribute("position").count).toBe(
        TRAIL_RIBBON_SAMPLES * 2,
      )
      const segments = buildTrail(look, 1, "earth")
      expect(segments).toHaveLength(4)
      for (const seg of segments) {
        expect(seg.material).toBeInstanceOf(THREE.ShaderMaterial)
        expect((seg.material as THREE.ShaderMaterial).name).toBe(
          "fx-trail-earth",
        )
      }
    }
    expect(profiles.size).toBe(FAMILIES.length)
  })

  test("trail shader animates flow and pulse from uTime", () => {
    const material = createFxShaderMaterial({
      kind: "trail",
      element: "plant",
    })
    expect(material.fragmentShader).toContain("fxFlowPhase(vUv, uTime")
    expect(material.fragmentShader).toContain("fxPulse(uTime")
    expect(material.fragmentShader).toContain("uProgress")
  })

  test("move override selects the override trail family and element shader", () => {
    const probe = "__phase2_trail_probe__"
    MOVE_SHOT_LOOK[probe] = { geometry: "fork", trail: "streaks" }
    const arenaGroup = new THREE.Group()
    const loop = new EffectLoop(
      () => false,
      () => 0,
      () => 7,
      () => {},
    )
    const layer = createProjectileLayer({ arenaGroup, loop })
    const from = { group: new THREE.Group() }
    const to = { group: new THREE.Group() }
    to.group.position.set(4, 0, 0)
    try {
      layer.spawn(from, to, "fire", { moveId: probe })
      const trailMesh = layer.firstTrailMesh()
      if (!(trailMesh instanceof THREE.Mesh)) throw new Error("no trail mesh")
      const material = trailMesh.material as THREE.ShaderMaterial
      expect(material.name).toBe("fx-trail-fire")
      const p = positionsOf(trailMesh)
      const top = p[1] ?? Number.NaN
      const bottom = p[4] ?? Number.NaN
      const halfWidth = (top - bottom) / 2
      expect(halfWidth).toBeCloseTo(
        trailRadius(1, 0) * (trailRibbonProfile("streaks")[0] ?? 0),
        6,
      )
      expect(halfWidth).not.toBeCloseTo(
        trailRadius(1, 0) * (trailRibbonProfile("embers")[0] ?? 0),
        6,
      )
      expect(arenaGroup.children.length).toBe(2)
      layer.disposeAll()
      expect(arenaGroup.children.length).toBe(0)
    } finally {
      delete MOVE_SHOT_LOOK[probe]
      loop.stop()
    }
  })

  test("elevated camera (+Y/+Z over +X shot) orients width perpendicular to tangent and view ray", () => {
    const material = createFxShaderMaterial({
      kind: "trail",
      element: "wind",
    })
    const look = minimalLook("streaks")
    const ribbon = buildTrailRibbon(look, 1, material)
    const from = new THREE.Vector3(0, 0, 0)
    const dir = new THREE.Vector3(4, 0, 0)
    const cameraPos = new THREE.Vector3(0, 8, 6)
    ribbon.update(from, dir, 1, 0, cameraPos)
    const p = positionsOf(ribbon.mesh)
    const profile = trailRibbonProfile("streaks")
    for (let i = 0; i < TRAIL_RIBBON_SAMPLES; i++) {
      const o = i * 6
      const top = new THREE.Vector3(p[o] ?? 0, p[o + 1] ?? 0, p[o + 2] ?? 0)
      const bottom = new THREE.Vector3(
        p[o + 3] ?? 0,
        p[o + 4] ?? 0,
        p[o + 5] ?? 0,
      )
      const span = top.clone().sub(bottom)
      const center = top.clone().add(bottom).multiplyScalar(0.5)
      const toCam = cameraPos.clone().sub(center).normalize()
      const expectedWidth = trailRadius(1, i) * (profile[i] ?? 0)
      expect(span.length()).toBeCloseTo(2 * expectedWidth, 6)
      expect(span.dot(dir.clone().normalize())).toBeCloseTo(0, 6)
      expect(span.dot(toCam)).toBeCloseTo(0, 6)
      // Elevated camera tilts the ribbon out of strict vertical XY (non-zero Z spread).
      expect(Math.abs(span.z)).toBeGreaterThan(expectedWidth * 0.5)
    }
    const geometry = ribbon.mesh.geometry
    expect(geometry.getAttribute("position").count).toBe(
      TRAIL_RIBBON_SAMPLES * 2,
    )
    expect(geometry.getIndex()?.count).toBe((TRAIL_RIBBON_SAMPLES - 1) * 12)
  })

  test("side camera (+X over +Z shot) keeps full width orthogonal to tangent and view ray", () => {
    const material = createFxShaderMaterial({
      kind: "trail",
      element: "fire",
    })
    const look = minimalLook("embers")
    const ribbon = buildTrailRibbon(look, 1, material)
    const from = new THREE.Vector3(0, 0, 0)
    const dir = new THREE.Vector3(0, 0, 4)
    const cameraPos = new THREE.Vector3(4, 1, 0)
    ribbon.update(from, dir, 1, 0, cameraPos)
    const p = positionsOf(ribbon.mesh)
    const profile = trailRibbonProfile("embers")
    for (let i = 0; i < TRAIL_RIBBON_SAMPLES; i++) {
      const o = i * 6
      const top = new THREE.Vector3(p[o] ?? 0, p[o + 1] ?? 0, p[o + 2] ?? 0)
      const bottom = new THREE.Vector3(
        p[o + 3] ?? 0,
        p[o + 4] ?? 0,
        p[o + 5] ?? 0,
      )
      const span = top.clone().sub(bottom)
      const center = top.clone().add(bottom).multiplyScalar(0.5)
      const toCam = cameraPos.clone().sub(center).normalize()
      const expectedWidth = trailRadius(1, i) * (profile[i] ?? 0)
      expect(span.length()).toBeCloseTo(2 * expectedWidth, 6)
      expect(span.dot(dir.clone().normalize())).toBeCloseTo(0, 6)
      expect(span.dot(toCam)).toBeCloseTo(0, 6)
    }
  })

  test("arc > 0 billboard orientation stays orthogonal to analytical arc tangent", () => {
    const material = createFxShaderMaterial({
      kind: "trail",
      element: "fire",
    })
    const look = minimalLook("embers")
    const ribbon = buildTrailRibbon(look, 1, material)
    const from = new THREE.Vector3(0, 0, 0)
    const dir = new THREE.Vector3(4, 0, 0)
    const cameraPos = new THREE.Vector3(0, 8, 6)
    ribbon.update(from, dir, 1, 1, cameraPos)
    const p = positionsOf(ribbon.mesh)
    const profile = trailRibbonProfile("embers")
    for (let i = 0; i < TRAIL_RIBBON_SAMPLES; i++) {
      const o = i * 6
      const top = new THREE.Vector3(p[o] ?? 0, p[o + 1] ?? 0, p[o + 2] ?? 0)
      const bottom = new THREE.Vector3(
        p[o + 3] ?? 0,
        p[o + 4] ?? 0,
        p[o + 5] ?? 0,
      )
      const span = top.clone().sub(bottom)
      const center = top.clone().add(bottom).multiplyScalar(0.5)
      const toCam = cameraPos.clone().sub(center).normalize()
      const lag = trailLag(1, i)
      const expectedTangent = new THREE.Vector3(
        dir.x,
        dir.y + Math.cos(lag * Math.PI) * Math.PI * PROJECTILE_ARC,
        dir.z,
      ).normalize()
      const expectedWidth = trailRadius(1, i) * (profile[i] ?? 0)
      expect(span.length()).toBeCloseTo(2 * expectedWidth, 6)
      expect(span.dot(expectedTangent)).toBeCloseTo(0, 6)
      expect(span.dot(toCam)).toBeCloseTo(0, 6)
    }
  })

  test("collinear camera and zero-length direction fall back cleanly without NaN", () => {
    const material = createFxShaderMaterial({
      kind: "trail",
      element: "earth",
    })
    const look = minimalLook("dust")
    const ribbon = buildTrailRibbon(look, 1, material)
    const from = new THREE.Vector3(0, 0, 0)
    const profile = trailRibbonProfile("dust")

    // Collinear along horizontal +X shot -> vertical XY fallback (y +/- w).
    ribbon.update(
      from,
      new THREE.Vector3(4, 0, 0),
      1,
      0,
      new THREE.Vector3(10, 0, 0),
    )
    const horiz = positionsOf(ribbon.mesh)
    const horizNormals = ribbon.mesh.geometry.getAttribute("normal")
      .array as Float32Array
    for (let i = 0; i < TRAIL_RIBBON_SAMPLES; i++) {
      const o = i * 6
      const lag = trailLag(1, i)
      const w = trailRadius(1, i) * (profile[i] ?? 0)
      expect(horiz[o] ?? Number.NaN).toBeCloseTo(4 * lag, 6)
      expect(horiz[o + 1] ?? Number.NaN).toBeCloseTo(w, 6)
      expect(horiz[o + 2] ?? Number.NaN).toBeCloseTo(0, 6)
      expect(horiz[o + 3] ?? Number.NaN).toBeCloseTo(4 * lag, 6)
      expect(horiz[o + 4] ?? Number.NaN).toBeCloseTo(-w, 6)
      expect(horiz[o + 5] ?? Number.NaN).toBeCloseTo(0, 6)
    }
    for (const v of horiz) expect(Number.isFinite(v)).toBe(true)
    for (const n of horizNormals) expect(Number.isFinite(n)).toBe(true)

    // Collinear along vertical +Y shot -> +X fallback (x +/- w).
    ribbon.update(
      from,
      new THREE.Vector3(0, 4, 0),
      1,
      0,
      new THREE.Vector3(0, 10, 0),
    )
    const vert = positionsOf(ribbon.mesh)
    const vertNormals = ribbon.mesh.geometry.getAttribute("normal")
      .array as Float32Array
    for (let i = 0; i < TRAIL_RIBBON_SAMPLES; i++) {
      const o = i * 6
      const w = trailRadius(1, i) * (profile[i] ?? 0)
      expect(vert[o] ?? Number.NaN).toBeCloseTo(w, 6)
      expect(vert[o + 3] ?? Number.NaN).toBeCloseTo(-w, 6)
    }
    for (const v of vert) expect(Number.isFinite(v)).toBe(true)
    for (const n of vertNormals) expect(Number.isFinite(n)).toBe(true)

    // Zero-length shot direction -> finite XY fallback.
    ribbon.update(
      from,
      new THREE.Vector3(0, 0, 0),
      0,
      1,
      new THREE.Vector3(0, 8, 6),
    )
    const zero = positionsOf(ribbon.mesh)
    const zeroNormals = ribbon.mesh.geometry.getAttribute("normal")
      .array as Float32Array
    for (let i = 0; i < TRAIL_RIBBON_SAMPLES; i++) {
      const o = i * 6
      const w = trailRadius(1, i) * (profile[i] ?? 0)
      expect(zero[o + 1] ?? Number.NaN).toBeCloseTo(w, 6)
      expect(zero[o + 4] ?? Number.NaN).toBeCloseTo(-w, 6)
    }
    for (const v of zero) expect(Number.isFinite(v)).toBe(true)
    for (const n of zeroNormals) expect(Number.isFinite(n)).toBe(true)
  })

  test("omitting cameraPos preserves exact legacy XY coordinates even after billboarded update", () => {
    const material = createFxShaderMaterial({
      kind: "trail",
      element: "water",
    })
    const look = minimalLook("droplets")
    const legacy = buildTrailRibbon(look, 1, material)
    const mixed = buildTrailRibbon(look, 1, material)
    const from = new THREE.Vector3(0, 0, 0)
    const dir = new THREE.Vector3(4, 0, 0)
    mixed.update(from, dir, 1, 1, new THREE.Vector3(0, 8, 6))
    mixed.update(from, dir, 1, 1)
    legacy.update(from, dir, 1, 1)
    expect(Array.from(positionsOf(mixed.mesh))).toEqual(
      Array.from(positionsOf(legacy.mesh)),
    )
    expect(
      Array.from(
        mixed.mesh.geometry.getAttribute("normal").array as Float32Array,
      ),
    ).toEqual(
      Array.from(
        legacy.mesh.geometry.getAttribute("normal").array as Float32Array,
      ),
    )
  })
})
