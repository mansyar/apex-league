/// <reference lib="dom" />
/**
 * In-process browser actions for the ranch, accordion, modal and cup scenarios.
 *
 * These used to be generated JavaScript source strings written to the evidence
 * directory and executed through a child CLI. They are now plain async
 * functions over the injectable `PageLike` adapter: same real locator clicks,
 * same waits, same timeouts, but no generated files and no child process.
 */

import { accordionOrders } from "./action-accordion"
import { playCup } from "./action-cup"
import {
  advanceDays,
  advanceToCup,
  assignTraining,
  dailyRoutine,
} from "./action-daily"
import {
  advanceDay,
  clickScrim,
  cupSpeed,
  openDetail,
  openLineage,
  openPicker,
  playFullCup,
} from "./action-misc"
import type { ActionOutcome } from "./action-outcome"
import {
  clickLabel,
  clickLabelWithMore,
  focusHiddenControl,
  focusSwap,
  panelClose,
  panelOpen,
} from "./action-panels"
import type { PageLike } from "./browser"
import { dismissCallout } from "./callout"

/**
 * The care action picks the first dock row that is enabled (neither natively
 * `disabled` nor `aria-disabled="true"`), rather than a species or a fixed
 * button label.
 */
export async function careAction(
  page: PageLike,
): Promise<{ index: number; state: string }> {
  const buttons = page.locator(".compass-ribbon .care-btn")
  const count = await buttons.count()
  for (let index = 0; index < count; index += 1) {
    const button = buttons.nth(index)
    const disabled =
      (await button.isDisabled()) ||
      (await button.getAttribute("aria-disabled")) === "true"
    if (disabled) continue
    const state =
      (await button.getAttribute("data-reason")) ??
      (await button.getAttribute("aria-label")) ??
      ""
    const box = await button.boundingBox()
    if (!box || box.width <= 0 || box.height <= 0) continue
    await button.click()
    return { index, state }
  }
  return { index: -1, state: "" }
}

const RANCH_ACTIONS: Record<
  ActionName,
  (page: PageLike) => Promise<ActionOutcome>
> = {
  "dismiss-hints": async (page) => {
    await dismissCallout(page)
    return { dismissed: true }
  },
  "advance-to-cup": advanceToCup,
  "assign-training": assignTraining,
  "daily-routine": dailyRoutine,
  "advance-days-1": (page) => advanceDays(page, 1),
  "advance-days-2": (page) => advanceDays(page, 2),
  "advance-days-3": (page) => advanceDays(page, 3),
  "advance-days-4": (page) => advanceDays(page, 4),
  "advance-days-5": (page) => advanceDays(page, 5),
  "advance-days-6": (page) => advanceDays(page, 6),
  "advance-days-7": (page) => advanceDays(page, 7),
  "accordion-orders": accordionOrders,
  "advance-day": advanceDay,
  "panel-open-creature": (page) => panelOpen(page, "creature"),
  "panel-open-overflow": (page) => panelOpen(page, "overflow"),
  "panel-open-dock": (page) => panelOpen(page, "dock"),
  "panel-close-creature": (page) => panelClose(page, "creature"),
  "panel-close-overflow": (page) => panelClose(page, "overflow"),
  "panel-close-dock": (page) => panelClose(page, "dock"),
  "focus-swap": focusSwap,
  "focus-hidden-control": focusHiddenControl,
  "enter-cup": (page) => clickLabel(page, ".cup-button", "Enter Cup"),
  "cup-bracket-go": (page) =>
    clickLabel(
      page,
      ".cup-screen-bracket:not(.is-hidden) .cup-cta-go",
      "Step into the arena",
    ),
  "cup-coach-go": (page) =>
    clickLabel(
      page,
      ".cup-screen-coach:not(.is-hidden) .cup-cta-go",
      "Step into the arena",
    ),
  "cup-speed": cupSpeed,
  "cup-back": (page) =>
    clickLabel(
      page,
      ".cup-screen-results:not(.is-hidden) .cup-cta-go",
      "Back to the ranch",
    ),
  "play-cup": playCup,
  "play-full-cup": playFullCup,
  "open-gift": (page) =>
    clickLabelWithMore(page, ".hud-overflow .gift-chip, .gift-chip", ""),
  "open-stable": (page) => clickLabel(page, ".stable-chip", ""),
  "open-lineage": openLineage,
  "open-hall": (page) => clickLabel(page, ".lineage-hall", ""),
  "open-settings": (page) => clickLabel(page, ".settings-chip", ""),
  "open-reset": (page) => clickLabel(page, ".new-game-chip", ""),
  "open-handbook": (page) => clickLabel(page, ".handbook-chip", ""),
  "open-detail": openDetail,
  "hatch-gift": (page) =>
    clickLabel(
      page,
      '.gift-box .kit-button, [aria-label="League Reward"] button',
      "Hatch the egg",
    ),
  "open-spar": (page) => clickLabel(page, ".spar-button", ""),
  "open-picker": openPicker,
  "click-scrim": clickScrim,
}

/** Every action name the runner can dispatch. */
export type ActionName =
  | "dismiss-hints"
  | "advance-to-cup"
  | "assign-training"
  | "daily-routine"
  | `advance-days-${1 | 2 | 3 | 4 | 5 | 6 | 7}`
  | "accordion-orders"
  | "advance-day"
  | "panel-open-creature"
  | "panel-open-overflow"
  | "panel-open-dock"
  | "panel-close-creature"
  | "panel-close-overflow"
  | "panel-close-dock"
  | "enter-cup"
  | "cup-bracket-go"
  | "cup-coach-go"
  | "cup-speed"
  | "cup-back"
  | "play-cup"
  | "play-full-cup"
  | "open-gift"
  | "hatch-gift"
  | "open-stable"
  | "open-lineage"
  | "open-hall"
  | "open-settings"
  | "open-reset"
  | "open-handbook"
  | "open-detail"
  | "open-spar"
  | "open-picker"
  | "click-scrim"
  | "focus-swap"
  | "focus-hidden-control"

/** The names the action map covers, pinned by tests against `ActionName`. */
export const RANCH_ACTION_NAMES = Object.keys(RANCH_ACTIONS) as ActionName[]

/**
 * Run one ranch action in-process. Every gesture except `dismiss-hints` starts
 * with the same real Got it tap the generated scripts prepended.
 */
export async function runRanchAction(
  page: PageLike,
  name: ActionName,
): Promise<ActionOutcome> {
  const action = RANCH_ACTIONS[name]
  if (name !== "dismiss-hints") await dismissCallout(page)
  return await action(page)
}

export {
  CALLOUT_MAX_DISMISSALS,
  CALLOUT_SETTLE_TIMEOUT_MS,
  dismissCallout,
} from "./callout"
export type { HintObservation, RanchObservation } from "./ranch"
export type { ActionOutcome }
