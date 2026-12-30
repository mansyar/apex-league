/**
 * Battle HUD (Espresso Trailkeeper): fighter plates over the fight — crest,
 * name/doctrine/rule, HP readout and bars, the VS rangefinder, context line,
 * announcer lower-third and verdict stamp. Read-only furniture driven by the
 * same `PlaybackStep` stream the staging consumes, so the HUD cannot
 * contradict the resolver. Pure model/helpers live in battleHudParts.ts and
 * stay re-exported here.
 */
import type { PlaybackStep, TelemetryFrame } from "@apex/sim"
import {
  type BattleTelemetryPopupInput,
  createBattleTelemetryOverlay,
} from "./battle-telemetry"
import type { CutInView, ViewportAnchor } from "./battle-telemetry-parts"
import {
  type BattleHudFighter,
  buildBattleContext,
  chevronsFor,
  hitReaction,
  hpFraction,
  isMovementFiller,
  LOW_HP_FRACTION,
  plateName,
  RANGE_LABELS,
  type RangeState,
  rangeAfterStep,
  rangeFromGapMm,
  shouldAnnounceLine,
  subBarState,
} from "./battleHudParts"
import { crestGlyph, elementHue } from "./element"
import { buildStampView } from "./verdict/stamp"

export {
  type BattleHudFighter,
  CALLOUT_HOLD_STEPS,
  chevronsFor,
  hitReaction,
  hpFraction,
  isMovementFiller,
  meterFraction,
  plateName,
  type RangeState,
  rangeAfterStep,
  rangeFromGapMm,
  type SubBarState,
  shouldAnnounceLine,
  subBarState,
} from "./battleHudParts"

export interface BattleHud {
  /** Frame the fight: crests, names, full HP bars, hold range. */
  show(fight: { owned: BattleHudFighter; rival: BattleHudFighter }): void
  /** Show the context line above the plates (empty hides it). */
  setContext(text: string): void
  /** Sync bars, jolts, rangefinder, and lower-third to one playback step. */
  update(step: PlaybackStep): void
  /** Drive the VS rangefinder from the live stream's center gap (mm). */
  updateRange(gapMm: number): void
  /** Reveal and sync poise & stamina micro-bars on both fighter plates. */
  updateMeters?(owned: TelemetryFrame, rival: TelemetryFrame): void
  /** Spawn one projected floating combat popup inside the telemetry overlay. */
  showTelemetryPopup?(input: BattleTelemetryPopupInput): void
  /** Show one element-tinted special move cut-in banner above the caster. */
  showCutIn?(cutIn: CutInView, anchor: ViewportAnchor): void
  /** Clear active floating popups and move cut-in banners. */
  clearTelemetry?(): void
  /** Land the verdict as a broadcast stamp over the arena. */
  stamp(title: string, sub: string): void
  /** Clear the stamp (replay). */
  hideStamp(): void
  /** Strip the HUD (panel closed, back to the ranch). */
  hide(): void
}

/**
 * Restart a one-shot CSS animation on `el` by dropping `cls`, forcing a
 * reflow, and re-adding it — the same trick the lower-third already uses.
 */
const replayClass = (el: HTMLElement, cls: string): void => {
  el.classList.remove(cls)
  void el.offsetWidth
  el.classList.add(cls)
}

/** Build the HUD (context line, plates, lower third, verdict stamp) and
 *  prepend it to the host overlay; derives everything from the PlaybackStep
 *  stream the surface already renders. */
