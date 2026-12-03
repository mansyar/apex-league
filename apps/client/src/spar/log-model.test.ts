/**
 * The pure log model: consecutive repeats collapse into one count row, beats
 * that change no state are dropped, and the list stays capped with a single
 * "N earlier lines" row. No DOM: every expectation here is plain data.
 */

import { describe, expect, test } from "bun:test"
import {
  buildLogModel,
  isBookkeepingLine,
  LOG_CAP,
  toggleRow,
} from "./log-model"

/** N distinct, state-changing beats. */
const beats = (n: number, prefix = "beat"): string[] =>
  Array.from({ length: n }, (_, i) => `${prefix} ${i}`)

describe("buildLogModel — consecutive repeats (FR-5, AC-5)", () => {
  test("three identical consecutive lines collapse into one row with count 3", () => {
    const model = buildLogModel([
      "Bolt strikes Reed.",
      "Bolt strikes Reed.",
      "Bolt strikes Reed.",
    ])
    expect(model.rows).toHaveLength(1)
    expect(model.rows[0]?.count).toBe(3)
    expect(model.rows[0]?.text).toBe("Bolt strikes Reed.")
  })

  test("a different line between two identical ones breaks the run into two rows", () => {
    const model = buildLogModel([
      "Bolt strikes Reed.",
      "Reed reels — guard broken.",
      "Bolt strikes Reed.",
    ])
    expect(model.rows.map((row) => row.text)).toEqual([
      "Bolt strikes Reed.",
      "Reed reels — guard broken.",
      "Bolt strikes Reed.",
    ])
    expect(model.rows.map((row) => row.count)).toEqual([1, 1, 1])
  })

  test("a single line is one row with count 1", () => {
    const model = buildLogModel(["Reed is down!"])
    expect(model.rows).toHaveLength(1)
    expect(model.rows[0]).toMatchObject({ text: "Reed is down!", count: 1 })
  })

  test("a bookkeeping line between two identical beats does not break the run", () => {
    const model = buildLogModel([
      "Bolt strikes Reed.",
      "Bolt hesitates.",
      "Bolt strikes Reed.",
    ])
    expect(model.rows).toHaveLength(1)
    expect(model.rows[0]?.count).toBe(2)
  })

  test("members keep every original line for the expanded view", () => {
    const model = buildLogModel([
      "Reed reels from the blow.",
      "Reed is down!",
      "Reed is down!",
      "Reed is down!",
    ])
    expect(model.rows).toHaveLength(2)
    expect(model.rows[0]?.text).toBe("Reed reels from the blow.")
    expect(model.rows[1]?.lines).toEqual([
      "Reed is down!",
      "Reed is down!",
      "Reed is down!",
    ])
  })
})

