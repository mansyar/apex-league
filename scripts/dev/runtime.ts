import { rmSync } from "node:fs"

export type SignalName = "SIGINT" | "SIGTERM"
export type DevEnv = Readonly<Record<string, string | undefined>>

export interface SpawnRequest {
  readonly name: string
  readonly cmd: readonly string[]
  readonly cwd: string
  readonly env: DevEnv
}

export interface ManagedProcess {
  readonly name: string
  readonly pid: number
  readonly exited: Promise<number>
  kill(): void
  forceKill(): void
}

export interface SignalSubscription {
  on(signal: SignalName, handler: () => void): () => void
}

export interface DevRuntime {
  readonly platform: NodeJS.Platform
  readonly signals: SignalSubscription
  spawn(request: SpawnRequest): ManagedProcess
  removeDatabase(path: string): void
  log(message: string): void
  error(message: string): void
}

export interface RuntimeOverrides {
  readonly platform?: NodeJS.Platform
  readonly signals?: SignalSubscription
  readonly spawn?: (request: SpawnRequest) => ManagedProcess
  readonly removeDatabase?: (path: string) => void
  readonly log?: (message: string) => void
  readonly error?: (message: string) => void
}

function taskkill(pid: number): void {
  try {
    Bun.spawnSync({
      cmd: ["taskkill", "/PID", String(pid), "/T", "/F"],
      stdout: "ignore",
      stderr: "ignore",
    })
  } catch {
    // The direct child kill below is the fallback if taskkill is unavailable.
  }
}

function spawnReal(request: SpawnRequest): ManagedProcess {
  const detached = process.platform !== "win32"
  const proc = Bun.spawn({
    cmd: [...request.cmd],
    cwd: request.cwd,
    env: request.env,
    stdin: "inherit",
    stdout: "inherit",
    stderr: "inherit",
    detached,
  })

  const signalTree = (signal: "SIGTERM" | "SIGKILL"): void => {
    if (process.platform === "win32") {
      taskkill(proc.pid)
      try {
        proc.kill()
      } catch {
        // Already gone.
      }
      return
    }
    try {
      process.kill(-proc.pid, signal)
    } catch {
      try {
        proc.kill(signal)
      } catch {
        // Already gone.
      }
    }
  }

  return {
    name: request.name,
    pid: proc.pid,
    exited: proc.exited,
    kill: () => signalTree("SIGTERM"),
    forceKill: () => signalTree("SIGKILL"),
  }
}

function removeScratchDatabase(path: string): void {
  for (const suffix of ["", "-wal", "-shm", "-journal"]) {
    rmSync(`${path}${suffix}`, { force: true })
  }
}

export function createRuntime(overrides: RuntimeOverrides = {}): DevRuntime {
  return {
    platform: overrides.platform ?? process.platform,
    signals: overrides.signals ?? {
      on(signal, handler) {
        process.on(signal, handler)
        return () => {
          process.off(signal, handler)
        }
      },
    },
    spawn: overrides.spawn ?? spawnReal,
    removeDatabase: overrides.removeDatabase ?? removeScratchDatabase,
    log: overrides.log ?? ((message) => console.log(message)),
    error: overrides.error ?? ((message) => console.error(message)),
  }
}
