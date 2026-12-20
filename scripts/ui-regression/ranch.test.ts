import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { type ActionName, RANCH_ACTION_NAMES } from "./actions"
import {
  batchedOrderViolations,
  calloutViolations,
  type HintObservation,
  type MatrixRun,
  type ModalObservation,
  matureViolations,
  modalCloseViolations,
  modalOpenViolations,
  type OrderRow,
  openingOrders,
  orderMatrixViolations,
  type PanelKey,
  type PanelObservation,
  type PanelView,
  panelCloseViolations,
  panelStepViolations,
  type RanchObservation,
} from "./ranch"
import { SCENARIO_ORDER } from "./report"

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
    label: "Sparring",
    ariaModal: true,
    focusInModal: true,
    focusHidden: false,
    focusLabel: "Choose a tactic",
    backgroundCount: 3,
    inertCount: 3,
    ariaHiddenCount: 3,
    restoredCount: 3,
    scrimHit: true,
    invokerLabel: "Spar",
    returnFocusLabel: "Spar",
    ...overrides,
  }
}

function ranch(overrides: Partial<RanchObservation> = {}): RanchObservation {
  return {
    starterOverlay: false,
    day: 7,
    cupCycles: 1,
    cupEntered: true,
    giftPending: true,
    stableBefore: 1,
    stableAfter: 2,
    hatchClicked: true,
    giftCleared: true,
    stage: "Juvenile",
    generation: 0,
    lineageVisible: true,
    hudNodes: 40,
    graduateVisible: false,
    blocker: null,
    ...overrides,
  }
}

