import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import {
  type CareRejection,
  type Creature,
  createCreature,
  createInitialState,
  TRAINING_CAP,
  type TrainingProgram,
} from "@apex/sim"
import { REJECTION_COPY } from "./copy"
import {
  careButtonAriaLabel,
  TRAIN_CONTROL_ACTION,
  TRAINING_UNASSIGNED,
  trainButtonAriaLabel,
  trainButtonLabel,
} from "./copy-care"
import {
  AP_COST_LINE,
  buildCommandDock,
  guardBlockedTap,
  trainButtonState,
} from "./dock"
import { paintCareControl, paintTrainControl } from "./update"

const fresh = createCreature("fire_drake", 42)

function trained(overrides: Partial<Creature["trained"]>): Creature {
  return { ...fresh, trained: { ...fresh.trained, ...overrides } }
}

function assigned(program: TrainingProgram | null): Creature {
  return { ...fresh, trainingProgram: program }
}

describe("care buttons' accessible state and rejection copy", () => {
  test("a ready action names the label and compact AP cost without a reason", () => {
    expect(careButtonAriaLabel("Feed", AP_COST_LINE)).toBe("Feed — 1 AP")
  })

  const reasons: CareRejection[] = [
    "no-creature",
    "no-ap",
    "not-sick",
    "too-sick",
    "too-tired",
  ]
  for (const reason of reasons) {
    test(`${reason} keeps visible label first and exact rejection copy`, () => {
      const label = careButtonAriaLabel(
        "Treat",
        AP_COST_LINE,
        REJECTION_COPY[reason],
      )
      expect(label).toStartWith("Treat")
      expect(label).toContain(AP_COST_LINE)
      expect(label).toContain(REJECTION_COPY[reason])
    })
  }
})

describe("the train control", () => {
  test("invites a pick when nothing is assigned", () => {
    expect(trainButtonState(fresh, 3)).toEqual({
      disabled: false,
      reason: null,
      label: "No program assigned",
      cost: "1 AP",
      focus: false,
    })
  })

  test("names the assigned program in its own label", () => {
    expect(trainButtonState(assigned("sprint"), 3).label).toBe(
      "Training: Sprint Work",
    )
    expect(trainButtonState(assigned("ring"), 3).label).toBe(
      "Training: Ring Craft",
    )
  })

  test("drops the AP badge once a program is set: a re-point is free", () => {
    expect(trainButtonState(assigned("power"), 0)).toEqual({
      disabled: false,
      reason: null,
      label: "Training: Power Lifting",
      cost: null,
      focus: true,
    })
  })

  test("closes at 0 AP only when nothing is assigned and keeps the 1 AP pill", () => {
    expect(trainButtonState(fresh, 0)).toEqual({
      disabled: true,
      reason: REJECTION_COPY["no-ap"],
      label: "No program assigned",
      cost: "1 AP",
      focus: false,
    })
  })

  test("closes only when every program's primary is capped", () => {
    const capped = trained({
      hp: TRAINING_CAP,
      atk: TRAINING_CAP,
      def: TRAINING_CAP,
      spd: TRAINING_CAP,
    })
    expect(trainButtonState(capped, 3)).toEqual({
      disabled: true,
      reason: "Nothing left to train for now.",
      label: "No program assigned",
      cost: null,
      focus: false,
    })
  })

  test("a capped primary keeps the picker open while a trickle has room", () => {
    expect(trainButtonState(trained({ atk: TRAINING_CAP }), 3).disabled).toBe(
      false,
    )
  })

  test("the visible label reads the unassigned state, then the program", () => {
    expect(trainButtonLabel(null)).toBe("No program assigned")
    expect(trainButtonLabel(null)).toBe(TRAINING_UNASSIGNED)
    expect(trainButtonLabel("power")).toBe("Training: Power Lifting")
  })

  test("the accessible name contains the unassigned label and the action", () => {
    const name = trainButtonAriaLabel(trainButtonLabel(null))
    expect(name).toContain(TRAINING_UNASSIGNED)
    expect(name).toContain(TRAIN_CONTROL_ACTION)
  })

  test("the accessible name contains the assigned program, action, and blocked reason", () => {
    const label = trainButtonLabel("power")
    const name = trainButtonAriaLabel(label)
    // WCAG 2.5.3: the visible label is contained in the accessible name.
    expect(name).toContain("Training: Power Lifting")
    expect(name).toContain(label)
    expect(name).toContain(TRAIN_CONTROL_ACTION)
    const blocked = trainButtonAriaLabel(
      TRAINING_UNASSIGNED,
      REJECTION_COPY["no-ap"],
    )
    expect(blocked).toStartWith(TRAINING_UNASSIGNED)
    expect(blocked).toContain(REJECTION_COPY["no-ap"])
  })
})

