/**
 * Dev-only variant gallery: an 8-creature grid regenerated from a seed
 * input. This is the instrument for herd tests (wild variation + rare
 * tiers) and the vision-gate lineups. Usage: /gallery.html?seed=42
 */
import "./ui/kit.css"
import "./base.css"
import { archetypes, parseStage, type Stage } from "@apex/voxel"
import * as THREE from "three"
import { buildCreatureGroupAsync } from "./creature"
import { disposeObject3D } from "./scene-utils"

export const GALLERY_VARIANTS = 8

export interface GalleryQuery {
  stage: Stage
  archetype: string
  seedText: string
}

/** Parse the gallery URL exactly as the page always has. */
export function parseGalleryParams(search: string): GalleryQuery {
  const params = new URLSearchParams(search)
  // `?stage=` always shows that life stage; the default mirrors the preview's.
  const stage = parseStage(params.get("stage") ?? "baby")
  const raw = params.get("archetype") ?? "draconic"
  // "mixed" rotates the whole registry; anything else must be a real
  // archetype id so unknown params fail loudly to the default.
  const archetype = raw === "mixed" || raw in archetypes ? raw : "draconic"
  return { stage, archetype, seedText: params.get("seed") ?? "42" }
}

export interface GallerySpecimen {
  seed: number
  archetype: string
  x: number
  name: string
}

/**
 * The line-up layout: seeds run base+i, "mixed" rotates every registered
 * archetype in registration order, and each row sits on the same centered
 * x spacing facing the camera.
 */
export function gallerySpecimens(
  base: number,
  archetypeParam: string,
  roster: readonly string[] = Object.keys(archetypes),
): GallerySpecimen[] {
  const specimens: GallerySpecimen[] = []
  for (let i = 0; i < GALLERY_VARIANTS; i++) {
    const seed = base + i
    // ?archetype=<id> picks one; "mixed" rotates every registered archetype
    // (herd test for cross-archetype scale/palette harmony).
    const archetype =
      archetypeParam === "mixed"
        ? (roster[i % roster.length] ?? "draconic")
        : archetypeParam
    specimens.push({
      seed,
      archetype,
      x: (i - (GALLERY_VARIANTS - 1) / 2) * 2 - 0.9,
      name: `creature-${seed}`,
    })
  }
  return specimens
}

/** The rare-tier note under the line-up, derived from mounted DNA. */
export function galleryRarityNote(
  creatures: ReadonlyArray<THREE.Object3D>,
): string {
  const rarityNote = creatures
    .map((creature) => {
      const dna = creature.userData.dna as
        | { rarity?: readonly string[] }
        | undefined
      return dna?.rarity?.join("+") ?? ""
    })
    .filter(Boolean)
    .join(", ")
  return rarityNote ? `rare: ${rarityNote}` : "no rare tiers rolled"
}

export interface GalleryBatchDeps {
  build: (
    archetype: string,
    seed: number,
    options: { stage: Stage },
  ) => Promise<THREE.Group>
  mount: (
    specimens: readonly GallerySpecimen[],
    groups: readonly THREE.Group[],
  ) => void
  dispose: (group: THREE.Group) => void
}

export interface GalleryBatch {
  render(specimens: readonly GallerySpecimen[], stage: Stage): Promise<void>
  clear(): void
}

/**
 * Latest-wins sequencing for the whole gallery line-up. A newer render
 * supersedes any in-flight batch; stale or partially failed batches dispose
 * every group they produced and never replace the mounted line-up. Only a
 * fully resolved current batch swaps in, disposing the previous groups.
 */
export function createGalleryBatch(deps: GalleryBatchDeps): GalleryBatch {
  let generation = 0
  let current: THREE.Group[] = []
  return {
    async render(specimens, stage) {
      const token = ++generation
      const results = await Promise.allSettled(
        specimens.map((specimen) => {
          try {
            return deps.build(specimen.archetype, specimen.seed, { stage })
          } catch (error) {
            return Promise.reject(error)
          }
        }),
      )
      const groups: THREE.Group[] = []
      let failed = false
      for (const result of results) {
        if (result.status === "fulfilled") groups.push(result.value)
        else failed = true
      }
      if (token !== generation || failed) {
        for (const group of groups) deps.dispose(group)
        return
      }
      const previous = current
      current = groups
      for (const group of previous) deps.dispose(group)
      deps.mount(specimens, groups)
    },
    clear() {
      generation += 1
      const previous = current
      current = []
      for (const group of previous) deps.dispose(group)
    },
  }
}

