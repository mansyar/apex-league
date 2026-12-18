/// <reference lib="dom" />
/**
 * Injectable async browser adapter for the UI-regression harness.
 *
 * The harness used to drive a synchronous child process. This adapter exposes
 * the small async surface the probes and actions need, backed
 * by the local `playwright` library in production and by structural fakes in
 * unit tests, so the logic-bearing code can be tested without a real browser.
 *
 * Each cell gets its own context (`newContext`) for isolated storage, and the
 * page's console/response/requestfailed events are captured into the same
 * `ConsoleReport`/`RequestLine` shapes the deploy smoke rules already consume.
 */

import type {
  Browser,
  BrowserContext,
  BrowserContextOptions,
  ConsoleMessage,
  ElementHandle,
  Locator,
  Page,
  Request,
  Response,
} from "playwright"
import {
  type ConsoleReport,
  isEnvironmentNoise,
  type RequestLine,
} from "../smoke/smoke"

export interface ConsoleMessageLike {
  type(): string
  text(): string
}

export interface ResponseLike {
  url(): string
  status(): number
}

export interface RequestLike {
  url(): string
  failure?(): { errorText: string } | null
}

export interface BoxLike {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export interface TimeoutOptions {
  readonly timeout?: number
}

export interface LocatorLike {
  count(): Promise<number>
  nth(index: number): LocatorLike
  first(): LocatorLike
  isVisible(): Promise<boolean>
  isDisabled(): Promise<boolean>
  innerText(): Promise<string>
  textContent(): Promise<string | null>
  getAttribute(name: string, options?: TimeoutOptions): Promise<string | null>
  boundingBox(options?: TimeoutOptions): Promise<BoxLike | null>
  click(options?: TimeoutOptions): Promise<void>
  evaluate<R, A = void>(
    fn: (element: Element, arg: A) => R | Promise<R>,
    arg?: A,
  ): Promise<R>
  elementHandle(): Promise<unknown>
  locator(selector: string): LocatorLike
}

export interface PageLike {
  goto(url: string): Promise<unknown>
  setViewportSize(size: { width: number; height: number }): Promise<void>
  keyboard: { press(key: string): Promise<void> }
  mouse: { click(x: number, y: number): Promise<void> }
  viewportSize(): { width: number; height: number } | null
  locator(selector: string): LocatorLike
  evaluate<R, A = undefined>(
    fn: (arg: A) => R | Promise<R>,
    arg?: A,
  ): Promise<R>
  waitForFunction<R, A = undefined>(
    fn: (arg: A) => R | Promise<R>,
    arg?: A,
    options?: TimeoutOptions,
  ): Promise<unknown>
  waitForSelector(
    selector: string,
    options?: TimeoutOptions & { state?: "visible" | "attached" | "hidden" },
  ): Promise<unknown>
  screenshot(options: { path: string }): Promise<unknown>
  close(): Promise<void>
  on(event: "console", listener: (message: ConsoleMessageLike) => void): void
  on(event: "response", listener: (response: ResponseLike) => void): void
  on(event: "requestfailed", listener: (request: RequestLike) => void): void
  on(event: "requestfinished", listener: (request: RequestLike) => void): void
}

export interface ContextOptions {
  readonly viewport: { readonly width: number; readonly height: number }
  readonly hasTouch: boolean
  readonly isMobile: boolean
  /**
   * Optional pre-boot localStorage seed (Playwright storageState shape). Only
   * the seeded mature-ranch cell sets it; fresh cells keep the exact options
   * they had before so empty-storage isolation is unchanged.
   */
  readonly storageState?: BrowserContextOptions["storageState"]
}

export interface BrowserContextHandle {
  newPage(): Promise<PageLike>
  close(): Promise<void>
}

export interface BrowserHandle {
  newContext(options: ContextOptions): Promise<BrowserContextHandle>
  close(): Promise<void>
}

export type BrowserLauncher = () => Promise<BrowserHandle>

export class TimeoutError extends Error {}

/** Reject after `ms` with a labelled message instead of hanging a cell. */
export async function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  label: string,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new TimeoutError(`${label} timed out after ${ms}ms`))
    }, ms)
  })
  try {
    return await Promise.race([promise, timeout])
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}

