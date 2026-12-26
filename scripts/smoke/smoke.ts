/**
 * Live smoke check for the deployed build.
 *
 * Loads a URL in a fresh browser context, waits for the ranch to boot, drafts
 * the first starter, and asserts the ranch actually rendered. Then it reports
 * every console message and every network request from the whole run, and
 * fails on a console error, a console warning, or a request that did not
 * succeed.
 *
 * A 200 on `index.html` is not evidence the game works: the bundle, the CSS,
 * the audio and the fonts all have to resolve too, and the only place that
 * shows up is the browser's own request log.
 *
 *   bun scripts/smoke/smoke.ts --url https://apex-league.pages.dev
 *   SMOKE_URL=http://127.0.0.1:4173 bun scripts/smoke/smoke.ts
 *   bun scripts/smoke/smoke.ts        # https://<wrangler project>.pages.dev
 *
 * Exit 0: clean. Exit 1: a violation or the check could not run.
 */

import { mkdirSync, readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import {
  CliError,
  cli as callCli,
  resolveCli as findCli,
  resultText,
} from "../browser/cli"

// Smoke's public surface keeps the helper it has always exported.
export { resultText }

/** Boot fetches and parses the bundle; be generous on a cold CI runner. */
const BOOT_TIMEOUT_MS = 60_000
const DRAFT_TIMEOUT_MS = 30_000
const POLL_INTERVAL_MS = 250

/** Asset kinds AC-3 names. A 404 on any of them fails the run. */
export const ASSET_EXTENSIONS = [
  ".js",
  ".mjs",
  ".css",
  ".glb",
  ".ogg",
  ".mp3",
  ".woff",
  ".woff2",
  ".ttf",
  ".wasm",
]

/** The smallest canvas the ranch scene can plausibly draw into. */
const MIN_CANVAS = { width: 300, height: 200 }

/**
 * Browser noise that says nothing about this build.
 *
 * The smoke check runs headless on a CI runner with no GPU, so Chromium's
 * software GL backend logs driver-level performance chatter through the page
 * console — "GPU stall due to ReadPixels", "Automatic fallback to software
 * WebGL". These are not errors, they do not come from the app, and they change
 * with the runner image rather than with our code: the same build on a machine
 * with a real GPU emits none of them, which is why this check passed locally
 * and failed in CI on its first real run.
 *
 * A warning still fails the run by default, because that is what catches a
 * genuine deprecation or a dropped preload. Only messages matching this list
 * are forgiven, and every entry has to name *the browser*, never the app — a
 * warning we would want to see must not be able to match here.
 */
const ENVIRONMENT_NOISE = [
  /GL Driver Message/,
  /Automatic fallback to software WebGL/,
  /GroupMarkerNotSet/,
]

/** True when a console line came from the browser/runner, not from the build. */
export function isEnvironmentNoise(line: string): boolean {
  return ENVIRONMENT_NOISE.some((pattern) => pattern.test(line))
}

export interface Probe {
  bootPlate: boolean
  starterOverlay: boolean
  canvas: { width: number; height: number } | null
  hudStack: boolean
  hudNodes: number
  title: string
}

export interface ConsoleReport {
  total: number
  errors: number
  warnings: number
  /** Warnings that are not environment noise — these are the ones that fail. */
  appWarnings: number
  /** Warnings forgiven as browser/runner noise. Reported, never fatal. */
  noiseWarnings: number
  lines: string[]
}

export interface RequestLine {
  url: string
  status: string
  /**
   * Playwright failure text (`net::ERR_ABORTED`, …) for `status: "failed"`
   * lines from the in-process harness. Absent on CLI-parsed lines and on
   * HTTP-status lines, which never carry a transport error.
   */
  error?: string
}

export interface RunResult {
  probe: Probe
  console: ConsoleReport
  requests: RequestLine[]
}

export class SmokeError extends Error {}

function fail(message: string): never {
  throw new SmokeError(message)
}

function log(message: string): void {
  console.log(`smoke: ${message}`)
}

/**
 * The probe lives in `probe.js`, next to this file, and is passed to the CLI
 * with `run-code --filename`. It cannot be an inline argument: on Windows the
 * CLI is a `.cmd` shim and Bun refuses to pass page-sized code containing
 * cmd.exe metacharacters through one.
 */
const PROBE_FILE = resolve(import.meta.dir, "probe.js")

/** `Total messages: 3 (Errors: 1, Warnings: 1)` plus the `[ERROR]` lines. */
export function parseConsoleReport(text: string): ConsoleReport {
  const body = resultText(text)
  const header =
    /Total messages: (\d+) \(Errors: (\d+), Warnings: (\d+)\)/.exec(body)
  if (!header) fail(`could not read the console report:\n${body}`)
  const total = Number(header[1])
  const errors = Number(header[2])
  const warnings = Number(header[3])
  const lines = body
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("["))
  // The header count stays the source of truth and only noise we actually read
  // is subtracted from it. If the CLI ever truncated its line list we would
  // under-forgive and fail loudly, rather than waving through a warning that
  // was never inspected. Errors are never filtered: a driver message that
  // arrives as an error is worth seeing.
  const noiseWarnings = lines.filter(
    (line) => line.startsWith("[WARNING]") && isEnvironmentNoise(line),
  ).length
  return {
    total,
    errors,
    warnings,
    appWarnings: Math.max(0, warnings - noiseWarnings),
    noiseWarnings,
    lines,
  }
}