function bootGallery(): void {
  const app: HTMLDivElement = (() => {
    const el = document.querySelector<HTMLDivElement>("#app")
    if (!el) throw new Error("missing #app element")
    return el
  })()
  const query = parseGalleryParams(window.location.search)
  const stage = query.stage
  const archetypeParam = query.archetype
  // Mixed herds rotate every registered archetype in registration order, so a
  // newly registered archetype joins the rotation with zero edits here.
  const roster = Object.keys(archetypes)

  const bar = document.createElement("div")
  bar.style.cssText =
    "position:absolute;top:12px;left:12px;z-index:var(--z-bar);display:flex;gap:8px;align-items:center;color:#f0f4fa;font:13px monospace;background:rgba(10,14,24,.85);padding:8px 12px;border-radius:10px"
  const label = document.createElement("span")
  label.textContent = `stage ${stage} · base seed`
  const input = document.createElement("input")
  input.type = "number"
  input.value = query.seedText
  input.style.cssText =
    "width:90px;background:#141a26;color:#f0f4fa;border:1px solid #3a4256;border-radius:6px;padding:4px 8px;font:13px monospace"
  const note = document.createElement("span")
  note.style.color = "#8fa3c0"
  bar.append(label, input, note)
  app.appendChild(bar)

  const renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(window.devicePixelRatio)
  app.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x1a1f2e)

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100)

  scene.add(new THREE.AmbientLight(0xffffff, 0.7))
  const sun = new THREE.DirectionalLight(0xffffff, 1.6)
  sun.position.set(4, 6, 2)
  scene.add(sun)

  const ground = new THREE.Mesh(
    new THREE.BoxGeometry(400, 0.2, 400),
    new THREE.MeshLambertMaterial({ color: 0x2a3040 }),
  )
  ground.position.set(0, -0.1, -150)
  scene.add(ground)

  let creatures: THREE.Group[] = []
  const batch = createGalleryBatch({
    build: (archetype, seed, options) =>
      buildCreatureGroupAsync(archetype, seed, options),
    dispose: (group) => {
      scene.remove(group)
      const tag = group.userData.tag as HTMLDivElement | undefined
      tag?.remove()
      disposeObject3D(group)
    },
    mount: (specimens, groups) => {
      creatures = [...groups]
      for (let i = 0; i < groups.length; i++) {
        const creature = groups[i]
        const specimen = specimens[i]
        if (!creature || !specimen) continue
        // Line them up along x, facing the camera (-z toward viewer). The
        // rotated body sits ~+0.9 ahead of the group origin, so shift the row
        // to recenter.
        creature.position.x = specimen.x
        creature.rotation.y = Math.PI / 2
        creature.name = specimen.name
        const box = new THREE.Box3().setFromObject(creature)
        const center = box.getCenter(new THREE.Vector3())
        const tag = document.createElement("div")
        tag.textContent = String(specimen.seed)
        tag.style.cssText =
          "position:absolute;color:#8fa3c0;font:11px monospace;pointer-events:none"
        creature.userData.tag = tag
        creature.userData.center = center
        app.appendChild(tag)
        scene.add(creature)
      }
      note.textContent = galleryRarityNote(creatures)
      placeTags()
    },
  })

  function rebuild() {
    // An unparseable base seed clears the mounted line-up, as before.
    const base = Number.parseInt(input.value, 10)
    if (!Number.isFinite(base)) {
      batch.clear()
      return
    }
    const specimens = gallerySpecimens(base, archetypeParam, roster)
    void batch.render(specimens, stage).catch(() => {})
  }

  // Project each creature's position to screen space to place its seed tag.
  function placeTags() {
    const w = app.clientWidth
    const h = app.clientHeight
    for (const c of creatures) {
      const tag = c.userData.tag as HTMLDivElement | undefined
      if (!tag) continue
      const pos = (c.userData.center as THREE.Vector3).clone()
      pos.y = 1.6
      pos.project(camera)
      tag.style.left = `${((pos.x + 1) / 2) * w}px`
      tag.style.top = `${((-pos.y + 1) / 2) * h}px`
    }
  }

  input.addEventListener("change", rebuild)
  rebuild()

  function onResize() {
    const w = app.clientWidth
    const h = app.clientHeight
    if (w === 0 || h === 0) return
    renderer.setSize(w, h)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  window.addEventListener("resize", () => {
    onResize()
    placeTags()
  })
  onResize()

  camera.position.set(0, 3, 17)
  camera.lookAt(0, 0.9, 0)
  placeTags()

  renderer.setAnimationLoop(() => {
    renderer.render(scene, camera)
  })
}

if (typeof document !== "undefined") {
  bootGallery()
}
