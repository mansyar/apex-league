/**
 * Injectable 20 Hz room ticker tests (FR-5, AC-5). Uses fake timers with zero
 * real sleeps or background intervals.
 */

import { describe, expect, test } from "bun:test"
import {
  createRoomTicker,
  LIVE_TICK_INTERVAL_MS,
  type TickerTimers,
} from "./ticker"

interface FakeTimers extends TickerTimers<number> {
  readonly active: ReadonlyArray<{ id: number; ms: number }>
  tick(id?: number): void
  cleared: number[]
}

function fakeTimers(): FakeTimers {
  let nextId = 1
  const entries = new Map<number, { callback: () => void; ms: number }>()
  const cleared: number[] = []
  return {
    cleared,
    get active() {
      return [...entries.entries()].map(([id, entry]) => ({
        id,
        ms: entry.ms,
      }))
    },
    setInterval(callback, ms) {
      const id = nextId++
      entries.set(id, { callback, ms })
      return id
    },
    clearInterval(id) {
      cleared.push(id)
      entries.delete(id)
    },
    tick(id) {
      if (id !== undefined) {
        entries.get(id)?.callback()
        return
      }
      for (const entry of [...entries.values()]) entry.callback()
    },
  }
}

describe("createRoomTicker", () => {
  test("starts one 20 Hz interval per room and invokes onTick repeatedly", () => {
    const timers = fakeTimers()
    const ticker = createRoomTicker({ timers })
    let ticks = 0

    ticker.start("APEX19", () => {
      ticks++
    })

    expect(LIVE_TICK_INTERVAL_MS).toBe(50)
    expect(timers.active).toEqual([{ id: 1, ms: 50 }])
    expect(ticker.activeCount).toBe(1)

    timers.tick()
    timers.tick()
    expect(ticks).toBe(2)
  })

  test("re-starting an existing room clears the prior timer before installing the replacement", () => {
    const timers = fakeTimers()
    const ticker = createRoomTicker({ timers, intervalMs: 25 })
    let first = 0
    let second = 0

    ticker.start("APEX19", () => {
      first++
    })
    ticker.start("APEX19", () => {
      second++
    })

    expect(timers.cleared).toEqual([1])
    expect(timers.active).toEqual([{ id: 2, ms: 25 }])
    expect(ticker.activeCount).toBe(1)

    timers.tick()
    expect(first).toBe(0)
    expect(second).toBe(1)
  })

  test("stop clears only the named room and is idempotent", () => {
    const timers = fakeTimers()
    const ticker = createRoomTicker({ timers })
    let a = 0
    let b = 0

    ticker.start("ROOMA1", () => {
      a++
    })
    ticker.start("ROOMB2", () => {
      b++
    })
    ticker.stop("ROOMA1")
    ticker.stop("ROOMA1")
    ticker.stop("MISSING")

    expect(timers.cleared).toEqual([1])
    expect(ticker.activeCount).toBe(1)
    timers.tick()
    expect(a).toBe(0)
    expect(b).toBe(1)
  })

  test("stopAll clears every active room timer and leaves none running", () => {
    const timers = fakeTimers()
    const ticker = createRoomTicker({ timers })
    let hits = 0

    ticker.start("ROOMA1", () => {
      hits++
    })
    ticker.start("ROOMB2", () => {
      hits++
    })
    ticker.stopAll()
    ticker.stopAll()

    expect(timers.cleared).toEqual([1, 2])
    expect(timers.active).toEqual([])
    expect(ticker.activeCount).toBe(0)
    timers.tick()
    expect(hits).toBe(0)
  })
})
