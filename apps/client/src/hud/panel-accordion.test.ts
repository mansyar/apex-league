/**
 * The mobile ranch accordion is pure state: phone and short-landscape tiers
 * keep one of folio/More/picker open while the other two close; desktop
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
const PANELS: Panel[] = ["folio", "overflow", "picker"]

function panelState(overrides: Partial<PanelState> = {}): PanelState {
  return {
    folioOpen: false,
    overflowOpen: false,
    pickerOpen: false,
    ...overrides,
  }
}

function expectOnly(state: PanelState, panel: Panel): void {
  expect(state.folioOpen).toBe(panel === "folio")
  expect(state.overflowOpen).toBe(panel === "overflow")
  expect(state.pickerOpen).toBe(panel === "picker")
}

function openCount(state: PanelState): number {
  return (
    Number(state.folioOpen) +
    Number(state.overflowOpen) +
    Number(state.pickerOpen)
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
    ["folio open", panelState({ folioOpen: true })],
    ["overflow open", panelState({ overflowOpen: true })],
    ["picker open", panelState({ pickerOpen: true })],
    [
      "all open",
      panelState({
        folioOpen: true,
        overflowOpen: true,
        pickerOpen: true,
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

describe("closing a panel", () => {
  test("closing the picker clears it in every tier", () => {
    for (const tier of ALL_TIERS) {
      const state = panelState({ pickerOpen: true })
      const accordion = createPanelAccordion(state, tier)
      accordion.close("picker")
      expect(state.pickerOpen).toBe(false)
    }
  })

  test("opening another panel closes the picker in mobile tiers", () => {
    for (const tier of MOBILE_TIERS) {
      const state = panelState({ pickerOpen: true })
      const accordion = createPanelAccordion(state, tier)
      accordion.open("folio")
      expectOnly(state, "folio")
      expect(state.pickerOpen).toBe(false)
    }
  })

  test("re-opening an already-open picker keeps it open", () => {
    for (const tier of ALL_TIERS) {
      const state = panelState({ pickerOpen: true })
      const accordion = createPanelAccordion(state, tier)
      accordion.open("picker")
      expect(state.pickerOpen).toBe(true)
    }
  })
})

describe("initial reconciliation (AC-2)", () => {
  test("short landscape init gives the picker precedence", () => {
    const state = panelState({ overflowOpen: true, pickerOpen: true })
    createPanelAccordion(state, "short-landscape")
    expect(state.pickerOpen).toBe(true)
    expect(state.overflowOpen).toBe(false)
    expect(state.folioOpen).toBe(false)
  })

  test("phone init also reduces conflicting defaults to one panel", () => {
    const state = panelState({
      folioOpen: true,
      overflowOpen: true,
      pickerOpen: true,
    })
    createPanelAccordion(state, "phone")
    expect(openCount(state)).toBe(1)
    expect(state.pickerOpen).toBe(true)
  })

  test("independent init preserves conflicting desktop defaults", () => {
    const state = panelState({
      folioOpen: true,
      overflowOpen: true,
      pickerOpen: true,
    })
    createPanelAccordion(state, "independent")
    expect(openCount(state)).toBe(3)
  })
})

describe("viewport reconciliation (AC-2)", () => {
  test("entering a mobile tier keeps the picker when it is open", () => {
    const state = panelState({
      folioOpen: true,
      overflowOpen: true,
      pickerOpen: true,
    })
    const accordion = createPanelAccordion(state, "independent")
    accordion.setTier("phone")
    expectOnly(state, "picker")
  })

  test("entering a mobile tier without the picker reduces to one panel", () => {
    const state = panelState({ folioOpen: true, overflowOpen: true })
    const accordion = createPanelAccordion(state, "independent")
    accordion.setTier("short-landscape")
    expect(openCount(state)).toBe(1)
    expect(state.folioOpen).toBe(true)
  })

  test("viewport transitions never leave two open in mobile", () => {
    const state = panelState({
      folioOpen: true,
      overflowOpen: true,
      pickerOpen: true,
    })
    const accordion = createPanelAccordion(state, "independent")
    for (const tier of MOBILE_TIERS) {
      accordion.setTier(tier)
      expect(openCount(state)).toBeLessThanOrEqual(1)
    }
    accordion.setTier("independent")
    expect(state.pickerOpen).toBe(true)
    accordion.open("folio")
    expect(state.folioOpen).toBe(true)
    expect(state.pickerOpen).toBe(true)
    accordion.setTier("phone")
    expect(openCount(state)).toBe(1)
  })

  test("leaving mobile stops enforcement, preserves state", () => {
    const state = panelState({ pickerOpen: true })
    const accordion = createPanelAccordion(state, "phone")
    accordion.setTier("independent")
    accordion.open("overflow")
    expect(state.overflowOpen).toBe(true)
    expect(state.pickerOpen).toBe(true)
  })

  test("opening a panel after a tier change still closes the other two", () => {
    const state = panelState({ overflowOpen: true })
    const accordion = createPanelAccordion(state, "phone")
    accordion.setTier("short-landscape")
    accordion.open("picker")
    expectOnly(state, "picker")
  })
})

describe("non-mobile independence", () => {
  test("opening a panel on desktop leaves the others open", () => {
    const state = panelState()
    const accordion = createPanelAccordion(state, "independent")
    accordion.open("folio")
    accordion.open("overflow")
    accordion.open("picker")
    expect(openCount(state)).toBe(3)
  })

  test("closing a panel on desktop does not touch the others", () => {
    const state = panelState({
      folioOpen: true,
      overflowOpen: true,
      pickerOpen: true,
    })
    const accordion = createPanelAccordion(state, "independent")
    accordion.close("overflow")
    expect(state.folioOpen).toBe(true)
    expect(state.pickerOpen).toBe(true)
    expect(state.overflowOpen).toBe(false)
  })
})
