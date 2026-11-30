/**
 * The mobile ranch accordion is pure state: phone and short-landscape tiers
 * keep one of creature/More/Actions open while the other two close; desktop
 * tiers leave the panels independent. No DOM, no storage — the shell hands its
 * view object to the controller (FR-1, FR-2, FR-4, AC-1, AC-2).
 */
import { describe, expect, test } from "bun:test"
import {
  createPanelAccordion,
  isMobileTier,
  type Panel,
  type PanelState,
  type PanelTier,
  preservesAcrossTierChange,
} from "./panel-accordion"

const MOBILE_TIERS: PanelTier[] = ["phone", "short-landscape"]
const ALL_TIERS: PanelTier[] = ["phone", "short-landscape", "independent"]
const PANELS: Panel[] = ["creature", "overflow", "dock"]

function panelState(overrides: Partial<PanelState> = {}): PanelState {
  return {
    creatureOpen: false,
    overflowOpen: false,
    dockOpen: false,
    pickerOpen: false,
    ...overrides,
  }
}

function expectOnly(state: PanelState, panel: Panel): void {
  expect(state.creatureOpen).toBe(panel === "creature")
  expect(state.overflowOpen).toBe(panel === "overflow")
  expect(state.dockOpen).toBe(panel === "dock")
}

function openCount(state: PanelState): number {
  return (
    Number(state.creatureOpen) +
    Number(state.overflowOpen) +
    Number(state.dockOpen)
  )
}

describe("mobile tier classification", () => {
  test("phone and short-landscape enforce; independent does not", () => {
    expect(isMobileTier("phone")).toBe(true)
    expect(isMobileTier("short-landscape")).toBe(true)
    expect(isMobileTier("independent")).toBe(false)
  })
})

describe("session preservation across tier changes (FR-5/AC-2)", () => {
  const changes: Array<[string, PanelTier, PanelTier, boolean]> = [
    ["desktop -> phone", "independent", "phone", true],
    ["phone -> desktop", "phone", "independent", true],
    ["phone -> short-landscape", "phone", "short-landscape", true],
    ["short-landscape -> phone", "short-landscape", "phone", true],
    ["desktop -> short-landscape", "independent", "short-landscape", true],
    ["short-landscape -> desktop", "short-landscape", "independent", true],
    ["independent -> independent", "independent", "independent", false],
  ]
  for (const [label, previous, next, preserved] of changes) {
    test(`${label} ${preserved ? "preserves" : "re-derives"}`, () => {
      expect(preservesAcrossTierChange(previous, next)).toBe(preserved)
    })
  }
})

describe("opening a panel in a mobile tier (AC-1)", () => {
  const starts: Array<[string, PanelState]> = [
    ["creature open", panelState({ creatureOpen: true })],
    ["overflow open", panelState({ overflowOpen: true })],
    ["dock open", panelState({ dockOpen: true })],
    [
      "all open",
      panelState({
        creatureOpen: true,
        overflowOpen: true,
        dockOpen: true,
      }),
    ],
    ["none open", panelState()],
  ]

  for (const tier of MOBILE_TIERS) {
    for (const [startLabel, initial] of starts) {
      for (const target of PANELS) {
        test(`${tier}: ${startLabel} -> ${target}`, () => {
          const accordion = createPanelAccordion(panelState(initial), tier)
          accordion.open(target)
          expectOnly(accordion.state, target)
          expect(openCount(accordion.state)).toBe(1)
        })
      }
    }
  }
})

describe("picker cleanup (AC-1)", () => {
  test("closing Actions clears the training picker in every tier", () => {
    for (const tier of ALL_TIERS) {
      const state = panelState({ dockOpen: true, pickerOpen: true })
      const accordion = createPanelAccordion(state, tier)
      accordion.close("dock")
      expect(state.dockOpen).toBe(false)
      expect(state.pickerOpen).toBe(false)
    }
  })

  test("opening another panel clears the dock picker", () => {
    for (const tier of MOBILE_TIERS) {
      const state = panelState({ dockOpen: true, pickerOpen: true })
      const accordion = createPanelAccordion(state, tier)
      accordion.open("creature")
      expectOnly(state, "creature")
      expect(state.pickerOpen).toBe(false)
    }
  })

  test("re-opening an already-open Actions keeps the picker", () => {
    for (const tier of ALL_TIERS) {
      const state = panelState({ dockOpen: true, pickerOpen: true })
      const accordion = createPanelAccordion(state, tier)
      accordion.open("dock")
      expect(state.dockOpen).toBe(true)
      expect(state.pickerOpen).toBe(true)
    }
  })

  test("opening Actions does not clear an active picker", () => {
    for (const tier of MOBILE_TIERS) {
      const state = panelState({ pickerOpen: true })
      const accordion = createPanelAccordion(state, tier)
      accordion.open("dock")
      expect(state.dockOpen).toBe(true)
      expect(state.pickerOpen).toBe(true)
    }
  })
})

