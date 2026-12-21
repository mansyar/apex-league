import { describe, expect, test } from "bun:test"
import type * as THREE from "three"
import type { EffectComposer } from "three/addons/postprocessing/EffectComposer.js"
import { renderSceneFrame } from "../scene/frame"
import {
  ARENA_GRADE,
  ARENA_GRADE_HIDE_THRESHOLD,
  ARENA_GRADE_SHADER_KEY,
  type ArenaGrade,
  attachArenaGrade,
  createArenaGrade,
} from "./grade"

describe("arena grade pass uniform math (FR-8, AC-8)", () => {
  test("look constants are frozen, bounded, and tuned teal/amber", () => {
    expect(Object.isFrozen(ARENA_GRADE)).toBe(true)
    expect(ARENA_GRADE.shadowTint.b).toBeGreaterThan(ARENA_GRADE.shadowTint.r)
    expect(ARENA_GRADE.highlightTint.r).toBeGreaterThan(
      ARENA_GRADE.highlightTint.b,
    )
    expect(ARENA_GRADE.contrast).toBeGreaterThan(0)
    expect(ARENA_GRADE.contrast).toBeLessThan(0.25)
    expect(ARENA_GRADE.saturation).toBeGreaterThan(0)
    expect(ARENA_GRADE.saturation).toBeLessThan(0.3)
    expect(ARENA_GRADE.vignette).toBeGreaterThan(0.2)
    expect(ARENA_GRADE.vignette).toBeLessThan(0.6)
    expect(ARENA_GRADE.grain).toBeGreaterThan(0)
    expect(ARENA_GRADE.grain).toBeLessThan(0.04)
  })

  test("pass starts disabled at blend 0 with matching uniforms", () => {
    const grade = createArenaGrade()
    expect(grade.pass.enabled).toBe(false)
    expect(grade.pass.material.name).toBe(ARENA_GRADE_SHADER_KEY)
    const u = grade.uniforms
    expect(u.uBlend.value).toBe(0)
    expect(u.uTime.value).toBe(0)
    expect(u.uPulse.value).toBe(0)
    expect(u.tDiffuse.value).toBeNull()
    expect(u.uShadowTint.value.toArray()).toEqual([
      ARENA_GRADE.shadowTint.r,
      ARENA_GRADE.shadowTint.g,
      ARENA_GRADE.shadowTint.b,
    ])
    expect(u.uHighlightTint.value.toArray()).toEqual([
      ARENA_GRADE.highlightTint.r,
      ARENA_GRADE.highlightTint.g,
      ARENA_GRADE.highlightTint.b,
    ])
    expect(u.uContrast.value).toBe(ARENA_GRADE.contrast)
    expect(u.uSaturation.value).toBe(ARENA_GRADE.saturation)
    expect(u.uVignette.value).toBe(ARENA_GRADE.vignette)
    expect(u.uVignettePulseLift.value).toBe(ARENA_GRADE.vignettePulseLift)
    expect(u.uGrain.value).toBe(ARENA_GRADE.grain)
    expect(u.uGrainRate.value).toBe(ARENA_GRADE.grainFramesPerSecond)
    expect(u.uSplitScale.value).toBe(ARENA_GRADE.splitScale)
    grade.dispose()
  })

  test("blend activates only above threshold, clamps, and fades linearly", () => {
    const grade = createArenaGrade()
    grade.setBlend(ARENA_GRADE_HIDE_THRESHOLD)
    expect(grade.pass.enabled).toBe(false)
    expect(grade.uniforms.uBlend.value).toBe(ARENA_GRADE_HIDE_THRESHOLD)
    grade.setBlend(0.4)
    expect(grade.pass.enabled).toBe(true)
    expect(grade.uniforms.uBlend.value).toBe(0.4)
    grade.setBlend(3)
    expect(grade.uniforms.uBlend.value).toBe(1)
    grade.setBlend(-1)
    expect(grade.pass.enabled).toBe(false)
    expect(grade.uniforms.uBlend.value).toBe(0)
    grade.setBlend(Number.NaN)
    expect(grade.pass.enabled).toBe(false)
    expect(grade.uniforms.uBlend.value).toBe(0)
    grade.dispose()
  })

  test("update drives time and pulse, freezes time under reduced motion", () => {
    const grade = createArenaGrade()
    expect(grade.update(1.5, false, 0.4)).toBeUndefined()
    expect(grade.uniforms.uTime.value).toBe(1.5)
    expect(grade.uniforms.uPulse.value).toBe(0.4)
    grade.update(9, false, 5)
    expect(grade.uniforms.uTime.value).toBe(9)
    expect(grade.uniforms.uPulse.value).toBe(1)
    grade.update(12, false, -2)
    expect(grade.uniforms.uTime.value).toBe(12)
    expect(grade.uniforms.uPulse.value).toBe(0)

    grade.update(3, false, 0.6)
    expect(grade.uniforms.uTime.value).toBe(3)
    grade.update(99, true, 1)
    expect(grade.uniforms.uTime.value).toBe(3)
    expect(grade.uniforms.uPulse.value).toBe(0)
    grade.update(Number.NaN, false, 0.5)
    expect(grade.uniforms.uTime.value).toBe(3)
    expect(grade.uniforms.uPulse.value).toBe(0.5)
    grade.update(5, false, 0.7)
    expect(grade.uniforms.uPulse.value).toBe(0.7)
    grade.update(6, false, Number.NaN)
    expect(grade.uniforms.uTime.value).toBe(6)
    expect(grade.uniforms.uPulse.value).toBe(0)
    grade.dispose()
  })

  test("dispose frees the pass once and is idempotent", () => {
    const grade = createArenaGrade()
    let disposals = 0
    grade.pass.material.addEventListener("dispose", () => {
      disposals += 1
    })
    grade.setBlend(1)
    grade.dispose()
    grade.dispose()
    expect(grade.pass.enabled).toBe(false)
    expect(disposals).toBe(1)
  })

  test("setBlend and update are no-ops after dispose", () => {
    const grade = createArenaGrade()
    grade.setBlend(0.5)
    grade.update(2, false, 0.3)
    grade.dispose()
    expect(grade.pass.enabled).toBe(false)
    grade.setBlend(1)
    grade.update(9, false, 0.8)
    expect(grade.pass.enabled).toBe(false)
    expect(grade.uniforms.uBlend.value).toBe(0.5)
    expect(grade.uniforms.uTime.value).toBe(2)
    expect(grade.uniforms.uPulse.value).toBe(0.3)
  })
})

