import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import type { Cup } from "../cup"
import type { SceneHandle } from "../scene"
import type { Spar } from "../spar"
import type { Staging } from "../staging"
import { createRuntime } from "./runtime"

interface FakeElement {
  className: string
  type: string
  textContent: string
  setAttribute(name: string, value: string): void
  addEventListener(type: string, fn: () => void): void
  append(...children: FakeElement[]): void
  remove(): void
  focus(): void
  querySelector(selector: string): FakeElement | null
}

const makeFakeElement = (): FakeElement => {
  const children: FakeElement[] = []
  const el: FakeElement = {
    className: "",
    type: "",
    textContent: "",
    setAttribute: () => {},
    addEventListener: () => {},
    append: (...nodes) => {
      children.push(...nodes)
    },
    remove: () => {},
    focus: () => {},
    querySelector: (selector) => {
      const cls = selector.startsWith(".") ? selector.slice(1) : selector
      for (const child of children) {
        if (child.className.split(/\s+/).includes(cls)) return child
        const nested = child.querySelector(selector)
        if (nested) return nested
      }
      return null
    },
  }
  return el
}

const makePauseRecorder = (): {
  calls: boolean[]
  target: { setPaused(paused: boolean): void }
} => {
  const calls: boolean[] = []
  return {
    calls,
    target: {
      setPaused: (paused: boolean) => {
        calls.push(paused)
      },
    },
  }
}

describe("createRuntime music-bed pause forwarding", () => {
  const realDocument = globalThis.document
  let hidden = false
  let visibilityListeners: Array<() => void> = []

  beforeEach(() => {
    hidden = false
    visibilityListeners = []
    ;(globalThis as Record<string, unknown>).document = {
      get hidden(): boolean {
        return hidden
      },
      addEventListener: (type: string, fn: () => void) => {
        if (type === "visibilitychange") visibilityListeners.push(fn)
      },
      createElement: () => makeFakeElement(),
    }
  })

  afterEach(() => {
    ;(globalThis as Record<string, unknown>).document = realDocument
  })

  const emitVisibility = (nextHidden: boolean): void => {
    hidden = nextHidden
    for (const fn of visibilityListeners) fn()
  }

  const makeDeps = () => {
    const app = makeFakeElement() as unknown as HTMLElement
    const scene = makePauseRecorder()
    const staging = makePauseRecorder()
    const spar = makePauseRecorder()
    const cup = makePauseRecorder()
    const beds = makePauseRecorder()
    return {
      app,
      scene,
      staging,
      spar,
      cup,
      beds,
      runtimeDeps: {
        app,
        scene: scene.target as unknown as SceneHandle,
        staging: staging.target as unknown as Staging,
        spar: spar.target as unknown as Spar,
        cup: cup.target as unknown as Cup,
      },
    }
  }

  test("forwards visibility hide and restore transitions to beds alongside render targets", () => {
    const d = makeDeps()
    const runtime = createRuntime({
      ...d.runtimeDeps,
      beds: d.beds.target,
    })

    expect(d.beds.calls).toEqual([])

    runtime.apply({ kind: "visibility", status: "hidden" })
    // Repeated hidden event is idempotent — no duplicate pause call.
    runtime.apply({ kind: "visibility", status: "hidden" })
    expect(d.scene.calls).toEqual([true])
    expect(d.staging.calls).toEqual([true])
    expect(d.spar.calls).toEqual([true])
    expect(d.cup.calls).toEqual([true])
    expect(d.beds.calls).toEqual([true])

    runtime.apply({ kind: "visibility", status: "visible" })
    expect(d.scene.calls).toEqual([true, false])
    expect(d.staging.calls).toEqual([true, false])
    expect(d.spar.calls).toEqual([true, false])
    expect(d.cup.calls).toEqual([true, false])
    expect(d.beds.calls).toEqual([true, false])
  })

  test("pauses beds immediately on hidden boot and resumes when tab becomes visible", () => {
    hidden = true
    const d = makeDeps()
    createRuntime({
      ...d.runtimeDeps,
      beds: d.beds.target,
    })

    expect(d.scene.calls).toEqual([true])
    expect(d.beds.calls).toEqual([true])

    emitVisibility(false)
    expect(d.scene.calls).toEqual([true, false])
    expect(d.beds.calls).toEqual([true, false])
  })

  test("pauses beds on graphics loss and holds resume until tab is visible", () => {
    const d = makeDeps()
    const runtime = createRuntime({
      ...d.runtimeDeps,
      beds: d.beds.target,
    })

    runtime.apply({ kind: "graphics", status: "lost" })
    expect(d.beds.calls).toEqual([true])

    runtime.apply({ kind: "visibility", status: "hidden" })
    runtime.apply({ kind: "graphics", status: "restored" })
    expect(d.beds.calls).toEqual([true])

    runtime.apply({ kind: "visibility", status: "visible" })
    expect(d.beds.calls).toEqual([true, false])
  })

  test("remains safe when optional beds target is omitted", () => {
    const d = makeDeps()
    const runtime = createRuntime(d.runtimeDeps)

    expect(() => {
      runtime.apply({ kind: "visibility", status: "hidden" })
      runtime.apply({ kind: "visibility", status: "visible" })
    }).not.toThrow()
    expect(d.scene.calls).toEqual([true, false])
  })
})