describe("initial reconciliation (AC-2)", () => {
  test("short landscape init gives Actions precedence", () => {
    const state = panelState({ overflowOpen: true, dockOpen: true })
    createPanelAccordion(state, "short-landscape")
    expect(state.dockOpen).toBe(true)
    expect(state.overflowOpen).toBe(false)
    expect(state.creatureOpen).toBe(false)
  })

  test("phone init also reduces conflicting defaults to one panel", () => {
    const state = panelState({
      creatureOpen: true,
      overflowOpen: true,
      dockOpen: true,
    })
    createPanelAccordion(state, "phone")
    expect(openCount(state)).toBe(1)
    expect(state.dockOpen).toBe(true)
  })

  test("independent init preserves conflicting desktop defaults", () => {
    const state = panelState({
      creatureOpen: true,
      overflowOpen: true,
      dockOpen: true,
    })
    createPanelAccordion(state, "independent")
    expect(openCount(state)).toBe(3)
  })
})

describe("viewport reconciliation (AC-2)", () => {
  test("entering a mobile tier keeps Actions when it is open", () => {
    const state = panelState({
      creatureOpen: true,
      overflowOpen: true,
      dockOpen: true,
    })
    const accordion = createPanelAccordion(state, "independent")
    accordion.setTier("phone")
    expectOnly(state, "dock")
    expect(state.pickerOpen).toBe(false)
  })

  test("entering a mobile tier without Actions reduces to one panel", () => {
    const state = panelState({ creatureOpen: true, overflowOpen: true })
    const accordion = createPanelAccordion(state, "independent")
    accordion.setTier("short-landscape")
    expect(openCount(state)).toBe(1)
    expect(state.creatureOpen).toBe(true)
  })

  test("viewport transitions never leave two open in mobile", () => {
    const state = panelState({
      creatureOpen: true,
      overflowOpen: true,
      dockOpen: true,
      pickerOpen: true,
    })
    const accordion = createPanelAccordion(state, "independent")
    for (const tier of MOBILE_TIERS) {
      accordion.setTier(tier)
      expect(openCount(state)).toBeLessThanOrEqual(1)
    }
    accordion.setTier("independent")
    expect(state.dockOpen).toBe(true)
    accordion.open("creature")
    expect(state.creatureOpen).toBe(true)
    expect(state.dockOpen).toBe(true)
    accordion.setTier("phone")
    expect(openCount(state)).toBe(1)
  })

  test("leaving mobile stops enforcement, preserves state", () => {
    const state = panelState({ dockOpen: true })
    const accordion = createPanelAccordion(state, "phone")
    accordion.setTier("independent")
    accordion.open("overflow")
    expect(state.overflowOpen).toBe(true)
    expect(state.dockOpen).toBe(true)
  })

  test("opening a panel after a tier change still closes the other two", () => {
    const state = panelState({ overflowOpen: true })
    const accordion = createPanelAccordion(state, "phone")
    accordion.setTier("short-landscape")
    accordion.open("dock")
    expectOnly(state, "dock")
  })
})

describe("non-mobile independence", () => {
  test("opening a panel on desktop leaves the others open", () => {
    const state = panelState()
    const accordion = createPanelAccordion(state, "independent")
    accordion.open("creature")
    accordion.open("overflow")
    accordion.open("dock")
    expect(openCount(state)).toBe(3)
  })

  test("closing a panel on desktop does not touch the others", () => {
    const state = panelState({
      creatureOpen: true,
      overflowOpen: true,
      dockOpen: true,
    })
    const accordion = createPanelAccordion(state, "independent")
    accordion.close("overflow")
    expect(state.creatureOpen).toBe(true)
    expect(state.dockOpen).toBe(true)
    expect(state.overflowOpen).toBe(false)
  })
})
