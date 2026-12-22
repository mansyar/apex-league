import { describe, expect, test } from "bun:test"
import {
  BABY_SCALE,
  CHAMPION_SCALE,
  createEvolutionCeremony,
  type EvolutionDrive,
  type EvolutionKind,
  JUVENILE_SCALE,
  stageScale,
} from "../scene-logic"

/** Drive the evolution machine at a fixed 60fps cadence from a starting
 * pose (begin is called for you), collecting frames until it goes idle
 * (or the step budget runs out). Returns the frame log and final pose. */
function run(
  machine: ReturnType<typeof createEvolutionCeremony>,
  from: { x: number; z: number; yaw: number },
  opts: {
    dt?: number
    reduced?: boolean
    maxSeconds?: number
    fromScale?: number
    toScale?: number
    kind?: EvolutionKind
  } = {},
) {
  const dt = opts.dt ?? 1 / 60
  machine.begin(
    from.yaw,
    opts.reduced ?? false,
    {
      fromScale: opts.fromScale,
      toScale: opts.toScale,
    },
    opts.kind,
  )
  let x = from.x
  let z = from.z
  let yaw = from.yaw
  const frames: EvolutionDrive[] = []
  const max = Math.ceil((opts.maxSeconds ?? 30) / Math.min(dt, 0.1))
  for (let i = 0; i < max; i++) {
    const d = machine.advance(x, z, dt)
    x = d.x
    z = d.z
    yaw = d.yaw
    frames.push(d)
    if (!d.active) break
  }
  return { frames, x, z, yaw }
}

