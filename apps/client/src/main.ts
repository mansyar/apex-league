import {
  chooseStarter,
  clearSave,
  createInitialState,
  loadBoot,
  readRawSave,
} from "@apex/sim"
import { createArena } from "./app/arena"
import { createAudioWiring } from "./app/audio"
import { createHudScreen } from "./app/hud-screen"
import { BOOT_FAILURE_CAUSE, createRuntime } from "./app/runtime"
import { createSceneSync } from "./app/scene-sync"
import type { ScreenDeps } from "./app/screen-deps"
import {
  createCupScreen,
  createGraduationScreen,
  createSparScreen,
} from "./app/screens"
import { buildArena } from "./arena"
import { careCueForEvent } from "./audio/careCues"
import { bootBoardsPanel } from "./board/boot"
import { bootBrowserCloud } from "./cloud/boot"
import { readCredentials } from "./cloud/credentials"
import { buildCloudPanel, mountCloudPanel } from "./cloud/panel"
import { clearPendingImport } from "./cloud/pending-import"
import { buildSaveImport } from "./cloud/save-import"
import { showFailurePlate } from "./failure-plate"
import { createLiveInvite } from "./live/invite"
import { resolveMotionPref } from "./motion"
import { mountMoveLabIfRequested } from "./movelab/entry"
import { buildRecoveryModal, recoveryFileName } from "./recovery"
import { createScene, type SceneHandle } from "./scene"
import { createStaging } from "./staging"
import { createStarterChoice } from "./starter"
import { createGameStore } from "./store"
import { createSwap } from "./swap"
import "./ui/kit.css"
import "./base.css"
import "./ranch-topbar.css"
import "./ranch.css"
import "./ranch-overlays.css"
import "./ranch-responsive.css"
import "./graduation.css"
import "./nursery.css"
import "./starter.css"
import "./cup.css"
import "./spar-setup.css"
import "./spar.css"
import "./battle-hud.css"
import "./arena-hud-lanes.css"
import "./battle-telemetry.css"
import "./cloud/cloud.css"
import "./board/board.css"

const app = document.querySelector<HTMLElement>("#app")
if (!app) throw new Error("#app container missing")

// Boot is the one place a graphics failure is expected — no WebGL, a blocked
// context, a dead driver. It routes to the failure plate (F7) instead of a
// blank page; the boot placeholder comes down either way.
let scene: SceneHandle
try {
  scene = createScene(app, {
    // The scene reports graphics health; the reducer below decides what the
    // player sees and whether the loop spins (F7).
    onGraphics: (status) => runtime.apply({ kind: "graphics", status }),
    // Ambient pet (ranch_rituals_20261018 FR6): the scene only says a pet
    // reaction started; the pure cue table decides whether it is audible
    // (muted stays silent) and the player's gate handles the rest. On the
    // morning-after's ritual day the chirp carries the day's class: the
    // careCues table re-voices the pet per outcome (postcup_morning_after
    // FR-8) — no new assets, same gates.
    onPet: () => {
      const cue = careCueForEvent(
        {
          kind: "pet",
          morningAfter: store.pendingMorningAfter()?.class,
        },
        store.get().settings,
      )
      if (cue) audio.player.play(cue)
    },
  })
} catch (error) {
  console.error("boot failed", error)
  document.getElementById("boot-plate")?.remove()
  showFailurePlate(app, BOOT_FAILURE_CAUSE)
  // Everything below wires against the scene; stopping here is the point.
  throw error
}
document.getElementById("boot-plate")?.remove()
const arena = buildArena(scene.sceneRoot)
scene.attachArena?.(arena)
const staging = createStaging(arena.group, undefined, scene.cameraPosition)
const swap = createSwap(scene, arena)

// Dev-only Move Lab (elemental-identity FR-8, NFR-6): `?movelab` mounts the
// staging-direct rig; the lab chunk stays out of production builds.
const moveLabMode = mountMoveLabIfRequested({ app, scene, staging, swap })