describe("deterministic scenario and opening order", () => {
  test("runs the five named scenarios in the reports", () => {
    expect(SCENARIO_ORDER).toEqual([
      "starter-ranch",
      "mature-ranch",
      "ranch-accordion",
      "modal-focus",
      "spar-arena",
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
    expect(
      found.some((line) => line.includes("5 opening orders missing")),
    ).toBe(true)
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
    expect(
      found.some((line) => line.includes("overflow panel stayed open")),
    ).toBe(true)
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
  test("accepts a focused dialog whose real background is inert and restored", () => {
    expect(modalOpenViolations(modal())).toEqual([])
    expect(modalCloseViolations(modal({ open: false }), "Spar")).toEqual([])
  })

  test("names focus entry, scrim, aria-modal and hidden focus failures", () => {
    const found = modalOpenViolations(
      modal({
        focusInModal: false,
        focusHidden: true,
        scrimHit: false,
        ariaModal: false,
      }),
    )
    expect(found.some((line) => line.includes("focus did not enter"))).toBe(
      true,
    )
    expect(found.some((line) => line.includes("scrim did not intercept"))).toBe(
      true,
    )
    expect(found.some((line) => line.includes("aria-modal"))).toBe(true)
    expect(found.some((line) => line.includes("CSS-hidden"))).toBe(true)
  })

  test("rejects background siblings that are not really inert", () => {
    const found = modalOpenViolations(
      modal({ inertCount: 1, ariaHiddenCount: 2 }),
    )
    expect(found).toContain(
      "background siblings are not inert behind the modal",
    )
    expect(found).toContain(
      "background siblings are not aria-hidden behind the modal",
    )
    expect(modalOpenViolations(modal({ backgroundCount: 0 }))).toContain(
      "no isolated background siblings behind the modal",
    )
  })

  test("rejects a background that stays inert after close", () => {
    expect(
      modalCloseViolations(modal({ open: false, restoredCount: 1 }), "Spar"),
    ).toContain("the modal background was not restored after close")
  })

  test("requires focus to return to the Spar invoker after Escape and scrim close", () => {
    expect(
      modalCloseViolations(
        modal({ open: false, returnFocusLabel: "settings" }),
        "Spar",
      ),
    ).toContain("focus did not return to the Spar invoker")
    expect(
      modalCloseViolations(modal({ open: false, focusHidden: true }), "Spar"),
    ).toContain("focus remained on a CSS-hidden control after close")
  })

  test("normalizes the concatenated Spar chip label after focus return", () => {
    expect(
      modalCloseViolations(
        modal({
          open: false,
          returnFocusLabel: "SparFree match · no APReady",
        }),
        "SPAR\nFREE MATCH · NO AP\nReady",
      ),
    ).toEqual([])
  })
})

describe("mature ranch violations", () => {
  test("accepts a cup-day ranch whose real gift was hatched into the stable", () => {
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
    expect(found.some((line) => line.includes("cup day 7"))).toBe(true)
    expect(found.some((line) => line.includes("no creature stage"))).toBe(true)
    expect(found.some((line) => line.includes("lineage plate"))).toBe(true)
    expect(found.some((line) => line.includes("content did not grow"))).toBe(
      true,
    )
  })

  test("requires a real cup bracket, gift hatch and a grown stable", () => {
    const found = matureViolations(
      ranch({
        day: 7,
        cupEntered: false,
        cupCycles: 0,
        giftPending: false,
        hatchClicked: false,
        stableAfter: 1,
        giftCleared: false,
      }),
    )
    expect(found).toContain(
      "the day-7 cup could not be entered through the cup chip",
    )
    expect(found).toContain("no real cup bracket was played")
    expect(found).toContain("no pending league gift after 0 real cup cycles")
    expect(found).toContain("the real Hatch the egg control was not clicked")
    expect(found).toContain("hatching did not add a pet to the stable")
    expect(found).toContain("the gift is still pending after the hatch")
  })

  test("reports a precise scenario blocker for an unreachable gift", () => {
    expect(
      matureViolations(
        ranch({
          blocker:
            "no Silver league gift after 6 real cup cycles; missing stage: Silver tier promotion",
        }),
      ),
    ).toContain(
      "scenario blocker: no Silver league gift after 6 real cup cycles; missing stage: Silver tier promotion",
    )
  })
})

describe("onboarding callout decisions", () => {
  test("accepts stages where the real Got it hint was dismissed", () => {
    const seen: HintObservation[] = [
      { stage: "draft", visible: false },
      { stage: "care", visible: false },
      { stage: "cup", visible: false },
    ]
    expect(calloutViolations(seen)).toEqual([])
  })

  test("names the stage where an intercepting hint stayed visible", () => {
    expect(
      calloutViolations([
        { stage: "draft", visible: false },
        { stage: "care", visible: true },
      ]),
    ).toContain("a tutorial callout was visible after care")
  })
})

function matrixRun(): MatrixRun {
  const orders = openingOrders()
  return {
    failed: null,
    rows: orders.map((order) => {
      const target = order[order.length - 1] ?? "dock"
      return {
        order,
        opens: order.map((key) => step(key, { calloutVisible: false })),
        close: close(target, { calloutVisible: false }),
      }
    }),
  }
}

describe("batched opening orders", () => {
  test("validates all six batched orders with the same step assertions", () => {
    expect(batchedOrderViolations(matrixRun(), true)).toEqual([])
  })

  test("reports a failed real click, a visible callout and a lost picker", () => {
    const base = matrixRun()
    const first = base.rows[0]
    const run: MatrixRun = {
      failed: "dock toggle is not visible",
      rows: base.rows.map((row, index) =>
        index === 0 && first
          ? {
              ...row,
              opens: [
                step("creature", { calloutVisible: true }),
                ...row.opens.slice(1),
              ],
              close: close("dock", { pickerVisible: true }),
            }
          : row,
      ),
    }
    const found = batchedOrderViolations(run, true)
    expect(found).toContain("dock toggle is not visible")
    expect(
      found.some((line) =>
        line.includes("a tutorial callout was visible during an opening order"),
      ),
    ).toBe(true)
    expect(
      found.some((line) =>
        line.includes("the training picker stayed open after Actions closed"),
      ),
    ).toBe(true)
  })

  test("rejects a row whose final panel did not converge", () => {
    const base = matrixRun()
    const run: MatrixRun = {
      failed: null,
      rows: base.rows.map((row, index) =>
        index === 0
          ? {
              ...row,
              opens: row.opens.map((observation) => ({
                ...observation,
                panels: {
                  creature: panelView({ open: true }),
                  overflow: panelView(),
                  dock: panelView(),
                },
              })),
            }
          : row,
      ),
    }
    expect(
      batchedOrderViolations(run, true).some((line) =>
        line.includes("did not converge"),
      ),
    ).toBe(true)
  })
})

const actionSource = [
  "./actions.ts",
  "./action-outcome.ts",
  "./callout.ts",
  "./action-panels.ts",
  "./action-daily.ts",
  "./action-accordion.ts",
  "./action-cup.ts",
  "./action-misc.ts",
]
  .map((file) => readFileSync(new URL(file, import.meta.url), "utf8"))
  .join("\n")

function actionBody(name: string): string {
  const start = actionSource.indexOf(`async function ${name}(`)
  if (start === -1) throw new Error(`missing action function ${name}`)
  const rest = actionSource.slice(start + 1)
  const end = rest.search(/\n(?:async )?function |\nconst |\nexport /)
  return end === -1
    ? actionSource.slice(start)
    : actionSource.slice(start, start + 1 + end)
}

describe("in-process action sources", () => {
  test("uses real visible controls and no application imports", () => {
    const names: ActionName[] = [
      "dismiss-hints",
      "advance-day",
      "advance-to-cup",
      "assign-training",
      "daily-routine",
      "advance-days-1",
      "advance-days-2",
      "advance-days-3",
      "advance-days-4",
      "advance-days-5",
      "advance-days-6",
      "advance-days-7",
      "play-cup",
      "play-full-cup",
      "accordion-orders",
      "panel-open-creature",
      "panel-open-overflow",
      "panel-open-dock",
      "panel-close-creature",
      "panel-close-overflow",
      "panel-close-dock",
      "enter-cup",
      "cup-bracket-go",
      "cup-coach-go",
      "cup-speed",
      "cup-back",
      "open-gift",
      "hatch-gift",
      "open-stable",
      "open-lineage",
      "open-hall",
      "open-settings",
      "open-reset",
      "open-handbook",
      "open-detail",
      "open-spar",
      "open-picker",
      "click-scrim",
      "focus-swap",
      "focus-hidden-control",
    ]
    expect([...RANCH_ACTION_NAMES].sort()).toEqual([...names].sort())
    expect(actionSource).toContain(".hud-callout button")
    expect(actionSource).toContain("await dismissCallout(page)")
    expect(actionSource).not.toContain("waitForTimeout")
    expect(actionSource).not.toContain("force: true")
    expect(actionSource).toContain(".compass-ribbon .advance-btn")
    expect(actionSource).toContain(".compass-ribbon .care-btn")
    expect(actionSource).toContain("aria-expanded")
    // A loaded runner flips aria-expanded at the start of the slide, so the panel
    // must be given real time to finish it before the rect is judged.
    expect(actionSource).toContain("{ timeout: 20000 }")
    expect(actionSource).toContain('data-program="ring"')
    expect(actionSource).toContain('labels = ["treat", "feed", "play", "rest"]')
    expect(actionSource).toContain("const runDay = async () =>")
    expect(actionSource).toContain("step < days")
    expect(actionSource).toContain("advanceDays(page, 7)")
    expect(actionSource).toContain("advanceDays(page, 3)")
    expect(actionSource).toContain(".score-day-num")
    expect(actionSource).toContain(
      "the visible Advance Day control could not be clicked",
    )
    expect(actionSource).toContain(".cup-button")
    expect(actionSource).toContain("text.toLowerCase().includes(wanted)")
    expect(actionSource).toContain("back to the ranch")
    expect(actionSource).toContain(".cup-screen-results")
    expect(actionSource).toContain("step < 16")
    expect(actionSource).toContain(".cup-screen-bracket")
    expect(actionSource).toContain(".cup-screen-coach")
    // The pill is a two-way toggle: converge on aria-pressed instead of
    // counting taps, and bound the wait for the next screen by the named
    // constant.
    expect(actionSource).toContain(".cup-speed")
    expect(actionSource).toContain('speed.getAttribute("aria-pressed")')
    expect(actionSource).toContain('=== "true"')
    expect(actionSource).toContain("never reached fast")
    expect(actionSource).toContain("speedMissed")
    expect(actionSource).toContain("120_000")
    expect(actionSource).toContain('node.closest(".cup-overlay")')
    expect(actionSource).toContain("timeout: 5000")
    expect(actionSource).toContain(".gift-chip")
    expect(actionSource).toContain("Hatch the egg")
    expect(actionSource).toContain(".stable-chip")
    expect(actionSource).toContain(".lineage-summary")
    expect(actionSource).toContain(".lineage-hall")
    expect(actionSource).toContain(".settings-chip")
    expect(actionSource).toContain(".new-game-chip")
    expect(actionSource).toContain(".handbook-chip")
    expect(actionSource).toContain(".spar-button")
    expect(actionSource).toContain("mouse.click")
    expect(actionSource).toContain(".ribbon-train")
  })

  test("the probe reads gift pending from the chip class, not layout", () => {
    // The gift chip is folded inside the closed More panel on phones, so a
    // layout-visibility probe would report a pending egg as absent.
    const probe = readFileSync(
      new URL("./ranch-probe.ts", import.meta.url),
      "utf8",
    )
    expect(probe).toContain('!node.classList.contains("is-hidden")')
    expect(probe).not.toContain(
      'all(".gift-chip").some((node) => visible(node))',
    )
  })
})

test("the cup click reports what occludes the control", () => {
  const source = actionBody("playCup")
  expect(source).toContain("elementFromPoint")
  expect(source).toContain("was occluded by")
  // SVG occluders expose an SVGAnimatedString, so the name must come from the
  // class attribute rather than the className property.
  expect(source).toContain('getAttribute("class")')
  expect(source).not.toContain("force: true")
})

test("the cup click waits for a laid-out control and retries a re-rendered one", () => {
  const source = actionBody("playCup")
  // The bracket screen renders before its CTA is laid out, so the label must be
  // waited for by box, not merely by selector presence.
  expect(source).toContain("never became visible")
  expect(source).toContain("getBoundingClientRect")
  // A stale handle after a re-render is retried against a deadline rather than a
  // frame count, because a loaded runner can re-render more times than we guess.
  expect(source).toContain("requestAnimationFrame")
  expect(source).toContain("never settled for a click")
  expect(source).toContain("const deadline = Date.now() + 30000")
  expect(source).toContain("while (Date.now() < deadline)")
  expect(source).not.toContain("force: true")
  expect(source).not.toContain("waitForTimeout")
})

test("the cup click scopes its CTAs and never dead-waits inside the overlay", () => {
  const source = actionBody("playCup")
  expect(source).toContain(".cup-screen-bracket:not(.is-hidden) .cup-cta-go")
  expect(source).toContain(".cup-screen-coach:not(.is-hidden) .cup-cta-go")
  // The overlay-clear wait is only possible when the target itself is
  // outside `.cup-overlay`; an in-overlay CTA waits briefly for the hit
  // point to land on the target instead of on leaving the overlay.
  expect(source).toContain("!hit.targetInCup && hit.inCup")
  expect(source).toContain("targetInCup")
  expect(source).toContain("hitInsideTarget")
  expect(source).toContain("{ timeout: 2000 }")
  expect(source).toContain("node.boundingBox({ timeout: 3000 })")
  // The last Playwright click error is named in the settle diagnostic.
  expect(source).toContain("lastClickError")
  expect(source).toContain("last click error:")
})

test("the focus swap does not move focus with its own click", () => {
  const source = actionBody("focusSwap")
  expect(source).toContain(".overflow-toggle")
  expect(source).toContain(".ribbon-train")
  expect(source).toContain("focusInsideBefore")
  expect(source).toContain("survivorVisible")
  expect(source).toContain("survivorFocusable")
  expect(source).toContain("MouseEvent")
  // A real click focuses the training control and would decide the swap itself.
  expect(source).not.toContain("dock.click()")
  // Closing More the way panel-open-dock does would decide the swap itself.
  expect(source).not.toContain("Object.keys(panels)")
  expect(source).not.toContain("force: true")
})

test("the hidden-control action focuses a More panel control", () => {
  const source = actionBody("focusHiddenControl")
  expect(source).toContain(".hud-overflow button")
  expect(source).toContain('click(".pet-segment")')
  expect(source).toContain('click(".overflow-toggle")')
  expect(source).toContain("button.focus()")
  expect(source).toContain("focused")
  expect(source).not.toContain("dock.click()")
})

test("fails a hatch that did not grow a non-zero stable", () => {
  expect(
    matureViolations(ranch({ stableBefore: 1, stableAfter: 1 })),
  ).toContain("hatching did not add a pet to the stable")
})
