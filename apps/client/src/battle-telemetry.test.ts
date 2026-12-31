import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { getMove, STREAM_MOVE_IDS, STREAM_PHASE } from "@apex/sim"
import {
  createBattleTelemetryOverlay,
  MAX_ACTIVE_POPUPS,
} from "./battle-telemetry"
import {
  BASIC_MOVE_ID,
  detectSpecialCutIn,
  formatPopup,
  PLATE_ANCHOR_PCT,
  projectWorldAnchor,
  VIEWPORT_PAD_PCT,
} from "./battle-telemetry-parts"
import { elementHue } from "./element"

type Listener = () => void

class FakeElement {
  readonly tagName: string
  children: FakeElement[] = []
  parentNode: FakeElement | null = null
  attributes: Record<string, string> = {}
  textContent = ""
  style: {
    left: string
    top: string
    setProperty(name: string, value: string): void
    getPropertyValue(name: string): string
  }
  private readonly props = new Map<string, string>()
  private readonly listeners = new Map<string, Listener[]>()
  private classSet = new Set<string>()
  readonly classList: {
    add(...names: string[]): void
    remove(...names: string[]): void
    toggle(name: string, force?: boolean): void
    contains(name: string): boolean
  }

  constructor(tag = "div") {
    this.tagName = tag.toUpperCase()
    const self = this
    this.style = {
      left: "",
      top: "",
      setProperty(name: string, value: string): void {
        self.props.set(name, value)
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

  remove(): void {
    if (!this.parentNode) return
    const idx = this.parentNode.children.indexOf(this)
    if (idx >= 0) this.parentNode.children.splice(idx, 1)
    this.parentNode = null
  }

  addEventListener(type: string, listener: Listener): void {
    const list = this.listeners.get(type) ?? []
    list.push(listener)
    this.listeners.set(type, list)
  }

  removeEventListener(type: string, listener: Listener): void {
    const list = this.listeners.get(type)
    if (!list) return
    const idx = list.indexOf(listener)
    if (idx >= 0) list.splice(idx, 1)
  }

  dispatchEvent(type: string): void {
    const list = [...(this.listeners.get(type) ?? [])]
    for (const fn of list) fn()
  }
}

function findByClass(root: FakeElement, cls: string): FakeElement | null {
  if (root.classList.contains(cls)) return root
  for (const child of root.children) {
    const hit = findByClass(child, cls)
    if (hit) return hit
  }
  return null
}

function moveIdxOf(moveId: string): number {
  const idx = STREAM_MOVE_IDS.indexOf(moveId)
  if (idx < 0) throw new Error(`move not in STREAM_MOVE_IDS: ${moveId}`)
  return idx + 1
}

describe("projectWorldAnchor", () => {
  test("maps center NDC to midpoint percentage", () => {
    const anchor = projectWorldAnchor({
      world: { x: 0, y: 1, z: 0 },
      side: 0,
      project: () => ({ x: 0, y: 0, z: 0 }),
    })
    expect(anchor).toEqual({ xPct: 50, yPct: 50, usedFallback: false })
  })

  test("maps arbitrary NDC coordinates with yOffsetPct", () => {
    const anchor = projectWorldAnchor({
      world: { x: 1, y: 2, z: -1 },
      side: 1,
      yOffsetPct: -8,
      project: () => ({ x: 0.4, y: 0.2, z: 0.3 }),
    })
    expect(anchor.usedFallback).toBe(false)
    expect(anchor.xPct).toBeCloseTo(70, 5)
    expect(anchor.yPct).toBeCloseTo(32, 5)
  })

  test("clamps out-of-bounds projected coordinates to padded viewport", () => {
    const low = projectWorldAnchor({
      world: { x: -5, y: 0, z: 0 },
      side: 0,
      project: () => ({ x: -1.8, y: 1.5, z: 0.1 }),
    })
    expect(low).toEqual({
      xPct: VIEWPORT_PAD_PCT.minX,
      yPct: VIEWPORT_PAD_PCT.minY,
      usedFallback: false,
    })

    const high = projectWorldAnchor({
      world: { x: 5, y: 0, z: 0 },
      side: 1,
      project: () => ({ x: 2.2, y: -1.9, z: 0.9 }),
    })
    expect(high).toEqual({
      xPct: VIEWPORT_PAD_PCT.maxX,
      yPct: VIEWPORT_PAD_PCT.maxY,
      usedFallback: false,
    })
  })

  test("falls back to plate anchor when projector or world is missing", () => {
    expect(projectWorldAnchor({ side: 0 })).toEqual({
      ...PLATE_ANCHOR_PCT[0],
      usedFallback: true,
    })
    expect(
      projectWorldAnchor({
        side: 1,
        world: null,
        project: () => ({ x: 0, y: 0, z: 0 }),
      }),
    ).toEqual({
      ...PLATE_ANCHOR_PCT[1],
      usedFallback: true,
    })
    expect(
      projectWorldAnchor({
        side: 0,
        world: { x: 0, y: 0, z: 0 },
        project: null,
      }),
    ).toEqual({
      ...PLATE_ANCHOR_PCT[0],
      usedFallback: true,
    })
  })

  test("falls back when projector returns null, non-finite, or behind-camera NDC", () => {
    const cases: Array<
      () => {
        readonly x: number
        readonly y: number
        readonly z: number
      } | null
    > = [
      () => null,
      () => ({ x: Number.NaN, y: 0, z: 0 }),
      () => ({ x: 0, y: Number.POSITIVE_INFINITY, z: 0 }),
      () => ({ x: 0, y: 0, z: Number.NEGATIVE_INFINITY }),
      () => ({ x: 0, y: 0, z: 1.01 }),
      () => ({ x: 0, y: 0, z: -1.01 }),
    ]
    for (const project of cases) {
      expect(
        projectWorldAnchor({
          world: { x: 1, y: 1, z: 1 },
          side: 1,
          project,
        }),
      ).toEqual({
        ...PLATE_ANCHOR_PCT[1],
        usedFallback: true,
      })
    }
  })

  test("fallback anchor applies yOffsetPct and clamps inside safe margins", () => {
    const anchor = projectWorldAnchor({ side: 0, yOffsetPct: -40 })
    expect(anchor).toEqual({
      xPct: PLATE_ANCHOR_PCT[0].xPct,
      yPct: VIEWPORT_PAD_PCT.minY,
      usedFallback: true,
    })
  })
})

describe("formatPopup", () => {
  test("formats normal and neutral hits without tags", () => {
    const normal = formatPopup({ damage: 14.4 })
    expect(normal.valueText).toBe("14")
    expect(normal.tagText).toBeNull()
    expect(normal.extraTag).toBeNull()
    expect(normal.tier).toBe("normal")
    expect(normal.className).toBe("bt-popup bt-popup-normal")
    expect(normal.ariaLabel).toContain("14")

    const neutral = formatPopup({ damage: 11.6, effectiveness: "neutral" })
    expect(neutral.valueText).toBe("12")
    expect(neutral.tier).toBe("normal")
    expect(neutral.tagText).toBeNull()
  })

  test("floors negative or zero damage to 0", () => {
    expect(formatPopup({ damage: -3 }).valueText).toBe("0")
    expect(formatPopup({ damage: 0 }).valueText).toBe("0")
  })

  test("formats super, resist, counter, and guard break tiers", () => {
    const superHit = formatPopup({ damage: 22, effectiveness: "super" })
    expect(superHit.tier).toBe("super")
    expect(superHit.tagText).toBe("SUPER")
    expect(superHit.extraTag).toBeNull()
    expect(superHit.className).toBe("bt-popup bt-popup-super")

    const resistHit = formatPopup({ damage: 6, effectiveness: "resist" })
    expect(resistHit.tier).toBe("resist")
    expect(resistHit.tagText).toBe("RESIST")
    expect(resistHit.extraTag).toBeNull()
    expect(resistHit.className).toBe("bt-popup bt-popup-resist")

    const counterHit = formatPopup({
      damage: 28,
      rearCounter: true,
      effectiveness: "super",
    })
    expect(counterHit.tier).toBe("counter")
    expect(counterHit.tagText).toBe("COUNTER")
    expect(counterHit.extraTag).toBe("SUPER")
    expect(counterHit.className).toBe("bt-popup bt-popup-counter")

    const breakHit = formatPopup({
      damage: 30,
      poiseBreak: true,
      rearCounter: true,
      effectiveness: "super",
      label: "Pyre Lance",
    })
    expect(breakHit.tier).toBe("break")
    expect(breakHit.tagText).toBe("GUARD BREAK!")
    expect(breakHit.extraTag).toBe("COUNTER")
    expect(breakHit.className).toBe("bt-popup bt-popup-break")
    expect(breakHit.ariaLabel).toContain("Pyre Lance")
    expect(breakHit.ariaLabel).toContain("GUARD BREAK!")
  })
})

describe("detectSpecialCutIn", () => {
  test("triggers on startup rising edge for a special move with element hue", () => {
    const moveId = "pyre_lance"
    const move = getMove(moveId)
    expect(move).toBeDefined()
    const cutIn = detectSpecialCutIn({
      side: 0,
      phase: STREAM_PHASE.startup,
      prevPhase: STREAM_PHASE.none,
      moveIdx: moveIdxOf(moveId),
    })
    expect(cutIn).toEqual({
      side: 0,
      moveId,
      label: move?.displayName ?? "",
      element: "fire",
      hue: elementHue("fire"),
      className: "bt-cutin bt-cutin-side-0",
    })
  })

  test("triggers on side 1 from recovery into startup", () => {
    const moveId = "maelstrom"
    const cutIn = detectSpecialCutIn({
      side: 1,
      phase: STREAM_PHASE.startup,
      prevPhase: STREAM_PHASE.recovery,
      moveIdx: moveIdxOf(moveId),
    })
    expect(cutIn).not.toBeNull()
    expect(cutIn?.side).toBe(1)
    expect(cutIn?.element).toBe("water")
    expect(cutIn?.hue).toBe(elementHue("water"))
    expect(cutIn?.className).toBe("bt-cutin bt-cutin-side-1")
  })

  test("stays silent when staying in startup or entering other phases", () => {
    const moveIdx = moveIdxOf("pyre_lance")
    expect(
      detectSpecialCutIn({
        side: 0,
        phase: STREAM_PHASE.startup,
        prevPhase: STREAM_PHASE.startup,
        moveIdx,
      }),
    ).toBeNull()
    expect(
      detectSpecialCutIn({
        side: 0,
        phase: STREAM_PHASE.active,
        prevPhase: STREAM_PHASE.startup,
        moveIdx,
      }),
    ).toBeNull()
    expect(
      detectSpecialCutIn({
        side: 0,
        phase: STREAM_PHASE.recovery,
        prevPhase: STREAM_PHASE.active,
        moveIdx,
      }),
    ).toBeNull()
    expect(
      detectSpecialCutIn({
        side: 0,
        phase: STREAM_PHASE.none,
        prevPhase: STREAM_PHASE.recovery,
        moveIdx,
      }),
    ).toBeNull()
  })

  test("stays silent for basic strike, zero index, or out-of-range index", () => {
    expect(BASIC_MOVE_ID).toBe("basic")
    expect(
      detectSpecialCutIn({
        side: 0,
        phase: STREAM_PHASE.startup,
        prevPhase: STREAM_PHASE.none,
        moveIdx: 0,
      }),
    ).toBeNull()
    expect(
      detectSpecialCutIn({
        side: 0,
        phase: STREAM_PHASE.startup,
        prevPhase: STREAM_PHASE.none,
        moveIdx: moveIdxOf(BASIC_MOVE_ID),
      }),
    ).toBeNull()
    expect(
      detectSpecialCutIn({
        side: 0,
        phase: STREAM_PHASE.startup,
        prevPhase: STREAM_PHASE.none,
        moveIdx: STREAM_MOVE_IDS.length + 5,
      }),
    ).toBeNull()
  })
})

describe("createBattleTelemetryOverlay", () => {
  const realDocument = globalThis.document

  beforeAll(() => {
    globalThis.document = {
      createElement: (tag: string) => new FakeElement(tag),
    } as unknown as Document
  })

  afterAll(() => {
    globalThis.document = realDocument
  })

  test("mounts an aria-hidden overlay layer inside host", () => {
    const host = new FakeElement("div")
    const overlay = createBattleTelemetryOverlay(host as unknown as HTMLElement)
    expect(host.children).toHaveLength(1)
    expect(overlay.root.classList.contains("battle-telemetry-layer")).toBe(true)
    expect(overlay.root.getAttribute("aria-hidden")).toBe("true")
    expect(overlay.activePopupCount).toBe(0)
    expect(overlay.activeCutInCount).toBe(0)
    overlay.dispose()
    expect(host.children).toHaveLength(0)
  })

  test("renders popup content, position, jitter, and removes on animationend", () => {
    const host = new FakeElement("div")
    const overlay = createBattleTelemetryOverlay(host as unknown as HTMLElement)
    const el = overlay.showPopup({
      side: 0,
      anchor: { xPct: 33, yPct: 41, usedFallback: false },
      damage: 25,
      poiseBreak: true,
      effectiveness: "super",
    }) as unknown as FakeElement

    expect(el.classList.contains("bt-popup")).toBe(true)
    expect(el.classList.contains("bt-popup-break")).toBe(true)
    expect(el.style.left).toBe("33%")
    expect(el.style.top).toBe("41%")
    expect(el.style.getPropertyValue("--bt-jitter-x")).not.toBe("")
    expect(findByClass(el, "bt-popup-value")?.textContent).toBe("25")
    expect(findByClass(el, "bt-popup-tag")?.textContent).toBe("GUARD BREAK!")
    expect(findByClass(el, "bt-popup-subtag")?.textContent).toBe("SUPER")
    expect(overlay.activePopupCount).toBe(1)

    const second = overlay.showPopup({
      side: 0,
      anchor: { xPct: 33, yPct: 41, usedFallback: false },
      damage: 10,
    }) as unknown as FakeElement
    expect(second.style.getPropertyValue("--bt-jitter-x")).not.toBe(
      el.style.getPropertyValue("--bt-jitter-x"),
    )

    el.dispatchEvent("animationend")
    expect(overlay.activePopupCount).toBe(1)
    overlay.dispose()
  })

  test("caps active popups with FIFO eviction", () => {
    const host = new FakeElement("div")
    const overlay = createBattleTelemetryOverlay(host as unknown as HTMLElement)
    const created: FakeElement[] = []
    for (let i = 1; i <= MAX_ACTIVE_POPUPS + 4; i++) {
      created.push(
        overlay.showPopup({
          side: i % 2 === 0 ? 0 : 1,
          anchor: { xPct: 40, yPct: 40, usedFallback: false },
          damage: i,
        }) as unknown as FakeElement,
      )
    }
    expect(overlay.activePopupCount).toBe(MAX_ACTIVE_POPUPS)
    const root = overlay.root as unknown as FakeElement
    expect(root.children).toHaveLength(MAX_ACTIVE_POPUPS)
    // Oldest 4 popups were evicted; newest survive.
    for (let i = 0; i < 4; i++) {
      expect(created[i]?.parentNode).toBeNull()
    }
    for (let i = 4; i < created.length; i++) {
      expect(created[i]?.parentNode).toBe(root)
    }
    overlay.clear()
    expect(overlay.activePopupCount).toBe(0)
    expect(root.children).toHaveLength(0)
    overlay.dispose()
  })

  test("renders at most one active cut-in banner per side", () => {
    const host = new FakeElement("div")
    const overlay = createBattleTelemetryOverlay(host as unknown as HTMLElement)
    const first = detectSpecialCutIn({
      side: 0,
      phase: STREAM_PHASE.startup,
      prevPhase: STREAM_PHASE.none,
      moveIdx: moveIdxOf("pyre_lance"),
    })
    const second = detectSpecialCutIn({
      side: 0,
      phase: STREAM_PHASE.startup,
      prevPhase: STREAM_PHASE.none,
      moveIdx: moveIdxOf("spark"),
    })
    const rival = detectSpecialCutIn({
      side: 1,
      phase: STREAM_PHASE.startup,
      prevPhase: STREAM_PHASE.none,
      moveIdx: moveIdxOf("bubble"),
    })
    if (!first || !second || !rival) throw new Error("expected cut-ins")

    const el1 = overlay.showCutIn(first, {
      xPct: 24,
      yPct: 22,
      usedFallback: false,
    }) as unknown as FakeElement
    expect(el1.textContent).toBe(first.label)
    expect(el1.style.getPropertyValue("--hue")).toBe(String(first.hue))
    expect(el1.style.left).toBe("24%")
    expect(el1.style.top).toBe("22%")
    expect(overlay.activeCutInCount).toBe(1)

    const el2 = overlay.showCutIn(second, {
      xPct: 28,
      yPct: 20,
      usedFallback: false,
    }) as unknown as FakeElement
    expect(el1.parentNode).toBeNull()
    expect(el2.parentNode).toBe(overlay.root as unknown as FakeElement)
    expect(overlay.activeCutInCount).toBe(1)

    const elRival = overlay.showCutIn(rival, {
      xPct: 76,
      yPct: 20,
      usedFallback: false,
    }) as unknown as FakeElement
    expect(overlay.activeCutInCount).toBe(2)

    elRival.dispatchEvent("animationend")
    expect(overlay.activeCutInCount).toBe(1)

    overlay.clear()
    expect(overlay.activeCutInCount).toBe(0)
    overlay.dispose()
  })
})

describe("battle-telemetry.css invariants", () => {
  const css = readFileSync(
    join(import.meta.dir, "battle-telemetry.css"),
    "utf8",
  )

  test("uses Espresso tokens, >= 11px font sizes, pointer-events: none, and reduced motion", () => {
    expect(css).toContain("pointer-events: none;")
    expect(css).toContain("@media (prefers-reduced-motion: reduce)")
    expect(css).toContain("body.is-reduced .bt-popup")
    expect(css).toContain("body.is-reduced .bt-cutin")
    expect(css).toContain("z-index: 0;")
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i)
    expect(css).not.toContain("!important")

    const fontSizes = [...css.matchAll(/font-size:\s*([0-9.]+)px/g)]
    expect(fontSizes.length).toBeGreaterThanOrEqual(4)
    for (const match of fontSizes) {
      expect(Number(match[1])).toBeGreaterThanOrEqual(11)
    }

    const hudCss = readFileSync(join(import.meta.dir, "battle-hud.css"), "utf8")
    expect(hudCss).toMatch(
      /\.battle-hud-top\s*\{[^}]*z-index:\s*var\(--z-battle\)/,
    )
    expect(hudCss).toMatch(
      /\.battle-hud-lower\s*\{[^}]*z-index:\s*var\(--z-battle\)/,
    )
    expect(hudCss).toMatch(
      /\.battle-stamp\s*\{[^}]*z-index:\s*var\(--z-battle\)/,
    )

    const kitMetersCss = readFileSync(
      join(import.meta.dir, "ui", "kit-meters.css"),
      "utf8",
    )
    expect(kitMetersCss).toContain(
      "body.is-reduced *:not(.bt-popup):not(.bt-cutin)",
    )
    expect(kitMetersCss).toContain("*:not(.bt-popup):not(.bt-cutin)")
  })
})
