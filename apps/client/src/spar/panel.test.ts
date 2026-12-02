/**
 * Spar panel contract: the overlay is a labelled modal dialog from birth, the
 * background helper reads the app root at open time, and the setup callbacks
 * arm tactics/rules without ever launching a bout (FR-1, FR-2, AC-1, AC-2).
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import {
  createCreature,
  type DoctrineId,
  RULE_LABELS,
  type RuleId,
} from "@apex/sim"
import { createPausePresenter } from "../battleUI"
import { REJECTION_COPY } from "../hud/copy"
import {
  buildSparPanel,
  type SparPanelSetupRefs,
  type SparSetupSeam,
  sparChipState,
  sparModalBackground,
  syncSparChip,
} from "./panel"
import { markArmedTactic, refreshPrep } from "./setup"

type Listener = (event: Record<string, unknown>) => void

class FakeElement {
  children: FakeElement[] = []
  attributes: Record<string, string> = {}
  dataset: Record<string, string> = {}
  listeners: Record<string, Listener[]> = {}
  disabled = false
  hidden = false
  type = ""
  textContent = ""
  innerHTML = ""
  style: { display: string; setProperty: (name: string, value: string) => void }
  classList: {
    add: (...tokens: string[]) => void
    remove: (...tokens: string[]) => void
    toggle: (token: string, force?: boolean) => boolean
    contains: (token: string) => boolean
  }

  constructor(public className = "") {
    this.style = {
      display: "",
      setProperty: (name, value) => {
        this.attributes[`style:${name}`] = value
      },
    }
    const names = (): string[] =>
      this.className.split(" ").filter((part) => part.length > 0)
    this.classList = {
      add: (...tokens: string[]): void => {
        const seen = new Set(names())
        for (const token of tokens) seen.add(token)
        this.className = [...seen].join(" ")
      },
      remove: (...tokens: string[]): void => {
        const gone = new Set(tokens)
        this.className = names()
          .filter((name) => !gone.has(name))
          .join(" ")
      },
      toggle: (token: string, force?: boolean): boolean => {
        const next = force ?? !names().includes(token)
        if (next) this.classList.add(token)
        else this.classList.remove(token)
        return next
      },
      contains: (token: string): boolean => names().includes(token),
    }
  }

  setAttribute(name: string, value: string): void {
    this.attributes[name] = value
  }

  removeAttribute(name: string): void {
    delete this.attributes[name]
  }

  hasAttribute(name: string): boolean {
    return name in this.attributes
  }

  getAttribute(name: string): string | null {
    return this.attributes[name] ?? null
  }

  addEventListener(kind: string, listener: Listener): void {
    const known = this.listeners[kind] ?? []
    known.push(listener)
    this.listeners[kind] = known
  }

  append(...nodes: FakeElement[]): void {
    this.children.push(...nodes)
  }

  replaceChildren(...nodes: FakeElement[]): void {
    this.children = [...nodes]
  }

  focus(): void {}
}

const realDocument = globalThis.document
const realHTMLElement = globalThis.HTMLElement

beforeAll(() => {
  globalThis.document = {
    createElement: () => new FakeElement(),
    createDocumentFragment: () => new FakeElement(),
  } as unknown as Document
  globalThis.HTMLElement = FakeElement as unknown as typeof HTMLElement
})

afterAll(() => {
  globalThis.document = realDocument
  globalThis.HTMLElement = realHTMLElement
})

function of(node: FakeElement): HTMLElement {
  return node as unknown as HTMLElement
}

function click(node: FakeElement): void {
  for (const listener of node.listeners.click ?? []) listener({})
}

interface Spy {
  armed: DoctrineId[]
  picked: (RuleId | null)[]
  launches: number
  launchArm: DoctrineId | null
  launchRule: RuleId | null
}

interface Harness {
  root: FakeElement
  refs: SparPanelSetupRefs
  spy: Spy
  live: { armed: DoctrineId; rule: RuleId | null }
}

/** Build a panel whose seam mirrors spar.ts's selection/launch wiring. */
function build(): Harness {
  const root = new FakeElement()
  const spy: Spy = {
    armed: [],
    picked: [],
    launches: 0,
    launchArm: null,
    launchRule: null,
  }
  const live = { armed: "press" as DoctrineId, rule: null as RuleId | null }
  const seam: SparSetupSeam = {
    arm: (doctrine) => {
      live.armed = doctrine
      spy.armed.push(doctrine)
    },
    pickRule: (rule) => {
      live.rule = rule
      spy.picked.push(rule)
    },
    launch: () => {
      spy.launches += 1
      // Mirror spar.ts: launch reads the live arm/note, never a stale snapshot.
      spy.launchArm = live.armed
      spy.launchRule = live.rule
    },
    armed: () => live.armed,
    rule: () => live.rule,
  }
  const refs = buildSparPanel(of(root), seam)
  return { root, refs, spy, live }
}

