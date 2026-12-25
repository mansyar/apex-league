/**
 * Protocol parsing is the first line of defence (FR-1, AC-1): malformed,
 * unknown, stale-version and oversized frames must be rejected as typed errors
 * and must never throw. Every case here drives the pure helpers directly.
 */

import { describe, expect, test } from "bun:test"
import { DOCTRINE_IDS } from "../battle"
import { parseMessage, validateMessage } from "./parse"
import {
  LIVE_ERROR_CODES,
  LIVE_PROTOCOL_VERSION,
  type LiveFighterCast,
  MAX_MESSAGE_CHARS,
  MAX_PASSPHRASE_CHARS,
  MAX_TRIGGERS,
} from "./types"

function json(value: unknown): string {
  return JSON.stringify(value)
}

const CREATE = {
  v: LIVE_PROTOCOL_VERSION,
  kind: "create",
  code: "APEX19",
  trainerId: "trainer-1",
  passphrase: "correct horse battery",
}

const FIGHTER_A: LiveFighterCast = {
  trainerId: "trainer-1",
  name: "Ember",
  speciesId: "fire_drake",
  archetypeId: "draconic",
  element: "fire",
  stage: "juvenile",
  branch: "ember_lancer",
  seed: 42,
  affinity: "wind",
}

const FIGHTER_B: LiveFighterCast = {
  trainerId: "trainer-2",
  name: "Brook",
  speciesId: "water_axolotl",
  archetypeId: "axolotl",
  element: "water",
  stage: "baby",
  branch: null,
  seed: 99,
  affinity: null,
}

const START = {
  v: LIVE_PROTOCOL_VERSION,
  kind: "start",
  code: "APEX19",
  seed: 123456,
  fighters: [FIGHTER_A, FIGHTER_B],
}

