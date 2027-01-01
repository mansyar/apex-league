/**
 * The debrief announce wrapper (postcup_morning_after FR-6, review F4):
 * the HUD's update is wrapped so the ritual day's coach debrief leads
 * the ticker exactly once — the chain (routine update → debrief gate →
 * announceMorningAfter) has no other caller, so this file pins it with
 * a fake Hud double.
 */
import { describe, expect, test } from "bun:test"
import {
  assignTraining,
  chooseStarter,
  createInitialState,
  type GameState,
} from "@apex/sim"
import type { PresentationCueEvent } from "../audio/cues"
import type { GraduationFlow } from "../graduation"
import type { Hud } from "../hud"
import type { MorningAfterDerivation } from "../morning-after/derive"
import { createGameStore } from "../store"
import {
  advanceSummaryLine,
  createHudHandlers,
  type HudScreenDeps,
  withAdvanceSummary,
  withMorningAfterDebrief,
} from "./hud-screen"

const derivation = (): MorningAfterDerivation => ({
  class: "gatekeep",
  amplifiers: [],
  bossId: null,
})

/** A minimal Hud double: the wrapper only drives update and the debrief
 * announce — everything else is spread through untouched. */
const hudDouble = (lines: string[]): Hud =>
  ({
    update: () => {},
    announceMorningAfter: (line: string) => {
      lines.push(line)
    },
  }) as unknown as Hud

/** The only state the wrapper reads: the sim day and the creature. */
const ritualState = (day: number): GameState =>
  ({ day, creature: { name: "Pip" } }) as unknown as GameState

describe("the hud's morning-after debrief wrapper (FR-6)", () => {
  test("says exactly once per ritual day, and never after the settle", () => {
    const lines: string[] = []
    let pending: MorningAfterDerivation | null = derivation()
    const hud = withMorningAfterDebrief(hudDouble(lines), () => pending)
    hud.update(ritualState(7))
    hud.update(ritualState(7)) // the same day again — the latch holds
    expect(lines).toHaveLength(1)
    // The settle: the bank is consumed, so no day ever says again.
    pending = null
    hud.update(ritualState(7))
    hud.update(ritualState(8))
    expect(lines).toHaveLength(1)
  })
})

/** A ranch with a partner so growth facts are real, not invented. */
const ranchState = (): GameState => {
  const starter = chooseStarter(createInitialState(), "fire_drake", 42)
  const assigned = assignTraining(starter, "power")
  if (!assigned.ok) throw new Error("test setup: training assignment failed")
  const creature = assigned.state.creature
  if (!creature) throw new Error("test setup: no partner")
  return {
    ...assigned.state,
    actionPoints: 3,
    creature: { ...creature, fedToday: false },
  }
}