function tacticButtons(refs: SparPanelSetupRefs): FakeElement[] {
  return refs.doctrineButtons.map(
    ({ button }) => button as unknown as FakeElement,
  )
}

function ruleButtons(refs: SparPanelSetupRefs): FakeElement[] {
  return refs.ruleButtons.map(({ button }) => button as unknown as FakeElement)
}

function startButton(refs: SparPanelSetupRefs): FakeElement {
  return refs.startButton as unknown as FakeElement
}

function startSummary(refs: SparPanelSetupRefs): FakeElement {
  return refs.startSummary as unknown as FakeElement
}

function startFooter(refs: SparPanelSetupRefs): FakeElement {
  return refs.startFooter as unknown as FakeElement
}

describe("buildSparPanel modal seam", () => {
  test("overlay starts hidden as a labelled dialog, without inline display", () => {
    const { refs } = build()
    const overlay = refs.overlay as unknown as FakeElement
    const heading = refs.heading as unknown as FakeElement
    expect(overlay.classList.contains("is-hidden")).toBe(true)
    expect(overlay.style.display).toBe("")
    expect(overlay.getAttribute("role")).toBe("dialog")
    expect(overlay.getAttribute("aria-modal")).toBe("true")
    const labelId = heading.getAttribute("id")
    expect(labelId).toBeTruthy()
    expect(overlay.getAttribute("aria-labelledby")).toBe(labelId)
  })

  test("background helper excludes the overlay and reads root children at call time", () => {
    const { root, refs } = build()
    const overlay = refs.overlay as unknown as FakeElement
    const sparButton = refs.sparButton as unknown as FakeElement
    const hud = new FakeElement("hud")
    root.append(hud)
    const background = sparModalBackground(of(root), of(overlay))
    expect(background).toEqual([sparButton, hud] as unknown as HTMLElement[])
    expect(background).not.toContain(overlay as unknown as HTMLElement)

    const late = new FakeElement("callout")
    root.append(late)
    expect(sparModalBackground(of(root), of(overlay))).toEqual([
      sparButton,
      hud,
      late,
    ] as unknown as HTMLElement[])
  })
})