describe("parseMessage", () => {
  test("accepts every valid client message kind", () => {
    const frames: unknown[] = [
      CREATE,
      {
        v: LIVE_PROTOCOL_VERSION,
        kind: "join",
        code: "APEX19",
        trainerId: "t2",
        passphrase: "long enough",
      },
      {
        v: LIVE_PROTOCOL_VERSION,
        kind: "ready",
        code: "APEX19",
        trainerId: "t2",
      },
      {
        v: LIVE_PROTOCOL_VERSION,
        kind: "intent",
        seq: 3,
        intent: { doctrine: DOCTRINE_IDS[0], triggers: ["basic"] },
      },
      {
        v: LIVE_PROTOCOL_VERSION,
        kind: "intent",
        seq: 4,
        intent: { doctrine: null, triggers: [] },
      },
    ]
    for (const frame of frames) {
      const outcome = parseMessage(json(frame))
      expect(outcome.ok).toBe(true)
    }
  })

  test("accepts the server message kinds too", () => {
    const stream = {
      steps: 1,
      stepMs: 20,
      bounds: { minX: -1, maxX: 1, minZ: -1, maxZ: 1 },
      keys: ["a", "b"],
      data: { length: 18, 0: 0 },
    }
    const startOutcome = parseMessage(json(START))
    expect(startOutcome.ok).toBe(true)
    if (startOutcome.ok && startOutcome.message.kind === "start") {
      expect(startOutcome.message.code).toBe("APEX19")
      expect(startOutcome.message.seed).toBe(123456)
      expect(startOutcome.message.fighters).toEqual([FIGHTER_A, FIGHTER_B])
    }
    expect(
      parseMessage(
        json({
          v: LIVE_PROTOCOL_VERSION,
          kind: "snapshot",
          code: "APEX19",
          step: 2,
          elapsedMs: 40,
          stream,
        }),
      ).ok,
    ).toBe(true)
    expect(
      parseMessage(
        json({
          v: LIVE_PROTOCOL_VERSION,
          kind: "verdict",
          code: "APEX19",
          reason: "ko",
          winnerSeat: 0,
          result: null,
        }),
      ).ok,
    ).toBe(true)
    expect(
      parseMessage(
        json({
          v: LIVE_PROTOCOL_VERSION,
          kind: "error",
          code: "room_full",
          detail: "no seat",
        }),
      ).ok,
    ).toBe(true)
    expect(
      parseMessage(
        json({
          v: LIVE_PROTOCOL_VERSION,
          kind: "error",
          code: "no_save",
          detail: "missing save",
        }),
      ).ok,
    ).toBe(true)
    expect(
      parseMessage(
        json({
          v: LIVE_PROTOCOL_VERSION,
          kind: "error",
          code: "invalid_save",
          detail: "bad save",
        }),
      ).ok,
    ).toBe(true)
  })

  test("rejects v1 frames and any other wrong version with bad_version", () => {
    for (const version of [1, LIVE_PROTOCOL_VERSION + 1]) {
      const outcome = parseMessage(json({ ...CREATE, v: version }))
      expect(outcome.ok).toBe(false)
      if (!outcome.ok) expect(outcome.error).toBe(LIVE_ERROR_CODES.badVersion)
    }
    const v1Start = parseMessage(json({ ...START, v: 1 }))
    expect(v1Start.ok).toBe(false)
    if (!v1Start.ok) expect(v1Start.error).toBe(LIVE_ERROR_CODES.badVersion)
  })

  test("rejects malformed start frames", () => {
    const malformedStarts: unknown[] = [
      { ...START, code: "bad" },
      { ...START, seed: -1 },
      { ...START, seed: 1.5 },
      { ...START, seed: 0x100000000 },
      { ...START, fighters: [FIGHTER_A] },
      { ...START, fighters: [FIGHTER_A, FIGHTER_B, FIGHTER_A] },
      { ...START, fighters: [FIGHTER_A, null] },
      { ...START, fighters: [{ ...FIGHTER_A, trainerId: "" }, FIGHTER_B] },
      { ...START, fighters: [{ ...FIGHTER_A, name: "" }, FIGHTER_B] },
      { ...START, fighters: [{ ...FIGHTER_A, speciesId: "" }, FIGHTER_B] },
      { ...START, fighters: [{ ...FIGHTER_A, archetypeId: "" }, FIGHTER_B] },
      { ...START, fighters: [{ ...FIGHTER_A, element: "void" }, FIGHTER_B] },
      { ...START, fighters: [{ ...FIGHTER_A, stage: "elder" }, FIGHTER_B] },
      { ...START, fighters: [{ ...FIGHTER_A, branch: "" }, FIGHTER_B] },
      { ...START, fighters: [{ ...FIGHTER_A, seed: -5 }, FIGHTER_B] },
      { ...START, fighters: [{ ...FIGHTER_A, seed: 1.2 }, FIGHTER_B] },
      { ...START, fighters: [{ ...FIGHTER_A, seed: 0x100000000 }, FIGHTER_B] },
      { ...START, fighters: [{ ...FIGHTER_A, affinity: "ice" }, FIGHTER_B] },
      { ...START, fighters: [{ ...FIGHTER_A, affinity: "fire" }, FIGHTER_B] },
    ]
    for (const frame of malformedStarts) {
      const outcome = parseMessage(json(frame))
      expect(outcome.ok).toBe(false)
      if (!outcome.ok) expect(outcome.error).toBe(LIVE_ERROR_CODES.malformed)
    }
  })

  test("strips extra fields from start fighter casts", () => {
    const outcome = parseMessage(
      json({
        ...START,
        fighters: [{ ...FIGHTER_A, passphrase: "secret" }, FIGHTER_B],
      }),
    )
    expect(outcome.ok).toBe(true)
    if (outcome.ok && outcome.message.kind === "start") {
      expect("passphrase" in outcome.message.fighters[0]).toBe(false)
    }
  })

  test("rejects unknown kinds without throwing", () => {
    const outcome = parseMessage(json({ ...CREATE, kind: "teleport" }))
    expect(outcome.ok).toBe(false)
    if (!outcome.ok) expect(outcome.error).toBe(LIVE_ERROR_CODES.unknownKind)
  })

  test("rejects malformed JSON and non-objects", () => {
    for (const raw of ["{", "null", "[]", '"hello"', "42"]) {
      const outcome = parseMessage(raw)
      expect(outcome.ok).toBe(false)
      if (!outcome.ok) expect(outcome.error).toBe(LIVE_ERROR_CODES.malformed)
    }
  })

  test("rejects oversized frames before parsing them", () => {
    const raw = `"${"x".repeat(MAX_MESSAGE_CHARS)}"`
    const outcome = parseMessage(raw)
    expect(outcome.ok).toBe(false)
    if (!outcome.ok) expect(outcome.error).toBe(LIVE_ERROR_CODES.oversized)
  })

  test("rejects oversized or missing claim fields", () => {
    expect(
      parseMessage(
        json({ ...CREATE, passphrase: "x".repeat(MAX_PASSPHRASE_CHARS + 1) }),
      ).ok,
    ).toBe(false)
    expect(parseMessage(json({ ...CREATE, code: "abc" })).ok).toBe(false)
    expect(parseMessage(json({ ...CREATE, trainerId: "" })).ok).toBe(false)
  })

  test("rejects bad intents: negative seq, unknown doctrine, oversized triggers", () => {
    const good = {
      v: LIVE_PROTOCOL_VERSION,
      kind: "intent",
      seq: 1,
      intent: { doctrine: null, triggers: [] },
    }
    expect(parseMessage(json({ ...good, seq: -1 })).ok).toBe(false)
    expect(parseMessage(json({ ...good, seq: 1.5 })).ok).toBe(false)
    expect(
      parseMessage(
        json({ ...good, intent: { doctrine: "not-a-doctrine", triggers: [] } }),
      ).ok,
    ).toBe(false)
    expect(
      parseMessage(
        json({
          ...good,
          intent: {
            doctrine: null,
            triggers: Array.from({ length: MAX_TRIGGERS + 1 }, () =>
              "x".repeat(10),
            ),
          },
        }),
      ).ok,
    ).toBe(false)
  })

  test("validateMessage never throws on hostile inputs", () => {
    const hostile: unknown[] = [
      undefined,
      null,
      0,
      "x",
      [],
      {},
      { v: LIVE_PROTOCOL_VERSION },
      { v: LIVE_PROTOCOL_VERSION, kind: "intent" },
      {
        v: LIVE_PROTOCOL_VERSION,
        kind: "create",
        code: {},
        trainerId: [],
        passphrase: null,
      },
      { v: LIVE_PROTOCOL_VERSION, kind: "error", code: "unknown", detail: "" },
      {
        v: LIVE_PROTOCOL_VERSION,
        kind: "verdict",
        code: "APEX19",
        reason: "nuke",
        winnerSeat: 0,
        result: null,
      },
      { v: LIVE_PROTOCOL_VERSION, kind: "start" },
    ]
    for (const value of hostile) {
      expect(() => validateMessage(value)).not.toThrow()
      expect(validateMessage(value).ok).toBe(false)
    }
  })
})