describe("the eve-of-advance summary (FR-3, AC-3, FR-6, AC-6)", () => {
  test("lists concise training, AP reset, ration and growth segments", () => {
    const line = advanceSummaryLine(ranchState())
    expect(line).toContain("Power Lifting")
    expect(line).toContain("3 AP resets")
    expect(line).toContain("Unfed")
    expect(line).toMatch(/Growth \d+\/\d+/)
    expect(line.length).toBeLessThan(80)
  })

  test("reports ration readiness and unassigned training without invention", () => {
    const state = ranchState()
    const creature = state.creature
    if (!creature) throw new Error("test setup: no partner")
    const fed = {
      ...state,
      actionPoints: 0,
      creature: { ...creature, fedToday: true, trainingProgram: null },
    }
    const line = advanceSummaryLine(fed)
    expect(line).toContain("No program assigned")
    expect(line).toContain("0 AP resets")
    expect(line).toContain("Fed")
    expect(line).not.toContain("will evolve")
  })

  test("before a partner exists it still states the real reset", () => {
    const line = advanceSummaryLine(createInitialState())
    expect(line).toContain("No program assigned")
    expect(line).toContain("AP resets")
    expect(line).not.toContain("Growth")
  })

  test("paints after the routine update so the CTA is never disabled", () => {
    const target: { textContent: string } = { textContent: "" }
    const sandbox = globalThis as unknown as { document?: unknown }
    const original = sandbox.document
    sandbox.document = {
      querySelector: (selector: string) =>
        selector === ".advance-summary" ? target : null,
    }
    let routineRan = false
    const hud: Hud = {
      ...hudDouble([]),
      update: () => {
        routineRan = true
      },
    }
    try {
      withAdvanceSummary(hud).update(ranchState())
      expect(routineRan).toBe(true)
      expect(target.textContent).toContain("Power Lifting")
    } finally {
      if (original === undefined) delete sandbox.document
      else sandbox.document = original
    }
  })

  test("renders styled segment chips and skips unchanged live-region writes", () => {
    const state = ranchState()
    const attrs: Record<string, string> = {}
    let children: Array<{
      className: string
      textContent: string
      dataset: Record<string, string>
    }> = []
    let writes = 0
    const target = {
      textContent: "",
      dataset: {} as Record<string, string>,
      setAttribute: (name: string, value: string) => {
        attrs[name] = value
      },
      replaceChildren: (
        ...nodes: Array<{
          className: string
          textContent: string
          dataset: Record<string, string>
        }>
      ) => {
        writes += 1
        children = nodes
      },
    }
    const sandbox = globalThis as unknown as { document?: unknown }
    const original = sandbox.document
    sandbox.document = {
      querySelector: (selector: string) =>
        selector === ".advance-summary" ? target : null,
      createElement: () => ({
        className: "",
        textContent: "",
        dataset: {} as Record<string, string>,
      }),
    }
    try {
      const hud = withAdvanceSummary(hudDouble([]))
      hud.update(state)
      expect(writes).toBe(1)
      expect(children.length).toBeGreaterThanOrEqual(3)
      expect(children[0]?.className).toBe("advance-summary-chip")
      expect(children[0]?.textContent).toBe("Power Lifting")
      expect(children[0]?.dataset.tone).toBe("ok")
      expect(children[2]?.textContent).toBe("Unfed")
      expect(children[2]?.dataset.tone).toBe("warn")
      expect(attrs["aria-label"]).toBe(advanceSummaryLine(state))

      hud.update(state)
      expect(writes).toBe(1) // unchanged summary: no re-announcement
      hud.update({ ...state, actionPoints: state.actionPoints + 1 })
      expect(writes).toBe(2) // a real change repaints once
    } finally {
      if (original === undefined) delete sandbox.document
      else sandbox.document = original
    }
  })

  test("an unchanged summary is not rewritten into the live region", () => {
    const state = ranchState()
    let stored = advanceSummaryLine(state)
    let writes = 0
    const target = {} as { textContent: string }
    Object.defineProperty(target, "textContent", {
      configurable: true,
      get: () => stored,
      set: (next: string) => {
        writes += 1
        stored = next
      },
    })
    const sandbox = globalThis as unknown as { document?: unknown }
    const original = sandbox.document
    sandbox.document = {
      querySelector: (selector: string) =>
        selector === ".advance-summary" ? target : null,
    }
    try {
      const hud = withAdvanceSummary(hudDouble([]))
      hud.update(state)
      expect(writes).toBe(0) // same text: no re-announcement
      hud.update({ ...state, actionPoints: state.actionPoints + 1 })
      expect(writes).toBe(1) // a real change still paints once
    } finally {
      if (original === undefined) delete sandbox.document
      else sandbox.document = original
    }
  })
})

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

const makeHudDeps = (initial: GameState) => {
  const presentationEvents: PresentationCueEvent[] = []
  const played: string[] = []
  const storage = memoryStorage()
  const store = createGameStore(initial, storage)
  const opened: string[] = []
  const deps: HudScreenDeps = {
    app: {} as HTMLElement,
    store,
    audio: {
      player: {
        play: (cue: string) => {
          played.push(cue)
        },
      },
      beds: { setScene: () => {}, setVolume: () => {} },
      duck: {},
      playStepCue: () => {},
      playPresentationCue: (event: PresentationCueEvent) => {
        presentationEvents.push(event)
      },
    } as unknown as HudScreenDeps["audio"],
    arena: {
      enterArena: () => {},
      exitArena: () => {},
      wirePresentation: () => {},
      applyMotionPref: () => {},
    },
    scene: {
      sceneVisuals: () => {},
      startEvolutionCeremony: () => {},
      startFeedCeremony: () => {},
      startRestCeremony: () => {},
      startTreatCeremony: () => {},
      startPlayCeremony: () => {},
    } as unknown as HudScreenDeps["scene"],
    sceneSync: {
      syncScene: async () => {},
      previewStarter: async () => {},
      sceneVisuals: () => {},
      applyCameraStyle: () => {},
      toggleArenaCamera: () => {},
    },
    staging: {} as HudScreenDeps["staging"],
    cloudSync: null,
    graduation: {
      openConfirm: () => {
        opened.push("confirm")
      },
      openHallOfFame: () => {
        opened.push("hall")
      },
    } as unknown as GraduationFlow,
    storage,
    askImport: () => {},
  }
  const hud = {
    update: () => {},
    announceEvolution: () => {},
    announceHatch: () => {},
    announceMorningAfter: () => {},
    noticeSettings: () => {},
  } as unknown as Hud
  const handlers = createHudHandlers(deps, () => hud)
  return { handlers, presentationEvents, played, opened, store, hud }
}

