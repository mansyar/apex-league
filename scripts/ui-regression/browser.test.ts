import { describe, expect, test } from "bun:test"
import type { Browser, Page } from "playwright"
import {
  type BrowserHandle,
  type BrowserLauncher,
  captureTransport,
  launchErrorMessage,
  type PageLike,
  withTimeout,
  wrapBrowser,
} from "./browser"

function fakePage(): {
  page: PageLike
  emit: (event: string, value: unknown) => void
  closed: boolean
} {
  const listeners = new Map<string, ((value: unknown) => void)[]>()
  let closed = false
  const page = {
    on(event: string, listener: (value: unknown) => void) {
      const list = listeners.get(event) ?? []
      list.push(listener)
      listeners.set(event, list)
    },
    close: async () => {
      closed = true
    },
  } as unknown as PageLike
  return {
    page,
    emit: (event, value) => {
      for (const listener of listeners.get(event) ?? []) listener(value)
    },
    get closed() {
      return closed
    },
  }
}

describe("withTimeout", () => {
  test("returns a promise result before the deadline", async () => {
    await expect(withTimeout(Promise.resolve("ok"), 1000, "op")).resolves.toBe(
      "ok",
    )
  })

  test("rejects with the operation label when the deadline passes", async () => {
    const slow = new Promise<void>(() => undefined)
    await expect(withTimeout(slow, 10, "launching")).rejects.toThrow(
      "launching timed out after 10ms",
    )
  })
})

describe("captureTransport", () => {
  test("counts console messages, separates app warnings from environment noise", () => {
    const { page, emit } = fakePage()
    const capture = captureTransport(page)
    emit("console", { type: () => "error", text: () => "boom" })
    emit("console", { type: () => "warning", text: () => "app warning" })
    emit("console", {
      type: () => "warning",
      text: () => "GL Driver Message (OpenGL)",
    })
    emit("console", { type: () => "log", text: () => "hello" })
    const report = capture.consoleReport()
    expect(report.total).toBe(4)
    expect(report.errors).toBe(1)
    expect(report.warnings).toBe(2)
    expect(report.noiseWarnings).toBe(1)
    expect(report.appWarnings).toBe(1)
    expect(report.lines).toContain("[ERROR] boom")
    expect(report.lines).toContain("[LOG] hello")
  })

  test("records responses and failed requests as transport lines", () => {
    const { page, emit } = fakePage()
    const capture = captureTransport(page)
    emit("response", {
      url: () => "http://127.0.0.1/app.js",
      status: () => 200,
    })
    emit("response", {
      url: () => "http://127.0.0.1/missing.glb",
      status: () => 404,
    })
    emit("requestfailed", { url: () => "http://127.0.0.1/net.js" })
    emit("requestfinished", { url: () => "http://127.0.0.1/app.js" })
    expect(capture.requests()).toEqual([
      { url: "http://127.0.0.1/app.js", status: "200" },
      { url: "http://127.0.0.1/missing.glb", status: "404" },
      { url: "http://127.0.0.1/net.js", status: "failed" },
    ])
    expect(capture.finished()).toEqual(["http://127.0.0.1/app.js"])
  })

  test("failed requests keep the browser failure text when reported", () => {
    const { page, emit } = fakePage()
    const capture = captureTransport(page)
    emit("requestfailed", {
      url: () => "http://127.0.0.1/audio/sfx/care-feed.ogg",
      failure: () => ({ errorText: "net::ERR_ABORTED" }),
    })
    expect(capture.requests()).toEqual([
      {
        url: "http://127.0.0.1/audio/sfx/care-feed.ogg",
        status: "failed",
        error: "net::ERR_ABORTED",
      },
    ])
  })
})

describe("missing browser guidance", () => {
  test("explains how to install Chromium when the executable is absent", () => {
    const error = launchErrorMessage(
      new Error(
        "browserType.launch: Executable doesn't exist at C:\\ms-playwright\\chromium\\chrome.exe",
      ),
    )
    expect(error).not.toBeNull()
    expect(error?.message).toContain("Playwright Chromium is not installed")
    expect(error?.message).toContain("bunx playwright install chromium")
  })

  test("leaves unrelated launch errors alone", () => {
    expect(launchErrorMessage(new Error("spawn EACCES"))).toBeNull()
  })
})

describe("wrapBrowser", () => {
  test("creates isolated contexts with viewport and touch options and closes them", async () => {
    const calls: unknown[] = []
    const page = { kind: "page" } as unknown as Page
    let contextClosed = false
    const context = {
      newPage: async () => page,
      close: async () => {
        contextClosed = true
      },
    }
    const browser = {
      newContext: async (options: unknown) => {
        calls.push(options)
        return context
      },
      close: async () => {
        calls.push("browser-close")
      },
    } as unknown as Browser
    const handle = wrapBrowser(browser)
    const created = await handle.newContext({
      viewport: { width: 393, height: 852 },
      hasTouch: true,
      isMobile: true,
    })
    expect(calls).toEqual([
      {
        viewport: { width: 393, height: 852 },
        hasTouch: true,
        isMobile: true,
      },
    ])
    const wrappedPage = await created.newPage()
    expect(wrappedPage).toBeDefined()
    await created.close()
    expect(contextClosed).toBe(true)
    await handle.close()
    expect(calls).toContain("browser-close")
  })

  test("a launcher seam is a plain function returning a browser handle", async () => {
    const handle: BrowserHandle = {
      newContext: async () => {
        throw new Error("not used")
      },
      close: async () => undefined,
    }
    const launcher: BrowserLauncher = async () => handle
    expect(await launcher()).toBe(handle)
  })
})
