import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import {
  ARTIFACT_STAGES,
  artifactManifestFor,
  WAVE6_ARTIFACT_ARCHETYPES,
  WAVE6_ARTIFACT_MANIFESTS,
} from "./manifests"

const ROOT = join(import.meta.dir, "..", "..", "..", "..")

describe("Wave 6 client artifact-manifest registry", () => {
  test("pins all 18 seed-42 baselines to their committed manifests", () => {
    expect(WAVE6_ARTIFACT_ARCHETYPES).toHaveLength(6)
    expect(ARTIFACT_STAGES).toEqual(["baby", "juvenile", "champion"])
    expect(Object.keys(WAVE6_ARTIFACT_MANIFESTS)).toHaveLength(18)
    for (const archetype of WAVE6_ARTIFACT_ARCHETYPES) {
      for (const stage of ARTIFACT_STAGES) {
        const ref = artifactManifestFor(archetype, stage)
        expect(ref, `${archetype}:${stage}`).toBeDefined()
        if (!ref) continue
        const suffix = stage === "baby" ? "" : `-${stage}`
        expect(ref.path).toBe(`artifacts/${archetype}-42${suffix}.glb`)
        const manifest = JSON.parse(
          readFileSync(
            join(ROOT, "artifacts", `${archetype}-42${suffix}.manifest.json`),
            "utf8",
          ),
        ) as {
          glbHash: string
          triCount: number
          seed: number
          generatorVersion: number
        }
        expect(manifest.seed).toBe(42)
        expect(manifest.generatorVersion).toBe(2)
        expect(ref.glbHash).toBe(manifest.glbHash)
        expect(ref.triCount).toBe(manifest.triCount)
      }
    }
  })

  test("returns undefined for unknown archetypes and stages", () => {
    expect(artifactManifestFor("draconic", "baby")).toBeUndefined()
    expect(artifactManifestFor("phoenix", "elder")).toBeUndefined()
  })
})