describe("hud-screen presentation cue wiring (FR-2, AC-2)", () => {
  test("evolution cue fires on stage evolution only, not normal dawn or passive update wrappers", () => {
    const base = chooseStarter(createInitialState(), "fire_drake", 42)
    const normal = makeHudDeps(base)
    // Exercise the real update wrapper stack returned by createHudScreen
    // (createHud's DOM update stays outside this handler-level test).
    const wrappedHud = withAdvanceSummary(
      withMorningAfterDebrief(normal.hud, () =>
        normal.store.pendingMorningAfter(),
      ),
    )
    wrappedHud.update(base)
    expect(normal.presentationEvents).toEqual([])
    normal.handlers.onAdvanceDay()
    expect(normal.presentationEvents).toEqual([])
    expect(normal.played).toContain("dawn-chime")

    const creature = base.creature
    if (!creature) throw new Error("test setup: no partner")
    const ready: GameState = {
      ...base,
      creature: {
        ...creature,
        ageDays: 10,
        sickCooldown: 0,
        conditions: { ...creature.conditions, mood: 80, health: 100 },
      },
    }
    const evolving = makeHudDeps(ready)
    evolving.handlers.onAdvanceDay()
    expect(evolving.store.get().creature?.stage).toBe("juvenile")
    expect(evolving.presentationEvents).toEqual([{ kind: "evolution" }])
  })

  test("navigate cues fire on graduate and Hall of Fame open", () => {
    const ctx = makeHudDeps(
      chooseStarter(createInitialState(), "fire_drake", 42),
    )
    ctx.handlers.onGraduate()
    ctx.handlers.onOpenHallOfFame()
    expect(ctx.opened).toEqual(["confirm", "hall"])
    expect(ctx.presentationEvents).toEqual([
      { kind: "navigate" },
      { kind: "navigate" },
    ])
  })

  test("confirm cues fire on train, rename, and swap without firing on care or refusals", () => {
    const base = chooseStarter(createInitialState(), "fire_drake", 42)
    const ctx = makeHudDeps(base)

    ctx.handlers.onCare("feed")
    expect(ctx.presentationEvents).toEqual([])

    ctx.handlers.onTrain("power")
    expect(ctx.presentationEvents).toEqual([{ kind: "confirm" }])

    // Refused rename during cup phase plays nothing.
    const midCup = makeHudDeps({ ...base, phase: "cup" })
    expect(midCup.handlers.onRename("Ember")).toBe(false)
    expect(midCup.presentationEvents).toEqual([])

    expect(ctx.handlers.onRename("Ember")).toBe(true)
    expect(ctx.presentationEvents).toEqual([
      { kind: "confirm" },
      { kind: "confirm" },
    ])

    // Refused swap (no creature id) plays nothing.
    expect(ctx.handlers.onBringToRanch("stable:999")).not.toBeNull()
    expect(ctx.presentationEvents).toEqual([
      { kind: "confirm" },
      { kind: "confirm" },
    ])
  })

  test("confirm cue fires when hatching a league gift egg", () => {
    const base = chooseStarter(createInitialState(), "fire_drake", 42)
    const withGift: GameState = {
      ...base,
      claimedTiers: ["silver"],
      pendingRewards: [{ speciesId: "electric_hound", seed: 7 }],
    }
    const sandbox = globalThis as unknown as { document?: unknown }
    const original = sandbox.document
    sandbox.document = { querySelector: () => null }
    try {
      const ctx = makeHudDeps(withGift)
      ctx.handlers.onHatchGift()
      expect(ctx.presentationEvents).toEqual([{ kind: "confirm" }])
    } finally {
      if (original === undefined) delete sandbox.document
      else sandbox.document = original
    }
  })
})
