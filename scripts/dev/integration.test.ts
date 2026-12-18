import { describe, expect, test } from "bun:test"
import { existsSync, mkdtempSync, rmSync } from "node:fs"
import { createServer } from "node:net"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { runDev } from "./launch"
import { createRuntime, type SignalName } from "./runtime"

function freePort(): Promise<number> {
  return new Promise((resolvePort, reject) => {
    const server = createServer()
    server.once("error", reject)
    server.listen(0, "127.0.0.1", () => {
      const address = server.address()
      const port = typeof address === "object" && address ? address.port : 0
      server.close(() => resolvePort(port))
    })
  })
}

function canBind(port: number): Promise<boolean> {
  return new Promise((resolveBind) => {
    const server = createServer()
    server.once("error", () => resolveBind(false))
    server.listen(port, "127.0.0.1", () => {
      server.close(() => resolveBind(true))
    })
  })
}

async function waitForHealth(port: number): Promise<void> {
  let lastError: unknown
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/health`, {
        signal: AbortSignal.timeout(500),
      })
      if (response.ok) return
      lastError = new Error(`health returned ${response.status}`)
    } catch (error) {
      lastError = error
    }
    await Bun.sleep(50)
  }
  throw new Error(`server never became healthy: ${String(lastError)}`)
}

describe("dev:server process lifecycle", () => {
  test("serves on the configured port, then signal shutdown closes the port and removes the scratch DB", async () => {
    const dir = mkdtempSync(join(tmpdir(), "apex-dev-integration-"))
    const dbPath = join(dir, "apex-dev.sqlite")
    const port = await freePort()
    const handlers = new Map<SignalName, () => void>()
    const errors: string[] = []
    const runtime = createRuntime({
      signals: {
        on(signal, handler) {
          handlers.set(signal, handler)
          return () => {
            handlers.delete(signal)
          }
        },
      },
      log: () => {},
      error: (message) => errors.push(message),
    })

    try {
      const running = runDev("server", {
        env: { PORT: String(port), APEX_DEV_DB_PATH: dbPath },
        runtime,
      })
      try {
        await waitForHealth(port)
        expect(existsSync(dbPath)).toBe(true)
      } finally {
        handlers.get("SIGINT")?.()
      }
      const code = await running
      expect(code).toBe(130)
      expect(errors).toEqual([])
      expect(existsSync(dbPath)).toBe(false)
      expect(handlers.size).toBe(0)
      expect(await canBind(port)).toBe(true)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }, 20_000)
})
