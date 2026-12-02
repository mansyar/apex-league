import { describe, expect, test } from "bun:test"
import { artifactName, buildReport, exitCode, type RunResult } from "./report"
import {
  applyForcedFailure,
  type CareControl,
  careViolations,
  FORCED_VIOLATION,
  focusSwapViolations,
  foldViolations,
  layoutViolations,
  parseForceFail,
  parseTierArgv,
  pickerViolations,
  resolveSelection,
  type Selection,
  swapViolations,
  TIERS,
  tierRoundTripViolations,
  type UiProbe,
  VIEWPORTS,
  type ViewportSpec,
} from "./run"
import { parseServerUrl } from "./server"

const desktop: ViewportSpec = {
  name: "desktop",
  width: 1440,
  height: 900,
  touch: false,
}
const phone: ViewportSpec = {
  name: "phone-portrait",
  width: 393,
  height: 852,
  touch: true,
}

const control = (overrides: Partial<CareControl> = {}): CareControl => ({
  name: "Feed",
  state: "Ready · 1 AP",
  ready: true,
  disabled: false,
  visible: true,
  hitTestable: true,
  width: 44,
  height: 44,
  ...overrides,
})

function probe(overrides: Partial<UiProbe> = {}): UiProbe {
  return {
    title: "Apex League",
    bootPlate: false,
    starterOverlay: false,
    canvas: { width: 1440, height: 900 },
    hudStack: true,
    hudNodes: 42,
    starter: { cards: [control({ name: "Starter" })] },
    viewport: { width: 1440, height: 900 },
    layout: { clientWidth: 1440, scrollWidth: 1440, horizontalOverflow: false },
    media: { coarsePointer: false, noHover: false },
    creature: { expanded: "true" },
    dock: {
      expanded: "true",
      care: [control()],
    },
    ap: { total: 3, filled: 2 },
    ...overrides,
  }
}

describe("browser matrix", () => {
  test("is exactly the three Phase 1 cells with touch only on phones", () => {
    expect(VIEWPORTS).toEqual([
      { name: "desktop", width: 1440, height: 900, touch: false },
      { name: "phone-portrait", width: 393, height: 852, touch: true },
      { name: "phone-landscape", width: 852, height: 393, touch: true },
    ])
  })
})

describe("layout violations", () => {
  test("accepts a matched viewport with no overflow", () => {
    expect(layoutViolations(probe(), desktop)).toEqual([])
  })

  test("reports a wrong viewport and horizontal overflow", () => {
    const found = layoutViolations(
      probe({
        viewport: { width: 393, height: 852 },
        layout: {
          clientWidth: 393,
          scrollWidth: 420,
          horizontalOverflow: true,
        },
      }),
      desktop,
    )
    const wrong = found.some((line) =>
      line.includes("393x852, expected 1440x900"),
    )
    expect(wrong).toBe(true)
    expect(found.some((line) => line.startsWith("horizontal overflow"))).toBe(
      true,
    )
  })

  test("requires pointer/hover emulation on touch runs", () => {
    expect(layoutViolations(probe(), phone)).toContain(
      "touch emulation was not active (pointer/hover media)",
    )
    const touch = probe({
      viewport: { width: 393, height: 852 },
      media: { coarsePointer: true, noHover: true },
    })
    expect(layoutViolations(touch, phone)).toEqual([])
  })
})

describe("draft picker violations", () => {
  test("fails when no card is visible", () => {
    expect(
      pickerViolations(
        probe({ starter: { cards: [control({ visible: false })] } }),
        desktop,
      ),
    ).toContain("no visible starter card in the draft picker")
  })

  test("requires a hit-testable card with a phone touch floor", () => {
    const small = probe({
      starter: {
        cards: [control({ width: 24, height: 24, hitTestable: false })],
      },
    })
    expect(pickerViolations(small, phone)).toContain(
      "no hit-testable starter card",
    )
    const usable = probe({
      starter: { cards: [control({ width: 40, height: 48 })] },
    })
    expect(pickerViolations(usable, phone)).toEqual([])
  })
})

describe("build server", () => {
  test("reads the ephemeral URL from the server process banner", () => {
    expect(
      parseServerUrl("Serving apps/client/dist at http://localhost:49667/\n"),
    ).toBe("http://localhost:49667/")
  })

  test("rejects a banner without a loopback HTTP URL", () => {
    expect(() => parseServerUrl("server started\n")).toThrow(
      "could not read the static server URL",
    )
  })
})

