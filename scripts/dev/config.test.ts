import { describe, expect, test } from "bun:test"
import { join, resolve } from "node:path"
import {
  clientEnv,
  DEFAULT_API_PORT,
  DEFAULT_CLIENT_PORT,
  DevConfigError,
  resolveDevConfig,
  serverEnv,
} from "./config"

const TEMP = join(resolve("."), ".tmp-dev-test")

describe("dev config resolution", () => {
  test("defaults use local API and client ports, scratch SQLite, and local CORS", () => {
    const config = resolveDevConfig({
      mode: "full",
      env: {},
      tempDir: TEMP,
    })

    expect(config.apiPort).toBe(DEFAULT_API_PORT)
    expect(config.apiPort).toBe(3457)
    expect(config.clientPort).toBe(DEFAULT_CLIENT_PORT)
    expect(config.clientPort).toBe(5173)
    expect(config.allowedOrigin).toBe("http://localhost:5173")
    expect(config.apiOrigin).toBe("http://localhost:3457")
    expect(config.databasePath).toBe(join(TEMP, "apex-dev.sqlite"))
    expect(config.databasePath.startsWith("/data")).toBe(false)
  })

  test("reads explicit ports, CORS, API origin, and scratch database path", () => {
    const scratch = join(TEMP, "custom.sqlite")
    const config = resolveDevConfig({
      mode: "server",
      env: {
        PORT: " 4100 ",
        APEX_DEV_CLIENT_PORT: "6200",
        ALLOWED_ORIGIN: " http://localhost:6200 ",
        APEX_DEV_DB_PATH: scratch,
        VITE_API_ORIGIN: "http://localhost:4100",
      },
      tempDir: TEMP,
    })

    expect(config.apiPort).toBe(4100)
    expect(config.clientPort).toBe(6200)
    expect(config.allowedOrigin).toBe("http://localhost:6200")
    expect(config.databasePath).toBe(scratch)
    expect(serverEnv(config, { EXISTING: "yes" })).toEqual({
      EXISTING: "yes",
      PORT: "4100",
      DATABASE_PATH: scratch,
      ALLOWED_ORIGIN: "http://localhost:6200",
    })
    expect(clientEnv(config, { EXISTING: "yes" })).toEqual({
      EXISTING: "yes",
      VITE_API_ORIGIN: "http://localhost:4100",
    })
  })

  test("client environment derives the API origin from the resolved API port", () => {
    const config = resolveDevConfig({
      mode: "full",
      env: { PORT: "4555" },
      tempDir: TEMP,
    })

    expect(clientEnv(config, {}).VITE_API_ORIGIN).toBe("http://localhost:4555")
  })

  test("client environment preserves an explicit Live PvP flag and never invents one", () => {
    const config = resolveDevConfig({
      mode: "full",
      env: {},
      tempDir: TEMP,
    })

    for (const flag of ["1", "true", "yes"]) {
      expect(
        clientEnv(config, { VITE_ENABLE_LIVE_PVP: flag }).VITE_ENABLE_LIVE_PVP,
      ).toBe(flag)
    }
    const unset = clientEnv(config, { EXISTING: "yes" })
    expect(unset.VITE_ENABLE_LIVE_PVP).toBeUndefined()
    expect(Object.keys(unset)).not.toContain("VITE_ENABLE_LIVE_PVP")
  })

  test("rejects malformed ports with a clear configuration error", () => {
    expect(() =>
      resolveDevConfig({ mode: "server", env: { PORT: "abc" }, tempDir: TEMP }),
    ).toThrow(DevConfigError)
    expect(() =>
      resolveDevConfig({
        mode: "server",
        env: { PORT: "70000" },
        tempDir: TEMP,
      }),
    ).toThrow(/PORT must be an integer between 1 and 65535/)
    expect(() =>
      resolveDevConfig({
        mode: "full",
        env: { APEX_DEV_CLIENT_PORT: "0" },
        tempDir: TEMP,
      }),
    ).toThrow(/APEX_DEV_CLIENT_PORT must be an integer/)
  })

  test("never accepts the production /data database path", () => {
    expect(() =>
      resolveDevConfig({
        mode: "server",
        env: { APEX_DEV_DB_PATH: "/data/apex.sqlite" },
        tempDir: TEMP,
      }),
    ).toThrow(/production database path/)
    expect(() =>
      resolveDevConfig({
        mode: "server",
        env: { APEX_DEV_DB_PATH: join(resolve("."), "data", "apex.sqlite") },
        tempDir: TEMP,
      }),
    ).toThrow(/production database path/)
  })
})