describe("spar setup arms without launching", () => {
  test("a fresh setup shows Press armed and exposes one live launch entry", () => {
    const { refs } = build()
    const [press, circle, kite, counter] = tacticButtons(refs)
    expect(press?.classList.contains("on")).toBe(true)
    for (const other of [circle, kite, counter]) {
      expect(other?.classList.contains("on")).toBe(false)
    }
    expect(refs.armed()).toBe("press")
    expect(typeof refs.launch).toBe("function")
  })

  test("a tactic tap arms + highlights only; no runBattle or arena entry", () => {
    const { refs, spy } = build()
    const kite = tacticButtons(refs)[2]
    expect(kite).toBeDefined()
    if (!kite) return
    click(kite)
    expect(spy.armed).toEqual(["kite"])
    expect(spy.launches).toBe(0)
    expect(kite.classList.contains("on")).toBe(true)
    expect(tacticButtons(refs)[0]?.classList.contains("on")).toBe(false)
    expect(refs.armed()).toBe("kite")
  })

  test("rapid re-taps leave the last tactic armed, still without launching", () => {
    const { refs, spy } = build()
    for (const index of [2, 1, 3]) {
      const button = tacticButtons(refs)[index]
      if (!button) throw new Error("Missing doctrine button")
      click(button)
    }
    expect(spy.armed).toEqual(["kite", "circle", "counter"])
    expect(spy.launches).toBe(0)
    const last = tacticButtons(refs)[3]
    expect(last).toBeDefined()
    if (!last) return
    const lit = tacticButtons(refs).filter((button) =>
      button.classList.contains("on"),
    )
    expect(lit).toEqual([last])
    expect(refs.armed()).toBe("counter")
  })

  test("a rule tap only picks the note; it never launches", () => {
    const { refs, spy } = build()
    const buttons = ruleButtons(refs)
    const first = buttons[0]
    const real = buttons[1]
    expect(first).toBeDefined()
    expect(real).toBeDefined()
    if (!first || !real) return
    click(real)
    const picked = spy.picked[0]
    expect(spy.picked.length).toBe(1)
    expect(picked).not.toBeNull()
    if (picked === undefined) return
    expect(refs.rule()).toBe(picked)
    expect(spy.launches).toBe(0)
    click(first)
    expect(spy.picked[1]).toBeNull()
    expect(spy.launches).toBe(0)
  })

  test("a kit tap only sets the loadout; it never launches", () => {
    const { refs, spy } = build()
    let loadoutCalls = 0
    refreshPrep(refs, createCreature("fire_drake", 7), () => {
      loadoutCalls += 1
    })
    const strip = refs.kitStrip as unknown as FakeElement
    const kitButtons = strip.children[0]?.children ?? []
    expect(kitButtons.length).toBeGreaterThan(0)
    const unlocked = kitButtons.find((button) => !button.disabled)
    expect(unlocked).toBeDefined()
    if (!unlocked) return
    click(unlocked)
    expect(loadoutCalls).toBe(1)
    expect(spy.launches).toBe(0)
    expect(spy.armed).toEqual([])
  })

  test("only the exposed launch entry starts a bout", () => {
    const { refs, spy } = build()
    expect(spy.launches).toBe(0)
    refs.launch()
    expect(spy.launches).toBe(1)
  })

  test("markArmedTactic restores Press for the next normal or ghost setup", () => {
    const { refs } = build()
    const kite = tacticButtons(refs)[2]
    if (!kite) throw new Error("Missing doctrine button")
    click(kite)
    expect(kite.classList.contains("on")).toBe(true)
    markArmedTactic(refs, "press")
    expect(tacticButtons(refs)[0]?.classList.contains("on")).toBe(true)
    expect(kite.classList.contains("on")).toBe(false)
  })
})

describe("sticky Start footer (FR-3, AC-3)", () => {
  test("the panel ends with a labelled Start control and a live summary", () => {
    const { refs } = build()
    const panel = refs.panel as unknown as FakeElement
    const footer = startFooter(refs)
    const button = startButton(refs)
    expect(panel.children[panel.children.length - 1]).toBe(footer)
    expect(footer.className).toBe("spar-start-footer")
    expect(footer.children).toContain(startSummary(refs))
    expect(footer.children).toContain(button)
    expect(button.type).toBe("button")
    expect(button.className).toContain("spar-start")
    expect(button.textContent).toBe("Start bout")
    expect(startSummary(refs).textContent).toBe("Press · No note")
  })

  test("Start launches with the armed tactic and the active note", () => {
    const { refs, spy } = build()
    const kite = tacticButtons(refs)[2]
    const note = ruleButtons(refs)[1]
    if (!kite || !note) throw new Error("Missing setup button")
    click(kite)
    click(note)
    const rule = spy.picked[0]
    expect(rule).not.toBeNull()
    if (!rule) return
    expect(startSummary(refs).textContent).toBe(`Kite · ${RULE_LABELS[rule]}`)
    click(startButton(refs))
    expect(spy.launches).toBe(1)
    expect(spy.launchArm).toBe("kite")
    expect(spy.launchRule).toBe(rule)
  })

  test("arming and picking never start a bout; only Start launches once", () => {
    const { refs, spy } = build()
    for (const index of [1, 2, 3]) {
      const button = tacticButtons(refs)[index]
      if (!button) throw new Error("Missing doctrine button")
      click(button)
    }
    const note = ruleButtons(refs)[2]
    if (!note) throw new Error("Missing rule button")
    click(note)
    expect(spy.launches).toBe(0)
    expect(startSummary(refs).textContent).toContain("Counter · ")
    click(startButton(refs))
    expect(spy.launches).toBe(1)
  })

  test("the summary re-names the last arm and a note picked back to none", () => {
    const { refs, spy } = build()
    const circle = tacticButtons(refs)[1]
    const none = ruleButtons(refs)[0]
    const note = ruleButtons(refs)[1]
    if (!circle || !none || !note) throw new Error("Missing setup button")
    click(circle)
    click(note)
    expect(startSummary(refs).textContent).toContain("Circle · ")
    click(none)
    expect(startSummary(refs).textContent).toBe("Circle · No note")
    click(startButton(refs))
    expect(spy.launchRule).toBeNull()
  })

  test("ghost setup reuses the footer with a fresh Press / no-note readout", () => {
    const { refs, spy, live } = build()
    const kite = tacticButtons(refs)[2]
    const note = ruleButtons(refs)[1]
    if (!kite || !note) throw new Error("Missing setup button")
    click(kite)
    click(note)
    expect(spy.launches).toBe(0)
    // presentSetup (chip and ghost routes) re-arms Press with no note.
    live.armed = "press"
    live.rule = null
    refs.syncStartFooter()
    expect(startSummary(refs).textContent).toBe("Press · No note")
    click(startButton(refs))
    expect(spy.launches).toBe(1)
    expect(spy.launchArm).toBe("press")
    expect(spy.launchRule).toBeNull()
  })
})

