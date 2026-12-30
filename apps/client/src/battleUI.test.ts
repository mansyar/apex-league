import { describe, expect, test } from "bun:test"
import type { BattleResult, MoveDef } from "@apex/sim"
import {
  castFighter,
  createPausePresenter,
  moveStatLine,
  pauseButtonView,
  reasonLine,
  toggleKitChoice,
  winningSideKey,
} from "./battleUI"

/** A minimal BattleResult with only the fields the helpers read. */
function result(
  finalHp: Record<string, number>,
  reason: BattleResult["reason"] = "ko",
): BattleResult {
  return { winner: null, reason, finalHp, events: [] }
}

describe("reasonLine", () => {
  test("the clock line covers a time-out", () => {
    expect(reasonLine(result({}, "time"))).toBe(
      "The clock ran out on this one.",
    )
  })

  test("the double-down line covers a double knockout", () => {
    expect(reasonLine(result({}, "double_ko"))).toBe(
      "A double down — both went out together.",
    )
  })

  test("a plain knockout gets the knockout line", () => {
    expect(reasonLine(result({}, "ko"))).toBe("A knockout finish.")
  })
})

describe("winningSideKey", () => {
  test("returns the side with the most remaining hp", () => {
    expect(winningSideKey(result({ alpha: 3, beta: 12 }))).toBe("beta")
  })

  test("both sides down still resolves to the first side (original scan)", () => {
    expect(winningSideKey(result({ alpha: 0, beta: 0 }))).toBe("alpha")
  })

  test("an exact tie resolves to the first side (existing iteration order)", () => {
    expect(winningSideKey(result({ alpha: 5, beta: 5 }))).toBe("alpha")
  })

  test("a single-side record resolves to that side", () => {
    expect(winningSideKey(result({ solo: 1 }))).toBe("solo")
  })

  test("an empty record resolves to null", () => {
    expect(winningSideKey(result({}))).toBeNull()
  })
})

describe("toggleKitChoice", () => {
  test("adds an unchosen move below the cap", () => {
    expect(toggleKitChoice(["a", "b"], "c", 2, 4)).toEqual(["a", "b", "c"])
  })

  test("refuses to add at the cap", () => {
    expect(toggleKitChoice(["a", "b", "c", "d"], "e", 2, 4)).toBeNull()
  })

  test("removes a chosen move above the floor", () => {
    expect(toggleKitChoice(["a", "b", "c"], "b", 2, 4)).toEqual(["a", "c"])
  })

  test("refuses to drop below the floor", () => {
    expect(toggleKitChoice(["a", "b"], "a", 2, 4)).toBeNull()
  })

  test("exact floor removal is refused (min-2 rule)", () => {
    expect(toggleKitChoice(["a"], "a", 2, 4)).toBeNull()
  })
})

describe("moveStatLine", () => {
  const spark: MoveDef = {
    id: "spark",
    displayName: "Spark",
    element: "fire",
    power: 24,
    accuracy: 85,
    cooldown: 1,
    melee: false,
  }

  test("an unlocked move reads power, accuracy, recovery", () => {
    expect(moveStatLine(spark)).toBe(
      "Power 24 · Accuracy 85% · Recovery 726 ms",
    )
  })

  test("the basic strike's stats read the same way", () => {
    const strike: MoveDef = {
      id: "basic",
      displayName: "Strike",
      power: 4,
      accuracy: 100,
      cooldown: 0,
      melee: true,
    }
    expect(moveStatLine(strike)).toBe(
      "Power 4 · Accuracy 100% · Recovery 606 ms",
    )
  })

  test("a move with no frame row shows no recovery number", () => {
    const legacy: MoveDef = {
      id: "flame_lash",
      displayName: "Flame Lash",
      element: "fire",
      power: 24,
      accuracy: 85,
      cooldown: 1,
      melee: false,
    }
    expect(moveStatLine(legacy)).toBe("Power 24 · Accuracy 85%")
  })

  test("a locked move leads with the unlock day", () => {
    expect(moveStatLine(spark, 3)).toBe(
      "Unlocks in 3 days · Power 24 · Accuracy 85% · Recovery 726 ms",
    )
  })

  test("a one-day lock reads in the singular", () => {
    expect(moveStatLine(spark, 1)).toBe(
      "Unlocks in 1 day · Power 24 · Accuracy 85% · Recovery 726 ms",
    )
  })

  test("a lock that evolution also opens says so", () => {
    expect(moveStatLine(spark, 3, true)).toBe(
      "Unlocks in 3 days or on evolution · Power 24 · Accuracy 85% · Recovery 726 ms",
    )
  })
})

/** The three fields of the pause pill's state, named once for the tests. */
const running = { paused: false, finished: false, instant: false }

describe("pauseButtonView (FR-2, FR-3, FR-8)", () => {
  test("a running bout reads Pause and is not pressed", () => {
    expect(pauseButtonView(running)).toEqual({
      label: "Pause",
      pressed: false,
      disabled: false,
      hidden: false,
    })
  })

  test("a held bout reads Resume and is pressed", () => {
    expect(pauseButtonView({ ...running, paused: true })).toEqual({
      label: "Resume",
      pressed: true,
      disabled: false,
      hidden: false,
    })
  })

  test("the verdict disables the pill instead of pretending it can hold", () => {
    const view = pauseButtonView({ ...running, finished: true })
    expect(view.disabled).toBe(true)
    expect(view.hidden).toBe(false)
    expect(view.pressed).toBe(false)
    expect(view.label).toBe("Pause")
  })

  test("an instant dump hides the pill rather than lying about state", () => {
    expect(pauseButtonView({ ...running, instant: true }).hidden).toBe(true)
  })
})

