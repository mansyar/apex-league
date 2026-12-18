import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { startBuildServer } from "./server"

const root = mkdtempSync(join(tmpdir(), "ui-regression-server-"))
let server: ReturnType<typeof startBuildServer>

beforeAll(() => {
  writeFileSync(join(root, "index.html"), "<!doctype html><p>ok</p>")
  mkdirSync(join(root, "assets"), { recursive: true })
  writeFileSync(join(root, "assets", "app.js"), "export const x = 1\n")
})

afterAll(async () => {
  await server?.stop()
  rmSync(root, { recursive: true, force: true })
})

describe("in-process build server", () => {
  test("serves the production build on an ephemeral loopback port", async () => {
    server = startBuildServer(root)
    expect(server.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/$/)
    const index = await fetch(server.url)
    expect(index.status).toBe(200)
    expect(await index.text()).toContain("<p>ok</p>")
    expect(index.headers.get("content-type")).toContain("text/html")

    const asset = await fetch(`${server.url}assets/app.js`)
    expect(asset.status).toBe(200)
    expect(asset.headers.get("content-type")).toContain("text/javascript")
    expect(await asset.text()).toContain("export const x = 1")
  })

  test("returns a real 404 for a missing file and never falls back to index.html", async () => {
    const missing = await fetch(`${server.url}assets/missing.js`)
    expect(missing.status).toBe(404)
    expect(await missing.text()).not.toContain("<p>ok</p>")
  })

  test("refuses path traversal outside the build root", async () => {
    const escaped = await fetch(`${server.url}..%2f..%2fetc%2fpasswd`)
    expect(escaped.status).toBe(403)
  })

  test("stops listening when stopped", async () => {
    const local = startBuildServer(root)
    expect((await fetch(local.url)).status).toBe(200)
    await local.stop()
    await expect(fetch(local.url)).rejects.toThrow()
  })
})
