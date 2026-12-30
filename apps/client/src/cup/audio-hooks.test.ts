import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import {
  chooseStarter,
  completeCup,
  createInitialState,
  forfeitCup,
  prepareCup,
} from "@apex/sim"
import type { PresentationCueEvent } from "../audio/cues"
import { buildBracketModel } from "../bracket-model"
import { createBoard } from "./board"
import { createCoachRoom } from "./coach-room"
import { createEntry } from "./entry"
import type { CupShared } from "./shared"

const makeClassList = (initial: string[] = []) => {
  const set = new Set<string>(initial)
  return {
    add: (...names: string[]) => {
      for (const n of names) set.add(n)
    },
    remove: (...names: string[]) => {
      for (const n of names) set.delete(n)
    },
    toggle: (name: string, force?: boolean): boolean => {
      const next = force === undefined ? !set.has(name) : force
      if (next) set.add(name)
      else set.delete(name)
      return next
    },
    contains: (name: string) => set.has(name),
  }
}

const makeEl = (classes: string[] = []): HTMLElement => {
  const classList = makeClassList(classes)
  const children: unknown[] = []
  const el = {
    className: classes.join(" "),
    classList,
    dataset: {} as Record<string, string>,
    style: { setProperty: () => {} } as unknown as Record<string, string>,
    textContent: "",
    innerHTML: "",
    disabled: false,
    hidden: false,
    inert: false,
    isConnected: true,
    type: "",
    children,
    parentElement: null as HTMLElement | null,
    append: (...nodes: unknown[]) => {
      children.push(...nodes)
    },
    appendChild: (node: unknown) => {
      children.push(node)
      return node
    },
    replaceChildren: (...nodes: unknown[]) => {
      children.length = 0
      children.push(...nodes)
    },
    remove: () => {},
    after: () => {},
    focus: () => {},
    setAttribute: () => {},
    removeAttribute: () => {},
    getAttribute: () => null,
    hasAttribute: () => false,
    addEventListener: () => {},
    removeEventListener: () => {},
    querySelector: () => null,
    querySelectorAll: () => [],
    getClientRects: () => [{ width: 1, height: 1 }],
    contains: () => false,
  }
  return el as unknown as HTMLElement
}

const makeCupShared = () => {
  const base = chooseStarter(createInitialState(), "fire_drake", 42)
  const cupState = { ...base, day: 7, phase: "cup" as const }
  const session = prepareCup(cupState)
  if (!session) throw new Error("test setup: prepareCup returned null")

  const events: PresentationCueEvent[] = []
  const bedCalls: string[] = []
  const scheduled: Array<() => void> = []
  const card = (id: string, column: 0 | 1 | 2) => ({
    id,
    column,
    el: makeEl(),
    ribbon: makeEl(),
    slots: { a: makeEl(), b: makeEl() },
  })
  const cards = new Map([
    ["qf1", card("qf1", 0)],
    ["qf2", card("qf2", 0)],
    ["qf3", card("qf3", 0)],
    ["qf4", card("qf4", 0)],
    ["sf1", card("sf1", 1)],
    ["sf2", card("sf2", 1)],
    ["f1", card("f1", 2)],
  ])

  const overlay = makeEl(["cup-overlay", "is-hidden"])
  const mem: CupShared["mem"] = {
    state: cupState,
    session,
    ladderBefore: null,
    committed: false,
    cursor: 0,
    timer: null,
    inBattle: false,
    pendingId: null,
    picks: null,
    fightNow: null,
    bossQuip: null,
  }

  const shared = {
    mem,
    handlers: {
      onFightStart: () => {},
      onStep: () => {},
      onFrame: () => {},
      onPace: () => {},
      onArenaExit: () => {},
      onCommit: () => {},
      onFinalize: () => {},
      onPresentationCue: (event: PresentationCueEvent) => {
        events.push(event)
      },
      onCupOpen: () => {
        bedCalls.push("open:cup")
      },
      onCupClose: () => {
        bedCalls.push("close:ranch")
      },
    },
    bracket: {
      screen: makeEl(),
      cards,
      colHeadEls: [makeEl(), makeEl(), makeEl()],
      champ: makeEl(),
      champName: makeEl(),
      cta: makeEl(),
      headTitle: makeEl(),
      headSub: makeEl(),
      headActions: makeEl(),
      tickerLine: makeEl(),
      ctaGhost: makeEl(),
      ctaGo: makeEl(),
    },
    coach: {
      screen: makeEl(),
      coachTab: makeEl(),
      fighterCard: makeEl(),
      rivalCard: makeEl(),
      kitCard: makeEl(),
      coachBack: makeEl(),
      coachGo: makeEl(),
    },
    giveup: { root: makeEl(["is-hidden"]) },
    battleHud: { hide: () => {} },
    overlay,
    close: makeEl(),
    cupButton: makeEl(),
    cupHint: makeEl(),
    driver: { stop: () => {} },
    walk: () => {},
    conclude: () => {},
    playerName: () => mem.session?.bracket.slots[0]?.name ?? "",
    matchOf: (id: string) =>
      mem.session
        ? (buildBracketModel(mem.session).find((m) => m.id === id) ?? null)
        : null,
    verdictOf: (id: string) =>
      mem.session
        ? (buildBracketModel(mem.session).find((m) => m.id === id)?.verdict ??
          null)
        : null,
    slotsOf: (id: string) => {
      const m = mem.session
        ? buildBracketModel(mem.session).find((entry) => entry.id === id)
        : undefined
      return { a: m?.a ?? null, b: m?.b ?? null }
    },
    setLine: () => {},
    showScreen: () => {},
    beat: (ms: number) => ms,
    schedule: (fn: () => void) => {
      scheduled.push(fn)
    },
    clearTimer: () => {},
  } as unknown as CupShared

  return { shared, events, bedCalls, scheduled, overlay, session }
}