describe("care violations", () => {
  test("accepts an expanded dock with a ready, hit-testable action and spent AP", () => {
    expect(careViolations(probe(), desktop)).toEqual([])
  })

  test("names each broken signal independently", () => {
    const found = careViolations(
      probe({
        dock: {
          expanded: "false",
          care: [control({ ready: false, hitTestable: false })],
        },
        ap: { total: 3, filled: 3 },
      }),
      phone,
    )
    expect(found).toContain("the action dock did not open")
    expect(found).toContain("no ready care action after drafting")
    expect(found).toContain("no hit-testable ready care action")
    expect(found).toContain("the care action did not spend an AP")
  })
})

function uiRun(overrides: Partial<RunResult> = {}): RunResult {
  const scenario = overrides.scenario ?? "starter-ranch"
  const viewport = overrides.viewport ?? "desktop"
  return {
    scenario,
    viewport,
    pass: true,
    violations: [],
    screenshot: `C:/evidence/${artifactName(scenario, viewport)}.png`,
    console: {
      total: 0,
      errors: 0,
      warnings: 0,
      appWarnings: 0,
      noiseWarnings: 0,
    },
    requests: { total: 1, failed: 0 },
    layout: { width: 1440, height: 900, overflow: false },
    touch: false,
    ...overrides,
  }
}

describe("controlled failure fixture", () => {
  test("parses only a complete scenario/viewport selector", () => {
    expect(parseForceFail(undefined)).toBeNull()
    expect(parseForceFail("")).toBeNull()
    expect(parseForceFail("spar-arena")).toBeNull()
    expect(parseForceFail("spar-arena/")).toBeNull()
    expect(parseForceFail("/phone-portrait")).toBeNull()
    expect(parseForceFail("spar-arena/phone-portrait/extra")).toBeNull()
    expect(parseForceFail(" spar-arena / phone-portrait ")).toEqual({
      scenario: "spar-arena",
      viewport: "phone-portrait",
    })
  })

  test("fails exactly the named cell and keeps its screenshot", () => {
    const target = { scenario: "spar-arena", viewport: "phone-portrait" }
    const forced = applyForcedFailure(
      uiRun({ scenario: target.scenario, viewport: target.viewport }),
      target,
    )
    expect(forced.pass).toBe(false)
    expect(forced.violations).toEqual([FORCED_VIOLATION])
    expect(
      String(forced.screenshot).endsWith(
        `${artifactName(target.scenario, target.viewport)}.png`,
      ),
    ).toBe(true)

    const other = applyForcedFailure(uiRun(), target)
    expect(other.pass).toBe(true)
    expect(other.violations).toEqual([])
    expect(applyForcedFailure(uiRun(), null).pass).toBe(true)
  })

  test("turns the report and exit code red with the forced violation text", () => {
    const target = { scenario: "spar-arena", viewport: "phone-portrait" }
    const report = buildReport([
      applyForcedFailure(
        uiRun({ scenario: target.scenario, viewport: target.viewport }),
        target,
      ),
      uiRun({ scenario: "starter-ranch", viewport: "desktop" }),
    ])
    expect(report.status).toBe("fail")
    expect(report.summary).toEqual({ total: 2, passed: 1, failed: 1 })
    expect(exitCode(report)).toBe(1)
    expect(report.failures[0]?.violations).toContain(FORCED_VIOLATION)
    expect(
      String(report.failures[0]?.screenshot).endsWith(
        `${artifactName(target.scenario, target.viewport)}.png`,
      ),
    ).toBe(true)
  })
})

function cellNames(selection: Selection): string[] {
  return selection.cells.map(
    ({ scenario, viewport }) => `${scenario}/${viewport.name}`,
  )
}

describe("tier table", () => {
  test("smoke is exactly the three named cells", () => {
    expect(TIERS.smoke).toEqual([
      { scenario: "starter-ranch", viewport: "desktop" },
      { scenario: "ranch-accordion", viewport: "phone-portrait" },
      { scenario: "spar-arena", viewport: "phone-portrait" },
    ])
  })

  test("pr is every scenario except mature-ranch in all three viewports", () => {
    expect(TIERS.pr.length).toBe(12)
    expect(TIERS.pr.some((cell) => cell.scenario === "mature-ranch")).toBe(
      false,
    )
    expect([...new Set(TIERS.pr.map((cell) => cell.viewport))].sort()).toEqual([
      "desktop",
      "phone-landscape",
      "phone-portrait",
    ])
  })

  test("mature is mature-ranch in all three viewports", () => {
    expect(TIERS.mature).toEqual([
      { scenario: "mature-ranch", viewport: "desktop" },
      { scenario: "mature-ranch", viewport: "phone-portrait" },
      { scenario: "mature-ranch", viewport: "phone-landscape" },
    ])
  })
})