/**
 * FR-1/FR-4/FR-8: the fight chrome carries one pause pill beside the speed
 * pill and one general replay control — the reduced-motion "Replay slowly"
 * becomes the every-finish replay rather than gaining a sibling.
 */
describe("fight chrome pause and replay (FR-1, FR-4, FR-8)", () => {
  test("the chips row carries a pause pill and one general replay control", () => {
    const { refs } = build()
    const chips = refs.chips as unknown as FakeElement
    const pause = refs.pauseButton as unknown as FakeElement
    const replay = refs.replayButton as unknown as FakeElement
    const speed = refs.fastButton as unknown as FakeElement
    expect(pause.className).toContain("spar-pause")
    expect(pause.className).toContain("kit-line")
    expect(pause.type).toBe("button")
    expect(pause.textContent).toBe("Pause")
    // One replay control, offered after every finish (not reduced-only).
    expect(replay.textContent).toBe("Replay")
    expect(replay.style.display).toBe("none")
    expect(chips.children).toContain(pause)
    expect(chips.children).toContain(speed)
    expect(chips.children).toContain(replay)
    // Pause leads the row, then speed, then replay: stable reading order.
    expect(chips.children.indexOf(pause)).toBeLessThan(
      chips.children.indexOf(speed),
    )
    expect(chips.children.indexOf(speed)).toBeLessThan(
      chips.children.indexOf(replay),
    )
  })

  test("the pause pill is a plain button the real presenter can drive", () => {
    const { refs } = build()
    const pause = refs.pauseButton as unknown as FakeElement
    let holds = 0
    // The panel only builds the control; the shared presenter owns its view.
    const presenter = createPausePresenter({
      button: of(pause) as unknown as HTMLButtonElement,
      session: {
        setPaused: () => {
          holds += 1
        },
      },
    })
    click(pause)
    expect(holds).toBe(1)
    expect(pause.textContent).toBe("Resume")
    expect(pause.attributes["aria-pressed"]).toBe("true")
    presenter.finish()
    expect(pause.disabled).toBe(true)
  })

  test("the stylesheet keeps the new pill on the chip scale with focus", () => {
    const css = readFileSync(join(import.meta.dir, "..", "spar.css"), "utf8")
    // The pill joins the fast/replay rule instead of inventing its size.
    expect(css).toMatch(/\.spar-pause,\s*\n\.spar-fast,\s*\n\.spar-replay\s*\{/)
    // Chamfered plated controls draw their ring inside the border box.
    expect(css).toMatch(/\.spar-pause:focus-visible\s*\{[^}]*outline-offset/)
    expect(css).toMatch(/\.spar-pause:disabled[^{]*\{[^}]*cursor:\s*default/)
  })
})

/**
 * FR-4/AC-4: the panel is the only scroll container and the footer stays in
 * its frame. The FakeElement harness cannot compute styles, so this pins the
 * stylesheet declarations that decide the behaviour (same pattern as the
 * battle-HUD name baselines).
 */
describe("spar panel internal scroll (FR-4, AC-4)", () => {
  const css = readFileSync(join(import.meta.dir, "..", "spar.css"), "utf8")
  const panelRules = (): string[] =>
    [...css.matchAll(/\.spar-panel\s*\{([^}]*)\}/g)].map(
      (match) => match[1] ?? "",
    )
  const footerRules = (): string[] =>
    [...css.matchAll(/\.spar-start-footer\s*\{([^}]*)\}/g)].map(
      (match) => match[1] ?? "",
    )

  test("the panel scrolls internally and never chains scroll to the page", () => {
    const scrolling = panelRules().filter((rule) =>
      /overflow-y\s*:\s*auto/.test(rule),
    )
    // Base, phone-portrait and landscape-short variants share the scroller.
    expect(scrolling.length).toBeGreaterThanOrEqual(3)
    const scroller =
      scrolling.find((rule) =>
        /overscroll-behavior\s*:\s*contain/.test(rule),
      ) ?? ""
    expect(scroller).toMatch(/max-height\s*:/)
    expect(scroller).toMatch(/overflow-y\s*:\s*auto/)
  })

  test("the footer is sticky to the panel bottom and paints over scrolled rows", () => {
    const base = footerRules()[0] ?? ""
    expect(base).toMatch(/position\s*:\s*sticky/)
    expect(base).toMatch(/bottom\s*:\s*0/)
    expect(base).toMatch(/z-index\s*:\s*1/)
    expect(base).toMatch(/background\s*:/)
    // The short-screen variant re-bleeds to the tightened panel padding.
    expect(footerRules().length).toBeGreaterThanOrEqual(2)
  })
})