describe("cup presentation cue hooks (FR-2, AC-2)", () => {
  const realDocument = (globalThis as { document?: unknown }).document
  const realHTMLElement = (globalThis as { HTMLElement?: unknown }).HTMLElement

  beforeEach(() => {
    ;(globalThis as Record<string, unknown>).HTMLElement =
      class FakeHTMLElement {}
    ;(globalThis as Record<string, unknown>).document = {
      activeElement: null,
      body: makeEl(),
      createElement: () => makeEl(),
      createDocumentFragment: () => makeEl(),
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener: () => {},
      removeEventListener: () => {},
    }
  })

  afterEach(() => {
    if (realHTMLElement === undefined)
      delete (globalThis as { HTMLElement?: unknown }).HTMLElement
    else (globalThis as Record<string, unknown>).HTMLElement = realHTMLElement
    if (realDocument === undefined)
      delete (globalThis as { document?: unknown }).document
    else (globalThis as Record<string, unknown>).document = realDocument
  })

  test("entry emits cup-transition on open and navigate on close of an open overlay", () => {
    const { shared, events, bedCalls, overlay } = makeCupShared()
    const entry = createEntry(shared)

    // Closing while already hidden plays nothing.
    entry.closeFree()
    expect(events).toEqual([])
    expect(bedCalls).toEqual([])

    entry.open()
    expect(events).toEqual([{ kind: "cup-transition" }])
    expect(bedCalls).toEqual(["open:cup"])

    // Mark visible as openModal would when running against a real DOM.
    overlay.classList.remove("is-hidden")
    entry.closeFree()
    expect(events).toEqual([{ kind: "cup-transition" }, { kind: "navigate" }])
    expect(bedCalls).toEqual(["open:cup", "close:ranch"])
  })

  test("board emits cup-transition on playerTurn and champion crown only", () => {
    const { shared, events, scheduled, session } = makeCupShared()
    const board = createBoard(shared)
    const model = buildBracketModel(session)
    const playerIdx = model.findIndex((m) => m.isPlayerMatch && !m.verdict)
    expect(playerIdx).toBeGreaterThanOrEqual(0)

    shared.mem.cursor = playerIdx
    board.walk()
    expect(events).toEqual([{ kind: "cup-transition" }])

    // Crown path on a real completed final emits cup-transition once.
    const completed = completeCup(forfeitCup(session))
    const finalIdx = buildBracketModel(completed).findIndex(
      (m) => m.id === "f1",
    )
    expect(finalIdx).toBeGreaterThanOrEqual(0)
    events.length = 0
    scheduled.length = 0
    shared.mem.session = completed
    shared.mem.cursor = finalIdx
    board.walk()
    const advance = scheduled[0]
    expect(advance).toBeDefined()
    expect(events).toEqual([])
    advance?.()
    expect(events).toEqual([{ kind: "cup-transition" }])
  })

  test("coach room emits navigate on open and close", () => {
    const { shared, events, session } = makeCupShared()
    const model = buildBracketModel(session)
    const playerMatch = model.find((m) => m.isPlayerMatch && !m.verdict)
    if (!playerMatch) throw new Error("test setup: no player match")
    shared.mem.pendingId = playerMatch.id

    const coach = createCoachRoom(shared)
    coach.openCoach()
    coach.closeCoach()
    expect(events).toEqual([{ kind: "navigate" }, { kind: "navigate" }])
  })
})