export interface TransportCapture {
  consoleReport(): ConsoleReport
  requests(): RequestLine[]
  /** URLs whose request body completed (response finished streaming). */
  finished(): string[]
}

/** Collect page console and network events into the smoke report shapes. */
export function captureTransport(page: PageLike): TransportCapture {
  const lines: string[] = []
  let total = 0
  let errors = 0
  let warnings = 0
  let noiseWarnings = 0
  page.on("console", (message) => {
    total += 1
    const type = message.type()
    const text = message.text()
    lines.push(`[${type.toUpperCase()}] ${text}`)
    if (type === "error") errors += 1
    if (type === "warning") {
      warnings += 1
      if (isEnvironmentNoise(text)) noiseWarnings += 1
    }
  })
  const requests: RequestLine[] = []
  const finished: string[] = []
  page.on("response", (response) => {
    requests.push({ url: response.url(), status: String(response.status()) })
  })
  page.on("requestfailed", (request) => {
    const errorText = request.failure?.()?.errorText
    requests.push({
      url: request.url(),
      status: "failed",
      ...(errorText ? { error: errorText } : {}),
    })
  })
  page.on("requestfinished", (request) => {
    finished.push(request.url())
  })
  return {
    finished: () => [...finished],
    consoleReport: () => ({
      total,
      errors,
      warnings,
      appWarnings: Math.max(0, warnings - noiseWarnings),
      noiseWarnings,
      lines: [...lines],
    }),
    requests: () => [...requests],
  }
}

/**
 * Translate a Playwright launch failure into install guidance when the local
 * Chromium executable is missing. Unrelated failures return null unchanged.
 */
export function launchErrorMessage(error: unknown): Error | null {
  const text = error instanceof Error ? error.message : String(error)
  if (
    /Executable doesn't exist|Please run the following command|browserType\.launch/i.test(
      text,
    )
  ) {
    return new Error(
      `Playwright Chromium is not installed for the local playwright package.\n` +
        `Install it once with: bunx playwright install chromium\n${text}`,
    )
  }
  return null
}

class PlaywrightLocator implements LocatorLike {
  constructor(private readonly inner: Locator) {}

  count(): Promise<number> {
    return this.inner.count()
  }

  nth(index: number): LocatorLike {
    return new PlaywrightLocator(this.inner.nth(index))
  }

  first(): LocatorLike {
    return new PlaywrightLocator(this.inner.first())
  }

  isVisible(): Promise<boolean> {
    return this.inner.isVisible()
  }

  isDisabled(): Promise<boolean> {
    return this.inner.isDisabled()
  }

  innerText(): Promise<string> {
    return this.inner.innerText()
  }

  textContent(): Promise<string | null> {
    return this.inner.textContent()
  }

  getAttribute(name: string, options?: TimeoutOptions): Promise<string | null> {
    return this.inner.getAttribute(name, options)
  }

  boundingBox(options?: TimeoutOptions): Promise<BoxLike | null> {
    return this.inner.boundingBox(options)
  }

  click(options?: TimeoutOptions): Promise<void> {
    return this.inner.click(options)
  }

  evaluate<R, A = void>(
    fn: (element: Element, arg: A) => R | Promise<R>,
    arg?: A,
  ): Promise<R> {
    return this.inner.evaluate(fn as never, arg as never) as Promise<R>
  }

  elementHandle(): Promise<unknown> {
    return this.inner.elementHandle() as Promise<ElementHandle<
      SVGElement | HTMLElement
    > | null>
  }

