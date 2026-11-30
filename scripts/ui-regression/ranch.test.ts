import { describe, expect, test } from "bun:test"
import { SCENARIO_ORDER } from "./report"
import {
  type ActionName,
  actionSource,
  matureViolations,
  modalCloseViolations,
  modalOpenViolations,
  type ModalObservation,
  openingOrders,
  type OrderRow,
  orderMatrixViolations,
  type PanelKey,
  type PanelObservation,
  type PanelView,
  panelCloseViolations,
  panelStepViolations,
  type RanchObservation,
} from "./ranch"

const rect = () => ({
  left: 10,
  top: 10,
  right: 120,
  bottom: 120,
  width: 110,
  height: 110,
})

function panelView(overrides: Partial<PanelView> = {}): PanelView {
  return {
    open: false,
    visible: true,
    hit: true,
    rect: rect(),
    toggleVisible: true,
    toggleHit: true,
    toggleFocused: false,
    focusInside: false,
    ...overrides,
  }
}

function step(
  target: PanelKey,
  overrides: Partial<PanelObservation> = {},
): PanelObservation {
  const panels: Record<PanelKey, PanelView> = {
    creature: panelView(),
    overflow: panelView(),
    dock: panelView(),
  }
  panels[target] = panelView({ open: true, focusInside: true })
  return {
    target,
    panels,
    pickerVisible: false,
    focusHidden: false,
    overflow: false,
    viewport: { width: 393, height: 852 },
    ...overrides,
  }
}

function close(
  target: PanelKey,
  overrides: Partial<PanelObservation> = {},
): PanelObservation {
  return {
    target,
    panels: {
      creature: panelView({ toggleFocused: target === "creature" }),
      overflow: panelView({ toggleFocused: target === "overflow" }),
      dock: panelView({ toggleFocused: target === "dock" }),
    },
    pickerVisible: false,
    focusHidden: false,
    overflow: false,
    viewport: { width: 393, height: 852 },
    ...overrides,
  }
}

function modal(overrides: Partial<ModalObservation> = {}): ModalObservation {
  return {
    open: true,
    label: "Stable",
    ariaModal: true,
    focusInModal: true,
    focusHidden: false,
    focusLabel: "Bring to the ranch",
    backgroundInert: true,
    scrimHit: true,
    invokerLabel: "Stable",
    returnFocusLabel: "Stable",
    ...overrides,
  }
}

function ranch(overrides: Partial<RanchObservation> = {}): RanchObservation {
  return {
    starterOverlay: false,
    day: 6,
    stage: "Juvenile",
    generation: 0,
    lineageVisible: true,
    hudNodes: 40,
    graduateVisible: false,
    ...overrides,
  }
}

describe("deterministic scenario and opening order", () => {
  test("runs four named scenarios in the reports", () => {
    expect(SCENARIO_ORDER).toEqual([
      "starter-ranch",
      "mature-ranch",
      "ranch-accordion",
      "modal-focus",
    ])
  })

  test("enumerates all six opening orders exactly once", () => {
    const orders = openingOrders()
    expect(orders).toEqual([
      ["creature", "overflow", "dock"],
      ["creature", "dock", "overflow"],
      ["overflow", "creature", "dock"],
      ["overflow", "dock", "creature"],
      ["dock", "creature", "overflow"],
      ["dock", "overflow", "creature"],
    ])
    expect(new Set(orders.map((order) => order.join(">"))).size).toBe(6)
  })
})

describe("opening order convergence", () => {
  test("accepts six converged rows", () => {
    const rows: OrderRow[] = openingOrders().map((order) => ({
      order,
      finalOpen: order[order.length - 1] ?? null,
      steps: [],
      pickerVisible: false,
      overflow: false,
    }))
    expect(orderMatrixViolations(rows)).toEqual([])
  })

  test("reports a missing order and a row that did not converge", () => {
    const found = orderMatrixViolations([
      {
        order: ["creature", "overflow", "dock"],
        finalOpen: "dock",
        steps: [],
        pickerVisible: false,
        overflow: false,
      },
    ])
    expect(found.some((line) => line.includes("5 opening orders missing"))).toBe(
      true,
    )
  })

  test("names a conflicting final state", () => {
    const rows: OrderRow[] = openingOrders().map((order) => ({
      order,
      finalOpen: "creature",
      steps: [],
      pickerVisible: false,
      overflow: false,
    }))
    expect(
      orderMatrixViolations(rows).some((line) =>
        line.includes("did not converge"),
      ),
    ).toBe(true)
  })
})