interface FakeButtonShape {
  textContent: string
  disabled: boolean
  hidden: boolean
  attributes: Record<string, string>
  listeners: (() => void)[]
  setAttribute(name: string, value: string): void
  addEventListener(kind: string, listener: () => void): void
  click(): void
}

/** A button-shaped double: only the surface the presenter touches. */
function fakeButton(): HTMLButtonElement & FakeButtonShape {
  const listeners: (() => void)[] = []
  return {
    textContent: "",
    disabled: false,
    hidden: false,
    attributes: {},
    listeners,
    setAttribute(name, value) {
      this.attributes[name] = value
    },
    addEventListener(_kind: string, listener: () => void) {
      listeners.push(listener)
    },
    click() {
      for (const listener of listeners) listener()
    },
  } as HTMLButtonElement & FakeButtonShape
}

interface PauseSession {
  setPaused(paused: boolean): void
}

function fakeSession(): PauseSession & { holds: boolean[] } {
  const holds: boolean[] = []
  return {
    holds,
    setPaused(paused) {
      holds.push(paused)
    },
  }
}

describe("createPausePresenter (FR-1, FR-2, FR-4, FR-8)", () => {
  test("one click holds the shared session, the next resumes it", () => {
    const button = fakeButton()
    const session = fakeSession()
    const pause = createPausePresenter({ button, session })
    expect(button.textContent).toBe("Pause")
    expect(button.attributes["aria-pressed"]).toBe("false")

    button.click()
    expect(session.holds).toEqual([true])
    expect(button.textContent).toBe("Resume")
    expect(button.attributes["aria-pressed"]).toBe("true")

    button.click()
    expect(session.holds).toEqual([true, false])
    expect(button.textContent).toBe("Pause")
    expect(button.attributes["aria-pressed"]).toBe("false")
  })

  test("the verdict resumes a held session and disables the pill", () => {
    const button = fakeButton()
    const session = fakeSession()
    const pause = createPausePresenter({ button, session })
    button.click()
    pause.finish()
    expect(session.holds).toEqual([true, false])
    expect(pause.paused()).toBe(false)
    expect(button.disabled).toBe(true)
    expect(button.textContent).toBe("Pause")
  })

  test("an instant dump never holds the shared session (FR-8)", () => {
    const button = fakeButton()
    const session = fakeSession()
    const pause = createPausePresenter({ button, session })
    pause.start(true)
    expect(button.hidden).toBe(true)
    button.click()
    expect(session.holds).toEqual([])
    expect(button.textContent).toBe("Pause")
  })

  test("a replay starts the bout running and pausable again (FR-4)", () => {
    const button = fakeButton()
    const session = fakeSession()
    const pause = createPausePresenter({ button, session })
    pause.start()
    button.click()
    pause.finish()
    expect(button.disabled).toBe(true)
    pause.start()
    expect(button.disabled).toBe(false)
    expect(button.hidden).toBe(false)
    expect(button.textContent).toBe("Pause")
    expect(pause.paused()).toBe(false)
    button.click()
    expect(session.holds.at(-1)).toBe(true)
  })

  test("resume-before-stop leaves the shared session unheld (FR-4)", () => {
    const button = fakeButton()
    const session = fakeSession()
    const pause = createPausePresenter({ button, session })
    button.click()
    pause.resume()
    expect(pause.paused()).toBe(false)
    expect(session.holds).toEqual([true, false])
    pause.resume()
    expect(session.holds).toEqual([true, false])
  })

  test("the runtime tab-hide pause moves the same one flag", () => {
    const button = fakeButton()
    const session = fakeSession()
    const pause = createPausePresenter({ button, session })
    pause.set(true)
    expect(pause.paused()).toBe(true)
    expect(button.textContent).toBe("Resume")
    pause.set(false)
    expect(button.textContent).toBe("Pause")
  })

  test("setInstant hides the pill without clearing a finished verdict (F1)", () => {
    const button = fakeButton()
    const session = fakeSession()
    const pause = createPausePresenter({ button, session })
    pause.start()
    pause.finish()
    pause.setInstant(true)
    expect(button.hidden).toBe(true)
    expect(button.disabled).toBe(true)
    expect(session.holds).toEqual([])
    // A fresh run drops the instant mode again.
    pause.start()
    expect(button.hidden).toBe(false)
    expect(button.disabled).toBe(false)
  })
})

describe("castFighter", () => {
  test("forwards optional branch when supplied and omits it when absent", () => {
    const withBranch = castFighter({
      speciesId: "electric_hound",
      name: "Bolt",
      seed: 7,
      key: "t-1",
      stage: "champion",
      branch: "storm_courser",
      context: "the live arena",
    })
    expect(withBranch.branch).toBe("storm_courser")

    const withNull = castFighter({
      speciesId: "wind_falcon",
      name: "Gale",
      seed: 8,
      branch: null,
      context: "the live arena",
    })
    expect(withNull.branch).toBeNull()

    const withoutBranch = castFighter({
      speciesId: "wind_falcon",
      name: "Gale",
      seed: 9,
      context: "the live arena",
    })
    expect(withoutBranch.element).toBe("wind")
    expect("branch" in withoutBranch).toBe(false)
  })
})
