import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import {
  type BattleResult,
  type FightStream,
  type FightTelemetry,
  MOVE_INDEX_SHIFT,
  PLAYBACK_PHASES,
  type PlaybackStep,
  rememberStream,
  rememberTelemetry,
  STREAM_FIELD,
  STREAM_FIELDS,
  STREAM_MOVE_IDS,
  STREAM_PHASE,
  TELEMETRY_FIELD,
  TELEMETRY_FIELDS,
  type TelemetryFrame,
} from "@apex/sim"
import { createBattleSession } from "./battle-session"
import {
  CALLOUT_HOLD_STEPS,
  chevronsFor,
  createBattleHud,
  hitReaction,
  hpFraction,
  isMovementFiller,
  plateName,
  type RangeState,
  rangeAfterStep,
  rangeFromGapMm,
  shouldAnnounceLine,
} from "./battleHud"
import { meterFraction, streamGapMm, subBarState } from "./battleHudParts"
import type { FightCasting } from "./staging"

describe("rangeAfterStep", () => {
  const cases: Array<{
    name: string
    kind: Parameters<typeof rangeAfterStep>[0]
    prev: RangeState
    expected: RangeState
  }> = [
    {
      name: "an approach closes the distance",
      kind: "approach",
      prev: "hold",
      expected: "close",
    },
    {
      name: "a close stays close",
      kind: "approach",
      prev: "close",
      expected: "close",
    },
    {
      name: "a hold keeps the previous state",
      kind: "idle",
      prev: "hold",
      expected: "hold",
    },
    {
      name: "a strike does not change range",
      kind: "melee",
      prev: "close",
      expected: "close",
    },
    {
      name: "a launch does not change range",
      kind: "projectile",
      prev: "hold",
      expected: "hold",
    },
    {
      name: "an impact does not change range",
      kind: "impact",
      prev: "close",
      expected: "close",
    },
    {
      name: "a down does not change range",
      kind: "down",
      prev: "hold",
      expected: "hold",
    },
    {
      name: "the judge call does not change range",
      kind: "judge",
      prev: "close",
      expected: "close",
    },
  ]
  for (const { name, kind, prev, expected } of cases) {
    test(name, () => {
      expect(rangeAfterStep(kind, prev)).toBe(expected)
    })
  }
})

describe("hpFraction", () => {
  const cases: Array<{ hp: number; max: number; expected: number }> = [
    { hp: 45, max: 45, expected: 1 },
    { hp: 22, max: 45, expected: 22 / 45 },
    { hp: 0, max: 45, expected: 0 },
    // Overkill damage leaves hpAfter negative — the bar must floor at 0.
    { hp: -7, max: 45, expected: 0 },
    // A degenerate max must never divide by zero.
    { hp: 10, max: 0, expected: 0 },
  ]
  for (const { hp, max, expected } of cases) {
    test(`hp ${hp} of ${max} → ${expected}`, () => {
      expect(hpFraction(hp, max)).toBe(expected)
    })
  }
})

describe("hpFraction", () => {
  test("caps at 1 when hp somehow exceeds max", () => {
    expect(hpFraction(50, 45)).toBe(1)
  })
})

describe("hitReaction", () => {
  const cases: Array<{
    name: string
    damage: number | undefined
    expected: { jolt: boolean; kick: boolean }
  }> = [
    {
      name: "a missed shot causes no reaction",
      damage: undefined,
      expected: { jolt: false, kick: false },
    },
    {
      name: "a zero-damage chip causes no reaction",
      damage: 0,
      expected: { jolt: false, kick: false },
    },
    {
      name: "a light hit jolts the plate",
      damage: 5,
      expected: { jolt: true, kick: false },
    },
    {
      name: "a heavy special kicks the whole placard",
      damage: 19,
      expected: { jolt: true, kick: true },
    },
    // The kick threshold itself: 14 stays a jolt, 15 crosses over.
    {
      name: "14 damage is still a jolt",
      damage: 14,
      expected: { jolt: true, kick: false },
    },
    {
      name: "15 damage crosses the kick line",
      damage: 15,
      expected: { jolt: true, kick: true },
    },
  ]
  for (const { name, damage, expected } of cases) {
    test(name, () => {
      expect(hitReaction(damage)).toEqual(expected)
    })
  }
})

describe("chevronsFor", () => {
  test("holding range lights one chevron", () => {
    expect(chevronsFor("hold")).toBe(1)
  })
  test("close quarters lights all three", () => {
    expect(chevronsFor("close")).toBe(3)
  })
})

describe("plateName — the plate names the doctrine (FR-16, AC-15)", () => {
  const EMBER = { name: "Ember", key: "ember", element: "fire", maxHp: 80 }

  test("a fighter with a doctrine shows it beside the name", () => {
    expect(plateName({ ...EMBER, doctrine: "kite" })).toBe("Ember · Kite")
  })

  test("a fighter with no doctrine shows only the name", () => {
    expect(plateName(EMBER)).toBe("Ember")
  })

  test("all four doctrines have a label", () => {
    const labels = (["press", "circle", "kite", "counter"] as const).map(
      (doctrine) => plateName({ ...EMBER, doctrine }),
    )
    expect(labels).toEqual([
      "Ember · Press",
      "Ember · Circle",
      "Ember · Kite",
      "Ember · Counter",
    ])
  })

  test("a rule rides after the doctrine on the same plate (FR-13)", () => {
    expect(plateName({ ...EMBER, doctrine: "kite", rule: "read_tell" })).toBe(
      "Ember · Kite · Read the tell",
    )
  })

  test("a rule with no doctrine still shows, and all four have a label", () => {
    const labels = (
      ["save_heavy", "read_tell", "keep_back", "never_trade"] as const
    ).map((rule) => plateName({ ...EMBER, rule }))
    expect(labels).toEqual([
      "Ember · Save the heavy",
      "Ember · Read the tell",
      "Ember · Keep something back",
      "Ember · Never trade",
    ])
  })
})