/** Minimal DOM stub: the dock builder only creates elements and queries classes. */
class FakeElement {
  tagName: string
  children: FakeElement[] = []
  textContent: string | null = null
  innerHTML = ""
  attributes: Record<string, string> = {}
  dataset: Record<string, string> = {}
  disabled = false
  hidden = false
  title = ""
  type = ""
  tabIndex = 0
  style = { display: "", setProperty: () => {} }
  private classSet = new Set<string>()
  classList = {
    add: (...names: string[]) => {
      for (const name of names) this.classSet.add(name)
    },
    remove: (...names: string[]) => {
      for (const name of names) this.classSet.delete(name)
    },
    contains: (name: string) => this.classSet.has(name),
    toggle: (name: string, force?: boolean) => {
      const on = force ?? !this.classSet.has(name)
      if (on) this.classSet.add(name)
      else this.classSet.delete(name)
      return on
    },
  }

  constructor(tag = "div") {
    this.tagName = tag.toUpperCase()
  }

  get className(): string {
    return [...this.classSet].join(" ")
  }

  set className(value: string) {
    this.classSet = new Set(value.split(" ").filter(Boolean))
  }

  getAttribute(name: string): string | null {
    return this.attributes[name] ?? null
  }

  setAttribute(name: string, value: string): void {
    this.attributes[name] = value
  }

  removeAttribute(name: string): void {
    delete this.attributes[name]
  }

  append(...nodes: FakeElement[]): void {
    this.children.push(...nodes)
  }

  addEventListener(): void {}

  querySelector(selector: string): FakeElement | null {
    const wanted = selector.replace(/^\./, "")
    const walk = (node: FakeElement): FakeElement | null => {
      if (node.classSet.has(wanted)) return node
      for (const child of node.children) {
        const found = walk(child)
        if (found) return found
      }
      return null
    }
    for (const child of this.children) {
      const found = walk(child)
      if (found) return found
    }
    return null
  }
}

describe("the dock's AP badges and decluttered markup", () => {
  const realDocument = globalThis.document

  beforeAll(() => {
    globalThis.document = {
      createElement: (tag: string) => new FakeElement(tag),
    } as unknown as Document
  })

  afterAll(() => {
    globalThis.document = realDocument
  })

  test("care and train buttons show compact 1 AP pills without inline state lines", () => {
    const refs = buildCommandDock({
      onCare: () => {},
      onTrain: () => {},
      onClosePicker: () => {},
      onAdvanceDay: () => {},
      onGraduate: () => {},
    })
    for (const { button: btn } of refs.actionButtons) {
      expect(btn.querySelector(".kit-button-cost")?.textContent).toBe(
        AP_COST_LINE,
      )
      expect(btn.querySelector(".kit-button-state")).toBeNull()
    }
    expect(
      refs.trainButton.querySelector(".kit-button-cost")?.textContent,
    ).toBe(AP_COST_LINE)
    expect(refs.trainButton.querySelector(".kit-button-state")).toBeNull()
  })

  test("the dock leaves the accessible name to the update pass", () => {
    const refs = buildCommandDock({
      onCare: () => {},
      onTrain: () => {},
      onClosePicker: () => {},
      onAdvanceDay: () => {},
      onGraduate: () => {},
    })
    const train = refs.trainButton as unknown as FakeElement
    // No frozen name at build time: the update pass writes the label and the
    // name together, so the name cannot disagree with what the button says.
    expect(train.attributes["aria-label"]).toBeUndefined()
    expect(train.querySelector(".kit-button-name")?.textContent).toBe(
      TRAINING_UNASSIGNED,
    )
  })
})

