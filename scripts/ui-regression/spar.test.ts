import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import {
  arenaViolations,
  armedLabel,
  armViolations,
  exitViolations,
  returnViolations,
  ruleLabel,
  SPAR_ACTIONS,
  type SparActionName,
  type SparChoice,
  type SparObservation,
  type SparPlate,
  type SparRect,
  setupViolations,
  sparActionSource,
} from "./spar"

const rect = (overrides: Partial<SparRect> = {}): SparRect => ({
  left: 20,
  top: 40,
  right: 320,
  bottom: 90,
  width: 300,
  height: 50,
  ...overrides,
})

const screenRect: SparRect = {
  left: 0,
  top: 0,
  right: 393,
  bottom: 852,
  width: 393,
  height: 852,
}

const hiddenRect: SparRect = {
  left: 0,
  top: 0,
  right: 0,
  bottom: 0,
  width: 0,
  height: 0,
}

function choice(
  label: string,
  overrides: Partial<SparChoice> = {},
): SparChoice {
  return { label, on: false, visible: true, hit: true, ...overrides }
}

function plate(side: string, overrides: Partial<SparPlate> = {}): SparPlate {
  return { side, visible: true, rect: rect(), ...overrides }
}

function spar(overrides: Partial<SparObservation> = {}): SparObservation {
  return {
    arena: false,
    overlayOpen: true,
    panelVisible: true,
    dialogLabel: "Sparring",
    ariaModal: true,
    focusInPanel: true,
    footerVisible: true,
    footerRect: rect({ top: 700, bottom: 780 }),
    startVisible: true,
    startHit: true,
    startRect: rect({ left: 250, right: 360 }),
    summary: "Press · No note",
    tactics: [
      choice("Press", { on: true }),
      choice("Circle"),
      choice("Kite"),
      choice("Counter"),
    ],
    rules: [choice("No note", { on: true }), choice("Hold the Line")],
    hudVisible: false,
    hudRect: screenRect,
    plates: [
      plate("left", { visible: false }),
      plate("right", { visible: false }),
    ],
    exitVisible: false,
    exitHit: false,
    exitRect: hiddenRect,
    fastVisible: false,
    fastPressed: false,
    chipsVisible: false,
    calloutVisible: false,
    returnFocusLabel: "",
    ranchHudVisible: false,
    overflow: false,
    viewport: { width: 393, height: 852 },
    ...overrides,
  }
}

describe("spar action sources", () => {
  test("names exactly the generated spar gestures", () => {
    expect(SPAR_ACTIONS).toEqual([
      "spar-arm",
      "spar-rule",
      "spar-start",
      "spar-speed",
      "spar-exit",
    ])
  })

  test("uses real visible controls, dismisses the callout and stays small", () => {
    const names: SparActionName[] = [
      "spar-arm",
      "spar-rule",
      "spar-start",
      "spar-speed",
      "spar-exit",
    ]
    for (const name of names) {
      const source = sparActionSource(name)
      expect(source.startsWith("async (page) =>")).toBe(true)
      expect(source.length).toBeLessThan(12_000)
      expect(source).not.toContain("import ")
      expect(source).toContain(".hud-callout button")
      expect(source).not.toContain("waitForTimeout")
      expect(source).not.toContain("force: true")
    }
    expect(sparActionSource("spar-arm")).toContain(".spar-tactic")
    expect(sparActionSource("spar-arm")).toContain(".spar-tactic-label")
    expect(sparActionSource("spar-arm")).toContain("scrollIntoView")
    expect(sparActionSource("spar-rule")).toContain(".spar-rule")
    expect(sparActionSource("spar-rule")).toContain('"No note"')
    expect(sparActionSource("spar-start")).toContain(".spar-start")
    expect(sparActionSource("spar-start")).toContain("app-in-arena")
    expect(sparActionSource("spar-start")).toContain(".battle-hud")
    expect(sparActionSource("spar-speed")).toContain(".spar-fast")
    expect(sparActionSource("spar-speed")).toContain("aria-pressed")
    expect(sparActionSource("spar-exit")).toContain(".spar-close")
    expect(sparActionSource("spar-exit")).toContain("app-in-arena")
  })

  test("the probe reports the footer, the HUD and the real exit", () => {
    const probe = readFileSync(
      new URL("./spar-probe.js", import.meta.url),
      "utf8",
    )
    expect(probe).toContain(".spar-start-footer")
    expect(probe).toContain(".spar-start-summary")
    expect(probe).toContain(".spar-tactic-label")
    expect(probe).toContain(".battle-hud")
    expect(probe).toContain(".spar-close")
    expect(probe).toContain("app-in-arena")
    expect(probe).toContain(".creature-plate")
    expect(probe).not.toContain("waitForTimeout")
  })
})