/** Minimal DOM stub: createBattleHud only needs these element surfaces. */
let reflowReads = 0

class FakeElement {
  tagName: string
  children: FakeElement[] = []
  parentNode: FakeElement | null = null
  textContent: string | null = null
  innerHTML = ""
  hidden = false
  attributes: Record<string, string> = {}
  private classSet = new Set<string>()
  private props = new Map<string, string>()
  private listeners = new Map<string, Array<() => void>>()
  style: {
    display: string
    width: string
    left: string
    top: string
    transition: string
    setProperty(name: string, value: string): void
    getPropertyValue(name: string): string
  }
  classList: {
    add(...names: string[]): void
    remove(...names: string[]): void
    toggle(name: string, force?: boolean): void
    contains(name: string): boolean
  }

  constructor(tag = "div") {
    this.tagName = tag.toUpperCase()
    const self = this
    this.style = {
      display: "",
      width: "",
      left: "",
      top: "",
      transition: "",
      setProperty(name: string, value: string): void {
        self.props.set(name, value)
        self.attributes[`style:${name}`] = value
      },
      getPropertyValue(name: string): string {
        return self.props.get(name) ?? ""
      },
    }
    this.classList = {
      add(...names: string[]): void {
        for (const name of names) self.classSet.add(name)
      },
      remove(...names: string[]): void {
        for (const name of names) self.classSet.delete(name)
      },
      toggle(name: string, force?: boolean): void {
        if (force ?? !self.classSet.has(name)) self.classSet.add(name)
        else self.classSet.delete(name)
      },
      contains(name: string): boolean {
        return self.classSet.has(name)
      },
    }
  }

  get className(): string {
    return [...this.classSet].join(" ")
  }

  set className(value: string) {
    this.classSet = new Set(value.split(" ").filter(Boolean))
  }

  get offsetWidth(): number {
    reflowReads += 1
    return 0
  }

  setAttribute(name: string, value: string): void {
    this.attributes[name] = value
  }

  getAttribute(name: string): string | undefined {
    return this.attributes[name]
  }

  append(...nodes: FakeElement[]): void {
    for (const node of nodes) {
      node.remove()
      node.parentNode = this
      this.children.push(node)
    }
  }

  prepend(...nodes: FakeElement[]): void {
    for (const node of [...nodes].reverse()) {
      node.remove()
      node.parentNode = this
      this.children.unshift(node)
    }
  }

  remove(): void {
    if (!this.parentNode) return
    const idx = this.parentNode.children.indexOf(this)
    if (idx >= 0) this.parentNode.children.splice(idx, 1)
    this.parentNode = null
  }

  addEventListener(type: string, listener: () => void): void {
    const list = this.listeners.get(type) ?? []
    list.push(listener)
    this.listeners.set(type, list)
  }

  removeEventListener(type: string, listener: () => void): void {
    const list = this.listeners.get(type)
    if (!list) return
    const idx = list.indexOf(listener)
    if (idx >= 0) list.splice(idx, 1)
  }

  replaceChildren(...nodes: FakeElement[]): void {
    for (const child of this.children) child.parentNode = null
    this.children = []
    this.append(...nodes)
  }
}

function find(root: FakeElement, className: string): FakeElement {
  const walk = (node: FakeElement): FakeElement | null => {
    if (node.classList.contains(className)) return node
    for (const child of node.children) {
      const found = walk(child)
      if (found) return found
    }
    return null
  }
  const found = walk(root)
  if (!found) throw new Error(`missing .${className}`)
  return found
}

type HudFight = Parameters<ReturnType<typeof createBattleHud>["show"]>[0]
const FIGHT = {
  owned: { name: "Ember Drake", key: "left", element: "fire", maxHp: 40 },
  rival: { name: "Tide Axolotl", key: "right", element: "water", maxHp: 44 },
} as unknown as HudFight

const realDocument = globalThis.document

beforeAll(() => {
  globalThis.document = {
    createElement: (tag: string) => new FakeElement(tag),
  } as unknown as Document
})

afterAll(() => {
  globalThis.document = realDocument
})

