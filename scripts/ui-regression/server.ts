/**
 * In-process static server for the production client build.
 *
 * The UI-regression harness used to spawn a child static server and scrape its
 * banner for a URL. Serving `apps/client/dist` in-process removes the child
 * process, the port race and the teardown ambiguity: the server is bound to an
 * ephemeral loopback port, its URL is known synchronously, and `stop()` closes
 * it before the run reports.
 *
 * Like the deploy smoke server this serves real files out of `dist/`,
 * `index.html` at `/`, and a genuine 404 for anything missing. No SPA fallback
 * on purpose — a fallback would turn a missing GLB into a 200 and hide the
 * exact failure the harness exists to catch.
 */

import { resolve, sep } from "node:path"

const DEFAULT_ROOT = resolve(import.meta.dir, "../../apps/client/dist")

const MIME: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".glb": "model/gltf-binary",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".wasm": "application/wasm",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
}

export interface BuildServer {
  readonly url: string
  readonly port: number
  stop(): Promise<void>
}

/** Serve `root` on an ephemeral loopback port (or the given port). */
export function startBuildServer(
  root: string = DEFAULT_ROOT,
  port = 0,
): BuildServer {
  const base = resolve(root)
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port,
    fetch(request) {
      let path: string
      try {
        path = decodeURIComponent(new URL(request.url).pathname)
      } catch {
        return new Response("Bad request", { status: 400 })
      }
      const file = resolve(base, `.${path === "/" ? "/index.html" : path}`)
      // Never serve outside the build directory, whatever the request says.
      if (file !== base && !file.startsWith(`${base}${sep}`)) {
        return new Response("Forbidden", { status: 403 })
      }
      const body = Bun.file(file)
      return body.exists().then((exists) => {
        if (!exists) return new Response("Not found", { status: 404 })
        const ext = file.slice(file.lastIndexOf("."))
        return new Response(body, {
          headers: { "content-type": MIME[ext] ?? "application/octet-stream" },
        })
      })
    },
  })
  return {
    url: server.url.href,
    port: server.port ?? port,
    stop: async () => {
      await server.stop(true)
    },
  }
}
