import { describe, expect, test } from "bun:test"
import { createShutdownController, type ShutdownDeps } from "./lifecycle"

interface Recorder {
  readonly calls: string[]
  readonly logs: string[]
  readonly exits: number[]
  deps(overrides?: Partial<ShutdownDeps>): ShutdownDeps
}

function recorder(): Recorder {
  const calls: string[] = []
  const logs: string[] = []
  const exits: number[] = []
  const deps: ShutdownDeps = {
    stopServer: () => {
      calls.push("stop")
    },
    closeDatabase: () => {
      calls.push("close")
    },
    log: (message) => {
      calls.push("log")
      logs.push(message)
    },
    exit: (code) => {
      calls.push("exit")
      exits.push(code)
    },
  }
  return {
    calls,
    logs,
    exits,
    deps: (overrides = {}) => ({ ...deps, ...overrides }),
  }
}

describe("createShutdownController", () => {
  test("first shutdown stops the server, closes the database, logs, and exits 0", async () => {
    const r = recorder()
    const controller = createShutdownController(r.deps())

    await controller.shutdown()

    expect(r.calls).toEqual(["stop", "close", "log", "exit"])
    expect(r.logs).toHaveLength(1)
    expect(r.logs[0]).toContain("shutdown")
    expect(r.exits).toEqual([0])
  })

  test("repeat and concurrent shutdown calls run cleanup and exit once", async () => {
    const r = recorder()
    let releaseStop = () => {}
    const stopping = new Promise<void>((resolve) => {
      releaseStop = resolve
    })
    const controller = createShutdownController(
      r.deps({
        stopServer: async () => {
          r.calls.push("stop")
          await stopping
        },
      }),
    )

    const first = controller.shutdown()
    const second = controller.shutdown()
    expect(second).toBe(first)
    releaseStop()
    await Promise.all([first, second])
    await controller.shutdown()

    expect(r.calls).toEqual(["stop", "close", "log", "exit"])
    expect(r.exits).toEqual([0])
  })

  test("stopServer failure still closes the database, logs, and exits 1", async () => {
    const r = recorder()
    const controller = createShutdownController(
      r.deps({
        stopServer: async () => {
          r.calls.push("stop")
          throw new Error("socket teardown failed")
        },
      }),
    )

    await controller.shutdown()

    expect(r.calls).toEqual(["stop", "close", "log", "exit"])
    expect(r.logs).toHaveLength(1)
    expect(r.logs[0]).toContain("socket teardown failed")
    expect(r.exits).toEqual([1])
  })

  test("closeDatabase failure logs the error and exits 1", async () => {
    const r = recorder()
    const controller = createShutdownController(
      r.deps({
        closeDatabase: () => {
          r.calls.push("close")
          throw new Error("database is locked")
        },
      }),
    )

    await controller.shutdown()

    expect(r.calls).toEqual(["stop", "close", "log", "exit"])
    expect(r.logs).toHaveLength(1)
    expect(r.logs[0]).toContain("database is locked")
    expect(r.exits).toEqual([1])
  })
})