describe("createBattleHud — verdict stamp DOM and lifecycle", () => {
  const mount = () => {
    const overlay = new FakeElement()
    const hud = createBattleHud(overlay as unknown as HTMLElement)
    const stamp = find(overlay.children[0] ?? new FakeElement(), "battle-stamp")
    return {
      hud,
      stamp,
      title: find(stamp, "battle-stamp-title"),
      sub: find(stamp, "battle-stamp-sub"),
    }
  }

  test("the stamp has four divs in title/rule/sub order with exact classes", () => {
    const { stamp } = mount()
    expect(stamp.tagName).toBe("DIV")
    expect(stamp.className).toBe("battle-stamp")
    expect(stamp.children.map((child) => child.className)).toEqual([
      "battle-stamp-title",
      "battle-stamp-rule",
      "battle-stamp-sub",
    ])
    for (const child of stamp.children) expect(child.tagName).toBe("DIV")
  })

  test("the stamp root is a polite status region", () => {
    const { stamp } = mount()
    expect(stamp.attributes).toMatchObject({
      role: "status",
      "aria-live": "polite",
    })
  })

  test("show() clears the in and show classes", () => {
    const { hud, stamp } = mount()
    stamp.classList.add("battle-stamp-in")
    stamp.classList.add("battle-stamp-show")
    hud.show(FIGHT)
    expect(stamp.classList.contains("battle-stamp-in")).toBe(false)
    expect(stamp.classList.contains("battle-stamp-show")).toBe(false)
    expect(stamp.className).toBe("battle-stamp")
  })

  test("stamp() writes texts, shows the stamp and replays the in animation", () => {
    const { hud, stamp, title, sub } = mount()
    const before = reflowReads
    hud.stamp("Victory", "Ember Drake takes the Bronze Cup!")
    expect(title.textContent).toBe("Victory")
    expect(sub.textContent).toBe("Ember Drake takes the Bronze Cup!")
    expect(stamp.classList.contains("battle-stamp-show")).toBe(true)
    expect(stamp.classList.contains("battle-stamp-in")).toBe(true)
    // replayClass forces a reflow so the animation restarts on repeat calls.
    expect(reflowReads).toBeGreaterThan(before)
    const afterFirst = reflowReads
    hud.stamp("Defeat", "Tide Axolotl takes the Bronze Cup.")
    expect(stamp.classList.contains("battle-stamp-in")).toBe(true)
    expect(reflowReads).toBeGreaterThan(afterFirst)
  })

  test("hideStamp() removes both the show and in classes", () => {
    const { hud, stamp } = mount()
    hud.stamp("Victory", "done")
    hud.hideStamp()
    expect(stamp.classList.contains("battle-stamp-show")).toBe(false)
    expect(stamp.classList.contains("battle-stamp-in")).toBe(false)
    expect(stamp.className).toBe("battle-stamp")
  })
})

/**
 * FR-5 / AC-5: the placard must show the entire plate name — including
 * doctrine and rule suffixes and mirrored-rightPlate names — at every
 * viewport. The FakeElement harness covers the DOM text; the stylesheet
 * assertions cover the layout properties that decide whether that text is
 * actually visible instead of being clipped or ellipsed.
 */
describe("full battle HUD names (FR-5, AC-5)", () => {
  const css = readFileSync(join(import.meta.dir, "battle-hud.css"), "utf8")
  const nameRules = (): string[] =>
    [...css.matchAll(/\.battle-hud-name\s*\{([^}]*)\}/g)].map(
      (match) => match[1] ?? "",
    )

  test("no name rule may clip, nowrap, or ellipsis the full name", () => {
    const rules = nameRules()
    // One base rule plus the phone-tier override.
    expect(rules.length).toBeGreaterThanOrEqual(2)
    for (const rule of rules) {
      expect(rule).not.toMatch(/white-space\s*:\s*nowrap/)
      expect(rule).not.toMatch(/overflow\s*:\s*hidden/)
      expect(rule).not.toMatch(/text-overflow\s*:\s*ellipsis/)
    }
  })

  test("a name can wrap long words and shrink inside its plate", () => {
    const base = nameRules()[0] ?? ""
    expect(base).toMatch(/overflow-wrap\s*:\s*(anywhere|break-word)/)
    expect(base).toMatch(/min-width\s*:\s*0\s*;/)
  })

  test("both plates carry the complete long and mirrored name text", () => {
    const fight = {
      owned: {
        name: "Ember Drake",
        key: "left",
        element: "fire",
        maxHp: 40,
        doctrine: "kite",
        rule: "read_tell",
      },
      rival: {
        name: "Tide Axolotl",
        key: "right",
        element: "water",
        maxHp: 44,
        doctrine: "counter",
        rule: "never_trade",
      },
    } as unknown as HudFight
    const overlay = new FakeElement()
    createBattleHud(overlay as unknown as HTMLElement).show(fight)
    const root = overlay.children[0] ?? new FakeElement()
    const left = find(root, "battle-plate-left")
    const right = find(root, "battle-plate-right")
    expect(find(left, "battle-hud-name").textContent).toBe(
      "Ember Drake · Kite · Read the tell",
    )
    expect(find(right, "battle-hud-name").textContent).toBe(
      "Tide Axolotl · Counter · Never trade",
    )
  })
})

describe("Espresso battle HUD chrome (Phase 4)", () => {
  test("the context bar, HP readout and lower third render in Espresso", () => {
    const overlay = new FakeElement()
    const hud = createBattleHud(overlay as unknown as HTMLElement)
    const root = overlay.children[0] ?? new FakeElement()
    const context = find(root, "battle-hud-context")
    expect(context.textContent).toBeNull()
    // The context line is game state (cup round / spar): assistive tech must
    // receive it, so it is not hidden from the accessibility tree (F4).
    expect(context.attributes["aria-hidden"]).toBeUndefined()
    hud.setContext("Silver Cup · Final")
    expect(context.textContent).toBe("Silver Cup · Final")
    hud.show(FIGHT)
    const left = find(root, "battle-plate-left")
    const right = find(root, "battle-plate-right")
    expect(find(left, "battle-hp-max").textContent).toBe(" / 40 HP")
    expect(find(right, "battle-hp-max").textContent).toBe(" / 44 HP")
    expect(find(left, "battle-hp-num").textContent).toBe("40")
    expect(find(root, "battle-hud-lower-tab").textContent).toBe("Apex feed")
  })
})

