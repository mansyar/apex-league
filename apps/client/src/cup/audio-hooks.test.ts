import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import {
  type BattleResult,
  chooseStarter,
  completeCup,
  createInitialState,
  forfeitCup,
  prepareCup,
  resolvePlayerMatch,
} from "@apex/sim"
import type { PresentationCueEvent } from "../audio/cues"
import { buildBracketModel } from "../bracket-model"
import { createArena } from "./arena"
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

describe("cup arena verdict & confirm cue hooks (F2, F3, F5)", () => {
  const realDocument = (globalThis as { document?: unknown }).document
  const realHTMLElement = (globalThis as { HTMLElement?: unknown }).HTMLElement
  const realSetTimeout = globalThis.setTimeout
  const realClearTimeout = globalThis.clearTimeout
  const timers = new Map<number, () => void>()
  let nextTimerId = 1

  const flushTimers = (limit = 200): void => {
    let steps = 0
    while (timers.size > 0 && steps < limit) {
      const entry = timers.entries().next().value
      if (!entry) break
      const [id, fn] = entry
      timers.delete(id)
      fn()
      steps += 1
    }
  }

  beforeEach(() => {
    timers.clear()
    nextTimerId = 1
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
    ;(globalThis as Record<string, unknown>).setTimeout = (
      fn: () => void,
    ): number => {
      const id = nextTimerId++
      timers.set(id, fn)
      return id
    }
    ;(globalThis as Record<string, unknown>).clearTimeout = (
      id: number,
    ): void => {
      timers.delete(id)
    }
  })

  afterEach(() => {
    if (realHTMLElement === undefined)
      delete (globalThis as { HTMLElement?: unknown }).HTMLElement
    else (globalThis as Record<string, unknown>).HTMLElement = realHTMLElement
    if (realDocument === undefined)
      delete (globalThis as { document?: unknown }).document
    else (globalThis as Record<string, unknown>).document = realDocument
    globalThis.setTimeout = realSetTimeout
    globalThis.clearTimeout = realClearTimeout
  })

  const makeArenaShared = (options?: {
    reducedMotion?: boolean
    rivalName?: string
  }) => {
    const { shared, events, session } = makeCupShared()
    const baseState = shared.mem.state
    if (!baseState?.creature) throw new Error("test setup: no creature")
    const ownedName = baseState.creature.name
    const rivalName =
      options?.rivalName ?? session.nextOpponent?.name ?? "Rival"
    if (session.nextOpponent && options?.rivalName) {
      shared.mem.session = {
        ...session,
        nextOpponent: { ...session.nextOpponent, name: options.rivalName },
      }
    }
    shared.mem.state = {
      ...baseState,
      settings: {
        ...baseState.settings,
        reducedMotion: options?.reducedMotion ?? false,
      },
    }
    const model = buildBracketModel(shared.mem.session ?? session)
    const playerMatch = model.find((m) => m.isPlayerMatch && !m.verdict)
    if (!playerMatch) throw new Error("test setup: no player match")
    shared.mem.pendingId = playerMatch.id
    shared.mem.picks = {
      loadout: ["ember", "claw"],
      doctrine: "press",
      rule: null,
    }

    const verdicts: Array<{ outcome: "win" | "loss"; instant: boolean }> = []
    const steps: string[] = []
    shared.handlers.onVerdict = (outcome, instant) => {
      verdicts.push({ outcome, instant })
    }
    shared.handlers.onStep = (step) => {
      steps.push(step.kind)
    }
    shared.battleChips = {
      battleChips: makeEl(["is-hidden"]),
      fastButton: makeEl(),
    } as unknown as CupShared["battleChips"]
    shared.bossIntro = makeEl(["is-hidden"])
    shared.battleHud = {
      show: () => {},
      setContext: () => {},
      update: () => {},
      updateRange: () => {},
      stamp: () => {},
      hideStamp: () => {},
      hide: () => {},
    } as unknown as CupShared["battleHud"]

    const fakeResolve =
      (battle: BattleResult): typeof resolvePlayerMatch =>
      (sess, loadout, tactic, doctrine, rule) => {
        const real = resolvePlayerMatch(sess, loadout, tactic, doctrine, rule)
        return {
          ...real,
          verdict: {
            ...real.verdict,
            winner: battle.winner,
            battle,
          },
        }
      }

    return {
      shared,
      events,
      verdicts,
      steps,
      ownedName,
      rivalName,
      fakeResolve,
    }
  }

  test("fight emits confirm and judge-ending bout fires onVerdict once across judge and onFinish", () => {
    const ctx = makeArenaShared()
    const battle: BattleResult = {
      winner: ctx.ownedName,
      reason: "time",
      finalHp: { [ctx.ownedName]: 40, [ctx.rivalName]: 20 },
      events: [
        {
          tick: 10,
          kind: "time",
          actor: ctx.ownedName,
          actorKey: ctx.ownedName,
          hpAfter: { [ctx.ownedName]: 40, [ctx.rivalName]: 20 },
          line: "Time's up.",
        },
      ],
    }
    const arena = createArena(ctx.shared, {
      resolveMatch: ctx.fakeResolve(battle),
    })

    arena.fight()
    expect(ctx.events).toEqual([{ kind: "confirm" }])

    flushTimers()
    expect(ctx.steps).toContain("judge")
    expect(ctx.verdicts).toEqual([{ outcome: "win", instant: false }])

    // Replaying resets verdictPlayed so onVerdict fires once again.
    ctx.shared.battle.replay()
    flushTimers()
    expect(ctx.verdicts).toEqual([
      { outcome: "win", instant: false },
      { outcome: "win", instant: false },
    ])
  })

  test("KO-ending bout fires onVerdict in onFinish and replay after reduced-motion dump passes instant=false (F5)", () => {
    const ctx = makeArenaShared({ reducedMotion: true })
    const battle: BattleResult = {
      winner: ctx.ownedName,
      reason: "ko",
      finalHp: { [ctx.ownedName]: 25, [ctx.rivalName]: 0 },
      events: [
        {
          tick: 5,
          kind: "down",
          actor: ctx.rivalName,
          actorKey: ctx.rivalName,
          hpAfter: { [ctx.ownedName]: 25, [ctx.rivalName]: 0 },
          line: "Down!",
        },
      ],
    }
    const arena = createArena(ctx.shared, {
      resolveMatch: ctx.fakeResolve(battle),
    })

    // Reduced-motion dump fires onFinish immediately with instant = true.
    arena.fight()
    expect(ctx.events).toEqual([{ kind: "confirm" }])
    expect(ctx.verdicts).toEqual([{ outcome: "win", instant: true }])

    // Replaying slowly after an instant dump must pass instant = false (F5).
    // Cancel the auto-exit stamp hold so it doesn't clear mem.fightNow mid-replay.
    ctx.shared.battle.hold.cancel()
    ctx.shared.battle.replay()
    flushTimers()
    expect(ctx.verdicts).toEqual([
      { outcome: "win", instant: true },
      { outcome: "win", instant: false },
    ])
  })

  test("outcome maps loss and draw (winner: null -> win)", () => {
    const lossCtx = makeArenaShared({ reducedMotion: true })
    const lossBattle: BattleResult = {
      winner: lossCtx.rivalName,
      reason: "ko",
      finalHp: { [lossCtx.ownedName]: 0, [lossCtx.rivalName]: 25 },
      events: [
        {
          tick: 5,
          kind: "down",
          actor: lossCtx.ownedName,
          actorKey: lossCtx.ownedName,
          hpAfter: { [lossCtx.ownedName]: 0, [lossCtx.rivalName]: 25 },
          line: "Down!",
        },
      ],
    }
    createArena(lossCtx.shared, {
      resolveMatch: lossCtx.fakeResolve(lossBattle),
    }).fight()
    expect(lossCtx.verdicts).toEqual([{ outcome: "loss", instant: true }])

    const drawCtx = makeArenaShared({ reducedMotion: true })
    const drawBattle: BattleResult = {
      winner: null,
      reason: "double_ko",
      finalHp: { [drawCtx.ownedName]: 0, [drawCtx.rivalName]: 0 },
      events: [
        {
          tick: 5,
          kind: "draw",
          actor: drawCtx.ownedName,
          actorKey: drawCtx.ownedName,
          hpAfter: { [drawCtx.ownedName]: 0, [drawCtx.rivalName]: 0 },
          line: "Draw!",
        },
      ],
    }
    createArena(drawCtx.shared, {
      resolveMatch: drawCtx.fakeResolve(drawBattle),
    }).fight()
    expect(drawCtx.verdicts).toEqual([{ outcome: "win", instant: true }])
  })

  test("mirror-name time decision trusts time event actorKey over raw finalHp (F2)", () => {
    const base = makeCupShared()
    const ownedName = base.shared.mem.state?.creature?.name
    if (!ownedName) throw new Error("test setup: no creature")
    const mirrorKey = `${ownedName}#1`

    // Owned has LOWER raw HP (10 vs 12) but won on HP% / poise / seed.
    const winCtx = makeArenaShared({
      reducedMotion: true,
      rivalName: ownedName,
    })
    const winBattle: BattleResult = {
      winner: ownedName,
      reason: "time",
      finalHp: { [ownedName]: 10, [mirrorKey]: 12 },
      events: [
        {
          tick: 100,
          kind: "time",
          actor: ownedName,
          actorKey: ownedName,
          hpAfter: { [ownedName]: 10, [mirrorKey]: 12 },
          line: "Time's up.",
        },
      ],
    }
    createArena(winCtx.shared, {
      resolveMatch: winCtx.fakeResolve(winBattle),
    }).fight()
    expect(winCtx.verdicts).toEqual([{ outcome: "win", instant: true }])

    // Owned has HIGHER raw HP (12 vs 10) but rival won on time event actorKey.
    const lossCtx = makeArenaShared({
      reducedMotion: true,
      rivalName: ownedName,
    })
    const lossBattle: BattleResult = {
      winner: ownedName,
      reason: "time",
      finalHp: { [ownedName]: 12, [mirrorKey]: 10 },
      events: [
        {
          tick: 100,
          kind: "time",
          actor: ownedName,
          actorKey: mirrorKey,
          hpAfter: { [ownedName]: 12, [mirrorKey]: 10 },
          line: "Time's up.",
        },
      ],
    }
    createArena(lossCtx.shared, {
      resolveMatch: lossCtx.fakeResolve(lossBattle),
    }).fight()
    expect(lossCtx.verdicts).toEqual([{ outcome: "loss", instant: true }])

    // Fallback when no time event exists uses winningSideKey(finalHp).
    const fallbackCtx = makeArenaShared({
      reducedMotion: true,
      rivalName: ownedName,
    })
    const fallbackBattle: BattleResult = {
      winner: ownedName,
      reason: "ko",
      finalHp: { [ownedName]: 5, [mirrorKey]: 0 },
      events: [],
    }
    createArena(fallbackCtx.shared, {
      resolveMatch: fallbackCtx.fakeResolve(fallbackBattle),
    }).fight()
    expect(fallbackCtx.verdicts).toEqual([{ outcome: "win", instant: true }])
  })
})
