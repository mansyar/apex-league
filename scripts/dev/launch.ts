import {
  clientEnv,
  type DevConfig,
  type DevEnv,
  type DevMode,
  resolveDevConfig,
  serverEnv,
} from "./config"
import {
  createRuntime,
  type DevRuntime,
  type ManagedProcess,
  type SignalName,
} from "./runtime"

const SHUTDOWN_TIMEOUT_MS = 2000

export interface RunDevOptions {
  readonly env?: DevEnv
  readonly runtime?: DevRuntime
  readonly tempDir?: string
  readonly config?: DevConfig
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

async function waitForExits(
  children: readonly ManagedProcess[],
  timeoutMs: number,
): Promise<boolean> {
  if (children.length === 0) return true
  let timer: ReturnType<typeof setTimeout> | undefined
  const all = Promise.all(
    children.map((child) => child.exited.catch(() => 1)),
  ).then(() => true)
  const timeout = new Promise<boolean>((resolveTimeout) => {
    timer = setTimeout(() => resolveTimeout(false), timeoutMs)
  })
  const done = await Promise.race([all, timeout])
  if (timer !== undefined) clearTimeout(timer)
  return done
}

export async function runDev(
  mode: DevMode,
  options: RunDevOptions = {},
): Promise<number> {
  const env = options.env ?? process.env
  const runtime = options.runtime ?? createRuntime()
  let config: DevConfig
  try {
    config =
      options.config ??
      resolveDevConfig({ mode, env, tempDir: options.tempDir })
  } catch (error) {
    runtime.error(`dev: ${errorMessage(error)}`)
    return 1
  }

  const children: ManagedProcess[] = []
  const unsubs: (() => void)[] = []
  const stopState: { stopping: boolean; signal: SignalName | null } = {
    stopping: false,
    signal: null,
  }
  let notifyStop: (() => void) | undefined
  const stopRequested = new Promise<void>((resolveStop) => {
    notifyStop = resolveStop
  })

  const requestStop = (signal: SignalName): void => {
    if (stopState.stopping) return
    stopState.stopping = true
    stopState.signal = signal
    notifyStop?.()
  }
  unsubs.push(
    runtime.signals.on("SIGINT", () => requestStop("SIGINT")),
    runtime.signals.on("SIGTERM", () => requestStop("SIGTERM")),
  )

  let cleaned = false
  const cleanup = async (): Promise<void> => {
    if (cleaned) return
    cleaned = true
    for (const child of children) {
      try {
        child.kill()
      } catch (error) {
        runtime.error(
          `dev: failed to stop ${child.name}: ${errorMessage(error)}`,
        )
      }
    }
    const exited = await waitForExits(children, SHUTDOWN_TIMEOUT_MS)
    if (!exited) {
      for (const child of children) {
        try {
          child.forceKill()
        } catch (error) {
          runtime.error(
            `dev: failed to force-stop ${child.name}: ${errorMessage(error)}`,
          )
        }
      }
      await waitForExits(children, SHUTDOWN_TIMEOUT_MS)
    }
    for (const unsubscribe of unsubs) {
      try {
        unsubscribe()
      } catch {
        // Signal handler cleanup is best-effort.
      }
    }
    try {
      runtime.removeDatabase(config.databasePath)
    } catch (error) {
      runtime.error(
        `dev: failed to remove scratch database ${config.databasePath}: ${errorMessage(error)}`,
      )
    }
  }

  const start = (
    name: string,
    request: {
      name: string
      cmd: readonly string[]
      cwd: string
      env: DevEnv
    },
  ): boolean => {
    try {
      const child = runtime.spawn(request)
      children.push(child)
      return true
    } catch (error) {
      runtime.error(`dev: failed to start ${name}: ${errorMessage(error)}`)
      return false
    }
  }

  runtime.log(
    `dev: starting server on :${config.apiPort} (database ${config.databasePath}, allowed origin ${config.allowedOrigin})`,
  )
  const serverStarted = start("server", {
    name: "server",
    cmd: [process.execPath, config.serverEntry],
    cwd: config.repoRoot,
    env: serverEnv(config, env),
  })
  if (!serverStarted) {
    await cleanup()
    return 1
  }

  if (mode === "full") {
    runtime.log(
      `dev: starting client on http://localhost:${config.clientPort} (API ${config.apiOrigin})`,
    )
    const clientStarted = start("client", {
      name: "client",
      cmd: [
        process.execPath,
        "run",
        "dev",
        "--",
        "--port",
        String(config.clientPort),
        "--strictPort",
      ],
      cwd: config.clientDir,
      env: clientEnv(config, env),
    })
    if (!clientStarted) {
      await cleanup()
      return 1
    }
  }

  const stopEvent = stopRequested.then(() => null)
  const exitEvents = children.map((child) =>
    child.exited.then((code) => ({ child, code })),
  )
  const outcome = await Promise.race([stopEvent, ...exitEvents])

  if (stopState.stopping || outcome === null) {
    const signal: SignalName = stopState.signal ?? "SIGTERM"
    await cleanup()
    return signal === "SIGINT" ? 130 : 143
  }

  const { child, code } = outcome
  runtime.error(`dev: ${child.name} exited unexpectedly with code ${code}`)
  await cleanup()
  return code === 0 ? 1 : code
}

export async function main(argv: readonly string[]): Promise<number> {
  const mode = argv[0]
  if (mode !== "server" && mode !== "full") {
    console.error("usage: bun scripts/dev/launch.ts <server|full>")
    return 1
  }
  return runDev(mode)
}

if (import.meta.main) {
  process.exit(await main(Bun.argv.slice(2)))
}