describe("announcer callout priority and live rangefinder (FR-5, AC-5)", () => {
  const stepFor = (
    tick: number,
    line: string,
    kind: PlaybackStep["kind"] = "idle",
    damage?: number,
  ): PlaybackStep => ({
    tick,
    kind,
    actor: "left",
    damage,
    hpAfter: { left: 40, right: 44 },
    line,
    beats: 6,
    phases: PLAYBACK_PHASES[kind],
  })

  const streamFor = (gapMm: number): FightStream => {
    const data = new Int16Array(2 * STREAM_FIELDS)
    data[STREAM_FIELD.x] = -gapMm / 2
    data[STREAM_FIELDS + STREAM_FIELD.x] = gapMm / 2
    return {
      steps: 1,
      stepMs: 20,
      bounds: { minX: -4000, maxX: 4000, minZ: -3000, maxZ: 3000 },
      keys: ["left", "right"],
      data,
    }
  }

  test("120 ms movement filler never clobbers a recent impact callout", () => {
    expect(isMovementFiller("Ember Drake closes the gap.")).toBe(true)
    expect(isMovementFiller("Tide Axolotl holds.")).toBe(true)
    expect(isMovementFiller("Ember Drake lands a heavy blow.")).toBe(false)
    expect(shouldAnnounceLine("Ember Drake holds.", 10, 6)).toBe(false)
    expect(
      shouldAnnounceLine("Ember Drake holds.", 6 + CALLOUT_HOLD_STEPS, 6),
    ).toBe(true)
    expect(shouldAnnounceLine("Ember Drake lands a heavy blow.", 7, 6)).toBe(
      true,
    )

    const overlay = new FakeElement()
    const hud = createBattleHud(overlay as unknown as HTMLElement)
    hud.show(FIGHT)
    hud.update(stepFor(10, "Ember Drake lands a heavy blow.", "impact", 18))
    const line = find(
      overlay.children[0] ?? new FakeElement(),
      "battle-hud-line",
    )
    expect(line.textContent).toBe("Ember Drake lands a heavy blow.")
    hud.update(stepFor(12, "Ember Drake closes the gap."))
    expect(line.textContent).toBe("Ember Drake lands a heavy blow.")
    hud.update(stepFor(14, "Tide Axolotl holds."))
    expect(line.textContent).toBe("Ember Drake lands a heavy blow.")
    hud.update(stepFor(70, "Tide Axolotl holds."))
    expect(line.textContent).toBe("Tide Axolotl holds.")
  })

  test("rangefinder reads the live stream distance in both directions", () => {
    expect(streamGapMm(streamFor(1600), 0)).toBe(1600)
    expect(rangeFromGapMm(1600)).toBe("hold")
    expect(rangeFromGapMm(1200)).toBe("close")
    expect(rangeFromGapMm(600)).toBe("close")

    const overlay = new FakeElement()
    const hud = createBattleHud(overlay as unknown as HTMLElement)
    hud.show(FIGHT)
    const root = overlay.children[0] ?? new FakeElement()
    const label = find(root, "battle-hud-range-label")
    const chevrons = find(root, "battle-hud-chevrons").children
    expect(chevrons.length).toBe(3)

    hud.updateRange(streamGapMm(streamFor(1600), 0))
    expect(label.textContent).toBe("At range")
    expect(
      chevrons.filter((c) => c.classList.contains("battle-hud-chevron-lit")),
    ).toHaveLength(1)

    hud.updateRange(streamGapMm(streamFor(700), 0))
    expect(label.textContent).toBe("In close")
    expect(
      chevrons.filter((c) => c.classList.contains("battle-hud-chevron-lit")),
    ).toHaveLength(3)

    // Step updates must not drag a live-derived range back to "close" forever.
    hud.update(stepFor(20, "Hold."))
    expect(label.textContent).toBe("In close")
    hud.updateRange(streamGapMm(streamFor(2200), 0))
    expect(label.textContent).toBe("At range")
    hud.update(stepFor(22, "Close."))
    expect(label.textContent).toBe("At range")
  })

  test("announcer wraps without ellipsis and HUD text stays at least 11 px", () => {
    const css = readFileSync(join(import.meta.dir, "battle-hud.css"), "utf8")
    const lineRule = css.match(/\.battle-hud-line\s*\{([^}]*)\}/)?.[1] ?? ""
    expect(lineRule).toMatch(/white-space\s*:\s*normal/)
    expect(lineRule).not.toMatch(/text-overflow\s*:\s*ellipsis/)
    for (const size of css.matchAll(/font-size\s*:\s*([\d.]+)px/g)) {
      expect(Number(size[1])).toBeGreaterThanOrEqual(11)
    }
    for (const size of readFileSync(
      join(import.meta.dir, "arena-hud-lanes.css"),
      "utf8",
    ).matchAll(/font-size\s*:\s*([\d.]+)px/g)) {
      expect(Number(size[1])).toBeGreaterThanOrEqual(11)
    }
  })
})