describe("arena grade attach/fallback (FR-8, FR-11, AC-8)", () => {
  test("inserts after existing passes and returns null without a composer", () => {
    const added: unknown[] = []
    const passes: unknown[] = []
    const composer = {
      addPass(pass: unknown) {
        added.push(pass)
        passes.push(pass)
      },
      removePass(pass: unknown) {
        const index = passes.indexOf(pass)
        if (index >= 0) passes.splice(index, 1)
      },
    } as unknown as EffectComposer
    let created = 0
    const grade = attachArenaGrade(composer, () => {
      created += 1
      return createArenaGrade()
    })
    expect(grade).not.toBeNull()
    expect(created).toBe(1)
    expect(added).toEqual([grade?.pass])
    grade?.dispose()

    let notCalled = 0
    expect(
      attachArenaGrade(null, () => {
        notCalled += 1
        return createArenaGrade()
      }),
    ).toBeNull()
    expect(notCalled).toBe(0)
  })

  test("a failing factory or addPass disposes partial work and keeps bloom intact", () => {
    const passes: unknown[] = []
    const composer = {
      addPass(pass: unknown) {
        passes.push(pass)
        throw new Error("addPass failed")
      },
      removePass(pass: unknown) {
        const index = passes.indexOf(pass)
        if (index >= 0) passes.splice(index, 1)
        throw new Error("remove failed")
      },
    } as unknown as EffectComposer
    const candidate = createArenaGrade()
    let disposals = 0
    candidate.pass.material.addEventListener("dispose", () => {
      disposals += 1
    })
    const wrap: ArenaGrade = {
      ...candidate,
      dispose() {
        candidate.dispose()
      },
    }
    expect(attachArenaGrade(composer, () => wrap)).toBeNull()
    expect(disposals).toBe(1)
    expect(() => candidate.dispose()).not.toThrow()
    expect(() =>
      attachArenaGrade(composer, () => {
        throw new Error("create failed")
      }),
    ).not.toThrow()
    expect(
      attachArenaGrade(composer, () => {
        throw new Error("create failed")
      }),
    ).toBeNull()
  })

  test("renderSceneFrame uses composer only in arena and falls back cleanly", () => {
    const renderer = {
      render() {
        renders += 1
      },
    } as unknown as THREE.WebGLRenderer
    const scene = {} as THREE.Scene
    const camera = {} as THREE.PerspectiveCamera
    let renders = 0
    let composerRenders = 0
    const composer = {
      current: {
        render() {
          composerRenders += 1
        },
      } as unknown as EffectComposer,
    }

    renderSceneFrame("ranch", renderer, scene, camera, composer)
    expect(renders).toBe(1)
    expect(composerRenders).toBe(0)
    expect(composer.current).not.toBeNull()

    renderSceneFrame("arena", renderer, scene, camera, composer)
    expect(renders).toBe(1)
    expect(composerRenders).toBe(1)

    const nullComposer = { current: null }
    renderSceneFrame("arena", renderer, scene, camera, nullComposer)
    expect(renders).toBe(2)

    // Runtime composer failure drops composer + grade and draws plain.
    const grade = createArenaGrade()
    let gradeDisposals = 0
    grade.pass.material.addEventListener("dispose", () => {
      gradeDisposals += 1
    })
    const failingComposer = {
      current: {
        render() {
          throw new Error("context lost")
        },
      } as unknown as EffectComposer,
    }
    const gradeHolder = { current: grade as ArenaGrade | null }
    renderSceneFrame(
      "arena",
      renderer,
      scene,
      camera,
      failingComposer,
      gradeHolder,
    )
    expect(failingComposer.current).toBeNull()
    expect(gradeHolder.current).toBeNull()
    expect(gradeDisposals).toBe(1)
    expect(renders).toBe(3)

    // Next frame is plain rendering without touching the dropped composer.
    renderSceneFrame(
      "arena",
      renderer,
      scene,
      camera,
      failingComposer,
      gradeHolder,
    )
    expect(renders).toBe(4)
  })
})