const storage: Storage = window.localStorage
// Boot reads once: no save (silent fresh start), an unreadable save (fresh
// start + a calm notice), or a healthy payload (state + cup session).
const boot = loadBoot(storage)
const saved = boot && "state" in boot ? boot : null
// A corrupt save opens a blocking recovery dialog; the starter picker must
// never overwrite those bytes before the player chooses to start over.
const corruptBoot = boot !== null && "corrupt" in boot
const recovery = buildRecoveryModal({
  onDownload: () => {
    const raw = readRawSave(storage)
    if (raw === null) return false
    const url = URL.createObjectURL(
      new Blob([raw], { type: "application/json" }),
    )
    const anchor = document.createElement("a")
    anchor.href = url
    anchor.download = recoveryFileName(new Date())
    anchor.click()
    URL.revokeObjectURL(url)
    return true
  },
  onReset: () => {
    try {
      clearSave(storage)
      clearPendingImport(storage)
    } finally {
      window.location.reload()
    }
  },
})
app.append(recovery.root)
if (corruptBoot) recovery.open()
// A restored session only resumes while its cup day is current.
const restoredSession =
  saved?.session && saved.session.bracket.day === saved.state.day
    ? saved.session
    : null

// The cloud, if this build has one (FR-11, AC-11): an unset origin means
// no cloud object, adapter, or request (NFR-2); a corrupt boot gates the
// cloud off until an explicit reset/reload (FR-1, AC-1).
const cloud = bootBrowserCloud({
  boot,
  local: storage,
  origin: import.meta.env.VITE_API_ORIGIN,
})

// The store is the single mutation path: handlers adopt a new state with
// commit(), which persists and notifies the hud/spar/cup subscribers in a
// fixed order — no handler hand-rolls that fanout anymore. The cup session
// (save v7) rides every save so a refresh mid-walk resumes exactly here.
const store = createGameStore(
  saved?.state ?? createInitialState(),
  // Behind the same autosave (FR-5): the cloud adapter writes through to
  // localStorage and queues the push; the read path never leaves the device.
  cloud?.adapter ?? storage,
  {
    onPersistError: () => hud.announceSaveFailure(),
    initialSession: restoredSession,
  },
)

// Scene sync first: camera + creature rebuilds lean on it. The readiness flag
// is a DOM signal for the regression probes: it clears while a sync is in
// flight and turns true only after the latest creature + prop scatter settles.
const sceneSync = createSceneSync(scene, store, {
  isInArena: () => app.classList.contains("app-in-arena"),
  onReadyChange: (ready) => {
    if (ready) app.dataset.ranchReady = "true"
    else delete app.dataset.ranchReady
  },
})
sceneSync.applyCameraStyle()

// Arena entry/exit choreography, shared by the spar and the cup; the beds
// arrive after these hooks (they are only touched when a fight starts).
const arenaEntry = createArena({
  app,
  scene,
  staging,
  swap,
  store,
  arena,
  getBeds: () => audio.beds,
})

// Audio: player, beds, first-gesture unlock and the step-cue bridge.
const audio = createAudioWiring(store)

const screenDeps: ScreenDeps = {
  app,
  store,
  audio,
  arena: arenaEntry,
  scene,
  sceneSync,
  staging,
  cloudSync: cloud?.sync ?? null,
}

// The spar (with its arena hand-off), then the arena's presentation layer
// (hit vignette + director hook), then the reduced-motion hand-off — the
// order the inline blocks held.
const spar = createSparScreen(screenDeps)
arenaEntry.wirePresentation()
arenaEntry.applyMotionPref()

// The live cup, the graduation flow and the care HUD, each built from the
// same dependencies in the original boot order.
const cup = createCupScreen({ ...screenDeps, restoredSession })
const graduation = createGraduationScreen({
  ...screenDeps,
  getHud: () => hud,
})

const importModal = buildSaveImport({
  storage,
  cloud,
  onFailed: () =>
    hud.noticeSettings("Couldn't write that save — try again.", true),
})

// The trainer surface (FR-8, FR-11): id, passphrase, sign-in, sync line.
// Built only when this build has a cloud; credentials live in their own key
// beside the save — never inside it, because a save is exported and shared
// (save-transfer.ts).
const cloudPanel = cloud
  ? buildCloudPanel({
      sync: cloud.sync,
      credentials: () => readCredentials(storage),
      queued: () => cloud.sync.queuedPushes(),
    })
  : null

// The boards (FR-5, FR-6) with the ghost champions beside them (FR-4): public
// lists via the cloud api, opened as local-only spar bouts on Fight.
// Local-only builds have no cloud object, so they get no board either.
const boardPanel = bootBoardsPanel({
  cloud,
  storage,
  now: () => Date.now(),
  onFight: (ghost) => spar.fightGhost(ghost),
})

const liveChip = createLiveInvite({
  app,
  arena: arenaEntry,
  staging,
  audio,
  storage,
  apiOrigin: import.meta.env.VITE_API_ORIGIN ?? null,
  livePvpFlag: import.meta.env.VITE_ENABLE_LIVE_PVP ?? null,
})

