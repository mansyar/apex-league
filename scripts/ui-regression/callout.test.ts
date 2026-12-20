/// <reference lib="dom" />
import { describe, expect, test } from "bun:test"
import {
  CALLOUT_MAX_DISMISSALS,
  CALLOUT_SETTLE_TIMEOUT_MS,
  dismissCallout,
} from "./actions"
import type { LocatorLike, PageLike } from "./browser"

interface CalloutWorld {
  calloutPresent: boolean
  calloutVisible: boolean
  buttonPresent: boolean
  text: string
  clicks: number
  waits: Array<number | undefined>
  onDismiss: () => void
}

function makeWorld(overrides: Partial<CalloutWorld> = {}): CalloutWorld {
  return {
    calloutPresent: true,
    calloutVisible: true,
    buttonPresent: true,
    text: "first hint",
    clicks: 0,
    waits: [],
    onDismiss: () => {},
    ...overrides,
  }
}

function fakeNode(world: CalloutWorld) {
  if (!world.calloutPresent) return null
  return {
    style: { display: world.calloutVisible ? "" : "none" },
    getClientRects: () =>
      world.calloutVisible ? [{ width: 10, height: 4 }] : [],
    querySelector: (selector: string) =>
      selector === ".hud-callout-text" ? { textContent: world.text } : null,
  }
}

const globals = globalThis as unknown as { document?: unknown }

async function predicateMatches(
  world: CalloutWorld,
  fn: (arg: unknown) => unknown,
  arg: unknown,
): Promise<boolean> {
  const previous = globals.document
  globals.document = {
    querySelector: (selector: string) =>
      selector === ".hud-callout" ? fakeNode(world) : null,
  }
  try {
    return Boolean(await fn(arg))
  } finally {
    globals.document = previous
  }
}

function fakeLocator(world: CalloutWorld, selector: string): LocatorLike {
  if (selector === ".hud-callout button") {
    const locator: Partial<LocatorLike> = {
      count: async () => (world.calloutPresent && world.buttonPresent ? 1 : 0),
      first: () => fakeLocator(world, selector),
      isVisible: async () =>
        world.calloutPresent && world.buttonPresent && world.calloutVisible,
      click: async () => {
        world.clicks += 1
        world.onDismiss()
      },
    }
    return locator as unknown as LocatorLike
  }
  if (selector === ".hud-callout .hud-callout-text") {
    const locator: Partial<LocatorLike> = {
      count: async () => (world.calloutPresent ? 1 : 0),
      first: () => fakeLocator(world, selector),
      textContent: async () => world.text,
    }
    return locator as unknown as LocatorLike
  }
  throw new Error(`unexpected selector: ${selector}`)
}

function fakePage(world: CalloutWorld): PageLike {
  return {
    locator: (selector: string) => fakeLocator(world, selector),
    waitForFunction: async (
      fn: (arg: unknown) => unknown,
      arg?: unknown,
      options?: { readonly timeout?: number },
    ) => {
      world.waits.push(options?.timeout)
      if (await predicateMatches(world, fn, arg)) return true
      throw new Error("waitForFunction timed out")
    },
  } as unknown as PageLike
}

describe("dismissCallout", () => {
  test("returns fast for hidden, button-less and absent callouts", async () => {
    const hidden = makeWorld({ calloutVisible: false })
    await dismissCallout(fakePage(hidden))
    expect(hidden.clicks).toBe(0)
    expect(hidden.waits).toEqual([])

    const noButton = makeWorld({ buttonPresent: false })
    await dismissCallout(fakePage(noButton))
    expect(noButton.clicks).toBe(0)
    expect(noButton.waits).toEqual([])

    const absent = makeWorld({ calloutPresent: false })
    await dismissCallout(fakePage(absent))
    expect(absent.clicks).toBe(0)
    expect(absent.waits).toEqual([])
  })

  test("dismisses a repainted next hint and resolves once the callout hides", async () => {
    const world = makeWorld({ text: "day-1 hint" })
    world.onDismiss = () => {
      if (world.text === "day-1 hint") {
        world.text = "day-5 hint"
      } else {
        world.calloutVisible = false
      }
    }
    await dismissCallout(fakePage(world))
    expect(world.clicks).toBe(2)
    expect(world.calloutVisible).toBe(false)
    expect(world.waits).toEqual([
      CALLOUT_SETTLE_TIMEOUT_MS,
      CALLOUT_SETTLE_TIMEOUT_MS,
    ])
  })

  test("stops after a bounded number of endlessly repainted hints", async () => {
    const world = makeWorld({ text: "hint 0" })
    world.onDismiss = () => {
      world.text = `hint ${world.clicks}`
    }
    await expect(dismissCallout(fakePage(world))).resolves.toBeUndefined()
    expect(world.clicks).toBe(CALLOUT_MAX_DISMISSALS)
    expect(world.waits).toHaveLength(CALLOUT_MAX_DISMISSALS)
    expect(
      world.waits.every((timeout) => timeout === CALLOUT_SETTLE_TIMEOUT_MS),
    ).toBe(true)
    expect(world.calloutVisible).toBe(true)
  })

  test("swallows a stuck callout timeout and exhausts the retry budget", async () => {
    const world = makeWorld({ text: "stuck hint" })
    world.onDismiss = () => {}
    await expect(dismissCallout(fakePage(world))).resolves.toBeUndefined()
    expect(world.clicks).toBe(CALLOUT_MAX_DISMISSALS)
    expect(world.waits).toHaveLength(CALLOUT_MAX_DISMISSALS)
    expect(world.calloutVisible).toBe(true)
  })
})