  locator(selector: string): LocatorLike {
    return new PlaywrightLocator(this.inner.locator(selector))
  }
}

class PlaywrightPage implements PageLike {
  readonly keyboard: { press(key: string): Promise<void> }
  readonly mouse: { click(x: number, y: number): Promise<void> }

  constructor(private readonly page: Page) {
    this.keyboard = { press: (key) => this.page.keyboard.press(key) }
    this.mouse = {
      click: (x, y) => this.page.mouse.click(x, y),
    }
  }

  goto(url: string): Promise<unknown> {
    return this.page.goto(url)
  }

  setViewportSize(size: { width: number; height: number }): Promise<void> {
    return this.page.setViewportSize(size)
  }

  viewportSize(): { width: number; height: number } | null {
    return this.page.viewportSize()
  }

  locator(selector: string): LocatorLike {
    return new PlaywrightLocator(this.page.locator(selector))
  }

  evaluate<R, A = undefined>(
    fn: (arg: A) => R | Promise<R>,
    arg?: A,
  ): Promise<R> {
    return this.page.evaluate(fn as never, arg as never) as Promise<R>
  }

  waitForFunction<R, A = undefined>(
    fn: (arg: A) => R | Promise<R>,
    arg?: A,
    options?: TimeoutOptions,
  ): Promise<unknown> {
    return this.page.waitForFunction(
      fn as never,
      arg as never,
      (options ?? {}) as never,
    ) as Promise<unknown>
  }

  waitForSelector(
    selector: string,
    options?: TimeoutOptions & { state?: "visible" | "attached" | "hidden" },
  ): Promise<unknown> {
    return this.page.waitForSelector(selector, options ?? {})
  }

  screenshot(options: { path: string }): Promise<unknown> {
    return this.page.screenshot(options)
  }

  close(): Promise<void> {
    return this.page.close()
  }

  on(event: "console", listener: (message: ConsoleMessageLike) => void): void
  on(event: "response", listener: (response: ResponseLike) => void): void
  on(event: "requestfailed", listener: (request: RequestLike) => void): void
  on(event: "requestfinished", listener: (request: RequestLike) => void): void
  on(event: string, listener: unknown): void {
    if (event === "console") {
      this.page.on("console", listener as (message: ConsoleMessage) => void)
    } else if (event === "response") {
      this.page.on("response", listener as (response: Response) => void)
    } else if (event === "requestfailed") {
      this.page.on("requestfailed", listener as (request: Request) => void)
    } else if (event === "requestfinished") {
      this.page.on("requestfinished", listener as (request: Request) => void)
    }
  }
}

class PlaywrightContext implements BrowserContextHandle {
  constructor(private readonly context: BrowserContext) {}

  async newPage(): Promise<PageLike> {
    return new PlaywrightPage(await this.context.newPage())
  }

  close(): Promise<void> {
    return this.context.close()
  }
}

class PlaywrightBrowser implements BrowserHandle {
  constructor(private readonly browser: Browser) {}

  async newContext(options: ContextOptions): Promise<BrowserContextHandle> {
    return new PlaywrightContext(await this.browser.newContext(options))
  }

  close(): Promise<void> {
    return this.browser.close()
  }
}

/** Wrap a Playwright `Browser` in the injectable adapter surface. */
export function wrapBrowser(browser: Browser): BrowserHandle {
  return new PlaywrightBrowser(browser)
}

/** Launch the locally installed Chromium through the `playwright` library. */
export async function launchChromium(): Promise<BrowserHandle> {
  let browser: Browser
  try {
    const { chromium } = await import("playwright")
    browser = await withTimeout(
      chromium.launch({ headless: true }),
      60_000,
      "launching Chromium",
    )
  } catch (error) {
    if (error instanceof TimeoutError) throw error
    const guidance = launchErrorMessage(error)
    if (guidance) throw guidance
    throw error
  }
  return wrapBrowser(browser)
}
