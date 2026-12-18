/**
 * Graceful shutdown (FR-6, AC-6). The container runtime sends SIGTERM and
 * expects the process to release the port, close live sockets and close SQLite
 * before it exits; a second signal while that is in flight must not run the
 * cleanup twice. The seams are injected so ordering, failures and repeated
 * signals are unit tests rather than real signals.
 */

export interface ShutdownDeps {
  readonly stopServer: () => void | Promise<void>
  readonly closeDatabase: () => void
  readonly log: (message: string) => void
  readonly exit: (code: number) => void
}

export interface ShutdownController {
  shutdown(): Promise<void>
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/**
 * Runs each cleanup step even when an earlier one fails, so a broken stop
 * still closes the database. Any failure turns the exit code non-zero; the
 * log names every step that failed rather than only the first.
 */
async function runShutdown(deps: ShutdownDeps): Promise<void> {
  const failures: string[] = []

  try {
    await deps.stopServer()
  } catch (error) {
    failures.push(`stop server failed: ${describeError(error)}`)
  }

  try {
    deps.closeDatabase()
  } catch (error) {
    failures.push(`close database failed: ${describeError(error)}`)
  }

  if (failures.length > 0) {
    deps.log(`graceful shutdown failed: ${failures.join("; ")}`)
    deps.exit(1)
    return
  }

  deps.log("graceful shutdown complete")
  deps.exit(0)
}

/**
 * One controller per process. The first `shutdown()` starts the run; every
 * later or concurrent call gets the same promise, so cleanup and `exit` each
 * happen exactly once.
 */
export function createShutdownController(
  deps: ShutdownDeps,
): ShutdownController {
  let pending: Promise<void> | undefined
  return {
    shutdown() {
      pending ??= runShutdown(deps)
      return pending
    },
  }
}
