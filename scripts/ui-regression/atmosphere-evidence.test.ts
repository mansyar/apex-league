import { describe, expect, test } from "bun:test"
import { join, resolve } from "node:path"
import {
  ATMOSPHERE_VIEWPORTS,
  FRAMES_TO_SAMPLE,
  summarizeFrameTimes,
  toRepoRelativePath,
} from "./atmosphere-evidence"

/**
 * Pure aggregation helpers for the atmosphere evidence probe. The browser
 * side (WebGL probe, rAF sampler, screenshots) is exercised by running the
 * probe; these tests pin the math the report is built from.
 */
describe("summarizeFrameTimes", () => {
  test("reports mean, p50, p95 and max over a known sample", () => {
    const summary = summarizeFrameTimes([
      10, 20, 30, 40, 50, 60, 70, 80, 90, 100,
    ])
    expect(summary.count).toBe(10)
    expect(summary.meanMs).toBe(55)
    expect(summary.p50Ms).toBe(50)
    expect(summary.p95Ms).toBe(100)
    expect(summary.maxMs).toBe(100)
  })

  test("order does not matter and the caller's array is not mutated", () => {
    const input = [100, 10, 50, 30, 90, 20, 70, 40, 60, 80]
    const summary = summarizeFrameTimes(input)
    expect(summary.meanMs).toBe(55)
    expect(summary.p50Ms).toBe(50)
    expect(input).toEqual([100, 10, 50, 30, 90, 20, 70, 40, 60, 80])
  })

  test("an empty sample reports zeros instead of NaN", () => {
    expect(summarizeFrameTimes([])).toEqual({
      count: 0,
      meanMs: 0,
      p50Ms: 0,
      p95Ms: 0,
      maxMs: 0,
    })
  })

  test("a single sample is its own mean and every percentile", () => {
    expect(summarizeFrameTimes([16.7])).toEqual({
      count: 1,
      meanMs: 16.7,
      p50Ms: 16.7,
      p95Ms: 16.7,
      maxMs: 16.7,
    })
  })
})

describe("toRepoRelativePath", () => {
  test("serializes screenshot paths repo-relative with forward slashes", () => {
    const repoRoot = resolve(import.meta.dir, "../..")
    const absolute = join(
      repoRoot,
      ".conductor",
      "evidence",
      "phase-R1",
      "after",
      "ranch-desktop.png",
    )
    const serialized = toRepoRelativePath(absolute, repoRoot)
    expect(serialized).toBe(
      ".conductor/evidence/phase-R1/after/ranch-desktop.png",
    )
    expect(serialized).not.toContain("\\")
    expect(serialized.startsWith("/")).toBe(false)
    expect(serialized).not.toMatch(/^[A-Za-z]:/)
  })
})

describe("atmosphere evidence constants", () => {
  test("the frame sampler covers at least 120 frames", () => {
    expect(FRAMES_TO_SAMPLE).toBeGreaterThanOrEqual(120)
  })

  test("the evidence viewports are the brief's desktop and phone sizes", () => {
    expect(ATMOSPHERE_VIEWPORTS).toEqual([
      { name: "desktop", width: 1280, height: 800, touch: false },
      { name: "phone", width: 393, height: 852, touch: true },
    ])
  })
})