describe("evolution ceremony machine", () => {
  test("walks to the center, glows and swells, swaps once, settles at the juvenile scale", () => {
    const m = createEvolutionCeremony()
    const { frames, x, z } = run(m, { x: 3, z: -4, yaw: 0.7 })
    const phases = frames.map((f) => f.phase)
    expect(phases[0]).toBe("walk")
    expect(phases).toContain("glow")
    expect(phases).toContain("settle")
    expect(phases[phases.length - 1]).toBe("idle")
    // Converges on the ranch center (position-driven, no overshoot).
    expect(x).toBe(0)
    expect(z).toBe(0)
    // Scale journey: baby → swell peak → juvenile settle.
    const walkFrames = frames.filter((f) => f.phase === "walk")
    for (const f of walkFrames) {
      expect(f.scale).toBeCloseTo(BABY_SCALE, 5)
      expect(f.glow).toBe(0)
    }
    const glowFrames = frames.filter((f) => f.phase === "glow")
    expect(glowFrames.length).toBeGreaterThan(0)
    const peak = Math.max(...glowFrames.map((f) => f.scale))
    expect(peak).toBeGreaterThan(BABY_SCALE)
    // Exactly one swap frame, and it happens in the settle phase.
    const swaps = frames.filter((f) => f.swap)
    expect(swaps.length).toBe(1)
    expect(swaps[0]?.phase).toBe("settle")
    // Settle decays onto the juvenile scale and the glow fades out.
    const settleFrames = frames.filter((f) => f.phase === "settle")
    const lastSettle = settleFrames[settleFrames.length - 1]
    expect(lastSettle?.scale).toBeCloseTo(JUVENILE_SCALE, 5)
    expect(lastSettle?.glow).toBeCloseTo(0, 5)
    // Idle is inert: the scene takes the static stage scale back.
    const idle = m.advance(0, 0, 1 / 60)
    expect(idle.active).toBe(false)
    expect(idle.swap).toBe(false)
  })

  test("reduced motion swaps in place on the first frame, no travel or glow", () => {
    const m = createEvolutionCeremony()
    const { frames, x, z } = run(
      m,
      { x: 2.5, z: -1.5, yaw: 1.2 },
      { reduced: true },
    )
    for (const f of frames) {
      expect(f.glow).toBe(0)
    }
    // No travel: the machine starts from the given pose and stays there.
    expect(x).toBe(2.5)
    expect(z).toBe(-1.5)
    const swaps = frames.filter((f) => f.swap)
    expect(swaps.length).toBe(1)
    const last = frames[frames.length - 1]
    expect(last?.phase).toBe("idle")
    expect(last?.scale).toBeCloseTo(JUVENILE_SCALE, 5)
  })

  test("stageScale maps every life stage", () => {
    expect(stageScale("baby")).toBe(BABY_SCALE)
    expect(stageScale("juvenile")).toBe(JUVENILE_SCALE)
    expect(stageScale("champion")).toBe(CHAMPION_SCALE)
    // The champion stands grander than the juvenile, same holder contract.
    expect(CHAMPION_SCALE).toBeGreaterThan(JUVENILE_SCALE)
  })

  test("the champion ceremony starts at the juvenile scale and settles at the champion scale", () => {
    const m = createEvolutionCeremony()
    const { frames } = run(
      m,
      { x: 3, z: -4, yaw: 0.7 },
      {
        fromScale: JUVENILE_SCALE,
        toScale: CHAMPION_SCALE,
      },
    )
    const walkFrames = frames.filter((f) => f.phase === "walk")
    for (const f of walkFrames) {
      expect(f.scale).toBeCloseTo(JUVENILE_SCALE, 5)
    }
    const settleFrames = frames.filter((f) => f.phase === "settle")
    const lastSettle = settleFrames[settleFrames.length - 1]
    expect(lastSettle?.scale).toBeCloseTo(CHAMPION_SCALE, 5)
    // The glow still swells above the start scale — a grander pulse.
    const glowFrames = frames.filter((f) => f.phase === "glow")
    const peak = Math.max(...glowFrames.map((f) => f.scale))
    expect(peak).toBeGreaterThan(JUVENILE_SCALE)
  })

  test("reduced-motion champion ceremony swaps in place at the champion scale", () => {
    const m = createEvolutionCeremony()
    const { frames } = run(
      m,
      { x: 1.5, z: 2, yaw: 0.4 },
      {
        reduced: true,
        fromScale: JUVENILE_SCALE,
        toScale: CHAMPION_SCALE,
      },
    )
    const swaps = frames.filter((f) => f.swap)
    expect(swaps.length).toBe(1)
    const last = frames[frames.length - 1]
    expect(last?.scale).toBeCloseTo(CHAMPION_SCALE, 5)
  })

  test("a paused tab or a huge frame step still converges (dt clamped)", () => {
    const m = createEvolutionCeremony()
    const { frames } = run(m, { x: 4, z: 4, yaw: 0 }, { dt: 5 })
    const swaps = frames.filter((f) => f.swap)
    expect(swaps.length).toBe(1)
    const last = frames[frames.length - 1]
    expect(last?.phase).toBe("idle")
    // Every scale stayed finite and ordered.
    for (const f of frames) {
      expect(Number.isFinite(f.scale)).toBe(true)
      expect(Number.isFinite(f.glow)).toBe(true)
    }
  })

  test("glow pulses rise monotonically in envelope while swelling", () => {
    const m = createEvolutionCeremony()
    const { frames } = run(m, { x: 1, z: 1, yaw: 0 })
    const glowFrames = frames.filter((f) => f.phase === "glow")
    // The scale envelope climbs frame over frame even as the glow pulses.
    for (let i = 1; i < glowFrames.length; i++) {
      const prev = glowFrames[i - 1]
      const cur = glowFrames[i]
      if (!prev || !cur) continue
      expect(cur.scale).toBeGreaterThanOrEqual(prev.scale)
    }
    expect(Math.max(...glowFrames.map((f) => f.glow))).toBeGreaterThan(0.3)
  })

  test("progress is monotonic within each phase and idle reports 1", () => {
    const m = createEvolutionCeremony()
    const { frames } = run(m, { x: 3, z: -4, yaw: 0.7 })
    for (const phase of ["walk", "glow", "settle"] as const) {
      const phaseFrames = frames.filter((f) => f.phase === phase)
      for (let i = 1; i < phaseFrames.length; i++) {
        const prev = phaseFrames[i - 1]
        const cur = phaseFrames[i]
        if (!prev || !cur) continue
        expect(cur.progress).toBeGreaterThanOrEqual(prev.progress)
      }
    }
    for (const f of frames.filter((f) => f.phase === "walk")) {
      expect(f.progress).toBe(0)
    }
    const glow = frames.filter((f) => f.phase === "glow")
    expect(glow[0]?.progress).toBeGreaterThan(0)
    expect(glow[glow.length - 1]?.progress).toBeCloseTo(1, 5)
    const settle = frames.filter((f) => f.phase === "settle")
    expect(settle[settle.length - 1]?.progress).toBeCloseTo(1, 5)
    const idle = frames[frames.length - 1]
    expect(idle?.phase).toBe("idle")
    expect(idle?.progress).toBe(1)
    // Every drive carries finite numbers (nothing NaN/Infinity leaks out).
    for (const f of frames) {
      expect(Number.isFinite(f.progress)).toBe(true)
      expect(Number.isFinite(f.scale)).toBe(true)
      expect(Number.isFinite(f.glow)).toBe(true)
    }
  })

  test("glow and settle durations are unchanged at 60fps", () => {
    const m = createEvolutionCeremony()
    const { frames } = run(
      m,
      { x: 0, z: 0, yaw: 0 },
      { dt: 1 / 60, reduced: false },
    )
    const glow = frames.filter((f) => f.phase === "glow")
    const settle = frames.filter((f) => f.phase === "settle")
    // 1.4s glow and 0.6s settle at 1/60s steps (84 + 36 frames).
    expect(glow.length).toBe(84)
    expect(settle.length).toBe(36)
    const swaps = frames.filter((f) => f.swap)
    expect(swaps.length).toBe(1)
    expect(swaps[0]?.phase).toBe("settle")
    // First settle frame is the swap frame.
    expect(swaps[0]).toBe(settle[0])
  })

  test("reduced motion still swaps on the first frame with progress 1", () => {
    const m = createEvolutionCeremony()
    const { frames } = run(m, { x: 2.5, z: -1.5, yaw: 1.2 }, { reduced: true })
    expect(frames[0]?.phase).toBe("settle")
    expect(frames[0]?.swap).toBe(true)
    expect(frames[0]?.progress).toBe(1)
    expect(frames[1]?.phase).toBe("idle")
    expect(frames[1]?.progress).toBe(1)
  })

  test("kind defaults to growth and send-off is latched through every drive", () => {
    const growth = run(createEvolutionCeremony(), { x: 2, z: 2, yaw: 0 })
    for (const f of growth.frames) expect(f.kind).toBe("growth")
    const sendOff = run(
      createEvolutionCeremony(),
      { x: 2, z: 2, yaw: 0 },
      { kind: "send-off", reduced: true },
    )
    for (const f of sendOff.frames) expect(f.kind).toBe("send-off")
    const reducedGrowth = run(
      createEvolutionCeremony(),
      { x: 2, z: 2, yaw: 0 },
      { kind: "growth", reduced: true },
    )
    for (const f of reducedGrowth.frames) expect(f.kind).toBe("growth")
  })
})