describe("tier flag", () => {
  test("defaults to all when --tier is absent", () => {
    expect(parseTierArgv([])).toBe("all")
    expect(parseTierArgv(["--something-else"])).toBe("all")
  })

  test("reads the value after --tier", () => {
    expect(parseTierArgv(["--tier", "smoke"])).toBe("smoke")
    expect(parseTierArgv(["--tier", "mature"])).toBe("mature")
  })

  test("reads the --tier=<value> spelling too", () => {
    // The joined spelling must not fall through to `all`: a caller who typed it
    // asked for a tier, and silently running 15 cells is the widening this flag
    // exists to prevent.
    expect(parseTierArgv(["--tier=smoke"])).toBe("smoke")
    expect(parseTierArgv(["--tier=pr"])).toBe("pr")
    expect(() => parseTierArgv(["--tier=fast"])).toThrow(
      /unknown --tier "fast"; expected one of smoke, pr, mature, all/,
    )
  })

  test("rejects an unknown tier naming the accepted values", () => {
    expect(() => parseTierArgv(["--tier", "fast"])).toThrow(
      /unknown --tier "fast"; expected one of smoke, pr, mature, all/,
    )
  })

  test("rejects --tier with no value", () => {
    expect(() => parseTierArgv(["--tier"])).toThrow(
      /--tier needs a value; expected one of smoke, pr, mature, all/,
    )
  })
})

describe("resolveSelection", () => {
  test("covers the full matrix when no filter is set", () => {
    const selection = resolveSelection(undefined, undefined, null, "all")
    expect(selection.cells.length).toBe(15)
    expect(new Set(selection.cells.map((cell) => cell.scenario)).size).toBe(5)
    const viewportNames = selection.cells.map((cell) => cell.viewport.name)
    expect(new Set(viewportNames).size).toBe(3)
  })

  test("selects each tier's cells in matrix order", () => {
    expect(
      cellNames(resolveSelection(undefined, undefined, null, "smoke")),
    ).toEqual([
      "starter-ranch/desktop",
      "ranch-accordion/phone-portrait",
      "spar-arena/phone-portrait",
    ])
    const prCells = cellNames(
      resolveSelection(undefined, undefined, null, "pr"),
    )
    expect(prCells).toEqual([
      "starter-ranch/desktop",
      "starter-ranch/phone-portrait",
      "starter-ranch/phone-landscape",
      "ranch-accordion/desktop",
      "ranch-accordion/phone-portrait",
      "ranch-accordion/phone-landscape",
      "modal-focus/desktop",
      "modal-focus/phone-portrait",
      "modal-focus/phone-landscape",
      "spar-arena/desktop",
      "spar-arena/phone-portrait",
      "spar-arena/phone-landscape",
    ])
    expect(
      cellNames(resolveSelection(undefined, undefined, null, "mature")),
    ).toEqual([
      "mature-ranch/desktop",
      "mature-ranch/phone-portrait",
      "mature-ranch/phone-landscape",
    ])
  })

  test("narrows to one scenario and one viewport", () => {
    const selection = resolveSelection(
      "modal-focus",
      "phone-portrait",
      null,
      "all",
    )
    expect(cellNames(selection)).toEqual(["modal-focus/phone-portrait"])
  })

  test("rejects an unknown scenario instead of returning no cells", () => {
    expect(() =>
      resolveSelection("modal-focusx", undefined, null, "all"),
    ).toThrow(/unknown UI_SCENARIO "modal-focusx"/)
  })

  test("rejects an unknown viewport instead of returning no cells", () => {
    expect(() => resolveSelection(undefined, "phone", null, "all")).toThrow(
      /unknown UI_VIEWPORT "phone"/,
    )
  })

  test("rejects a forced target outside the selected matrix", () => {
    const outside = { scenario: "spar-arena", viewport: "desktop" }
    expect(() =>
      resolveSelection("modal-focus", "desktop", outside, "all"),
    ).toThrow(/UI_FORCE_FAIL "spar-arena\/desktop" is not part of this run/)
  })

  test("accepts a forced target inside the selected matrix", () => {
    const inside = { scenario: "spar-arena", viewport: "phone-portrait" }
    const selection = resolveSelection(
      "spar-arena",
      "phone-portrait",
      inside,
      "all",
    )
    expect(cellNames(selection)).toEqual(["spar-arena/phone-portrait"])
  })
})

