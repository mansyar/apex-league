import { tmpdir } from "node:os"
import { isAbsolute, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

export type DevMode = "server" | "full"
export type DevEnv = Readonly<Record<string, string | undefined>>

export const REPO_ROOT = fileURLToPath(new URL("../../", import.meta.url))
export const DEFAULT_API_PORT = 3457
export const DEFAULT_CLIENT_PORT = 5173
export const SCRATCH_DATABASE_NAME = "apex-dev.sqlite"

export class DevConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "DevConfigError"
  }
}

export interface DevConfig {
  readonly mode: DevMode
  readonly apiPort: number
  readonly clientPort: number
  readonly allowedOrigin: string
  readonly apiOrigin: string
  readonly databasePath: string
  readonly repoRoot: string
  readonly serverEntry: string
  readonly clientDir: string
}

export interface ResolveDevConfigOptions {
  readonly mode: DevMode
  readonly env: DevEnv
  readonly tempDir?: string
}

function parsePort(
  name: string,
  raw: string | undefined,
  fallback: number,
): number {
  if (raw === undefined || raw.trim() === "") return fallback
  const trimmed = raw.trim()
  if (!/^\d+$/.test(trimmed)) {
    throw new DevConfigError(
      `${name} must be an integer between 1 and 65535, got ${JSON.stringify(raw)}`,
    )
  }
  const value = Number(trimmed)
  if (!Number.isInteger(value) || value < 1 || value > 65535) {
    throw new DevConfigError(
      `${name} must be an integer between 1 and 65535, got ${JSON.stringify(raw)}`,
    )
  }
  return value
}

function scratchDatabasePath(env: DevEnv, tempDir: string | undefined): string {
  const override = env.APEX_DEV_DB_PATH?.trim()
  const candidate =
    override === undefined || override === ""
      ? join(tempDir ?? tmpdir(), SCRATCH_DATABASE_NAME)
      : isAbsolute(override)
        ? override
        : resolve(override)
  const normalized = candidate.replace(/\\/g, "/").toLowerCase()
  if (
    normalized === "/data/apex.sqlite" ||
    normalized.startsWith("/data/") ||
    normalized.endsWith("/data/apex.sqlite")
  ) {
    throw new DevConfigError(
      `refusing production database path ${JSON.stringify(candidate)}; dev commands use a scratch SQLite file`,
    )
  }
  return candidate
}

export function resolveDevConfig(options: ResolveDevConfigOptions): DevConfig {
  const env = options.env
  const apiPort = parsePort("PORT", env.PORT, DEFAULT_API_PORT)
  const clientPort = parsePort(
    "APEX_DEV_CLIENT_PORT",
    env.APEX_DEV_CLIENT_PORT,
    DEFAULT_CLIENT_PORT,
  )
  const configuredOrigin = env.ALLOWED_ORIGIN?.trim()
  const allowedOrigin =
    configuredOrigin === undefined || configuredOrigin === ""
      ? `http://localhost:${clientPort}`
      : configuredOrigin
  return {
    mode: options.mode,
    apiPort,
    clientPort,
    allowedOrigin,
    apiOrigin: `http://localhost:${apiPort}`,
    databasePath: scratchDatabasePath(env, options.tempDir),
    repoRoot: REPO_ROOT,
    serverEntry: join(REPO_ROOT, "apps", "server", "src", "main.ts"),
    clientDir: join(REPO_ROOT, "apps", "client"),
  }
}

export function serverEnv(
  config: DevConfig,
  baseEnv: DevEnv,
): Record<string, string | undefined> {
  return {
    ...baseEnv,
    PORT: String(config.apiPort),
    DATABASE_PATH: config.databasePath,
    ALLOWED_ORIGIN: config.allowedOrigin,
  }
}

export function clientEnv(
  config: DevConfig,
  baseEnv: DevEnv,
): Record<string, string | undefined> {
  const configured = baseEnv.VITE_API_ORIGIN?.trim()
  const apiOrigin =
    configured === undefined || configured === ""
      ? config.apiOrigin
      : configured
  return {
    ...baseEnv,
    VITE_API_ORIGIN: apiOrigin,
  }
}
