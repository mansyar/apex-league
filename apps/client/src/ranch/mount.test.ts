import { describe, expect, test } from "bun:test"
import { generate } from "@apex/voxel"
import * as THREE from "three"
import { applyBranchTint, buildCreatureGroup } from "../creature"
import { stageScale } from "../scene-logic"
import { disposeObject3D } from "../scene-utils"
import type { GeometryBroker } from "../voxel/broker"
import { computeGeometry } from "../voxel/compute"
import type { GeometryPayload, GeometryRequest } from "../voxel/protocol"
import { createApi } from "./api"
import { rebuild } from "./mount"
import { createRanchState } from "./state"
import type { RanchMotionDeps } from "./types"

function meshContract(root: THREE.Object3D) {
  const rows: Array<{
    name: string
    position: number[]
    scale: number[]
    color: string
  }> = []
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    const material = obj.material
    const color =
      material instanceof THREE.MeshLambertMaterial
        ? material.color.getHexString()
        : ""
    rows.push({
      name: obj.name,
      position: obj.position.toArray(),
      scale: obj.scale.toArray(),
      color,
    })
  })
  return rows.sort((a, b) => a.name.localeCompare(b.name))
}

function seedsIn(root: THREE.Object3D): number[] {
  const seeds: number[] = []
  root.traverse((obj) => {
    const dna: unknown = obj.userData.dna
    if (dna && typeof dna === "object" && "seed" in dna) {
      const seed = dna.seed
      if (typeof seed === "number") seeds.push(seed)
    }
  })
  return seeds
}

interface PendingRequest {
  request: GeometryRequest
  resolve: (payload: GeometryPayload) => void
  reject: (error: Error) => void
}

function deferredBroker() {
  const pending: PendingRequest[] = []
  const broker: GeometryBroker = {
    request(request) {
      return new Promise<GeometryPayload>((resolve, reject) => {
        pending.push({ request, resolve, reject })
      })
    },
    cancel() {
      return false
    },
    dispose() {},
  }
  const respond = (index: number): void => {
    const entry = pending[index]
    if (!entry) throw new Error(`no pending geometry request at ${index}`)
    entry.resolve(computeGeometry(entry.request))
  }
  const reject = (index: number, error: Error): void => {
    const entry = pending[index]
    if (!entry) throw new Error(`no pending geometry request at ${index}`)
    entry.reject(error)
  }
  return { broker, pending, respond, reject }
}

function testDeps() {
  const scene = new THREE.Scene()
  const disposed: THREE.Group[] = []
  const deps: RanchMotionDeps = {
    scene,
    disposeGroup(group) {
      disposed.push(group)
      disposeObject3D(group)
      scene.remove(group)
    },
    onCreatureMoved() {},
    pileX: 0,
    pileZ: 0,
  }
  return { scene, disposed, deps }
}

describe("ranch mount async rebuild (FR-2, FR-3, FR-6, AC-2)", () => {
  test("mounts the async rig with the sync builder's visual contract", async () => {
    const { scene, disposed, deps } = testDeps()
    const s = createRanchState(deps)
    await rebuild(s, "draconic", 42, "juvenile", "cinder_courser")

    expect(s.archetypeId).toBe("draconic")
    expect(s.currentStage).toBe("juvenile")
    expect(s.faceSeed).toBe(42)
    expect(disposed.length).toBe(0)
    expect(scene.children.length).toBe(1)
    const rig = s.creatureGroup
    if (!rig) throw new Error("rig was not mounted")
    expect(scene.children.includes(rig)).toBe(true)
    expect(rig.scale.x).toBeCloseTo(stageScale("juvenile"), 12)
    expect(s.rigParts.body?.name).toBe("body")
    expect(s.rigParts.head?.name).toBe("head")
    expect(s.headBaseY).toBeCloseTo(s.rigParts.head?.position.y ?? Number.NaN)
    expect(rig.getObjectByName("tail")).toBeDefined()
    expect(rig.getObjectByName("tailTip")).toBeDefined()

    const { dna, build, def } = generate("draconic", 42, "juvenile")
    const reference = buildCreatureGroup(dna, build, def.grid)
    applyBranchTint(reference, "cinder_courser")
    const inner = rig.children[0]
    if (!inner) throw new Error("rig has no inner creature group")
    const actual = meshContract(inner)
    expect(actual.length).toBeGreaterThan(0)
    expect(actual).toEqual(meshContract(reference))

    const referenceBox = new THREE.Box3().setFromObject(reference)
    const center = referenceBox.getCenter(new THREE.Vector3())
    expect(inner.position.x).toBeCloseTo(-center.x, 10)
    expect(inner.position.y).toBe(0)
    expect(inner.position.z).toBeCloseTo(-center.z, 10)
  }, 20_000)

  test("stale rebuilds dispose without replacing the mounted rig; dispose cancels pending", async () => {
    const { scene, disposed, deps } = testDeps()
    const fake = deferredBroker()
    deps.broker = fake.broker
    const s = createRanchState(deps)

    const pA = rebuild(s, "draconic", 1, "baby", null)
    expect(fake.pending.length).toBe(1)
    fake.respond(0)
    await pA
    const mounted = s.creatureGroup
    if (!mounted) throw new Error("first rig was not mounted")
    expect(scene.children.length).toBe(1)
    expect(disposed.length).toBe(0)

    const pB = rebuild(s, "bovine", 2, "juvenile", null)
    const pC = rebuild(s, "falcon", 3, "champion", null)
    expect(fake.pending.length).toBe(3)

    // B is superseded by C: its late resolution is disposed, A stays mounted.
    fake.respond(1)
    await pB
    expect(disposed.length).toBe(1)
    expect(s.creatureGroup).toBe(mounted)
    expect(s.archetypeId).toBe("draconic")
    expect(scene.children.length).toBe(1)
    expect(seedsIn(scene).includes(2)).toBe(false)

    // C is latest: it replaces A only once it is ready, disposing A.
    fake.respond(2)
    await pC
    expect(s.creatureGroup).not.toBe(mounted)
    expect(s.archetypeId).toBe("falcon")
    expect(s.currentStage).toBe("champion")
    expect(scene.children.length).toBe(1)
    expect(disposed).toContain(mounted)
    expect(seedsIn(scene)).toEqual([3])

    // Teardown invalidates the in-flight rebuild; its result is disposed.
    const pD = rebuild(s, "ray", 4, "baby", null)
    expect(fake.pending.length).toBe(4)
    createApi(s).dispose()
    fake.respond(3)
    await pD
    expect(scene.children.length).toBe(0)
    expect(seedsIn(scene)).toEqual([])
    expect(disposed.length).toBe(4)
  }, 20_000)

  test("a failed rebuild resolves cleanly and keeps the mounted rig", async () => {
    const { scene, deps } = testDeps()
    const fake = deferredBroker()
    deps.broker = fake.broker
    const s = createRanchState(deps)

    const pOk = rebuild(s, "draconic", 1, "baby", null)
    fake.respond(0)
    await pOk
    const mounted = s.creatureGroup
    expect(mounted).not.toBeNull()
    expect(scene.children.length).toBe(1)

    const pFail = rebuild(s, "bovine", 2, "juvenile", null)
    fake.reject(1, new Error("worker failed"))
    await pFail
    expect(s.creatureGroup).toBe(mounted)
    expect(s.archetypeId).toBe("draconic")
    expect(scene.children.length).toBe(1)
  }, 20_000)
})