describe("spar setup violations", () => {
  test("accepts an open modal whose sticky footer names the armed tactic", () => {
    expect(setupViolations(spar())).toEqual([])
  })

  test("names a missing modal, footer and launch control", () => {
    const found = setupViolations(
      spar({
        overlayOpen: false,
        panelVisible: false,
        dialogLabel: "",
        ariaModal: false,
        focusInPanel: false,
        footerVisible: false,
        startVisible: false,
        startHit: false,
        summary: "",
      }),
    )
    expect(found).toContain("the Spar setup modal did not open")
    expect(found).toContain("the Spar panel is not visible")
    expect(found).toContain("the Spar modal has no accessible label")
    expect(found).toContain("the Spar modal did not declare aria-modal")
    expect(found).toContain("focus did not enter the Spar panel")
    expect(found).toContain("the sticky Start footer is not visible")
    expect(found).toContain("the Start bout control is not visible")
    expect(found).toContain("the Start bout control is not hit-testable")
    expect(found).toContain("the sticky footer has no summary")
  })

  test("requires exactly one armed tactic and a footer that names it", () => {
    expect(
      setupViolations(
        spar({
          tactics: [choice("Press"), choice("Circle")],
          summary: "Press · No note",
        }),
      ),
    ).toContain("the setup did not open with exactly one armed tactic")
    expect(setupViolations(spar({ summary: "Circle · No note" }))).toContain(
      "the sticky footer does not name the armed tactic",
    )
  })

  test("rejects an offscreen launch control and setup overflow", () => {
    const found = setupViolations(
      spar({
        startRect: rect({ left: -200, right: -90 }),
        overflow: true,
      }),
    )
    expect(found).toContain("the Start bout control is offscreen")
    expect(found).toContain("horizontal overflow in the Spar setup")
  })
})

describe("spar arming violations", () => {
  const armed = spar({
    summary: "Circle · Hold the Line",
    tactics: [
      choice("Press"),
      choice("Circle", { on: true }),
      choice("Kite"),
      choice("Counter"),
    ],
    rules: [choice("No note"), choice("Hold the Line", { on: true })],
  })

  test("reads the armed tactic and note from the rows", () => {
    expect(armedLabel(armed)).toBe("Circle")
    expect(ruleLabel(armed)).toBe("Hold the Line")
  })

  test("accepts a different tactic and a real coach's note", () => {
    expect(armViolations(spar(), armed, "Circle", "Hold the Line")).toEqual([])
  })

  test("rejects a tap that left the default tactic armed", () => {
    const found = armViolations(spar(), spar(), "Press", "Hold the Line")
    expect(
      found.some((line) => line.includes("did not replace the armed tactic")),
    ).toBe(true)
    expect(found).toContain("the picked coach's note did not become active")
    expect(found).toContain("the sticky footer did not change after arming")
  })

  test("rejects a tap that armed a different tactic than the one named", () => {
    expect(armViolations(spar(), armed, "Kite", "Hold the Line")).toContain(
      "the tapped tactic did not arm (the row reads Circle)",
    )
  })

  test("rejects the No note default as a picked rule", () => {
    const found = armViolations(spar(), armed, "Circle", "No note")
    expect(found).toContain("no coach's note could be picked")
  })

  test("rejects a footer that does not name the new tactic and note", () => {
    const stale = spar({
      ...armed,
      summary: "Press · No note",
      tactics: armed.tactics,
      rules: armed.rules,
    })
    const found = armViolations(spar(), stale, "Circle", "Hold the Line")
    expect(found).toContain(
      "the sticky footer does not name the newly armed tactic",
    )
    expect(found).toContain("the sticky footer does not name the coach's note")
  })

  test("rejects overflow after arming", () => {
    expect(
      armViolations(
        spar(),
        { ...armed, overflow: true },
        "Circle",
        "Hold the Line",
      ),
    ).toContain("horizontal overflow after arming")
  })
})

