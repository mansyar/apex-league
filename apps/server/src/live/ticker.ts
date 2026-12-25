/**
 * Injectable 20 Hz room ticker (FR-5, AC-5).
 *
 * Drives active live-match loops without coupling `createMatchLoop` or
 * `createLiveServer` to real timers. Tests inject fake `setInterval` /
 * `clearInterval` handles; production uses Bun's globals via `liveRoutes`.
 */

/** Default live-match server tick interval: 50 ms (20 Hz). */
export const LIVE_TICK_INTERVAL_MS = 50

export interface TickerTimers<Handle = unknown> {
  setInterval(callback: () => void, ms: number): Handle
  clearInterval(handle: Handle): void
}

export interface RoomTickerOptions<Handle = unknown> {
  readonly intervalMs?: number
  readonly timers?: TickerTimers<Handle>
}

export interface RoomTicker {
  /** Start (or replace) the tick interval for one room code. */
  start(code: string, onTick: () => void): void
  /** Stop the tick interval for one room code; idempotent when absent. */
  stop(code: string): void
  /** Stop every active room tick interval; safe to call repeatedly. */
  stopAll(): void
  readonly activeCount: number
}

const DEFAULT_TIMERS: TickerTimers<ReturnType<typeof setInterval>> = {
  setInterval: (callback, ms) => globalThis.setInterval(callback, ms),
  clearInterval: (handle) => globalThis.clearInterval(handle),
}

/** Build an isolated ticker registry owning at most one interval per room. */
export function createRoomTicker<Handle = ReturnType<typeof setInterval>>(
  options: RoomTickerOptions<Handle> = {},
): RoomTicker {
  const intervalMs = options.intervalMs ?? LIVE_TICK_INTERVAL_MS
  // Default timers are only used when no custom `timers` handle type is supplied.
  const timers =
    options.timers ?? (DEFAULT_TIMERS as unknown as TickerTimers<Handle>)
  const active = new Map<string, Handle>()

  function stop(code: string): void {
    const handle = active.get(code)
    if (handle === undefined) return
    active.delete(code)
    timers.clearInterval(handle)
  }

  return {
    start(code: string, onTick: () => void): void {
      stop(code)
      active.set(code, timers.setInterval(onTick, intervalMs))
    },

    stop,

    stopAll(): void {
      const handles = [...active.values()]
      active.clear()
      for (const handle of handles) timers.clearInterval(handle)
    },

    get activeCount(): number {
      return active.size
    },
  }
}