/** `1. [GET] https://host/x.js => [200] ` → `{ url, status }`. */
export function parseRequests(text: string): RequestLine[] {
  const body = resultText(text)
  const lines: RequestLine[] = []
  for (const raw of body.split("\n")) {
    const match = /^\d+\.\s+\[(\w+)\]\s+(\S+)\s+=>\s+\[([^\]]*)\]/.exec(
      raw.trim(),
    )
    if (match) lines.push({ url: match[2] ?? "", status: match[3] ?? "" })
  }
  return lines
}

export function isAssetRequest(url: string): boolean {
  const path = new URL(url).pathname.toLowerCase()
  return ASSET_EXTENSIONS.some((ext) => path.endsWith(ext))
}

export function statusOk(status: string): boolean {
  return /^[23]\d\d$/.test(status)
}

/** Every rule this run has to satisfy. Empty means the build is sound. */
export function violations(result: RunResult): string[] {
  const found: string[] = []
  const { probe } = result

  if (probe.bootPlate) found.push("the boot plate never went away")
  if (probe.starterOverlay) {
    found.push("the starter picker was still open after drafting")
  }
  const canvas = probe.canvas
  if (
    !canvas ||
    canvas.width < MIN_CANVAS.width ||
    canvas.height < MIN_CANVAS.height
  ) {
    found.push(`the ranch canvas did not render (${JSON.stringify(canvas)})`)
  }
  if (!probe.hudStack || probe.hudNodes === 0) {
    found.push(
      "no Espresso ranch HUD rendered (.compass-ribbon + .hud-rail with visible nodes in .hud-identity, .hud-day-meter, .hud-rail, .compass-wrap)",
    )
  }
  found.push(...transportViolations(result))
  return found
}

/**
 * The console and request half of `violations`. These rules still describe a
 * cell that died while another screen owned the app (a running cup hides the
 * ranch HUD on purpose), so they are kept when the ranch rules are dropped.
 */
/** True when the browser cancelled the request itself (`net::ERR_ABORTED`). */
export function isBrowserAborted(line: RequestLine): boolean {
  return line.error === "net::ERR_ABORTED"
}

export function transportViolations(result: RunResult): string[] {
  const found: string[] = []
  const { console: report, requests } = result
  if (report.errors > 0) found.push(`${report.errors} console error(s)`)
  if (report.appWarnings > 0) {
    found.push(`${report.appWarnings} console warning(s)`)
  }
  // An empty request log is never a pass: every load asks for the document at
  // least, so nothing matches only when the CLI printed a shape `parseRequests`
  // cannot read. Reporting it as a violation mirrors `parseConsoleReport`, which
  // fails loud when its header is missing, and keeps the request-log half of
  // AC-3 from degrading into a green run that verified nothing.
  if (requests.length === 0) {
    found.push("no network requests were observed (the request log was empty)")
  }
  for (const line of requests) {
    if (statusOk(line.status)) continue
    // A request the browser itself cancelled (navigation, context teardown)
    // is not a failed asset: the server may have answered it fine before the
    // page moved on, and under parallel cells these aborts are noise. Every
    // other transport failure still fails the cell, error named.
    if (isBrowserAborted(line)) continue
    const kind = isAssetRequest(line.url) ? "asset request" : "request"
    const detail = line.error ? `${line.status} (${line.error})` : line.status
    found.push(`${kind} failed: ${detail} ${line.url}`)
  }
  return found
}