describe("meterFraction and subBarState (FR-6)", () => {
  test("clamps safely against negative, NaN, overflow, and zero max", () => {
    expect(meterFraction(30, 60)).toBe(0.5)
    expect(meterFraction(90, 60)).toBe(1)
    expect(meterFraction(-5, 60)).toBe(0)
    expect(meterFraction(10, 0)).toBe(0)
    expect(meterFraction(Number.NaN, 60)).toBe(0)
    expect(meterFraction(20, Number.NaN)).toBe(0)
  })

  test("derives poise, stamina, and broken state from TelemetryFrame", () => {
    const intact: TelemetryFrame = {
      poise: 40,
      poiseMax: 80,
      poiseBreakMs: 0,
      stamina: 25,
      staminaMax: 100,
    }
    expect(subBarState(intact)).toEqual({
      poisePct: 0.5,
      staminaPct: 0.25,
      broken: false,
    })

    const broken: TelemetryFrame = {
      poise: 0,
      poiseMax: 80,
      poiseBreakMs: 650,
      stamina: 80,
      staminaMax: 100,
    }
    expect(subBarState(broken)).toEqual({
      poisePct: 0,
      staminaPct: 0.8,
      broken: true,
    })
  })
})

describe("BattleHud poise/stamina micro-bars and telemetry overlay (FR-6, AC-6)", () => {
  test("sub-bars stay hidden until updateMeters is called and reset on show()", () => {
    const overlay = new FakeElement()
    const hud = createBattleHud(overlay as unknown as HTMLElement)
    hud.show(FIGHT)
    const root = overlay.children[0] ?? new FakeElement()
    const left = find(root, "battle-plate-left")
    const right = find(root, "battle-plate-right")

    expect(find(left, "battle-subbars").classList.contains("is-hidden")).toBe(
      true,
    )
    expect(find(right, "battle-subbars").classList.contains("is-hidden")).toBe(
      true,
    )

    hud.updateMeters?.(
      { poise: 30, poiseMax: 60, poiseBreakMs: 0, stamina: 40, staminaMax: 80 },
      {
        poise: 0,
        poiseMax: 50,
        poiseBreakMs: 500,
        stamina: 10,
        staminaMax: 100,
      },
    )

    expect(find(left, "battle-subbars").classList.contains("is-hidden")).toBe(
      false,
    )
    expect(find(left, "battle-poise-fill").style.width).toBe("50%")
    expect(find(left, "battle-stamina-fill").style.width).toBe("50%")
    expect(find(left, "battle-poise-bar").getAttribute("data-broken")).toBe(
      "false",
    )
    expect(find(left, "battle-poise-tag").textContent).toBe("")

    expect(find(right, "battle-subbars").classList.contains("is-hidden")).toBe(
      false,
    )
    expect(find(right, "battle-poise-fill").style.width).toBe("0%")
    expect(find(right, "battle-stamina-fill").style.width).toBe("10%")
    expect(
      find(right, "battle-poise-row").classList.contains("battle-poise-broken"),
    ).toBe(true)
    expect(
      find(right, "battle-poise-bar").classList.contains("battle-poise-broken"),
    ).toBe(true)
    expect(find(right, "battle-poise-bar").getAttribute("data-broken")).toBe(
      "true",
    )
    expect(find(right, "battle-poise-tag").textContent).toBe("BROKEN")

    // Recovering from break clears tag and broken state.
    hud.updateMeters?.(
      { poise: 60, poiseMax: 60, poiseBreakMs: 0, stamina: 80, staminaMax: 80 },
      {
        poise: 50,
        poiseMax: 50,
        poiseBreakMs: 0,
        stamina: 60,
        staminaMax: 100,
      },
    )
    expect(find(right, "battle-poise-bar").getAttribute("data-broken")).toBe(
      "false",
    )
    expect(find(right, "battle-poise-tag").textContent).toBe("")

    // Legacy replay / next show() re-hides sub-bars cleanly.
    hud.show(FIGHT)
    const freshLeft = find(root, "battle-plate-left")
    const freshRight = find(root, "battle-plate-right")
    expect(
      find(freshLeft, "battle-subbars").classList.contains("is-hidden"),
    ).toBe(true)
    expect(
      find(freshRight, "battle-subbars").classList.contains("is-hidden"),
    ).toBe(true)
  })

  test("show() and hide() clear active telemetry popups and cut-ins", () => {
    const overlay = new FakeElement()
    const hud = createBattleHud(overlay as unknown as HTMLElement)
    const root = overlay.children[0] ?? new FakeElement()
    const layer = find(root, "battle-telemetry-layer")
    const stamp = find(root, "battle-stamp")
    // Telemetry layer mounts before the verdict stamp so stamps paint on top.
    expect(root.children.indexOf(layer)).toBeLessThan(
      root.children.indexOf(stamp),
    )

    hud.show(FIGHT)
    hud.showTelemetryPopup?.({
      side: 0,
      anchor: { xPct: 30, yPct: 40, usedFallback: false },
      damage: 18,
      effectiveness: "super",
    })
    hud.showCutIn?.(
      {
        side: 1,
        moveId: "maelstrom",
        label: "Maelstrom",
        element: "water",
        hue: 200,
        className: "bt-cutin bt-cutin-side-1",
      },
      { xPct: 70, yPct: 24, usedFallback: false },
    )
    expect(layer.children.length).toBe(2)

    hud.show(FIGHT)
    expect(layer.children.length).toBe(0)

    hud.showTelemetryPopup?.({
      side: 1,
      anchor: { xPct: 70, yPct: 40, usedFallback: false },
      damage: 12,
    })
    expect(layer.children.length).toBe(1)
    hud.hide()
    expect(layer.children.length).toBe(0)
  })
})

