import { describe, expect, test } from "bun:test"
import { FX_ELEMENT_MODE_ORDER } from "./element-modes"
import {
  FX_MATERIAL_KINDS,
  FX_VERTEX_SHADER,
  fxFragmentShader,
} from "./shaders"

const HELPER_DEF = /(?:float|vec[234]|void|mat[234])\s+(\w+)\s*\(/g
const HELPER_CALL = /\b(fx\w+)\s*\(/g

function helperNames(source: string): Set<string> {
  return new Set(
    [...source.matchAll(HELPER_DEF)].flatMap((match) =>
      match[1] ? [match[1]] : [],
    ),
  )
}

function calledHelpers(source: string): Set<string> {
  return new Set(
    [...source.matchAll(HELPER_CALL)].flatMap((match) =>
      match[1] ? [match[1]] : [],
    ),
  )
}

describe("FX shader assembly", () => {
  test("vertex shader declares the shared varyings and assignments", () => {
    expect(FX_VERTEX_SHADER).toContain("varying vec3 vNormal;")
    expect(FX_VERTEX_SHADER).toContain("varying vec3 vViewDir;")
    expect(FX_VERTEX_SHADER).toContain("varying vec2 vUv;")
    expect(FX_VERTEX_SHADER).toContain(
      "gl_Position = projectionMatrix * mvPosition;",
    )
  })

  test("every kind and mode calls only defined fx helpers", () => {
    for (const kind of FX_MATERIAL_KINDS) {
      for (const mode of FX_ELEMENT_MODE_ORDER) {
        const source = fxFragmentShader(kind, mode)
        const defines = helperNames(source)
        const calls = calledHelpers(source)
        const missing = [...calls].filter((name) => !defines.has(name))
        expect({ kind, mode, missing }).toEqual({ kind, mode, missing: [] })
        expect(source).toContain("void main()")
        expect(source).toContain("gl_FragColor = vec4(")
      }
    }
  })

  test("core body uses the shared disc mask helper", () => {
    const source = fxFragmentShader("core", "fire")
    expect(source).toContain("fxDiscMask(centered, 0.5, 0.28)")
    expect(source).not.toContain("fxRadialMask")
  })
})