describe("panel step violations", () => {
  test("accepts one open, hit-testable in-bounds panel on a phone", () => {
    expect(panelStepViolations(step("creature"), true)).toEqual([])
  })

  test("reports a conflicting open panel, a bad hit, an offscreen panel and overflow", () => {
    const found = panelStepViolations(
      step("creature", {
        panels: {
          creature: panelView({ open: true }),
          overflow: panelView({ open: true }),
          dock: panelView(),
        },
        overflow: true,
      }),
      true,
    )
    expect(found.some((line) => line.includes("overflow panel stayed open"))).toBe(
      true,
    )
    expect(found.some((line) => line.startsWith("horizontal overflow"))).toBe(
      true,
    )
    const offscreen = panelStepViolations(
      step("dock", {
        panels: {
          creature: panelView(),
          overflow: panelView(),
          dock: panelView({
            open: true,
            rect: { ...rect(), left: -200, right: -90 },
          }),
        },
      }),
      true,
    )
    expect(offscreen.some((line) => line.includes("offscreen"))).toBe(true)
    const blocked = panelStepViolations(
      step("overflow", {
        panels: {
          creature: panelView(),
          overflow: panelView({ open: true, hit: false }),
          dock: panelView(),
        },
      }),
      true,
    )
    expect(blocked.some((line) => line.includes("not hit-testable"))).toBe(true)
  })

  test("keeps panels independent on desktop", () => {
    const found = panelStepViolations(
      step("dock", {
        panels: {
          creature: panelView({ open: true }),
          overflow: panelView(),
          dock: panelView({ open: true }),
        },
        viewport: { width: 1440, height: 900 },
      }),
      false,
    )
    expect(found).toEqual([])
  })
})

describe("panel close violations", () => {
  test("accepts a closed panel whose visible toggle kept focus", () => {
    expect(panelCloseViolations(close("dock"), true)).toEqual([])
  })

  test("forces picker cleanup and rejects a hidden focused control", () => {
    expect(
      panelCloseViolations(close("dock", { pickerVisible: true }), true),
    ).toContain("the training picker stayed open after Actions closed")
    expect(
      panelCloseViolations(close("overflow", { focusHidden: true }), false),
    ).toContain("focus remained on a CSS-hidden control")
    expect(
      panelCloseViolations(
        close("overflow", {
          panels: {
            creature: panelView(),
            overflow: panelView({ toggleFocused: false }),
            dock: panelView(),
          },
        }),
        false,
      ),
    ).toContain("the visible toggle did not keep focus after close")
  })
})

describe("modal focus violations", () => {
  test("accepts a focused, aria-modal dialog behind an intercepting scrim", () => {
    expect(modalOpenViolations(modal())).toEqual([])
  })

  test("names focus entry, scrim, aria-modal and hidden focus failures", () => {
    const found = modalOpenViolations(
      modal({
        focusInModal: false,
        focusHidden: true,
        scrimHit: false,
        ariaModal: false,
        backgroundInert: false,
      }),
    )
    expect(found.some((line) => line.includes("focus did not enter"))).toBe(true)
    expect(found.some((line) => line.includes("scrim did not intercept"))).toBe(
      true,
    )
    expect(found.some((line) => line.includes("aria-modal"))).toBe(true)
    expect(found.some((line) => line.includes("CSS-hidden"))).toBe(true)
  })

  test("requires focus to return to the invoker after Escape and scrim close", () => {
    expect(modalCloseViolations(modal({ open: false }), "Stable")).toEqual([])
    expect(
      modalCloseViolations(
        modal({ open: false, returnFocusLabel: "settings" }),
        "Stable",
      ),
    ).toContain("focus did not return to the Stable invoker")
    expect(
      modalCloseViolations(
        modal({ open: false, focusHidden: true }),
        "Stable",
      ),
    ).toContain("focus remained on a CSS-hidden control after close")
  })
})

describe("mature ranch violations", () => {
  test("accepts a day-advanced, hatched ranch with grown content", () => {
    expect(matureViolations(ranch())).toEqual([])
  })

  test("rejects a ranch that never left the starter state", () => {
    const found = matureViolations(
      ranch({
        starterOverlay: true,
        day: 1,
        stage: null,
        generation: 0,
        lineageVisible: false,
        hudNodes: 4,
      }),
    )
    expect(found.some((line) => line.includes("starter overlay"))).toBe(true)
    expect(found.some((line) => line.includes("did not advance"))).toBe(true)
    expect(found.some((line) => line.includes("no creature stage"))).toBe(true)
    expect(found.some((line) => line.includes("lineage plate"))).toBe(true)
    expect(found.some((line) => line.includes("content did not grow"))).toBe(
      true,
    )
  })
})

describe("generated action sources", () => {
  test("uses real visible controls and no application imports", () => {
    const names: ActionName[] = [
      "advance-day",
      "panel-open-creature",
      "panel-open-overflow",
      "panel-open-dock",
      "panel-close-creature",
      "panel-close-overflow",
      "panel-close-dock",
      "open-stable",
      "open-picker",
      "click-scrim",
    ]
    for (const name of names) {
      const source = actionSource(name)
      expect(source.startsWith("async (page) =>")).toBe(true)
      expect(source.length).toBeLessThan(2500)
      expect(source).not.toContain("import ")
    }
    expect(actionSource("advance-day")).toContain(".kit-cta")
    expect(actionSource("panel-open-dock")).toContain(".dock-head")
    expect(actionSource("panel-open-overflow")).toContain(".overflow-toggle")
    expect(actionSource("open-stable")).toContain("Stable")
    expect(actionSource("click-scrim")).toContain("mouse.click")
  })
})
