/**
 * The stable surface (stable & partner reserve FR-9): the chip that opens it,
 * the modal that lists the pets waiting there, and the swap that hands one of
 * them the ranch.
 *
 * The decisions live in `./detail/stable-copy.ts` and the modal DOM in
 * `./detail/stable-modal.ts`; this module is the public surface the HUD, the
 * egg screen and the tests already import, plus the rail chip.
 */

import type { GameState } from "@apex/sim"
import { stableChipState, stableChipVisible } from "./detail/stable-copy"
import { chip } from "./ui/kit"

export {
  ageLabel,
  STABLE_ACTION_LABEL,
  STABLE_EMPTY_COPY,
  STABLE_EMPTY_HINT,
  STABLE_INTRO,
  type StablePetRow,
  stableActionAriaLabel,
  stableChipState,
  stableChipVisible,
  stableMeta,
  stableRefusalCopy,
  stableRow,
  stableRows,
} from "./detail/stable-copy"
export {
  buildStableModal,
  type StableModal,
  type StableModalOptions,
} from "./detail/stable-modal"

/**
 * The Stable chip: it sits beside Settings and Handbook and is always there —
 * the stable is worth a look even when it is empty (FR-9).
 */
export function buildStableChip(onOpen: () => void): HTMLButtonElement {
  const button = chip({ label: "Stable", variant: "dim", onClick: onOpen })
  button.classList.add("stable-chip")
  button.title = "Stable"
  const line = document.createElement("span")
  line.className = "kit-chip-state"
  line.textContent = "Open · Empty"
  button.append(line)
  return button
}

/**
 * Keep the chip in step with the state (FR-9). The chip never folds, so this
 * is where the empty stable is carried: the modal, not the chip, says it.
 */
export function syncStableChip(
  button: HTMLButtonElement,
  state: GameState,
): void {
  button.classList.toggle("is-hidden", !stableChipVisible(state))
  let line = button.querySelector<HTMLElement>(".kit-chip-state")
  if (!line) {
    line = document.createElement("span")
    line.className = "kit-chip-state"
    button.append(line)
  }
  line.textContent = stableChipState(state)
  button.dataset.chipState = "open"
}