describe("list filters", () => {
  test("runs the six cells AC-3 names from a two-scenario list", () => {
    const selection = resolveSelection(
      "ranch-accordion,modal-focus",
      undefined,
      null,
      "all",
    )
    expect(cellNames(selection)).toEqual([
      "ranch-accordion/desktop",
      "ranch-accordion/phone-portrait",
      "ranch-accordion/phone-landscape",
      "modal-focus/desktop",
      "modal-focus/phone-portrait",
      "modal-focus/phone-landscape",
    ])
  })

  test("splits, trims and de-duplicates a scenario list", () => {
    const selection = resolveSelection(
      " modal-focus , spar-arena , modal-focus ",
      undefined,
      null,
      "all",
    )
    expect(cellNames(selection)).toEqual([
      "modal-focus/desktop",
      "modal-focus/phone-portrait",
      "modal-focus/phone-landscape",
      "spar-arena/desktop",
      "spar-arena/phone-portrait",
      "spar-arena/phone-landscape",
    ])
  })

  test("splits, trims and de-duplicates a viewport list", () => {
    const selection = resolveSelection(
      undefined,
      " phone-landscape , desktop , phone-landscape ",
      null,
      "all",
    )
    expect(selection.cells.length).toBe(10)
    const viewportNames = selection.cells.map((cell) => cell.viewport.name)
    expect([...new Set(viewportNames)]).toEqual(["desktop", "phone-landscape"])
  })

  test("rejects an empty entry in a list, naming it", () => {
    expect(() =>
      resolveSelection("modal-focus,,spar-arena", undefined, null, "all"),
    ).toThrow(/UI_SCENARIO "modal-focus,,spar-arena" has an empty entry/)
    expect(() => resolveSelection(",", undefined, null, "all")).toThrow(
      /UI_SCENARIO "," has an empty entry/,
    )
    expect(() => resolveSelection(undefined, " ", null, "all")).toThrow(
      /UI_VIEWPORT " " has an empty entry/,
    )
  })

  test("reports every unknown scenario token", () => {
    expect(() =>
      resolveSelection("modal-focus,modal-focusx,nope", undefined, null, "all"),
    ).toThrow(
      /unknown UI_SCENARIO "modal-focusx", "nope"; expected one of starter-ranch, mature-ranch, ranch-accordion, modal-focus, spar-arena/,
    )
  })

  test("reports every unknown viewport token", () => {
    expect(() =>
      resolveSelection(undefined, "desktop,phone,tablet", null, "all"),
    ).toThrow(
      /unknown UI_VIEWPORT "phone", "tablet"; expected one of desktop, phone-portrait, phone-landscape/,
    )
  })
})

describe("tier and filter intersection", () => {
  test("intersects the smoke tier with a scenario filter", () => {
    const selection = resolveSelection(
      "ranch-accordion,spar-arena",
      undefined,
      null,
      "smoke",
    )
    expect(cellNames(selection)).toEqual([
      "ranch-accordion/phone-portrait",
      "spar-arena/phone-portrait",
    ])
  })

  test("intersects the smoke tier with a viewport filter", () => {
    const selection = resolveSelection(
      undefined,
      "phone-portrait",
      null,
      "smoke",
    )
    expect(cellNames(selection)).toEqual([
      "ranch-accordion/phone-portrait",
      "spar-arena/phone-portrait",
    ])
  })

  test("intersects the pr tier with both filters", () => {
    const selection = resolveSelection(
      "starter-ranch,modal-focus",
      "desktop",
      null,
      "pr",
    )
    expect(cellNames(selection)).toEqual([
      "starter-ranch/desktop",
      "modal-focus/desktop",
    ])
  })

  test("never widens the smoke tier", () => {
    const selection = resolveSelection(
      "starter-ranch",
      undefined,
      null,
      "smoke",
    )
    expect(cellNames(selection)).toEqual(["starter-ranch/desktop"])
  })

  test("rejects a zero-cell intersection naming both filters", () => {
    expect(() =>
      resolveSelection("starter-ranch", "phone-landscape", null, "smoke"),
    ).toThrow(
      /tier "smoke" with UI_SCENARIO "starter-ranch" and UI_VIEWPORT "phone-landscape" selected no cells/,
    )
  })

  test("rejects a forced target the tier does not cover", () => {
    const matureDesktop = { scenario: "mature-ranch", viewport: "desktop" }
    expect(() =>
      resolveSelection(undefined, undefined, matureDesktop, "smoke"),
    ).toThrow(/UI_FORCE_FAIL "mature-ranch\/desktop" is not part of this run/)
  })
})

