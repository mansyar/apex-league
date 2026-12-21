import { describe, expect, test } from "bun:test"
import * as THREE from "three"
import { buildArena } from "../arena"
import {
  ARENA_FLOOR_FRAGMENT_INJECTION,
  ARENA_FLOOR_PANEL,
  ARENA_FLOOR_SHADER_KEY,
  ARENA_FLOOR_VERTEX_INJECTION,
  createArenaFloor,
  createArenaFloorMaterial,
} from "./floor"
import { ARENA_GEOMETRY_BUDGET, ARENA_PALETTE } from "./params"

interface FakeShader {
  uniforms: Record<string, { value: unknown }>
  vertexShader: string
  fragmentShader: string
}

describe("arena floor material shader contract", () => {
  test("is a lit Lambert material on the slate base tone with no textures", () => {
    const material = createArenaFloorMaterial()
    expect(material).toBeInstanceOf(THREE.MeshLambertMaterial)
    expect(material.color.getHex()).toBe(ARENA_PALETTE.floor)
    expect(material.map).toBeNull()
    expect(material.emissiveMap).toBeNull()
    expect(material.normalMap).toBeNull()
    expect(material.bumpMap).toBeNull()
    expect(material.alphaMap).toBeNull()
    expect(material.polygonOffset).toBe(false)
    material.dispose()
  })

  test("uses a distinct shader cache key", () => {
    const material = createArenaFloorMaterial()
    expect(ARENA_FLOOR_SHADER_KEY).toBe("arena-floor-lambert-v1")
    expect(material.customProgramCacheKey()).toBe(ARENA_FLOOR_SHADER_KEY)
    expect(material.customProgramCacheKey()).not.toBe("ranch-ground-lambert-v1")
    material.dispose()
  })

  test("injects world-space panels, seams, grain, wear, and sheen", () => {
    const material = createArenaFloorMaterial()
    const shader: FakeShader = {
      uniforms: {},
      vertexShader: "#include <begin_vertex>\nvoid main() {}",
      fragmentShader:
        "#include <color_fragment>\nvoid main() { gl_FragColor = vec4(1.0); }",
    }
    material.onBeforeCompile(shader as never, null as never)

    expect(shader.uniforms.uArenaFloorSeam?.value).toBeInstanceOf(THREE.Color)
    expect(shader.uniforms.uArenaFloorWear?.value).toBeInstanceOf(THREE.Color)
    expect(shader.vertexShader).toContain("varying vec3 vArenaWorldPos;")
    expect(shader.vertexShader).toContain(
      "vArenaWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;",
    )
    expect(shader.vertexShader).toContain("#include <begin_vertex>")
    expect(shader.fragmentShader).toContain("#include <color_fragment>")
    expect(shader.fragmentShader).toContain("varying vec3 vArenaWorldPos;")
    expect(shader.fragmentShader).toContain("atmosphereHash12")
    expect(shader.fragmentShader).toContain("atmosphereNoise")
    expect(shader.fragmentShader).toContain("atmosphereFbm")
    expect(shader.fragmentShader).toContain("panelCoord")
    expect(shader.fragmentShader).toContain("seam")
    expect(shader.fragmentShader).toContain("grainFine")
    expect(shader.fragmentShader).toContain("wearField")
    expect(shader.fragmentShader).toContain("sheen")
    expect(shader.fragmentShader).toContain("uArenaFloorSeam")
    expect(shader.fragmentShader).toContain("uArenaFloorWear")
    // The detail must run after the base diffuse color is established.
    expect(
      shader.fragmentShader.indexOf("#include <color_fragment>"),
    ).toBeLessThan(shader.fragmentShader.indexOf("panelCoord"))
    // No time uniform: the floor is static, never crawling.
    expect(Object.keys(shader.uniforms).some((key) => /time/i.test(key))).toBe(
      false,
    )
    material.dispose()
  })

  test("panel size and injection strings stay deterministic", () => {
    expect(ARENA_FLOOR_PANEL).toEqual({ x: 1.6, z: 1.2 })
    expect(ARENA_FLOOR_VERTEX_INJECTION).toContain("vArenaWorldPos")
    expect(ARENA_FLOOR_FRAGMENT_INJECTION).toContain("diffuseColor.rgb")
  })
})

describe("arena floor mesh footprint and layer", () => {
  test("matches the flat disc footprint at y=0 with receiveShadow", () => {
    const floor = createArenaFloor()
    expect(floor.name).toBe("arena-floor")
    expect(floor.userData.arenaRole).toBe("floor")
    expect(floor.position.y).toBe(0)
    expect(floor.rotation.x).toBeCloseTo(-Math.PI / 2, 6)
    expect(floor.receiveShadow).toBe(true)
    const geometry = floor.geometry as THREE.CircleGeometry
    expect(geometry).toBeInstanceOf(THREE.CircleGeometry)
    expect(geometry.parameters.radius).toBe(ARENA_GEOMETRY_BUDGET.floorRadius)
    expect(geometry.parameters.segments).toBe(
      ARENA_GEOMETRY_BUDGET.floorSegments,
    )
    expect(floor.material).toBeInstanceOf(THREE.MeshLambertMaterial)
    geometry.dispose()
    ;(floor.material as THREE.Material).dispose()
  })

  test("buildArena mounts the procedural floor and owns its disposal", () => {
    const scene = new THREE.Scene()
    const handle = buildArena(scene)
    const floor = handle.group.children.find(
      (child): child is THREE.Mesh => child.name === "arena-floor",
    )
    expect(floor).toBeDefined()
    expect(floor?.position.y).toBe(0)
    expect(floor?.receiveShadow).toBe(true)
    const material = floor?.material as THREE.MeshLambertMaterial
    expect(material).toBeInstanceOf(THREE.MeshLambertMaterial)
    expect(material.customProgramCacheKey()).toBe(ARENA_FLOOR_SHADER_KEY)
    let disposed = 0
    material.addEventListener("dispose", () => {
      disposed++
    })
    handle.dispose()
    expect(disposed).toBe(1)
  })
})
