/**
 * Reusable seam around the scoped `@playwright/cli` binary.
 *
 * The deploy smoke check and the UI-regression runs drive the same CLI, so the
 * resolution and error-reporting rules live here once. Callers can inject the
 * spawn function to test those rules without starting a real browser.
 */

/**
 * One CLI call may outlive a slow cold boot on a CI runner, and a batched
 * action (several real in-game days, a whole cup, or the six-order accordion
 * matrix) legitimately takes minutes on a two-core runner — `(no output)` in
 * the CI log is this budget expiring, not a product failure. Locally the same
 * work finishes inside 120 s; on CI the accordion batch alone has taken 340 s.
 */
export const CLI_TIMEOUT_MS = 600_000
const VERSION_TIMEOUT_MS = 30_000

/** Raised for a missing binary or a failed CLI command. */
export class CliError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "CliError"
  }
}

export interface ProcResult {
  readonly exitCode: number | null
  readonly stdout: string
  readonly stderr: string
}

/** Minimal spawn contract so tests can supply a deterministic reply queue. */
export type Spawn = (
  binary: string,
  args: readonly string[],
  timeoutMs: number,
) => ProcResult

export const defaultSpawn: Spawn = (binary, args, timeoutMs) => {
  const proc = Bun.spawnSync([binary, ...args], {
    stdout: "pipe",
    stderr: "pipe",
    timeout: timeoutMs,
  })
  return {
    exitCode: proc.exitCode,
    stdout: proc.stdout.toString(),
    stderr: proc.stderr.toString(),
  }
}

/** The CLI prints JSON wrapped in unrelated log lines; read the first object. */
export function parseJson(text: string): unknown {
  const start = text.indexOf("{")
  const end = text.lastIndexOf("}")
  if (start === -1 || end <= start) return null
  try {
    return JSON.parse(text.slice(start, end + 1))
  } catch {
    return null
  }
}

/** `{"result": "..."}` → the string; anything else → the text as printed. */
export function resultText(text: string): string {
  const parsed = parseJson(text)
  if (parsed && typeof parsed === "object" && "result" in parsed) {
    const result = (parsed as { result: unknown }).result
    return typeof result === "string" ? result : JSON.stringify(result)
  }
  return text
}

/** Return the first CLI name on PATH, trying the Windows shim second. */
export function resolveCli(
  spawn: Spawn = defaultSpawn,
  names: readonly string[] = ["playwright-cli", "playwright-cli.cmd"],
): string {
  for (const name of names) {
    if (spawn(name, ["--version"], VERSION_TIMEOUT_MS).exitCode === 0) {
      return name
    }
  }
  throw new CliError("playwright-cli is not on PATH")
}

/**
 * Run one CLI command with a session argument already attached by the caller.
 * A failed command still prints a JSON envelope; `result.error` is the only
 * readable detail, so falling back to raw output must skip its leading `{`.
 */
export function cli(
  binary: string,
  args: readonly string[],
  spawn: Spawn = defaultSpawn,
): string {
  const proc = spawn(binary, args, CLI_TIMEOUT_MS)
  if (proc.exitCode === 0) return proc.stdout

  let detail = ""
  const envelope = parseJson(proc.stdout) as {
    result?: { error?: unknown; isError?: boolean }
    error?: unknown
    isError?: boolean
  } | null
  const rawReported = envelope?.result?.error ?? envelope?.error
  const reported =
    rawReported &&
    typeof rawReported === "object" &&
    "error" in rawReported &&
    typeof (rawReported as { error?: unknown }).error === "string"
      ? (rawReported as { error: string }).error
      : rawReported
  if (typeof reported === "string" && reported.trim()) {
    const lines = reported
      .replaceAll("\\n", "\n")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line && line !== "{" && line !== "}")
    detail = lines.slice(0, 4).join(" ").slice(0, 600)
  }
  if (!detail) {
    if (proc.exitCode === null) {
      // Bun.spawnSync kills the child at CLI_TIMEOUT_MS, leaving no stdout and
      // a null code. Say so, or the next CI log repeats the opaque "(no output)".
      detail = `timed out after ${CLI_TIMEOUT_MS} ms`
    } else {
      const raw = proc.stderr.trim() || proc.stdout.trim() || "(no output)"
      detail = raw.split("\n")[0] ?? "(no output)"
    }
  }
  throw new CliError(`playwright-cli ${args[1] ?? args[0]} failed: ${detail}`)
}