/** The Pages project name is the one place the deploy target is written. */
export function projectName(config: string): string {
  const name = /"name"\s*:\s*"([^"]+)"/.exec(config)?.[1]
  if (!name) fail("could not read the Pages project name from wrangler.jsonc")
  return name
}

/** `--url` wins, then `SMOKE_URL`, then the Pages project from wrangler. */
export function targetUrl(
  argv: string[],
  env: Record<string, string | undefined>,
  config: string,
): string {
  const at = argv.indexOf("--url")
  const fromFlag = at === -1 ? undefined : argv[at + 1]
  // A bare `--url` would otherwise fall through to `SMOKE_URL` or the Pages
  // default — in CI, production — while the operator believes they aimed the
  // run somewhere else entirely.
  if (at !== -1 && fromFlag === undefined) fail("--url needs a value")
  const url =
    fromFlag ?? env.SMOKE_URL ?? `https://${projectName(config)}.pages.dev`
  if (!/^https?:\/\//.test(url)) fail(`not an http(s) URL: ${url}`)
  return url.replace(/\/$/, "")
}

/**
 * The CLI seam is shared with the UI-regression harness. Translate its error
 * back into SmokeError so the deploy smoke's public failure type is unchanged.
 */
function cli(binary: string, args: readonly string[]): string {
  try {
    return callCli(binary, args)
  } catch (error) {
    if (error instanceof CliError) fail(error.message)
    throw error
  }
}

function resolveCli(): string {
  try {
    return findCli()
  } catch (error) {
    if (error instanceof CliError) fail(error.message)
    throw error
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((done) => setTimeout(done, ms))
}

async function waitFor(
  label: string,
  timeoutMs: number,
  attempt: () => Promise<boolean>,
): Promise<void> {
  const deadline = Date.now() + timeoutMs
  for (;;) {
    if (await attempt()) return
    if (Date.now() > deadline) {
      fail(`${label} did not happen within ${timeoutMs / 1000}s`)
    }
    await sleep(POLL_INTERVAL_MS)
  }
}

export async function runSmoke(
  binary: string,
  url: string,
  session: string,
): Promise<RunResult> {
  const call = (...args: string[]) => cli(binary, [`-s=${session}`, ...args])
  const probe = (): Probe => {
    const out = call("run-code", `--filename=${PROBE_FILE}`, "--json")
    // The page returns a JSON string; the CLI wraps it in its own envelope.
    const text = resultText(out)
    try {
      return JSON.parse(text) as Probe
    } catch {
      fail(`could not read the page probe:\n${out}`)
    }
  }
  const gather = (): RunResult => ({
    probe: probe(),
    console: parseConsoleReport(call("console", "--json")),
    requests: parseRequests(call("requests", "--static", "--json")),
  })

  log(`opening ${url}`)
  call("open", url, "--json")
  // Fresh session, fresh profile: the picker only appears when no save exists,
  // so inheriting a prior localStorage would silently skip the draft step.
  const stored = resultText(call("localstorage-list", "--json"))
  if (!/No localStorage items found/.test(stored)) {
    fail(`the browser context was not empty:\n${stored}`)
  }

  try {
    await waitFor("the ranch to boot", BOOT_TIMEOUT_MS, async () => {
      const state = probe()
      return !state.bootPlate && state.canvas !== null
    })

    // The picker is appended after the scene and the HUD, so it can trail the
    // boot plate by a frame or two on a cold machine.
    await waitFor("the starter picker to open", BOOT_TIMEOUT_MS, async () => {
      return probe().starterOverlay
    })
    // The picker focuses its first card on open, so Enter drafts it without
    // depending on which species happens to be listed first.
    call("press", "Enter")

    await waitFor(
      "the drafted starter to reach the ranch",
      DRAFT_TIMEOUT_MS,
      async () => {
        const state = probe()
        return !state.starterOverlay && state.hudStack && state.canvas !== null
      },
    )
  } catch (error) {
    // A run that stops early still owes the reason. A build that 404s its
    // bundle looks exactly like a slow boot until the request log is read, and
    // that log is the whole point of the check.
    const message = error instanceof Error ? error.message : String(error)
    // Reading that log re-runs the probe and the CLI calls the failure may have
    // been caused by, so it can fail too — and a broken build is exactly when
    // it does. The original reason is the diagnosis and must survive.
    let found: string[] = []
    try {
      found = violations(gather())
    } catch (caught) {
      log(
        `could not read the run's evidence: ${
          caught instanceof Error ? caught.message : String(caught)
        }`,
      )
    }
    fail(found.length > 0 ? `${message} — ${found.join("; ")}` : message)
  }

  return gather()
}

function screenshot(binary: string, session: string, path: string): void {
  mkdirSync(dirname(path), { recursive: true })
  cli(binary, [`-s=${session}`, "screenshot", `--filename=${path}`])
  log(`screenshot ${path}`)
}

export async function main(argv: string[]): Promise<number> {
  const shotAt = argv.indexOf("--screenshot")
  const shotPath = shotAt === -1 ? undefined : argv[shotAt + 1]
  const session = `smoke-${Date.now().toString(36)}`

  // The config, the target and the browser CLI are resolved inside the try: a
  // missing `wrangler.jsonc` or an absent `playwright-cli` is a failed check,
  // and it owes the same `RESULT fail` + JSON envelope as anything else rather
  // than an uncaught stack trace in the middle of the deploy log.
  let binary: string | null = null
  let url = ""
  let result: RunResult | null = null
  let error: string | null = null
  try {
    const config = readFileSync(
      resolve(import.meta.dir, "../../wrangler.jsonc"),
      "utf8",
    )
    url = targetUrl(argv, process.env, config)
    binary = resolveCli()
    result = await runSmoke(binary, url, session)
    if (shotPath) screenshot(binary, session, shotPath)
  } catch (caught) {
    error = caught instanceof Error ? caught.message : String(caught)
  } finally {
    // Nothing to close when the CLI never resolved.
    if (binary !== null) {
      Bun.spawnSync([binary, `-s=${session}`, "close"], {
        stdout: "ignore",
        stderr: "ignore",
        timeout: 30_000,
      })
    }
  }

  if (!result) {
    // `url` is empty only when the run never got far enough to know its target.
    if (url) log(`target ${url}`)
    log("RESULT fail (the check could not complete)")
    log(error ?? "unknown error")
    console.log(
      JSON.stringify({ smoke: "fail", target: url || null, reason: error }),
    )
    return 1
  }

  const found = violations(result)
  const assets = result.requests.filter((line) => isAssetRequest(line.url))
  const failed = result.requests.filter((line) => !statusOk(line.status))
  const kinds = new Map<string, number>()
  for (const line of assets) {
    const ext = new URL(line.url).pathname.split(".").pop() ?? "?"
    kinds.set(ext, (kinds.get(ext) ?? 0) + 1)
  }

  log(`target ${url}`)
  log(
    `boot ok · title "${result.probe.title}" · canvas ` +
      `${result.probe.canvas?.width}x${result.probe.canvas?.height} · ` +
      `hud ${result.probe.hudNodes} nodes`,
  )
  log(
    `console messages ${result.console.total} · errors ` +
      `${result.console.errors} · warnings ${result.console.warnings}` +
      (result.console.noiseWarnings > 0
        ? ` (${result.console.noiseWarnings} environment noise, ignored)`
        : ""),
  )
  log(
    `requests ${result.requests.length} · failed ${failed.length} · assets ` +
      `${[...kinds].map(([ext, n]) => `${ext}=${n}`).join(" ")}`,
  )
  // Noise is printed too, labelled, so a maintainer reading the CI log can see
  // exactly what was forgiven instead of taking the count on trust.
  for (const line of result.console.lines) {
    log(`console ${line}${isEnvironmentNoise(line) ? " [noise]" : ""}`)
  }
  for (const line of found) log(`violation ${line}`)
  log(`RESULT ${found.length === 0 ? "pass" : "fail"}`)
  console.log(
    JSON.stringify({
      smoke: found.length === 0 ? "pass" : "fail",
      target: url,
      canvas: result.probe.canvas,
      hudNodes: result.probe.hudNodes,
      console: {
        total: result.console.total,
        errors: result.console.errors,
        warnings: result.console.warnings,
        appWarnings: result.console.appWarnings,
        noiseWarnings: result.console.noiseWarnings,
      },
      requests: result.requests.length,
      failedRequests: failed.length,
      assets: Object.fromEntries(kinds),
      violations: found,
    }),
  )
  return found.length === 0 ? 0 : 1
}

if (import.meta.main) process.exit(await main(process.argv.slice(2)))
