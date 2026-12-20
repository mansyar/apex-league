/// <reference lib="dom" />
import { resolve } from "node:path"
import { build as viteBuild } from "../../apps/client/node_modules/vite/dist/node/index.js"
import type { PageLike } from "./browser"
import { seedStorageState } from "./fixture"

export const EVIDENCE_DIR = resolve(
  import.meta.dir,
  "../../.conductor/evidence/20261218-cloud-save-recovery",
)
export const CLIENT_DIR = resolve(import.meta.dir, "../../apps/client")
export const DIST_DIR = resolve(EVIDENCE_DIR, "cloud-error-dist")
export const REPORT_PATH = resolve(EVIDENCE_DIR, "cloud-error-report.json")
export const SAVE_KEY = "apex.save"
const TRAINER_KEY = "apex.trainer"
export const PASS_CONFIG = {
  id: "trn_evidence",
  name: "Evidence",
  passphrase: "kestrel-evidence-42",
}
export const API_PATH = `/trainers/${PASS_CONFIG.id}/save`
export const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,POST,PUT,OPTIONS",
  "access-control-allow-headers": "content-type,x-trainer-passphrase",
  "access-control-max-age": "600",
}

export interface ViewportCase {
  readonly name: string
  readonly width: number
  readonly height: number
  readonly hasTouch: boolean
  readonly isMobile: boolean
}

export const VIEWPORTS: readonly ViewportCase[] = [
  {
    name: "desktop",
    width: 1440,
    height: 900,
    hasTouch: false,
    isMobile: false,
  },
  {
    name: "phone-portrait",
    width: 393,
    height: 852,
    hasTouch: true,
    isMobile: true,
  },
]

export interface CellReport {
  readonly viewport: string
  readonly size: string
  readonly touch: boolean
  readonly errorScreenshot: string
  readonly syncedScreenshot: string
  readonly assertions: number
  readonly a11yPairs: number
  readonly console: {
    readonly total: number
    readonly errors: number
    readonly warnings: number
    readonly appWarnings: number
    readonly noiseWarnings: number
  }
  readonly requests: readonly { url: string; status: string }[]
  readonly pulls: number
  readonly violations: readonly string[]
}

export interface AssertionLog {
  count: number
  readonly violations: string[]
  check(condition: boolean, message: string): void
}

export function assertionLog(): AssertionLog {
  const violations: string[] = []
  let count = 0
  return {
    get count() {
      return count
    },
    get violations() {
      return violations
    },
    check(condition: boolean, message: string): void {
      count += 1
      if (!condition) violations.push(message)
    },
  }
}

export function sentenceCount(text: string): number {
  return text
    .trim()
    .split(/(?<=[.!?])\s+/)
    .filter((part) => part.length > 0).length
}

export function jsonResponse(value: unknown): Response {
  return new Response(JSON.stringify(value), {
    status: 200,
    headers: { ...CORS, "content-type": "application/json" },
  })
}

export function sleep(ms: number): Promise<void> {
  return new Promise((done) => setTimeout(done, ms))
}

export async function waitFor(
  label: string,
  timeoutMs: number,
  attempt: () => Promise<boolean>,
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  for (;;) {
    if (await attempt()) return true
    if (Date.now() > deadline) {
      void label
      return false
    }
    await sleep(50)
  }
}

export async function revealCloudChip(page: PageLike): Promise<boolean> {
  const chip = page.locator(".cloud-chip")
  if (await chip.isVisible()) return true
  const more = page.locator(".overflow-toggle")
  if ((await more.count()) > 0 && (await more.isVisible())) {
    if ((await more.getAttribute("aria-expanded")) !== "true") {
      await more.click()
    }
  }
  return await waitFor("cloud chip visible", 5_000, () => chip.isVisible())
}

export function seedState(url: string, fixtureRaw: string) {
  const seeded = seedStorageState(url, fixtureRaw)
  const origin = seeded.origins[0]
  if (!origin) throw new Error("fixture storage seed had no origin")
  origin.localStorage.push({
    name: TRAINER_KEY,
    value: JSON.stringify(PASS_CONFIG),
  })
  return seeded
}

export async function buildCloudClient(apiOrigin: string): Promise<void> {
  const previous = process.env.VITE_API_ORIGIN
  process.env.VITE_API_ORIGIN = apiOrigin
  try {
    await viteBuild({
      root: CLIENT_DIR,
      configFile: resolve(CLIENT_DIR, "vite.config.ts"),
      logLevel: "silent",
      build: { outDir: DIST_DIR, emptyOutDir: true },
    })
  } finally {
    if (previous === undefined) delete process.env.VITE_API_ORIGIN
    else process.env.VITE_API_ORIGIN = previous
  }
}
