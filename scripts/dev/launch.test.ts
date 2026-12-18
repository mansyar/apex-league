import { describe, expect, test } from "bun:test"
import { join, resolve } from "node:path"
import { runDev } from "./launch"
import type {
  DevRuntime,
  ManagedProcess,
  SignalName,
  SpawnRequest,
} from "./runtime"

const TEMP = join(resolve("."), ".tmp-dev-test")

class FakeChild implements ManagedProcess {
  readonly exitPromise: Promise<number>
  private resolveExit: (code: number) => void = () => {}
  killed = false
  forceKilled = false

  constructor(
    readonly name: string,
    readonly pid: number,
  ) {
    this.exitPromise = new Promise((resolve) => {
      this.resolveExit = resolve
    })
  }

  get exited(): Promise<number> {
    return this.exitPromise
  }

  kill(): void {
    this.killed = true
    this.resolveExit(143)
  }

  forceKill(): void {
    this.forceKilled = true
    this.resolveExit(137)
  }

  finish(code: number): void {
    this.resolveExit(code)
  }
}

class FakeRuntime implements DevRuntime {
  readonly spawned: SpawnRequest[] = []
  readonly spawnedChildren: FakeChild[] = []
  readonly logs: string[] = []
  readonly errors: string[] = []
  readonly removed: string[] = []
  readonly handlers = new Map<SignalName, () => void>()
  readonly platform = "linux"
  throwFor: string | undefined

  spawn(request: SpawnRequest): ManagedProcess {
    this.spawned.push(request)
    if (this.throwFor === request.name) {
      throw new Error(`spawn ${request.name} ENOENT`)
    }
    const child = new FakeChild(request.name, 1000 + this.spawned.length)
    this.spawnedChildren.push(child)
    return child
  }

  readonly signals = {
    on: (signal: SignalName, handler: () => void): (() => void) => {
      this.handlers.set(signal, handler)
      return () => {
        this.handlers.delete(signal)
      }
    },
  }

  removeDatabase(path: string): void {
    this.removed.push(path)
  }

  log(message: string): void {
    this.logs.push(message)
  }

  error(message: string): void {
    this.errors.push(message)
  }

  emit(signal: SignalName): void {
    this.handlers.get(signal)?.()
  }
}

async function settle(): Promise<void> {
  for (let tick = 0; tick < 5; tick++) await Promise.resolve()
}

describe("dev launch orchestration", () => {
  test("server mode spawns only the API with scratch DB, port, and CORS defaults", async () => {
    const runtime = new FakeRuntime()
    const running = runDev("server", { env: {}, runtime, tempDir: TEMP })
    await settle()

    expect(runtime.spawned).toHaveLength(1)
    const request = runtime.spawned[0]
    expect(request?.name).toBe("server")
    expect(request?.env.PORT).toBe("3457")
    expect(request?.env.DATABASE_PATH).toBe(join(TEMP, "apex-dev.sqlite"))
    expect(request?.env.ALLOWED_ORIGIN).toBe("http://localhost:5173")
    expect(runtime.spawned.some((entry) => entry.name === "client")).toBe(false)

    runtime.emit("SIGINT")
    expect(await running).toBe(130)
  })

  test("full mode launches the API and client with the API origin wired", async () => {
    const runtime = new FakeRuntime()
    const running = runDev("full", {
      env: { PORT: "4555", APEX_DEV_CLIENT_PORT: "6555" },
      runtime,
      tempDir: TEMP,
    })
    await settle()

    expect(runtime.spawned.map((entry) => entry.name)).toEqual([
      "server",
      "client",
    ])
    const client = runtime.spawned[1]
    expect(client?.env.VITE_API_ORIGIN).toBe("http://localhost:4555")
    expect(client?.cmd).toContain("--port")
    expect(client?.cmd).toContain("6555")
    expect(client?.cmd).toContain("--strictPort")

    runtime.emit("SIGTERM")
    expect(await running).toBe(143)
  })

  test("missing process fails clearly and does not leave the other process running", async () => {
    const runtime = new FakeRuntime()
    runtime.throwFor = "client"
    const code = await runDev("full", { env: {}, runtime, tempDir: TEMP })

    expect(code).toBe(1)
    expect(runtime.errors.join("\n")).toMatch(/failed to start client.*ENOENT/)
    expect(runtime.spawnedChildren[0]?.killed).toBe(true)
    expect(runtime.removed).toEqual([join(TEMP, "apex-dev.sqlite")])
    expect(runtime.handlers.size).toBe(0)
  })

  test("a process exiting on its own tears down the rest and cleans up", async () => {
    const runtime = new FakeRuntime()
    const running = runDev("full", { env: {}, runtime, tempDir: TEMP })
    await settle()

    runtime.spawnedChildren[0]?.finish(2)
    expect(await running).toBe(2)
    expect(runtime.spawnedChildren[1]?.killed).toBe(true)
    expect(runtime.errors.join("\n")).toMatch(
      /server exited unexpectedly with code 2/,
    )
    expect(runtime.removed).toEqual([join(TEMP, "apex-dev.sqlite")])
    expect(runtime.handlers.size).toBe(0)
  })

  test("SIGINT kills children, waits for exit, removes the scratch DB, and unsubscribes", async () => {
    const runtime = new FakeRuntime()
    const running = runDev("full", { env: {}, runtime, tempDir: TEMP })
    await settle()

    runtime.emit("SIGINT")
    expect(await running).toBe(130)
    for (const child of runtime.spawnedChildren) expect(child.killed).toBe(true)
    expect(runtime.removed).toEqual([join(TEMP, "apex-dev.sqlite")])
    expect(runtime.handlers.size).toBe(0)
  })

  test("SIGTERM cleans up the same way and forces a stuck child after timeout", async () => {
    const runtime = new FakeRuntime()
    const stuck = runtime.spawnedChildren
    const running = runDev("server", { env: {}, runtime, tempDir: TEMP })
    await settle()
    const child = stuck[0]
    if (!child) throw new Error("server child was not spawned")
    child.kill = () => {
      child.killed = true
    }
    const originalForceKill = child.forceKill.bind(child)
    child.forceKill = () => {
      child.forceKilled = true
      originalForceKill()
    }

    runtime.emit("SIGTERM")
    expect(await running).toBe(143)
    expect(child.forceKilled).toBe(true)
    expect(runtime.removed).toEqual([join(TEMP, "apex-dev.sqlite")])
    expect(runtime.handlers.size).toBe(0)
  }, 10_000)
})
