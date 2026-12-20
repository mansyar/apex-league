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
  TRAIN_CONTROL_ACTION,
  TRAINING_UNASSIGNED,
  trainButtonAriaLabel,
  trainButtonLabel,
} from "./copy-care"
import { buildCommandDock, careButtonLine, trainButtonState } from "./dock"
import { paintTrainControl } from "./update"

const fresh = createCreature("fire_drake", 42)

function trained(overrides: Partial<Creature["trained"]>): Creature {
  return { ...fresh, trained: { ...fresh.trained, ...overrides } }
}

function assigned(program: TrainingProgram | null): Creature {
  return { ...fresh, trainingProgram: program }
}

describe("care buttons' inline state", () => {
  test("a ready action shows its state and AP cost without a reason", () => {
    expect(careButtonLine({ ok: true, state: createInitialState() })).toBe(
      "Ready · 1 AP",
    )
  })

  const reasons: CareRejection[] = [
    "no-creature",
    "no-ap",
    "not-sick",
    "too-sick",
    "too-tired",
  ]
  for (const reason of reasons) {
    test(`${reason} shows cost and reason in the button's own text`, () => {
      expect(careButtonLine({ ok: false, reason })).toBe(
        `Unavailable · 1 AP · ${REJECTION_COPY[reason]}`,
      )
    })
  }

  test("pins the no-AP wording used by every gated care button", () => {
    expect(careButtonLine({ ok: false, reason: "no-ap" })).toBe(
      "Unavailable · 1 AP · No AP left today.",
    )
  })
})

describe("the train control", () => {
  test("invites a pick when nothing is assigned", () => {
    expect(trainButtonState(fresh, 3)).toEqual({
      disabled: false,
      reason: null,
      label: "No program assigned",
      cost: "1 AP",
      focus: false,
      line: "Ready · 1 AP",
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
      line: "Ready · Free re-point",
    })
  })

  test("closes at 0 AP only when nothing is assigned", () => {
    expect(trainButtonState(fresh, 0)).toEqual({
      disabled: true,
      reason: REJECTION_COPY["no-ap"],
      label: "No program assigned",
      cost: null,
      focus: false,
      line: "Unavailable · 1 AP · No AP left today.",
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
      line: "Unavailable · 1 AP · Nothing left to train for now.",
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

  test("the accessible name contains the assigned program and the action", () => {
    const label = trainButtonLabel("power")
    const name = trainButtonAriaLabel(label)
    // WCAG 2.5.3: the visible label is contained in the accessible name.
    expect(name).toContain("Training: Power Lifting")
    expect(name).toContain(label)
    expect(name).toContain(TRAIN_CONTROL_ACTION)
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

  setAttribute(name: string, value: string): void {
    this.attributes[name] = value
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

/** The cost segment of a dock state line: `Ready · 1 AP` → `1 AP`. */
function costOf(line: string): string {
  const cost = line.split(" · ")[1]
  if (!cost) throw new Error("state line has no cost segment")
  return cost
}

describe("the dock's AP badges", () => {
  const realDocument = globalThis.document

  beforeAll(() => {
    globalThis.document = {
      createElement: (tag: string) => new FakeElement(tag),
    } as unknown as Document
  })

  afterAll(() => {
    globalThis.document = realDocument
  })

  test("care and train badges match the cost of the inline state line", () => {
    const refs = buildCommandDock({
      onCare: () => {},
      onTrain: () => {},
      onClosePicker: () => {},
      onAdvanceDay: () => {},
      onGraduate: () => {},
    })
    const cost = costOf(
      careButtonLine({ ok: true, state: createInitialState() }),
    )
    for (const { button: btn } of refs.actionButtons) {
      expect(btn.querySelector(".kit-button-cost")?.textContent).toBe(cost)
    }
    expect(
      refs.trainButton.querySelector(".kit-button-cost")?.textContent,
    ).toBe(cost)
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