describe("mobile range indicator visibility (FR-7, AC-7)", () => {
  test("phone media query keeps .battle-hud-range visible and hides chevrons", () => {
    const css = readFileSync(
      join(import.meta.dir, "arena-hud-lanes.css"),
      "utf8",
    )
    const phoneStart = css.indexOf("@media (max-width: 767.98px)")
    expect(phoneStart).toBeGreaterThanOrEqual(0)
    const phoneEnd = css.indexOf("@media (orientation: landscape)")
    const phoneBlock = css.slice(
      phoneStart,
      phoneEnd > phoneStart ? phoneEnd : undefined,
    )

    const rangeRule =
      phoneBlock.match(/\.battle-hud-range\s*\{([^}]*)\}/)?.[1] ?? ""
    expect(rangeRule).not.toBe("")
    expect(rangeRule).not.toMatch(/display\s*:\s*none/)
    expect(rangeRule).toMatch(/display\s*:\s*flex/)
    expect(rangeRule).toMatch(/font-size\s*:\s*11px/)

    const chevronRule =
      phoneBlock.match(/\.battle-hud-chevrons\s*\{([^}]*)\}/)?.[1] ?? ""
    expect(chevronRule).toMatch(/display\s*:\s*none/)
  })
})

describe("createBattleSession dense telemetry wiring (FR-3, FR-4, FR-5, FR-6)", () => {
  const realRaf = globalThis.requestAnimationFrame
  const realCaf = globalThis.cancelAnimationFrame
  const casting = {
    owned: {
      archetypeId: "draconic",
      seed: 1,
      name: "Ember Drake",
      element: "fire",
    },
    rival: {
      archetypeId: "axolotl",
      seed: 2,
      name: "Tide Axolotl",
      element: "water",
    },
  } as unknown as FightCasting

  const makeMockHud = () => {
    const meters: Array<{ owned: TelemetryFrame; rival: TelemetryFrame }> = []
    const popups: Array<Record<string, unknown>> = []
    const cutIns: Array<{
      cutIn: { moveId: string; side: 0 | 1 }
      anchor: { xPct: number; yPct: number; usedFallback: boolean }
    }> = []
    let cleared = 0
    return {
      meters,
      popups,
      cutIns,
      get cleared() {
        return cleared
      },
      hud: {
        show: () => {},
        setContext: () => {},
        update: () => {},
        updateRange: () => {},
        stamp: () => {},
        hideStamp: () => {},
        hide: () => {},
        updateMeters: (owned: TelemetryFrame, rival: TelemetryFrame) => {
          meters.push({ owned: { ...owned }, rival: { ...rival } })
        },
        showTelemetryPopup: (input: Record<string, unknown>) => {
          popups.push(input)
        },
        showCutIn: (
          cutIn: { moveId: string; side: 0 | 1 },
          anchor: { xPct: number; yPct: number; usedFallback: boolean },
        ) => {
          cutIns.push({ cutIn, anchor })
        },
        clearTelemetry: () => {
          cleared += 1
        },
      } as unknown as ReturnType<typeof createBattleHud>,
    }
  }

  const makeStreamAndTelemetry = (
    streamKeys: readonly [string, string],
    specialMoveId: string,
  ): { stream: FightStream; telemetry: FightTelemetry } => {
    const steps = 4
    const sData = new Int16Array(steps * 2 * STREAM_FIELDS)
    const moveIdx = STREAM_MOVE_IDS.indexOf(specialMoveId) + 1
    // Put side 0 at step 1 into startup for the special move.
    for (let st = 0; st < steps; st++) {
      const b0 = st * 2 * STREAM_FIELDS
      const b1 = b0 + STREAM_FIELDS
      sData[b0 + STREAM_FIELD.x] = -800
      sData[b0 + STREAM_FIELD.hp] = 40
      sData[b0 + STREAM_FIELD.phase] =
        st === 1 || st === 2
          ? STREAM_PHASE.startup | (moveIdx << 2)
          : STREAM_PHASE.none
      sData[b1 + STREAM_FIELD.x] = 800
      sData[b1 + STREAM_FIELD.hp] = 44
    }
    const stream: FightStream = {
      steps,
      stepMs: 20,
      bounds: { minX: -4000, maxX: 4000, minZ: -3000, maxZ: 3000 },
      keys: streamKeys,
      data: sData,
    }
    const tData = new Int16Array(steps * 2 * TELEMETRY_FIELDS)
    for (let st = 0; st < steps; st++) {
      const b0 = st * 2 * TELEMETRY_FIELDS
      const b1 = b0 + TELEMETRY_FIELDS
      tData[b0 + TELEMETRY_FIELD.poise] = 60
      tData[b0 + TELEMETRY_FIELD.poiseMax] = 60
      tData[b0 + TELEMETRY_FIELD.stamina] = 100 - st * 10
      tData[b0 + TELEMETRY_FIELD.staminaMax] = 100
      tData[b1 + TELEMETRY_FIELD.poise] = st >= 2 ? 0 : 50
      tData[b1 + TELEMETRY_FIELD.poiseMax] = 50
      tData[b1 + TELEMETRY_FIELD.poiseBreakMs] = st >= 2 ? 400 : 0
      tData[b1 + TELEMETRY_FIELD.stamina] = 80
      tData[b1 + TELEMETRY_FIELD.staminaMax] = 80
    }
    const telemetry: FightTelemetry = {
      steps,
      stepMs: 20,
      keys: streamKeys,
      data: tData,
      hits: [
        {
          step: 2,
          attackerSide: 0,
          targetSide: 1,
          moveId: specialMoveId,
          label: "Pyre Lance",
          damage: 22,
          poiseDamage: 50,
          effectiveness: "super",
          position: "rear",
          counter: true,
          rearCounter: true,
          poiseBreak: true,
          kind: "strike",
        },
      ],
    }
    return { stream, telemetry }
  }

  test("wires meters, hitsInRange popups, cut-ins, and flipped stream keys", () => {
    const rafQueue: Array<() => void> = []
    let fakeNow = 1000
    const realNow = performance.now
    performance.now = () => fakeNow
    globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => {
      rafQueue.push(() => cb(fakeNow))
      return rafQueue.length
    }) as typeof requestAnimationFrame
    globalThis.cancelAnimationFrame = (() => {}) as typeof cancelAnimationFrame
    try {
      const mock = makeMockHud()
      const speedBtn = new FakeElement("button") as unknown as HTMLButtonElement
      const verdict = {
        winner: "Ember Drake",
        reason: "ko",
        events: [],
        finalHp: { left: 40, right: 0 },
      } as unknown as BattleResult
      // Flip stream key order so rival is index 0 and owned is index 1.
      const { stream, telemetry } = makeStreamAndTelemetry(
        ["right", "left"],
        "pyre_lance",
      )
      rememberStream(verdict, stream)
      rememberTelemetry(verdict, telemetry)

      const session = createBattleSession({
        hud: mock.hud,
        speedButton: speedBtn,
        onStep: () => {},
        onLine: () => {},
        onFightStart: () => {},
        onPace: () => {},
        motionPref: () => false,
        stampTitle: () => "Victory",
        onFinish: () => {},
        projectWorld: (pt) => ({ x: pt.x * 0.5, y: 0.1, z: 0.2 }),
      })

      session.begin(FIGHT, verdict, casting)
      // Advance clock through step 1, step 3 (skipping step 2), and duplicate frame.
      const tick = (ms: number) => {
        fakeNow = 1000 + ms
        const cb = rafQueue.shift()
        cb?.()
      }
      tick(20)
      tick(60)
      // Repeating same frame time must not emit duplicate popups or cut-ins.
      tick(60)

      expect(mock.meters.length).toBeGreaterThanOrEqual(2)
      const latest = mock.meters[mock.meters.length - 1]
      // Flipped: owned (HUD left) reads stream index 1, rival (HUD right) reads index 0.
      expect(latest?.owned.poiseBreakMs).toBe(400)
      expect(latest?.rival.poiseMax).toBe(60)

      expect(mock.cutIns).toHaveLength(1)
      expect(mock.cutIns[0]?.cutIn.moveId).toBe("pyre_lance")
      expect(mock.cutIns[0]?.cutIn.side).toBe(1) // index 0 in flipped keys is rival
      expect(mock.cutIns[0]?.anchor.usedFallback).toBe(false)

      expect(mock.popups).toHaveLength(1)
      expect(mock.popups[0]?.side).toBe(0) // targetSide 1 in flipped keys is owned
      expect(mock.popups[0]?.damage).toBe(22)
      expect(mock.popups[0]?.effectiveness).toBe("super")
      expect(mock.popups[0]?.rearCounter).toBe(true)
      expect(mock.popups[0]?.poiseBreak).toBe(true)
      const popupAnchor = mock.popups[0]?.anchor as
        | { usedFallback: boolean }
        | undefined
      expect(popupAnchor?.usedFallback).toBe(false)

      session.stop()
    } finally {
      performance.now = realNow
      globalThis.requestAnimationFrame = realRaf
      globalThis.cancelAnimationFrame = realCaf
    }
  })

  test("reduced-motion instant dump suppresses telemetry popups and cut-ins", () => {
    const mock = makeMockHud()
    const speedBtn = new FakeElement("button") as unknown as HTMLButtonElement
    const verdict = {
      winner: "Ember Drake",
      reason: "ko",
      events: [
        {
          tick: 1,
          kind: "basic",
          actor: "Ember Drake",
          actorKey: "left",
          damage: 14,
          hpAfter: { left: 40, right: 30 },
          line: "Ember Drake hits!",
        },
      ],
      finalHp: { left: 40, right: 30 },
    } as unknown as BattleResult

    const session = createBattleSession({
      hud: mock.hud,
      speedButton: speedBtn,
      onStep: () => {},
      onLine: () => {},
      onFightStart: () => {},
      onPace: () => {},
      motionPref: () => true,
      stampTitle: () => "Victory",
      onFinish: () => {},
    })

    const path = session.begin(FIGHT, verdict, casting)
    expect(path).toBe("instant")
    expect(mock.popups).toHaveLength(0)
    expect(mock.cutIns).toHaveLength(0)
  })

  test("legacy no-telemetry onStep fallback uses actorKey when hpAfter does not drop (F3)", async () => {
    const mock = makeMockHud()
    const speedBtn = new FakeElement("button") as unknown as HTMLButtonElement
    const verdict = {
      winner: "Ember Drake",
      reason: "ko",
      events: [
        {
          tick: 1,
          kind: "basic",
          actor: "Ember Drake",
          actorKey: "owned-id",
          damage: 11,
          hpAfter: { "owned-id": 40, "rival-id": 44 },
          line: "Ember Drake hits!",
        },
      ],
      finalHp: { "owned-id": 40, "rival-id": 33 },
    } as unknown as BattleResult
    const fight = {
      owned: {
        name: "Ember Drake",
        key: "owned-id",
        element: "fire",
        maxHp: 40,
      },
      rival: {
        name: "Tide Axolotl",
        key: "rival-id",
        element: "water",
        maxHp: 44,
      },
    } as unknown as HudFight

    const session = createBattleSession({
      hud: mock.hud,
      speedButton: speedBtn,
      onStep: () => {},
      onLine: () => {},
      onFightStart: () => {},
      onPace: () => {},
      motionPref: () => false,
      stampTitle: () => "Victory",
      onFinish: () => {},
    })

    const realSetTimeout = globalThis.setTimeout
    const callbacks: Array<() => void> = []
    globalThis.setTimeout = ((fn: () => void) => {
      callbacks.push(fn)
      return callbacks.length
    }) as unknown as typeof setTimeout

    try {
      const path = session.begin(fight, verdict, casting)
      expect(path).toBe("paced")
      callbacks.shift()?.()
      expect(mock.popups).toHaveLength(1)
      expect(mock.popups[0]?.side).toBe(1)
      expect(mock.popups[0]?.damage).toBe(11)
      session.stop()
    } finally {
      globalThis.setTimeout = realSetTimeout
    }
  })

  test("Cup mirror match keeps distinct side 0 and side 1 attribution (F4)", () => {
    const mock = makeMockHud()
    const speedBtn = new FakeElement("button") as unknown as HTMLButtonElement
    const mirrorFight = {
      owned: { name: "Mirror", key: "Mirror", element: "fire", maxHp: 40 },
      rival: { name: "Mirror", key: "Mirror", element: "fire", maxHp: 40 },
    } as unknown as HudFight
    const streamData = new Int16Array(3 * 2 * STREAM_FIELDS)
    const moveIdx = STREAM_MOVE_IDS.indexOf("pyre_lance") + 1
    // Step 1: side 0 ("Mirror") starts special; side 1 ("Mirror#1") starts special.
    streamData[1 * 2 * STREAM_FIELDS + STREAM_FIELD.phase] =
      STREAM_PHASE.startup | (moveIdx << MOVE_INDEX_SHIFT)
    streamData[(1 * 2 + 1) * STREAM_FIELDS + STREAM_FIELD.phase] =
      STREAM_PHASE.startup | (moveIdx << MOVE_INDEX_SHIFT)

    const stream: FightStream = {
      steps: 3,
      stepMs: 20,
      bounds: { minX: -4000, maxX: 4000, minZ: -3000, maxZ: 3000 },
      keys: ["Mirror", "Mirror#1"],
      data: streamData,
    }
    const telemetry: FightTelemetry = {
      steps: 3,
      stepMs: 20,
      keys: ["Mirror", "Mirror#1"],
      data: new Int16Array(3 * 2 * TELEMETRY_FIELDS),
      hits: [
        {
          step: 1,
          attackerSide: 0,
          targetSide: 1,
          moveId: "pyre_lance",
          label: "Pyre Lance",
          damage: 9,
          poiseDamage: 5,
          effectiveness: "neutral",
          position: "front",
          counter: false,
          rearCounter: false,
          poiseBreak: false,
          kind: "strike",
        },
        {
          step: 1,
          attackerSide: 1,
          targetSide: 0,
          moveId: "pyre_lance",
          label: "Pyre Lance",
          damage: 7,
          poiseDamage: 5,
          effectiveness: "neutral",
          position: "front",
          counter: false,
          rearCounter: false,
          poiseBreak: false,
          kind: "strike",
        },
      ],
    }
    const verdict = rememberTelemetry(
      rememberStream(
        {
          winner: "Mirror",
          reason: "ko",
          events: [],
          finalHp: { Mirror: 20, "Mirror#1": 0 },
        } as unknown as BattleResult,
        stream,
      ),
      telemetry,
    )

    const realNow = performance.now
    const realRaf = globalThis.requestAnimationFrame
    const realCaf = globalThis.cancelAnimationFrame
    let now = 0
    let rafQueue: Array<() => void> = []
    performance.now = () => now
    globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => {
      rafQueue.push(() => cb(now))
      return rafQueue.length
    }) as typeof requestAnimationFrame
    globalThis.cancelAnimationFrame = () => {
      rafQueue = []
    }
    const flush = (ms: number): void => {
      now = ms
      const cb = rafQueue.shift()
      cb?.()
    }

    try {
      const session = createBattleSession({
        hud: mock.hud,
        speedButton: speedBtn,
        onStep: () => {},
        onLine: () => {},
        onFightStart: () => {},
        onPace: () => {},
        motionPref: () => false,
        stampTitle: () => "Victory",
        onFinish: () => {},
      })
      session.begin(mirrorFight, verdict, casting)
      flush(20)

      expect(mock.cutIns.map((c) => c.cutIn.side)).toEqual([0, 1])
      expect(mock.popups.map((p) => p.side)).toEqual([1, 0])

      // Verify replay() resets tracking and re-emits cut-ins/popups cleanly.
      mock.cutIns.length = 0
      mock.popups.length = 0
      session.replay()
      flush(40)
      expect(mock.cutIns.map((c) => c.cutIn.side)).toEqual([0, 1])
      expect(mock.popups.map((p) => p.side)).toEqual([1, 0])
      session.stop()
    } finally {
      performance.now = realNow
      globalThis.requestAnimationFrame = realRaf
      globalThis.cancelAnimationFrame = realCaf
    }
  })
})