export function createBattleHud(overlay: HTMLElement): BattleHud {
  const root = document.createElement("div")
  root.className = "battle-hud"

  const context = buildBattleContext()

  // --- placard ---------------------------------------------------------
  const top = document.createElement("div")
  top.className = "battle-hud-top"

  const center = document.createElement("div")
  center.className = "battle-hud-center kit-surface"
  const vs = document.createElement("span")
  vs.className = "battle-hud-vs"
  vs.textContent = "VS"
  const rangeChip = document.createElement("span")
  rangeChip.className = "battle-hud-range"
  const rangeLabel = document.createElement("span")
  rangeLabel.className = "battle-hud-range-label"
  const chevronRow = document.createElement("span")
  chevronRow.className = "battle-hud-chevrons"
  const chevrons: HTMLElement[] = []
  for (let i = 0; i < 3; i++) {
    const chevron = document.createElement("span")
    chevron.className = "battle-hud-chevron"
    chevron.textContent = "▲"
    chevrons.push(chevron)
    chevronRow.append(chevron)
  }
  rangeChip.append(rangeLabel, chevronRow)
  center.append(vs, rangeChip)

  // --- lower-third -----------------------------------------------------
  const lower = document.createElement("div")
  lower.className = "battle-hud-lower"
  const lowerTab = document.createElement("span")
  lowerTab.className = "battle-hud-lower-tab"
  lowerTab.textContent = "Apex feed"
  const line = document.createElement("span")
  line.className = "battle-hud-line kit-surface"
  // Fight narration lives here while the log is collapsed, so keep it
  // audible to assistive tech too.
  line.setAttribute("aria-live", "polite")
  lower.append(lowerTab, line)

  // --- verdict stamp ---------------------------------------------------
  // Announced as a status change: screen readers hear the verdict even
  // though the panel (and the log inside it) is hidden during fights.
  const {
    root: stamp,
    title: stampTitle,
    sub: stampSub,
  } = buildStampView(
    {
      root: "battle-stamp",
      title: "battle-stamp-title",
      rule: "battle-stamp-rule",
      sub: "battle-stamp-sub",
    },
    { announce: true },
  )

  root.append(context, top, lower)
  const telemetryOverlay = createBattleTelemetryOverlay(root)
  root.append(stamp)
  // Prepend so the panel (a later positioned sibling) paints above the
  // HUD where their boxes ever meet.
  overlay.prepend(root)

  interface Side {
    el: HTMLDivElement
    fill: HTMLDivElement
    lag: HTMLDivElement
    subbars: HTMLDivElement
    poiseRow: HTMLDivElement
    poiseBar: HTMLDivElement
    poiseFill: HTMLDivElement
    poiseTag: HTMLElement
    staminaFill: HTMLDivElement
    num: HTMLElement
    name: string
    key: string
    maxHp: number
    /** Previous fill fraction, so the lag chunk can restart its drain. */
    prevFraction: number
    /** Last known raw HP, so victims are detected by an actual drop. */
    lastHp: number
  }
  const sides: Record<"owned" | "rival", Side | null> = {
    owned: null,
    rival: null,
  }
  let rangeState: RangeState = "hold"
  /** True once the live stream owns the rangefinder (FR-5). */
  let streamRange = false
  /** Fight-time tick of the last impact/break callout (1.2 s hold). */
  let lastCalloutTick = -Infinity

  const buildSide = (f: BattleHudFighter, mirror: boolean): Side => {
    const el = document.createElement("div")
    el.className = mirror
      ? "battle-plate battle-plate-right kit-surface"
      : "battle-plate battle-plate-left kit-surface"

    const crest = document.createElement("span")
    crest.className = "battle-crest kit-hex"
    crest.style.setProperty("--hue", String(elementHue(f.element)))
    crest.innerHTML = crestGlyph(f.element)

    const body = document.createElement("div")
    body.className = "battle-plate-body"

    const nameRow = document.createElement("div")
    nameRow.className = "battle-plate-head"
    const name = document.createElement("span")
    name.className = "battle-hud-name"
    name.textContent = plateName(f)
    const readout = document.createElement("span")
    readout.className = "battle-hp-readout"
    const num = document.createElement("span")
    num.className = "battle-hp-num"
    num.textContent = String(f.maxHp)
    const max = document.createElement("span")
    max.className = "battle-hp-max"
    max.textContent = ` / ${f.maxHp} HP`
    readout.append(num, max)
    nameRow.append(name, readout)

    const bar = document.createElement("div")
    bar.className = "battle-hp-bar"
    const fill = document.createElement("div")
    fill.className = "battle-hp-fill"
    fill.style.setProperty("--hue", String(elementHue(f.element)))
    const lag = document.createElement("div")
    lag.className = "battle-hp-lag"
    fill.style.width = "100%"
    lag.style.width = "100%"
    bar.append(lag, fill)

    const subbars = document.createElement("div")
    subbars.className = "battle-subbars is-hidden"
    const poiseRow = document.createElement("div")
    poiseRow.className = "battle-subbar-row battle-poise-row"
    const poiseBar = document.createElement("div")
    poiseBar.className = "battle-subbar battle-poise-bar"
    poiseBar.setAttribute("data-broken", "false")
    const poiseFill = document.createElement("div")
    poiseFill.className = "battle-subbar-fill battle-poise-fill"
    poiseFill.style.width = "100%"
    poiseBar.append(poiseFill)
    const poiseTag = document.createElement("span")
    poiseTag.className = "battle-poise-tag"
    poiseTag.textContent = ""
    poiseRow.append(poiseBar, poiseTag)

    const staminaRow = document.createElement("div")
    staminaRow.className = "battle-subbar-row battle-stamina-row"
    const staminaBar = document.createElement("div")
    staminaBar.className = "battle-subbar battle-stamina-bar"
    const staminaFill = document.createElement("div")
    staminaFill.className = "battle-subbar-fill battle-stamina-fill"
    staminaFill.style.width = "100%"
    staminaBar.append(staminaFill)
    staminaRow.append(staminaBar)
    subbars.append(poiseRow, staminaRow)

    body.append(nameRow, bar, subbars)
    // Mirror plates hang their crest off the outside edge, like the mock.
    if (mirror) el.append(body, crest)
    else el.append(crest, body)
    return {
      el,
      fill,
      lag,
      subbars,
      poiseRow,
      poiseBar,
      poiseFill,
      poiseTag,
      staminaFill,
      num,
      name: f.name,
      key: f.key,
      maxHp: f.maxHp,
      prevFraction: 1,
      lastHp: f.maxHp,
    }
  }

  const applySubBars = (side: Side, frame: TelemetryFrame): void => {
    const state = subBarState(frame)
    side.subbars.classList.remove("is-hidden")
    side.poiseFill.style.width = `${state.poisePct * 100}%`
    side.staminaFill.style.width = `${state.staminaPct * 100}%`
    side.poiseRow.classList.toggle("battle-poise-broken", state.broken)
    side.poiseBar.classList.toggle("battle-poise-broken", state.broken)
    side.poiseBar.setAttribute("data-broken", String(state.broken))
    side.poiseTag.textContent = state.broken ? "BROKEN" : ""
  }

  /** Damage-lag choreography: the main fill snaps down, the pale chunk
   *  restarts from the previous HP and drains away a beat later. */
  const applyHp = (side: Side, hp: number): void => {
    const fraction = hpFraction(hp, side.maxHp)
    // HP never heals, so an unchanged value means this side wasn't
    // involved in the event — keep the bar and its pop still.
    if (fraction === side.prevFraction) return
    side.fill.style.width = `${fraction * 100}%`
    side.fill.classList.toggle("battle-hud-low", fraction < LOW_HP_FRACTION)
    // The lag chunk restarts from the previous fill with its transition
    // suspended, then drains to the new value on its delayed easing.
    side.lag.style.transition = "none"
    side.lag.style.width = `${side.prevFraction * 100}%`
    void side.lag.offsetWidth
    side.lag.style.transition = ""
    side.lag.style.width = `${fraction * 100}%`
    side.lag.classList.toggle("battle-hud-low", fraction < LOW_HP_FRACTION)
    side.prevFraction = fraction
    side.lastHp = hp
    replayClass(side.num, "battle-hp-pop")
    side.num.textContent = String(Math.max(0, hp))
  }

  /** Jolt the plate(s) the step actually hit: the victim is whichever
   *  side's HP dropped this step — no display-name matching, so a mirror
   *  match jolts exactly one plate. */
  const joltVictims = (
    victims: readonly { side: Side; joltClass: string }[],
    reaction: { jolt: boolean; kick: boolean },
  ): void => {
    if (!reaction.jolt) return
    for (const { side, joltClass } of victims) {
      replayClass(side.el, joltClass)
    }
    if (reaction.kick) replayClass(top, "battle-hud-kick")
  }

  const applyRange = (): void => {
    const lit = chevronsFor(rangeState)
    chevrons.forEach((chevron, i) => {
      chevron.classList.toggle("battle-hud-chevron-lit", i < lit)
    })
    rangeLabel.textContent = RANGE_LABELS[rangeState]
  }

  /** Restart the lower-third's entrance animation on every new line. */
  const setLine = (text: string): void => {
    line.classList.remove("battle-hud-line-in")
    void line.offsetWidth // reflow so the animation genuinely restarts
    line.textContent = text
    line.classList.add("battle-hud-line-in")
  }

  return {
    setContext(text) {
      context.textContent = text
    },
    show(fight) {
      top.replaceChildren()
      const ownedSide = buildSide(fight.owned, false)
      const rivalSide = buildSide(fight.rival, true)
      // Mock order: left plate, VS chip, right plate.
      top.append(ownedSide.el, center, rivalSide.el)
      center.replaceChildren(vs, rangeChip)
      sides.owned = ownedSide
      sides.rival = rivalSide
      rangeState = "hold"
      streamRange = false
      lastCalloutTick = -Infinity
      applyRange()
      line.textContent = ""
      telemetryOverlay.clear()
      stamp.classList.remove("battle-stamp-in")
      stamp.classList.remove("battle-stamp-show")
      root.style.display = ""
    },
    update(step) {
      const reaction = hitReaction(step.damage)
      const victims: { side: Side; joltClass: string }[] = []
      for (const [side, joltClass] of [
        [sides.owned, "battle-plate-jolt-left"],
        [sides.rival, "battle-plate-jolt-right"],
      ] as const) {
        if (!side) continue
        const hp = step.hpAfter[side.key]
        if (hp === undefined) continue
        if (hp < side.lastHp) victims.push({ side, joltClass })
        applyHp(side, hp)
      }
      joltVictims(victims, reaction)
      if (!streamRange) {
        rangeState = rangeAfterStep(step.kind, rangeState)
        applyRange()
      }
      if (!isMovementFiller(step.line)) lastCalloutTick = step.tick
      if (shouldAnnounceLine(step.line, step.tick, lastCalloutTick)) {
        setLine(step.line)
      }
    },
    updateRange(gapMm) {
      streamRange = true
      rangeState = rangeFromGapMm(gapMm)
      applyRange()
    },
    updateMeters(owned, rival) {
      if (sides.owned) applySubBars(sides.owned, owned)
      if (sides.rival) applySubBars(sides.rival, rival)
    },
    showTelemetryPopup(input) {
      telemetryOverlay.showPopup(input)
    },
    showCutIn(cutIn, anchor) {
      telemetryOverlay.showCutIn(cutIn, anchor)
    },
    clearTelemetry() {
      telemetryOverlay.clear()
    },
    stamp(title, sub) {
      stampTitle.textContent = title
      stampSub.textContent = sub
      stamp.classList.add("battle-stamp-show")
      replayClass(stamp, "battle-stamp-in")
    },
    hideStamp() {
      stamp.classList.remove("battle-stamp-show")
      stamp.classList.remove("battle-stamp-in")
    },
    hide() {
      telemetryOverlay.clear()
      root.style.display = "none"
      sides.owned = null
      sides.rival = null
    },
  }
}
