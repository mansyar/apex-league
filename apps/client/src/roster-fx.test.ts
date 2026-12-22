import { beforeEach, describe, expect, test } from "bun:test"
import * as THREE from "three"
import { branchTint, buildCreatureGroupAsync } from "./creature"
import {
  CREATURE_FX_MATERIAL_LOOK_KEY,
  CREATURE_FX_PROGRAM_CACHE_PREFIX,
} from "./creature-fx"
import { resetCreatureFxClock } from "./creature-fx/clock"
import { createFlashLayer } from "./fx/flash"
import type { EffectLoop } from "./fx/loop"
import { createGalleryBatch } from "./gallery"
import { createPreviewLoader } from "./preview"
import {
  buildSpot,
  buildSpotPair,
  type CastInfo,
  type CastPair,
  disposeFighter,
  settlePalettes,
} from "./roster"
import { disposeObject3D, lambertMaterialOf } from "./scene-utils"

function meshesOf(root: THREE.Object3D): THREE.Mesh[] {
  const list: THREE.Mesh[] = []
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) list.push(obj)
  })
  return list
}

function lambertOf(root: THREE.Object3D): THREE.MeshLambertMaterial[] {
  return meshesOf(root).flatMap((mesh) => {
    const material = lambertMaterialOf(mesh)
    return material ? [material] : []
  })
}

function compile(material: THREE.MeshLambertMaterial) {
  const shader = {
    uniforms: {} as Record<string, { value: number }>,
    vertexShader: THREE.ShaderLib.lambert.vertexShader,
    fragmentShader: THREE.ShaderLib.lambert.fragmentShader,
  }
  ;(material.onBeforeCompile as unknown as (value: unknown) => void)(shader)
  return shader
}

function uniform(shader: ReturnType<typeof compile>, name: string) {
  const slot = shader.uniforms[name]
  if (!slot) throw new Error(`missing uniform ${name}`)
  return slot
}

function first<T>(values: readonly T[]): T {
  const value = values[0]
  if (value === undefined) throw new Error("missing item")
  return value
}

const ownedInfo: CastInfo = {
  archetypeId: "draconic",
  seed: 12,
  name: "Gilded Owned",
  stage: "baby",
  branch: "cinder_courser",
}

const rivalInfo: CastInfo = {
  archetypeId: "bovine",
  seed: 15,
  name: "Gilded Rival",
  stage: "baby",
  branch: null,
}

const plainInfo: CastInfo = {
  archetypeId: "draconic",
  seed: 42,
  name: "Plain",
  stage: "baby",
  branch: "cinder_courser",
}