describe("buildLogModel — noise (FR-6, AC-6)", () => {
  test("drops the hold line while the damage and status lines around it survive", () => {
    const model = buildLogModel([
      "Bolt hesitates.",
      "Bolt strikes Reed for 12.",
      "Bolt looses a Blaze Bolt!",
      "Blaze Bolt hits Reed for 48.",
      "Reed reels from the blow.",
    ])
    expect(model.rows.map((row) => row.text)).toEqual([
      "Bolt strikes Reed for 12.",
      "Bolt looses a Blaze Bolt!",
      "Blaze Bolt hits Reed for 48.",
      "Reed reels from the blow.",
    ])
  })

  test("a position change survives: Bolt closes in.", () => {
    const model = buildLogModel(["Bolt closes in."])
    expect(model.rows).toHaveLength(1)
    expect(model.rows[0]?.text).toBe("Bolt closes in.")
  })

  test("a special activation survives: Bolt looses a Blaze Bolt!", () => {
    const model = buildLogModel(["Bolt looses a Blaze Bolt!"])
    expect(model.rows).toHaveLength(1)
    expect(model.rows[0]?.text).toBe("Bolt looses a Blaze Bolt!")
  })

  test("a knockback survives: Reed is knocked back.", () => {
    const model = buildLogModel(["Reed is knocked back."])
    expect(model.rows).toHaveLength(1)
    expect(model.rows[0]?.text).toBe("Reed is knocked back.")
  })

  test("a stagger survives: Reed reels from the blow.", () => {
    const model = buildLogModel(["Reed reels from the blow."])
    expect(model.rows).toHaveLength(1)
    expect(model.rows[0]?.text).toBe("Reed reels from the blow.")
  })

  test("keeps KO and verdict lines", () => {
    const model = buildLogModel([
      "Reed goes down.",
      "Reed is down!",
      "Time's up. Bolt is still standing.",
    ])
    expect(model.rows.map((row) => row.text)).toEqual([
      "Reed goes down.",
      "Reed is down!",
      "Time's up. Bolt is still standing.",
    ])
  })

  test("a real continuous-engine stream drops holds and keeps the rest", () => {
    const model = buildLogModel([
      "Ember Drake closes the gap.",
      "Ember Drake holds.",
      "Ember Drake holds.",
      "Ember Drake looses Cinder Shot.",
      "Ember Drake's Cinder Shot hits.",
      "Pondskipper Grub holds.",
      "Pondskipper Grub closes the gap.",
      "Ember Drake's Spark hits.",
    ])
    expect(model.rows.map((row) => row.text)).toEqual([
      "Ember Drake closes the gap.",
      "Ember Drake looses Cinder Shot.",
      "Ember Drake's Cinder Shot hits.",
      "Pondskipper Grub closes the gap.",
      "Ember Drake's Spark hits.",
    ])
  })

  test("a real-template stream keeps every line except the hold, in order", () => {
    const model = buildLogModel([
      "Bolt closes in.",
      "Bolt hesitates.",
      "Bolt strikes Reed for 12.",
      "Bolt looses a Blaze Bolt!",
      "Blaze Bolt misses Reed.",
      "Blaze Bolt hits Reed for 48.",
      "Reed reels from the blow.",
      "Reed is knocked back.",
      "Reed is down!",
      "Time's up. Bolt is still standing.",
    ])
    expect(model.rows.map((row) => row.text)).toEqual([
      "Bolt closes in.",
      "Bolt strikes Reed for 12.",
      "Bolt looses a Blaze Bolt!",
      "Blaze Bolt misses Reed.",
      "Blaze Bolt hits Reed for 48.",
      "Reed reels from the blow.",
      "Reed is knocked back.",
      "Reed is down!",
      "Time's up. Bolt is still standing.",
    ])
  })

  test("isBookkeepingLine names only the hold beat", () => {
    expect(isBookkeepingLine("Bolt hesitates.")).toBe(true)
    // The continuous engine (spar and cup) spells the same hold `holds.`
    expect(isBookkeepingLine("Ember Drake holds.")).toBe(true)

    expect(isBookkeepingLine("Ember Drake closes the gap.")).toBe(false)
    expect(isBookkeepingLine("Bolt closes in.")).toBe(false)
    expect(isBookkeepingLine("Bolt looses a Blaze Bolt!")).toBe(false)
    expect(isBookkeepingLine("Bolt strikes Reed for 12.")).toBe(false)
    expect(isBookkeepingLine("Blaze Bolt hits Reed for 48.")).toBe(false)
    expect(isBookkeepingLine("Blaze Bolt misses Reed.")).toBe(false)
    expect(isBookkeepingLine("Reed reels from the blow.")).toBe(false)
    expect(isBookkeepingLine("Reed is knocked back.")).toBe(false)
    expect(isBookkeepingLine("Reed is down!")).toBe(false)
    expect(isBookkeepingLine("Time's up. Bolt is still standing.")).toBe(false)
  })
})