/**
 * FR-4/AC-4: the spar chip reads Ready or the exact no-partner reason as
 * visible text beside its permanent "Free match · no AP" cost line.
 */
describe("spar chip inline state (FR-4, AC-4, FR-6)", () => {
  test("state text covers both partner states and reuses dock rejection copy", () => {
    expect(sparChipState(true)).toBe("Ready")
    expect(sparChipState(false)).toBe(
      `Unavailable · ${REJECTION_COPY["no-creature"]}`,
    )
    expect(sparChipState(false)).toContain("No partner yet.")
  })

  test("syncSparChip paints the line and a machine-readable state", () => {
    const line = new FakeElement()
    const button = new FakeElement()
    syncSparChip(
      of(button) as unknown as HTMLButtonElement,
      of(line) as unknown as HTMLElement,
      false,
    )
    expect(line.textContent).toContain("No partner yet.")
    expect(button.dataset.chipState).toBe("unavailable")
    syncSparChip(
      of(button) as unknown as HTMLButtonElement,
      of(line) as unknown as HTMLElement,
      true,
    )
    expect(line.textContent).toBe("Ready")
    expect(button.dataset.chipState).toBe("ready")
  })

  test("the built chip carries the state line without losing cost or gating", () => {
    const { refs } = build()
    const chip = refs.sparButton as unknown as FakeElement
    const state = refs.sparState as unknown as FakeElement
    expect(chip.classList.contains("spar-button")).toBe(true)
    expect(chip.classList.contains("kit-chip")).toBe(true)
    expect(chip.children).toContain(state)
    expect(state.className).toContain("kit-chip-state")
    expect(state.textContent).toBe("Ready")
    expect(chip.dataset.chipState).toBe("ready")
    // The sub line is the cost's permanent home; the state line is additive.
    const sub = findByClass(chip, "battle-sub")
    expect(sub?.textContent).toBe("Free match · no AP")
    // spar.ts remains the disabled owner: the chip never overrides it.
    expect(chip.disabled).toBe(false)
  })

  test("the stylesheet wraps the state line inside the pinned chip", () => {
    const rule =
      [...cssFor("spar.css").matchAll(/\.spar-button\s*\{([^}]*)\}/g)]
        .map((match) => match[1] ?? "")
        .find((body) => /max-width\s*:/.test(body)) ?? ""
    expect(rule).toMatch(/max-width\s*:\s*min\(/)
    const chipRule = cssFor("ui/kit.css")
    expect(chipRule).toMatch(
      /\.kit-chip-state\s*\{[^}]*overflow-wrap\s*:\s*anywhere/,
    )
    expect(chipRule).toMatch(/\.kit-chip-state\s*\{[^}]*font-size\s*:\s*9px/)
  })
})

function findByClass(
  root: FakeElement,
  token: string,
): FakeElement | undefined {
  if (root.className.includes(token)) return root
  for (const child of root.children) {
    const hit = findByClass(child, token)
    if (hit) return hit
  }
  return undefined
}

function cssFor(file: string): string {
  return readFileSync(join(import.meta.dir, "..", file), "utf8")
}