describe("arena gilded creature FX (FR-3, FR-5, AC-3, AC-4, AC-7)", () => {
  beforeEach(() => {
    resetCreatureFxClock()
  })

  test("gilded shimmer attaches to both sides with isolated handles", async () => {
    const arenaGroup = new THREE.Group()
    const pairs: CastPair[] = []
    await buildSpotPair(
      ownedInfo,
      rivalInfo,
      arenaGroup,
      () => true,
      {},
      (ready) => {
        pairs.push(ready)
      },
    )
    const { owned, rival } = first(pairs)
    expect(arenaGroup.children.length).toBe(2)
    expect(owned.creatureFx?.lookId).toBe("gilded")
    expect(rival.creatureFx?.lookId).toBe("gilded")
    expect(owned.creatureFx).not.toBe(rival.creatureFx)
    const ownedMaterials = lambertOf(owned.group)
    const rivalMaterials = lambertOf(rival.group)
    expect(ownedMaterials.length).toBeGreaterThan(0)
    expect(rivalMaterials.length).toBeGreaterThan(0)
    const ownedShader = compile(first(ownedMaterials))
    const rivalShader = compile(first(rivalMaterials))
    owned.creatureFx?.setDissolve(0.3)
    expect(uniform(ownedShader, "uCreatureFxDissolve").value).toBe(0.3)
    expect(uniform(rivalShader, "uCreatureFxDissolve").value).toBe(0)
    const tint = branchTint("cinder_courser")
    if (!tint) throw new Error("missing branch tint")
    expect(first(ownedMaterials).color.getHex()).toBe(tint.getHex())
    for (const material of [...ownedMaterials, ...rivalMaterials]) {
      expect(material.userData[CREATURE_FX_MATERIAL_LOOK_KEY]).toBe("gilded")
      expect(material.customProgramCacheKey()).toStartWith(
        CREATURE_FX_PROGRAM_CACHE_PREFIX,
      )
    }
    disposeFighter(owned, arenaGroup)
    disposeFighter(rival, arenaGroup)
    expect(owned.creatureFx?.disposed).toBe(true)
    expect(rival.creatureFx?.disposed).toBe(true)
    expect(arenaGroup.children.length).toBe(0)
  })

  test("hit-flash restores branch-tinted gilded palette after shimmer attach", async () => {
    const arenaGroup = new THREE.Group()
    const owned = await buildSpot(ownedInfo, 1, arenaGroup)
    const tint = branchTint("cinder_courser")
    if (!tint) throw new Error("missing branch tint")
    for (const [mesh, base] of owned.baseColors) {
      expect(base.getHex()).toBe(tint.getHex())
      lambertMaterialOf(mesh)?.color.copy(base)
    }
    let step: ((dt: number) => boolean) | null = null
    const loop = {
      add(fn: (dt: number) => boolean) {
        step = fn
      },
    } as unknown as EffectLoop
    const flash = createFlashLayer({ loop, pref: () => "full" })
    flash.start(owned)
    for (const mesh of owned.baseColors.keys()) {
      expect(lambertMaterialOf(mesh)?.color.getHex()).toBe(0xffffff)
    }
    if (step) (step as (dt: number) => boolean)(10_000)
    for (const mesh of owned.baseColors.keys()) {
      expect(lambertMaterialOf(mesh)?.color.getHex()).toBe(tint.getHex())
    }
    const material = first(lambertOf(owned.group))
    const shader = compile(material)
    expect(shader.fragmentShader).toContain("#include <color_fragment>")
    expect(shader.fragmentShader).toContain("gl_FragColor.rgb +=")
    disposeFighter(owned, arenaGroup)
  })

  test("settlePalettes restores gilded branch base colors", async () => {
    const arenaGroup = new THREE.Group()
    const rival = await buildSpot(rivalInfo, -1, arenaGroup)
    const base = [...rival.baseColors.values()][0]?.clone()
    if (!base) throw new Error("missing base color")
    const material = first(lambertOf(rival.group))
    material.color.setRGB(0.1, 0.2, 0.3)
    settlePalettes([rival])
    expect(material.color.getHex()).toBe(base.getHex())
    disposeFighter(rival, arenaGroup)
  })

  test("non-gilded arena combatants keep the stock shader on both sides", async () => {
    const arenaGroup = new THREE.Group()
    const owned = await buildSpot(plainInfo, 1, arenaGroup)
    const rival = await buildSpot(plainInfo, -1, arenaGroup)
    expect(owned.creatureFx).toBeNull()
    expect(rival.creatureFx).toBeNull()
    for (const fighter of [owned, rival]) {
      const materials = lambertOf(fighter.group)
      expect(materials.length).toBeGreaterThan(0)
      for (const material of materials) {
        expect(material.userData[CREATURE_FX_MATERIAL_LOOK_KEY]).toBeUndefined()
        expect(
          material
            .customProgramCacheKey()
            .startsWith(CREATURE_FX_PROGRAM_CACHE_PREFIX),
        ).toBe(false)
      }
    }
    disposeFighter(owned, arenaGroup)
    disposeFighter(rival, arenaGroup)
    expect(arenaGroup.children.length).toBe(0)
  })

  test("disposeFighter releases the gilded handle and material resources", async () => {
    const arenaGroup = new THREE.Group()
    const owned = await buildSpot(ownedInfo, 1, arenaGroup)
    const handle = owned.creatureFx
    if (!handle) throw new Error("missing gilded handle")
    let materialDisposals = 0
    for (const material of lambertOf(owned.group)) {
      material.addEventListener("dispose", () => {
        materialDisposals += 1
      })
    }
    const count = lambertOf(owned.group).length
    disposeFighter(owned, arenaGroup)
    expect(handle.disposed).toBe(true)
    expect(materialDisposals).toBe(count)
    expect(arenaGroup.children.length).toBe(0)
    handle.setDissolve(0.8)
    expect(handle.dissolve).toBe(0)
  })

  test("preview and gallery builders never attach gilded FX", async () => {
    const preview = createPreviewLoader({
      build: (archetype, seed, options) =>
        buildCreatureGroupAsync(archetype, seed, options),
      dispose: disposeObject3D,
    })
    const previewGroup = await preview.load({
      archetype: "draconic",
      seed: 12,
      stage: "baby",
      grey: false,
      flat: false,
      angle: "3-4",
      zoom: 1,
      fit: 1,
      blink: null,
    })
    expect(previewGroup).not.toBeNull()
    if (previewGroup) {
      const rarity = (previewGroup.userData.dna as { rarity?: string[] }).rarity
      expect(rarity).toContain("gilded")
      for (const material of lambertOf(previewGroup)) {
        expect(material.userData[CREATURE_FX_MATERIAL_LOOK_KEY]).toBeUndefined()
        expect(
          material
            .customProgramCacheKey()
            .startsWith(CREATURE_FX_PROGRAM_CACHE_PREFIX),
        ).toBe(false)
      }
    }
    preview.dispose()

    const mounted: THREE.Group[] = []
    let captured: readonly THREE.Group[] = []
    const batch = createGalleryBatch({
      build: (archetype, seed, options) =>
        buildCreatureGroupAsync(archetype, seed, options),
      mount: (_specimens, groups) => {
        mounted.push(...groups)
        captured = groups
      },
      dispose: disposeObject3D,
    })
    await batch.render(
      [
        { seed: 12, archetype: "draconic", x: 0, name: "Gilt" },
        { seed: 42, archetype: "draconic", x: 1, name: "Plain" },
      ],
      "baby",
    )
    expect(captured.length).toBe(2)
    expect(mounted.length).toBe(2)
    for (const group of captured) {
      for (const material of lambertOf(group)) {
        expect(material.userData[CREATURE_FX_MATERIAL_LOOK_KEY]).toBeUndefined()
        expect(
          material
            .customProgramCacheKey()
            .startsWith(CREATURE_FX_PROGRAM_CACHE_PREFIX),
        ).toBe(false)
      }
    }
    batch.clear()
    preview.dispose()
  })
})