describe("buildLogModel — cap (FR-7, AC-7)", () => {
  test("more than the cap keeps exactly the cap of newest rows plus one earlier row", () => {
    const model = buildLogModel(beats(LOG_CAP + 5))
    expect(model.rows).toHaveLength(LOG_CAP + 1)
    const [earlier, ...content] = model.rows
    expect(earlier).toMatchObject({
      text: "5 earlier lines",
      count: 5,
      earlier: true,
    })
    expect(content).toHaveLength(LOG_CAP)
    expect(content[0]?.text).toBe("beat 5")
    expect(content[content.length - 1]?.text).toBe(`beat ${LOG_CAP + 4}`)
    expect(model.earlier).toBe(5)
  })

  test("cap-1 lines produce no earlier row", () => {
    const model = buildLogModel(beats(LOG_CAP - 1))
    expect(model.rows).toHaveLength(LOG_CAP - 1)
    expect(model.rows.some((row) => row.earlier)).toBe(false)
    expect(model.earlier).toBe(0)
  })

  test("exactly at the cap there is nothing to stand in for", () => {
    const model = buildLogModel(beats(LOG_CAP))
    expect(model.rows).toHaveLength(LOG_CAP)
    expect(model.rows.some((row) => row.earlier)).toBe(false)
  })

  test("trimming removes whole rows, never part of a collapsed group", () => {
    const withinCap = buildLogModel([...beats(LOG_CAP - 1), "Z", "Z", "Z"])
    expect(withinCap.rows).toHaveLength(LOG_CAP)
    expect(withinCap.rows[withinCap.rows.length - 1]).toMatchObject({
      text: "Z",
      count: 3,
    })

    const overCap = buildLogModel([...beats(LOG_CAP - 1), "Z", "Z", "Z", "W"])
    expect(overCap.earlier).toBe(1)
    expect(overCap.rows).toHaveLength(LOG_CAP + 1)
    const zRow = overCap.rows[overCap.rows.length - 2]
    expect(zRow).toMatchObject({ text: "Z", count: 3 })
    expect(zRow?.lines).toEqual(["Z", "Z", "Z"])
    expect(overCap.rows[overCap.rows.length - 1]).toMatchObject({
      text: "W",
      count: 1,
    })
  })

  test("the earlier row counts the lines behind a trimmed collapsed group", () => {
    const model = buildLogModel([
      "Bolt strikes Reed.",
      "Bolt strikes Reed.",
      "Bolt strikes Reed.",
      ...beats(LOG_CAP),
    ])
    expect(model.rows).toHaveLength(LOG_CAP + 1)
    expect(model.rows[0]).toMatchObject({
      text: "3 earlier lines",
      count: 3,
      earlier: true,
    })
  })
})

describe("buildLogModel — row ids (stable prefix)", () => {
  test("appending a line does not renumber the rows already on screen", () => {
    const before = buildLogModel(["a", "b", "a"])
    const after = buildLogModel(["a", "b", "a", "c"])
    expect(after.rows.slice(0, 3).map((row) => row.id)).toEqual(
      before.rows.map((row) => row.id),
    )
  })

  test("a repeat extends the same row instead of creating a new id", () => {
    const one = buildLogModel(["a"])
    const two = buildLogModel(["a", "a"])
    expect(two.rows[0]?.id).toBe(one.rows[0]?.id)
    expect(two.rows[0]?.count).toBe(2)
  })

  test("trimming shifts no surviving id", () => {
    const full = buildLogModel(beats(LOG_CAP))
    const trimmed = buildLogModel(beats(LOG_CAP + 1))
    // `beat 0` falls to the earlier row; every row still on screen keeps its id.
    expect(trimmed.rows[0]?.earlier).toBe(true)
    const kept = trimmed.rows.slice(1)
    const stillThere = full.rows.slice(1)
    expect(kept.slice(0, stillThere.length).map((row) => row.id)).toEqual(
      stillThere.map((row) => row.id),
    )
  })
})

describe("expanded state (FR-5, P1.T1.3)", () => {
  test("toggleRow flips one row's pure state and leaves every other row alone", () => {
    const model = buildLogModel(["a", "a", "a", "b"])
    const [repeat, single] = model.rows
    if (!repeat || !single) throw new Error("expected two rows")

    const open = toggleRow(model, repeat.id)
    expect(open.expanded).toEqual({ [repeat.id]: true })
    expect(open.rows).toEqual(model.rows)

    const closed = toggleRow(open, repeat.id)
    expect(closed.expanded).toEqual({ [repeat.id]: false })

    const other = toggleRow(model, single.id)
    expect(other.expanded).toEqual({ [single.id]: true })
  })

  test("expanding yields the original member lines", () => {
    const model = buildLogModel(["a", "a", "a"])
    const row = model.rows[0]
    if (!row) throw new Error("expected a row")
    const open = toggleRow(model, row.id)
    expect(open.expanded[row.id]).toBe(true)
    expect(row.count).toBe(3)
    expect(row.lines).toEqual(["a", "a", "a"])
  })

  test("a repeat arriving after expansion keeps the row expanded and its count true", () => {
    const base = buildLogModel(["a", "a"])
    const row = base.rows[0]
    if (!row) throw new Error("expected a row")
    const open = toggleRow(base, row.id)
    const grown = buildLogModel(["a", "a", "a"], open.expanded)
    expect(grown.rows).toHaveLength(1)
    expect(grown.rows[0]?.count).toBe(3)
    expect(grown.rows[0]?.lines).toEqual(["a", "a", "a"])
    expect(grown.expanded[row.id]).toBe(true)
  })
})
