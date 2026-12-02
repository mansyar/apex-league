import { describe, expect, test } from "bun:test"
import {
  CLI_TIMEOUT_MS,
  CliError,
  cli,
  type ProcResult,
  resolveCli,
  resultText,
  type Spawn,
} from "./cli"

/** A deterministic CLI stand-in: each call consumes the next scripted reply. */
function scripted(...replies: ProcResult[]): Spawn {
  const queue = [...replies]
  return () =>
    queue.shift() ?? {
      exitCode: 1,
      stdout: "",
      stderr: "unexpected extra CLI call",
    }
}

describe("resolveCli", () => {
  test("names the missing binary instead of returning a stub", () => {
    const spawn = scripted(
      { exitCode: 1, stdout: "", stderr: "" },
      { exitCode: 1, stdout: "", stderr: "" },
    )
    expect(() => resolveCli(spawn, ["absent", "absent.cmd"])).toThrow(
      "playwright-cli is not on PATH",
    )
  })

  test("probes each candidate with --version and returns the first success", () => {
    const seen: string[][] = []
    let calls = 0
    const spawn: Spawn = (binary, args) => {
      seen.push([binary, ...args])
      calls += 1
      return {
        exitCode: calls === 2 ? 0 : 1,
        stdout: "0.1.22",
        stderr: "",
      }
    }
    expect(resolveCli(spawn, ["one", "two", "three"])).toBe("two")
    expect(seen).toEqual([
      ["one", "--version"],
      ["two", "--version"],
    ])
  })
})

describe("cli", () => {
  test("returns stdout when the command succeeds", () => {
    const spawn = scripted({ exitCode: 0, stdout: "ok", stderr: "" })
    expect(cli("playwright-cli", ["-s=x", "open"], spawn)).toBe("ok")
  })

  test("reads the first line of result.error from a failed JSON envelope", () => {
    const spawn = scripted({
      exitCode: 1,
      stdout: JSON.stringify({ result: { error: "line one\nline two" } }),
      stderr: "",
    })
    expect(() =>
      cli("playwright-cli", ["-s=x", "click", "bad"], spawn),
    ).toThrow("playwright-cli click failed: line one")
  })

  test("falls back to stderr when the envelope carries no string error", () => {
    const spawn = scripted({
      exitCode: 1,
      stdout: JSON.stringify({ result: { error: { code: 7 } } }),
      stderr: "stderr detail\nnext line",
    })
    expect(() => cli("playwright-cli", ["-s=x", "resize"], spawn)).toThrow(
      "playwright-cli resize failed: stderr detail",
    )
  })

  test("reports (no output) rather than an empty detail", () => {
    const spawn = scripted({ exitCode: 2, stdout: "", stderr: "  " })
    expect(() => cli("playwright-cli", ["-s=x", "close"], spawn)).toThrow(
      "playwright-cli close failed: (no output)",
    )
  })

  test("names the expired budget instead of (no output)", () => {
    // Bun.spawnSync kills the child at CLI_TIMEOUT_MS: null code, no streams.
    const spawn = scripted({ exitCode: null, stdout: "", stderr: "" })
    expect(() => cli("playwright-cli", ["-s=x", "run-code"], spawn)).toThrow(
      `playwright-cli run-code failed: timed out after ${CLI_TIMEOUT_MS} ms`,
    )
  })

  test("throws CliError so callers can translate it to their own error type", () => {
    const spawn = scripted({ exitCode: 1, stdout: "", stderr: "boom" })
    try {
      cli("playwright-cli", ["-s=x", "goto"], spawn)
      expect.unreachable("the CLI call should have thrown")
    } catch (error) {
      expect(error).toBeInstanceOf(CliError)
    }
  })
})

describe("resultText", () => {
  test("unwraps a JSON string result and leaves plain text alone", () => {
    expect(resultText('{"result":"hello"}')).toBe("hello")
    expect(resultText("plain text")).toBe("plain text")
  })
})

describe("the CLI budget", () => {
  test("covers a batched action on a slow runner", () => {
    // CI run 46703156298 lost five cells to `(no output)`: the 120 s budget
    // expired on a two-core runner while the same actions finished locally.
    expect(CLI_TIMEOUT_MS).toBeGreaterThanOrEqual(300_000)
  })
})