describe("blocked care and train whisper guards (FR-5, AC-5)", () => {
  const realDocument = globalThis.document

  beforeAll(() => {
    globalThis.document = {
      createElement: (tag: string) => new FakeElement(tag),
    } as unknown as Document
  })

  afterAll(() => {
    globalThis.document = realDocument
  })

  test("blocked care buttons stay aria-disabled, keep reason + label, and whisper on tap", () => {
    const refs = buildCommandDock({
      onCare: () => {},
      onTrain: () => {},
      onClosePicker: () => {},
      onAdvanceDay: () => {},
      onGraduate: () => {},
    })
    const treat = refs.actionButtons.find((item) => item.action === "treat")
    if (!treat) throw new Error("test setup: missing treat button")
    const heard: string[] = []
    paintCareControl(treat, { ok: false, reason: "not-sick" })
    const btn = treat.button as unknown as FakeElement
    expect(btn.disabled).toBe(false)
    expect(btn.getAttribute("aria-disabled")).toBe("true")
    expect(btn.classList.contains("is-disabled")).toBe(true)
    expect(btn.dataset.reason).toBe(REJECTION_COPY["not-sick"])
    expect(btn.getAttribute("aria-label")).toStartWith("Treat")
    expect(btn.getAttribute("aria-label")).toContain(REJECTION_COPY["not-sick"])

    expect(guardBlockedTap(btn, (msg) => heard.push(msg))).toBe(true)
    expect(heard).toEqual([REJECTION_COPY["not-sick"]])

    paintCareControl(treat, { ok: true, state: createInitialState() })
    expect(btn.getAttribute("aria-disabled")).toBeNull()
    expect(btn.classList.contains("is-disabled")).toBe(false)
    expect(btn.dataset.reason).toBeUndefined()
    expect(guardBlockedTap(btn, (msg) => heard.push(msg))).toBe(false)
    expect(heard).toHaveLength(1)
  })

  test("blocked train button whispers exact reason and hides cost when free or capped", () => {
    const refs = buildCommandDock({
      onCare: () => {},
      onTrain: () => {},
      onClosePicker: () => {},
      onAdvanceDay: () => {},
      onGraduate: () => {},
    })
    const train = refs.trainButton as unknown as FakeElement
    const heard: string[] = []

    paintTrainControl(refs, trainButtonState(fresh, 0))
    expect(train.disabled).toBe(false)
    expect(train.getAttribute("aria-disabled")).toBe("true")
    expect(train.dataset.reason).toBe(REJECTION_COPY["no-ap"])
    expect(train.getAttribute("aria-label")).toContain(REJECTION_COPY["no-ap"])
    expect(refs.trainCost?.style.display).toBe("")
    expect(guardBlockedTap(train, (msg) => heard.push(msg))).toBe(true)
    expect(heard).toEqual([REJECTION_COPY["no-ap"]])

    // Free re-point hides the AP pill and clears the blocked guard.
    paintTrainControl(refs, trainButtonState(assigned("power"), 0))
    expect(train.getAttribute("aria-disabled")).toBeNull()
    expect(train.dataset.reason).toBeUndefined()
    expect(refs.trainCost?.style.display).toBe("none")
    expect(guardBlockedTap(train, (msg) => heard.push(msg))).toBe(false)

    // All primaries capped hides the pill and whispers why.
    const capped = trained({
      hp: TRAINING_CAP,
      atk: TRAINING_CAP,
      def: TRAINING_CAP,
      spd: TRAINING_CAP,
    })
    paintTrainControl(refs, trainButtonState(capped, 3))
    expect(train.getAttribute("aria-disabled")).toBe("true")
    expect(refs.trainCost?.style.display).toBe("none")
    expect(guardBlockedTap(train, (msg) => heard.push(msg))).toBe(true)
    expect(heard).toEqual([
      REJECTION_COPY["no-ap"],
      "Nothing left to train for now.",
    ])
  })

  test("aria-disabled without a reason still blocks dispatch silently", () => {
    const btn = new FakeElement("button")
    btn.setAttribute("aria-disabled", "true")
    const heard: string[] = []
    expect(guardBlockedTap(btn, (msg) => heard.push(msg))).toBe(true)
    expect(heard).toEqual([])
  })
})

describe("the rendered train control's accessible name", () => {
  const realDocument = globalThis.document

  beforeAll(() => {
    globalThis.document = {
      createElement: (tag: string) => new FakeElement(tag),
    } as unknown as Document
  })

  afterAll(() => {
    globalThis.document = realDocument
  })

  /** Build the dock, paint one state through the update pass's paint, read it. */
  function painted(creature: Creature): {
    name: string | undefined
    visible: string
  } {
    const refs = buildCommandDock({
      onCare: () => {},
      onTrain: () => {},
      onClosePicker: () => {},
      onAdvanceDay: () => {},
      onGraduate: () => {},
    })
    paintTrainControl(refs, trainButtonState(creature, 3))
    const button = refs.trainButton as unknown as FakeElement
    return {
      name: button.attributes["aria-label"],
      visible: button.querySelector(".kit-button-name")?.textContent ?? "",
    }
  }

  test("unassigned: the rendered name contains the visible label", () => {
    const { name, visible } = painted(fresh)
    expect(visible).toBe(TRAINING_UNASSIGNED)
    expect(name).toContain(visible)
    expect(name).toContain(TRAIN_CONTROL_ACTION)
  })

  test("assigned: the rendered name contains the visible label", () => {
    const { name, visible } = painted(assigned("power"))
    expect(visible).toBe("Power Lifting")
    expect(name).toContain(visible)
    expect(name).toContain("Training: Power Lifting")
    expect(name).toContain(TRAIN_CONTROL_ACTION)
  })
})