const hud = createHudScreen({
  ...screenDeps,
  graduation,
  storage,
  askImport: (data) => importModal.ask(data),
  extraChips: [
    ...(cloudPanel ? [cloudPanel.chip] : []),
    ...(boardPanel ? [boardPanel.chip] : []),
    ...(liveChip ? [liveChip] : []),
  ],
})

// Appended after the HUD so the replace-save dialog stacks above Settings
// (both are kit-modals at the same z-index; DOM order wins).
app.append(importModal.root)

if (cloudPanel && cloud) mountCloudPanel(app, cloudPanel, cloud.sync)

if (boardPanel) {
  // Above the trainer card (same kit-modal layer; DOM order wins).
  app.append(boardPanel.root)
}

// The store's fixed fanout: every commit persists (inside commit) and then
// updates the hud, the spar preview, and the cup chip — in that order —
// exactly like the old per-handler fanout did. Handlers only add their
// site-specific scene work on top.
store.subscribe((s) => hud.update(s))
store.subscribe((s) => spar.update(s.creature ?? null))
store.subscribe((s) => cup.update(s))
store.subscribe((s) => audio.player.setMuted(s.settings.muted))
store.subscribe((s) =>
  audio.player.setVolumes({
    music: s.settings.musicVolume,
    sfx: s.settings.sfxVolume,
  }),
)
store.subscribe((s) => audio.beds.setMuted(s.settings.muted))
store.subscribe((s) => audio.beds.setVolume(s.settings.musicVolume))
store.subscribe((s) => graduation.update(s))

// Subscribers fire on commits, not at registration: apply the persisted mix
// once so a reload starts at the saved levels.
audio.player.setVolumes({
  music: store.get().settings.musicVolume,
  sfx: store.get().settings.sfxVolume,
})
audio.beds.setVolume(store.get().settings.musicVolume)

// First run (or a migrated v1 save without a creature): offer the starter.
// Suppressed in Move Lab mode — the rig casts its own fighters.
let starter =
  store.get().creature || moveLabMode
    ? null
    : createStarterChoice(app, {
        onPreview: (speciesId) => {
          void sceneSync.previewStarter(speciesId)
        },
        onChoose: (speciesId) => {
          // Runtime seed: a distinct partner per game, reproducible afterwards.
          const seed = Date.now() % 2 ** 31
          const nextState = chooseStarter(store.get(), speciesId, seed)
          const chosenCreature = nextState.creature
          store.commit(nextState)
          starter?.remove()
          starter = null
          void sceneSync.syncScene({
            onMounted: () => {
              if (
                chosenCreature &&
                store.get().creature === chosenCreature &&
                !app.classList.contains("app-in-arena") &&
                !resolveMotionPref(store.get().settings.reducedMotion)
              ) {
                scene.startPlayCeremony()
              }
            },
          })
          const cue = careCueForEvent({ kind: "dawn" }, store.get().settings)
          if (cue) audio.player.play(cue)
        },
      })

if (!starter) sceneSync.syncScene()
hud.update(store.get())
spar.update(store.get().creature ?? null)
cup.update(store.get())

// Adoption (FR-4, AC-4): a cloud copy that is newer than the local one is
// adopted through the store — the same instance every subscriber already
// holds — so the ranch repaints instead of being rebuilt. Adoption is one-way
// and only ever fires from `sync`, which refuses to adopt anything older than
// the local copy (AC-7). A first-run starter card folds away with it.
cloud?.sync.adoptWith((data) => {
  const session =
    data.session && data.session.bracket.day === data.state.day
      ? data.session
      : null
  store.replaceState(data.state, session)
  starter?.remove()
  starter = null
  void sceneSync.previewStarter(null)
  sceneSync.syncScene()
})

// The pull happens here, after the ranch is on screen from the local save:
// nothing above this line waited on the network (NFR-2, AC-8).
void cloud?.sync.start()

// ---------------------------------------------------------------------------
// Hidden-tab pause (F5)
//
// The browser stops painting a hidden tab but keeps firing its timers, so a
// fight carries on stepping behind the curtain and the player comes back to a
// bowl mid-punch. One reducer decides the runtime; the subscribers below stop
// drawing, stop effect time, and hold the playback chain exactly where it
// stood. Pausing is presentation-only — `advanceDay` is player-triggered, so
// there is no game clock to catch up and no outcome can change.
// ---------------------------------------------------------------------------
const runtime = createRuntime({
  app,
  scene,
  staging,
  spar,
  cup,
  beds: audio.beds,
})