describe("spar arena violations", () => {
  const arena = spar({
    arena: true,
    overlayOpen: true,
    panelVisible: false,
    hudVisible: true,
    hudRect: screenRect,
    plates: [plate("left"), plate("right")],
    exitVisible: true,
    exitHit: true,
    exitRect: rect({
      left: 240,
      right: 373,
      top: 780,
      bottom: 832,
      width: 133,
      height: 52,
    }),
  })

  test("accepts the arena HUD with both plates inside the viewport", () => {
    expect(arenaViolations(arena)).toEqual([])
    expect(exitViolations(arena)).toEqual([])
  })

  test("rejects a missing arena class or HUD", () => {
    expect(arenaViolations(spar({ arena: false }))).toContain(
      "#app did not enter the arena",
    )
    expect(arenaViolations(spar({ arena: true }))).toContain(
      "the battle HUD did not render",
    )
  })

  test("requires both plates and keeps them on screen", () => {
    expect(
      arenaViolations({
        ...arena,
        plates: [plate("left"), plate("right", { visible: false })],
      }),
    ).toContain("the battle HUD did not show both fighter plates")
    expect(
      arenaViolations({
        ...arena,
        plates: [
          plate("left"),
          plate("right", { rect: rect({ left: 300, right: 460 }) }),
        ],
      }),
    ).toContain("the right fighter plate is offscreen")
  })

  test("rejects horizontal overflow in the arena", () => {
    expect(arenaViolations({ ...arena, overflow: true })).toContain(
      "horizontal overflow in the arena",
    )
  })

  test("requires the real exit to be visible, hit-testable and on screen", () => {
    const found = exitViolations({
      ...arena,
      exitVisible: false,
      exitHit: false,
      exitRect: rect({ left: 380, right: 520 }),
    })
    expect(found).toContain(
      "the in-battle Back to the ranch control did not appear",
    )
    expect(found).toContain(
      "the in-battle Back to the ranch control is not hit-testable",
    )
    expect(found).toContain(
      "the in-battle Back to the ranch control is offscreen",
    )
  })
})

describe("spar return violations", () => {
  const back = spar({
    arena: false,
    overlayOpen: false,
    panelVisible: false,
    ranchHudVisible: true,
    summary: "Circle · Hold the Line",
  })

  test("accepts a ranch that dropped the arena class and the overlay", () => {
    expect(returnViolations(back)).toEqual([])
  })

  test("rejects a hidden arena, a lingering overlay and a missing HUD", () => {
    const found = returnViolations({
      ...back,
      arena: true,
      overlayOpen: true,
      ranchHudVisible: false,
      overflow: true,
    })
    expect(found).toContain("#app stayed in the arena after Back to the ranch")
    expect(found).toContain(
      "the Spar overlay stayed open after Back to the ranch",
    )
    expect(found).toContain("the ranch HUD did not come back after the bout")
    expect(found).toContain("horizontal overflow after returning to the ranch")
  })
})
