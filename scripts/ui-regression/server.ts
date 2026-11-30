import { resolve } from "node:path"

const SERVER_FILE = resolve(import.meta.dir, "../smoke/serve.ts")
const DEFAULT_ROOT = resolve(import.meta.dir, "../../apps/client/dist")
const STARTUP_TIMEOUT_MS = 15_000

export interface BuildServer {
  readonly url: string
  stop(): Promise<void>
}

/** Read the child server's one-line banner and reject non-loopback targets. */
export function parseServerUrl(line: string): string {
  const match = /\bat (http:\/\/\S+)/.exec(line)
  if (!match?.[1]) throw new Error("could not read the static server URL")
  const url = new URL(match[1])
  if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
    throw new Error("the static server URL was not loopback")
  }
  return url.href
}

/**
 * Serve the production build in a child process.
 *
 * The UI runner drives Playwright through synchronous CLI calls. Hosting in the
 * same Bun process would block its event loop while those calls wait, leaving
 * the browser's GET request unanswered; the child keeps serving independently.
 */
export async function startBuildServer(
  root = DEFAULT_ROOT,
): Promise<BuildServer> {
  const child = Bun.spawn(
    [process.execPath, SERVER_FILE, "--root", root, "--port", "0"],
    { stdout: "pipe", stderr: "pipe" },
  )
  const reader = child.stdout.getReader()
  const decoder = new TextDecoder()
  let output = ""
  let stopped = false
  const timer = setTimeout(() => child.kill(), STARTUP_TIMEOUT_MS)
  try {
    while (!output.includes("\n")) {
      const chunk = await reader.read()
      if (chunk.done) {
        const detail = (await new Response(child.stderr).text()).trim()
        throw new Error(
          `the static server exited before reporting its URL${detail ? `: ${detail}` : ""}`,
        )
      }
      output += decoder.decode(chunk.value, { stream: true })
    }
    const url = parseServerUrl(output)
    return {
      url,
      async stop() {
        if (stopped) return
        stopped = true
        child.kill()
        await child.exited
      },
    }
  } catch (error) {
    child.kill()
    await child.exited
    throw error
  } finally {
    clearTimeout(timer)
    reader.releaseLock()
  }
}
