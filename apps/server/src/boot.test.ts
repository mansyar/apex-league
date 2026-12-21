import { describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { openDatabase } from "./db"
import { schemaVersion } from "./migrate"

const ENTRY = join(import.meta.dir, "main.ts")

/**
 * The boot path is the one place a test has to leave the process: the promise
 * is that a server which cannot persist saves dies instead of serving, and
 * that one which can stops cleanly on a signal. A subprocess is the only
 * honest way to observe an exit code.
 */
describe("boot", () => {
  test("exits non-zero and names the path when the database is unreachable", () => {
    const dir = mkdtempSync(join(tmpdir(), "apex-server-boot-"))
    try {
      const missing = join(dir, "absent", "apex.sqlite")
      const result = Bun.spawnSync({
        cmd: [process.execPath, ENTRY],
        env: { ...process.env, DATABASE_PATH: missing, PORT: "0" },
        stdout: "pipe",
        stderr: "pipe",
      })

      expect(result.exitCode).not.toBe(0)
      expect(result.stderr.toString()).toContain(missing)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test("exits non-zero naming RATE_LIMIT_MAX when it is invalid", () => {
    const dir = mkdtempSync(join(tmpdir(), "apex-server-boot-"))
    try {
      const result = Bun.spawnSync({
        cmd: [process.execPath, ENTRY],
        env: {
          ...process.env,
          DATABASE_PATH: join(dir, "absent", "apex.sqlite"),
          PORT: "0",
          RATE_LIMIT_MAX: "0",
        },
        stdout: "pipe",
        stderr: "pipe",
      })

      expect(result.exitCode).not.toBe(0)
      expect(result.stderr.toString()).toContain("RATE_LIMIT_MAX")
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test("exits non-zero naming RATE_LIMIT_WINDOW_MS when it is invalid", () => {
    const dir = mkdtempSync(join(tmpdir(), "apex-server-boot-"))
    try {
      const result = Bun.spawnSync({
        cmd: [process.execPath, ENTRY],
        env: {
          ...process.env,
          DATABASE_PATH: join(dir, "absent", "apex.sqlite"),
          PORT: "0",
          RATE_LIMIT_WINDOW_MS: "1.5",
        },
        stdout: "pipe",
        stderr: "pipe",
      })

      expect(result.exitCode).not.toBe(0)
      expect(result.stderr.toString()).toContain("RATE_LIMIT_WINDOW_MS")
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  /**
   * Windows cannot deliver SIGTERM/SIGINT to a Bun subprocess: the signal either
   * kills it outright (exit 143/1) or the handler never runs, so the graceful
   * path is unobservable there. Production runs Linux containers, which is where
   * this runs; the skip is explicit rather than faking signal delivery.
   */
  test.skipIf(process.platform === "win32")(
    "stops cleanly, closes the database, and exits 0 on SIGTERM",
    async () => {
      const dir = mkdtempSync(join(tmpdir(), "apex-server-boot-"))
      const dbPath = join(dir, "apex.sqlite")
      const probe = Bun.serve({
        port: 0,
        hostname: "127.0.0.1",
        fetch: () => new Response("ok"),
      })
      const port = probe.port
      await probe.stop(true)

      const proc = Bun.spawn({
        cmd: [process.execPath, ENTRY],
        env: {
          ...process.env,
          DATABASE_PATH: dbPath,
          PORT: String(port),
          // Same-origin fallback, regardless of the developer shell: the
          // WebSocket below connects with its own host as Origin.
          ALLOWED_ORIGIN: "",
        },
        stdout: "pipe",
        stderr: "pipe",
      })
      const stdout = new Response(proc.stdout).text()
      const stderr = new Response(proc.stderr).text()
      try {
        const deadline = Date.now() + 10_000
        let healthy = false
        while (Date.now() < deadline) {
          if (proc.exitCode !== null) {
            throw new Error(`server exited early with code ${proc.exitCode}`)
          }
          try {
            const response = await fetch(`http://127.0.0.1:${port}/health`)
            if (response.status === 200) {
              healthy = true
              break
            }
          } catch {
            // Not listening yet; poll again shortly.
          }
          await Bun.sleep(50)
        }
        expect(healthy).toBe(true)

        // Connect a Live WebSocket before signalling: graceful shutdown must
        // close active connections, not hang on app.stop() forever.
        const liveSocket = new WebSocket(`ws://127.0.0.1:${port}/live`, {
          headers: { origin: `http://127.0.0.1:${port}` },
        })
        const socketClosed = new Promise<void>((resolve) => {
          liveSocket.addEventListener("close", () => resolve(), {
            once: true,
          })
        })
        await new Promise<void>((resolve, reject) => {
          liveSocket.addEventListener("open", () => resolve(), { once: true })
          liveSocket.addEventListener(
            "error",
            () => reject(new Error("live socket failed to open")),
            { once: true },
          )
        })

        proc.kill("SIGTERM")
        const timeout = Symbol("timeout")
        const result = await Promise.race([
          proc.exited,
          Bun.sleep(10_000).then(() => timeout),
        ])
        if (result === timeout) proc.kill("SIGKILL")

        expect(result).toBe(0)
        await Promise.race([socketClosed, Bun.sleep(2_000)])
        expect(liveSocket.readyState).toBe(WebSocket.CLOSED)
        expect(await stdout).toContain("graceful shutdown complete")
        expect(await stderr).toBe("")

        const reopened = openDatabase(dbPath)
        try {
          expect(schemaVersion(reopened)).toBe("0004_ghost_preview.sql")
        } finally {
          reopened.close()
        }
      } finally {
        if (proc.exitCode === null) proc.kill("SIGKILL")
        rmSync(dir, { recursive: true, force: true })
      }
    },
  )
})