describe("focusSwapViolations", () => {
  const clean = {
    focusInsideBefore: true,
    overflowOpen: false,
    dockOpen: true,
    focusHidden: false,
    focusOnBody: false,
    survivorVisible: true,
    survivorFocusable: true,
  } as const

  test("accepts a swap that closes More, opens Actions and moves focus out", () => {
    expect(focusSwapViolations(clean)).toEqual([])
  })

  test("fails when the hidden panel keeps focus", () => {
    const found = focusSwapViolations({
      ...clean,
      overflowOpen: true,
      focusHidden: true,
      survivorVisible: false,
    })
    expect(found).toContain("More stayed open when Actions opened")
    expect(found).toContain(
      "focus remained on a CSS-hidden control after Actions replaced More",
    )
    expect(found).toContain(
      "focus did not survive on a visible control after the swap",
    )
  })

  test("fails when Actions never opened in More's place", () => {
    expect(focusSwapViolations({ ...clean, dockOpen: false })).toEqual([
      "Actions did not open when it replaced More",
    ])
  })

  test("fails a swap that drops focus on the document body", () => {
    const found = focusSwapViolations({
      ...clean,
      focusOnBody: true,
      survivorVisible: false,
      survivorFocusable: false,
    })
    expect(found).toContain(
      "focus fell back to the document body after the swap",
    )
    expect(found).toContain(
      "focus survived on a non-focusable element after the swap",
    )
  })

  test("fails when focus was never inside More to begin with", () => {
    expect(focusSwapViolations({ ...clean, focusInsideBefore: false })).toEqual(
      ["focus was not inside More before Actions opened"],
    )
  })
})

describe("foldViolations", () => {
  const message =
    "the phone tier kept the focused creature plate laid out, so the hidden-focus case was not exercised"

  test("accepts a plate the phone tier stops laying out", () => {
    expect(foldViolations({ open: false, visible: false })).toEqual([])
  })

  test("fails a folded plate that still has a painted box", () => {
    // A collapsed plate keeps its head row laid out, so the class alone is not
    // proof that the focused rename button was hidden.
    expect(foldViolations({ open: false, visible: true })).toEqual([message])
  })

  test("fails a plate the phone tier left open", () => {
    expect(foldViolations({ open: true, visible: true })).toEqual([message])
  })
})

describe("tierRoundTripViolations", () => {
  const clean = {
    width: 1440,
    expectedWidth: 1440,
    focusHidden: false,
    focusOnBody: false,
    survivorVisible: true,
    survivorFocusable: true,
  } as const

  test("accepts a round trip that lands back on the requested width", () => {
    expect(tierRoundTripViolations(clean)).toEqual([])
  })

  test("fails a stale viewport and stranded focus", () => {
    const found = tierRoundTripViolations({
      width: 393,
      expectedWidth: 1440,
      focusHidden: true,
      focusOnBody: false,
      survivorVisible: false,
      survivorFocusable: false,
    })
    expect(found).toContain(
      "the viewport stayed at 393px instead of 1440px after the tier round trip",
    )
    expect(found).toContain(
      "focus stayed on a CSS-hidden control after the tier round trip",
    )
    expect(found).toContain(
      "focus did not move to a visible focusable control after the tier round trip",
    )
  })

  test("fails a resize that drops focus on the document body", () => {
    expect(
      tierRoundTripViolations({
        ...clean,
        focusOnBody: true,
        survivorVisible: false,
        survivorFocusable: false,
      }),
    ).toEqual([
      "focus fell back to the document body after the tier round trip",
      "focus did not move to a visible focusable control after the tier round trip",
    ])
  })
})

describe("swapViolations", () => {
  test("names a failed swap instead of inventing state", () => {
    expect(
      swapViolations({ failed: "the Actions head is not visible" }),
    ).toEqual(["focus swap could not run: the Actions head is not visible"])
  })

  test("fails a clicked swap that returns no precondition", () => {
    expect(swapViolations({ clicked: true })).toEqual([
      "focus was not inside More before Actions opened",
      "More stayed open when Actions opened",
      "Actions did not open when it replaced More",
      "focus remained on a CSS-hidden control after Actions replaced More",
      "focus fell back to the document body after the swap",
      "focus did not survive on a visible control after the swap",
      "focus survived on a non-focusable element after the swap",
    ])
  })

  test("passes a swap that reports the whole contract", () => {
    expect(
      swapViolations({
        clicked: true,
        focusInsideBefore: true,
        overflowOpen: false,
        dockOpen: true,
        focusHidden: false,
        focusOnBody: false,
        survivorVisible: true,
        survivorFocusable: true,
      }),
    ).toEqual([])
  })
})
