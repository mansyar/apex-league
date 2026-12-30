import { describe, expect, test } from "bun:test"
import { chooseStarter, createInitialState, type GameState } from "@apex/sim"
import type { PresentationCueEvent } from "../audio/cues"
import type { Hud } from "../hud"
import { createGameStore } from "../store"
import { createArena } from "./arena"
import type { ScreenDeps } from "./screen-deps"
import {
  createCupHandlers,
  createGraduationHandlers,
  createSparHandlers,
} from "./screens"

const memoryStorage = (): Storage => {
  const data = new Map<string, string>()
  return {
    get length() {
      return data.size
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => {
      data.delete(key)
    },
    setItem: (key, value) => {
      data.set(key, value)
    },
  }
}

const makeDeps = (initial: GameState) => {
  const presentationEvents: PresentationCueEvent[] = []
  const played: string[] = []
  const scenes: string[] = []
  const store = createGameStore(initial, memoryStorage())
  const deps: ScreenDeps = {
    app: {} as HTMLElement,
    store,
    audio: {
      player: {
        play: (cue: string) => {
          played.push(cue)
        },
      },
      beds: {
        setScene: (scene: string) => {
          scenes.push(scene)
        },
        setVolume: () => {},
      },
      duck: {},
      playStepCue: () => {},
      playPresentationCue: (event: PresentationCueEvent) => {
        presentationEvents.push(event)
      },
    } as unknown as ScreenDeps["audio"],
    arena: {
      enterArena: () => {},
      exitArena: (returnBed?: string) => {
        scenes.push(returnBed ?? "ranch")
      },
      wirePresentation: () => {},
      applyMotionPref: () => {},
    },
    scene: {
      setPaused: () => {},
      startEvolutionCeremony: () => {},
      startMorningAfterCeremony: () => {},
    } as unknown as ScreenDeps["scene"],
    sceneSync: {
      syncScene: async () => {},
      previewStarter: async () => {},
      sceneVisuals: () => {},
      applyCameraStyle: () => {},
      toggleArenaCamera: () => {},
    },
    staging: {
      applyStep: () => {},
      applyFrame: () => {},
      setPace: () => {},
      setPaused: () => {},
    } as unknown as ScreenDeps["staging"],
    cloudSync: null,
  }
  return { deps, presentationEvents, played, scenes, store }
}

const championState = (): GameState => {
  const base = chooseStarter(createInitialState(), "fire_drake", 42)
  const creature = base.creature
  if (!creature) throw new Error("test setup: no partner")
  return {
    ...base,
    creature: {
      ...creature,
      stage: "champion",
      ageDays: 60,
      branch: "blaze",
    },
    cupsWon: 1,
  }
}

describe("screens presentation cue wiring (FR-2, AC-2)", () => {
  test("spar loadout commit plays confirm cue", () => {
    const base = chooseStarter(createInitialState(), "fire_drake", 42)
    const { deps, presentationEvents } = makeDeps(base)
    const handlers = createSparHandlers(deps)
    handlers.onSetLoadout?.(null)
    expect(presentationEvents).toEqual([{ kind: "confirm" }])
  })

  test("cup onPresentationCue forwards directly to audio.playPresentationCue", () => {
    const base = chooseStarter(createInitialState(), "fire_drake", 42)
    const { deps, presentationEvents } = makeDeps(base)
    const handlers = createCupHandlers({ ...deps, restoredSession: null })
    handlers.onPresentationCue?.({ kind: "cup-transition" })
    handlers.onPresentationCue?.({ kind: "navigate" })
    handlers.onPresentationCue?.({ kind: "confirm" })
    expect(presentationEvents).toEqual([
      { kind: "cup-transition" },
      { kind: "navigate" },
      { kind: "confirm" },
    ])
  })

  test("cup switches music beds between cup, arena, and ranch", () => {
    const base = chooseStarter(createInitialState(), "fire_drake", 42)
    const { deps, scenes } = makeDeps(base)
    const handlers = createCupHandlers({ ...deps, restoredSession: null })

    handlers.onCupOpen?.()
    handlers.onArenaExit()
    handlers.onCupClose?.()
    expect(scenes).toEqual(["cup", "cup", "ranch"])
  })

  test("cup onVerdict maps win to verdict-0 and loss to verdict-1 respecting instant and muted", () => {
    const base = chooseStarter(createInitialState(), "fire_drake", 42)
    const { deps, played, store } = makeDeps(base)
    const handlers = createCupHandlers({ ...deps, restoredSession: null })

    // Regular playback plays distinct win/loss verdicts.
    handlers.onVerdict?.("win", false)
    handlers.onVerdict?.("loss", false)
    expect(played).toEqual(["verdict-0", "verdict-1"])

    // Judge step on cup onStep does not double-play verdict-0.
    played.length = 0
    handlers.onStep(
      {
        tick: 10,
        kind: "judge",
        actor: "Ember",
        hpAfter: {},
        line: "Time!",
        beats: 3,
        phases: { windup: 0.25, contact: 0.5, recovery: 0.25 },
      },
      false,
    )
    expect(played).toEqual([])

    // Instant and muted stay silent.
    handlers.onVerdict?.("loss", true)
    store.commit({
      ...store.get(),
      settings: { ...store.get().settings, muted: true },
    })
    handlers.onVerdict?.("win", false)
    handlers.onVerdict?.("loss", false)
    expect(played).toEqual([])
  })

  test("graduation plays confirm on modal confirm and graduation on successful pick", () => {
    const sandbox = globalThis as unknown as { document?: unknown }
    const original = sandbox.document
    sandbox.document = { querySelector: () => null }
    try {
      const { deps, presentationEvents } = makeDeps(championState())
      const graduation = {
        close: () => {},
        rejectHatch: () => {},
        showEggScreen: () => {},
        showNursery: () => {},
      }
      const hud = {
        announceGraduation: () => {},
      } as unknown as Hud
      const handlers = createGraduationHandlers(
        { ...deps, getHud: () => hud },
        () => graduation,
      )

      handlers.onConfirm()
      expect(presentationEvents).toEqual([{ kind: "confirm" }])

      handlers.onPick({ kind: "species", speciesId: "water_axolotl" })
      expect(presentationEvents).toEqual([
        { kind: "confirm" },
        { kind: "graduation" },
      ])
    } finally {
      if (original === undefined) delete sandbox.document
      else sandbox.document = original
    }
  })

  test("graduation does not play graduation cue when hatch is rejected", () => {
    const { deps, presentationEvents } = makeDeps(championState())
    let rejected = false
    const graduation = {
      close: () => {},
      rejectHatch: () => {
        rejected = true
      },
      showEggScreen: () => {},
      showNursery: () => {},
    }
    const hud = {
      announceGraduation: () => {},
    } as unknown as Hud
    const handlers = createGraduationHandlers(
      { ...deps, getHud: () => hud },
      () => graduation,
    )

    handlers.onHatch([], "fire_drake", 99)
    expect(rejected).toBe(true)
    expect(presentationEvents).toEqual([])
  })
})

describe("arena music bed hand-off (FR-3, AC-3)", () => {
  test("enterArena sets arena, exitArena defaults to ranch, exitArena('cup') returns to cup", () => {
    const scenes: string[] = []
    const classes = new Set<string>()
    const app = {
      classList: {
        add: (c: string) => classes.add(c),
        remove: (c: string) => classes.delete(c),
      },
    } as unknown as HTMLElement
    const arena = createArena({
      app,
      scene: { setRanchCreatureVisible: () => {} } as never,
      staging: { cast: () => {}, clear: () => {} } as never,
      swap: { enterArena: async () => {}, exitArena: async () => {} } as never,
      store: createGameStore(createInitialState(), memoryStorage()),
      getBeds: () =>
        ({
          setScene: (scene: string) => {
            scenes.push(scene)
          },
        }) as never,
    })

    arena.enterArena({} as never)
    expect(scenes).toEqual(["arena"])
    expect(classes.has("app-in-arena")).toBe(true)

    arena.exitArena("cup")
    expect(scenes).toEqual(["arena", "cup"])
    expect(classes.has("app-in-arena")).toBe(false)

    arena.enterArena({} as never)
    arena.exitArena()
    expect(scenes).toEqual(["arena", "cup", "arena", "ranch"])
  })
})
